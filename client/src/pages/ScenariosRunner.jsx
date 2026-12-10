import React, { useState, useEffect, useRef } from 'react';
import gsap from 'gsap';
import {
  Play,
  Plus,
  Save,
  Trash2,
  CheckCircle2,
  XCircle,
  Clock,
  FileJson
} from 'lucide-react';
import { api } from '../services/api';
import { DecisionBadge, StatusBadge } from '../components/Badge';
import { useLanguage } from '../i18n/LanguageContext';

export function ScenariosRunner({ scenarios, onRefresh, notify }) {
  const { t } = useLanguage();
  const [selectedId, setSelectedId] = useState(null);
  const [creatingNew, setCreatingNew] = useState(false);
  const [editing, setEditing] = useState(false);
  const [running, setRunning] = useState(false);
  const [runReport, setRunReport] = useState(null);
  const [expandedIdx, setExpandedIdx] = useState(null);
  const reportRef = useRef(null);

  const [form, setForm] = useState({
    name: '',
    night: '',
    path: 'custom',
    description: '',
    wavesJson: '[]',
    deliveriesJson: '[]'
  });

  useEffect(() => {
    if (!creatingNew && !selectedId && scenarios.length > 0) {
      const night0Scen = scenarios.find((s) => s.id === 'night-0-p03') || scenarios[0];
      setSelectedId(night0Scen.id);
    }
  }, [scenarios, selectedId, creatingNew]);

  const activeScenario = scenarios.find((s) => s.id === selectedId) || null;

  useEffect(() => {
    if (activeScenario && !creatingNew) {
      setForm({
        name: activeScenario.name || '',
        night: activeScenario.night || '',
        path: activeScenario.path || 'custom',
        description: activeScenario.description || '',
        wavesJson: JSON.stringify(activeScenario.waves || [], null, 2),
        deliveriesJson: JSON.stringify(activeScenario.deliveries || [], null, 2)
      });
    }
  }, [activeScenario?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!runReport || !reportRef.current) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        '.report-row',
        { opacity: 0, x: -8 },
        { opacity: 1, x: 0, duration: 0.24, stagger: 0.035, ease: 'power2.out', clearProps: 'transform' }
      );
    }, reportRef.current);
    return () => ctx.revert();
  }, [runReport]);

  const handleRunNight0 = async () => {
    setRunning(true);
    try {
      const report = await api.runNight0({ oooStaggerMs: 20 });
      setRunReport(report);
      setExpandedIdx(5);
      await onRefresh({ silent: true });
      notify(
        report.passed ? 'success' : 'error',
        `Night 0 (P-03): ${report.passedChecks}/${report.totalChecks} checks passed (${report.totalDurationMs}ms)`
      );
    } catch (err) {
      notify('error', err.message || 'Failed to run Night 0');
    } finally {
      setRunning(false);
    }
  };

  const handleRunSelected = async () => {
    if (!activeScenario) return;
    setRunning(true);
    try {
      const report = await api.runScenario(activeScenario.id, { oooStaggerMs: 15 });
      setRunReport(report);
      setExpandedIdx(null);
      await onRefresh({ silent: true });
      notify(
        report.passed ? 'success' : 'error',
        `${activeScenario.name}: ${report.passedChecks}/${report.totalChecks} checks passed`
      );
    } catch (err) {
      notify('error', err.message || 'Scenario execution failed');
    } finally {
      setRunning(false);
    }
  };

  const startNewScenario = async () => {
    setCreatingNew(true);
    setEditing(true);
    setSelectedId(null);
    setRunReport(null);
    let templateDeliveries = [];
    try {
      const n0 = await api.getNight0();
      templateDeliveries = n0.deliveries.slice(0, 2);
    } catch {
      templateDeliveries = [];
    }
    setForm({
      name: 'Custom Night Scenario',
      night: `N-${Date.now().toString().slice(-4)}`,
      path: 'custom',
      description: 'Editable test scenario for Night Watch rule validation',
      wavesJson: '[]',
      deliveriesJson: JSON.stringify(templateDeliveries, null, 2)
    });
  };

  const handleSaveScenario = async (e) => {
    e.preventDefault();
    setRunning(true);
    try {
      const payload = {
        name: form.name.trim(),
        night: form.night.trim(),
        path: form.path.trim(),
        description: form.description,
        waves: JSON.parse(form.wavesJson),
        deliveries: JSON.parse(form.deliveriesJson)
      };

      if (creatingNew) {
        const created = await api.createScenario(payload);
        setCreatingNew(false);
        setEditing(false);
        await onRefresh({ silent: true });
        setSelectedId(created.id);
        notify('success', `Created scenario "${created.name}"`);
      } else if (activeScenario) {
        const updated = await api.updateScenario(activeScenario.id, payload);
        setEditing(false);
        await onRefresh({ silent: true });
        notify('success', `Updated scenario "${updated.name}"`);
      }
    } catch (err) {
      notify('error', err.message || 'Invalid JSON or failed to save scenario');
    } finally {
      setRunning(false);
    }
  };

  const handleDeleteScenario = async (id) => {
    if (!window.confirm(t('scenarios.deleteConfirm'))) return;
    setRunning(true);
    try {
      await api.deleteScenario(id);
      setRunReport(null);
      setSelectedId(null);
      await onRefresh({ silent: true });
      notify('success', 'Scenario deleted');
    } catch (err) {
      notify('error', err.message || 'Failed to delete scenario');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="panel">
        <div className="panel-body row-between" style={{ flexWrap: 'wrap' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: 16 }}>{t('scenarios.bannerTitle')}</h3>
            <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-secondary)' }}>
              {t('scenarios.bannerSub')}
            </p>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <button
              type="button"
              className="btn btn-primary"
              disabled={running}
              onClick={handleRunNight0}
            >
              <Play size={15} /> {running ? t('scenarios.runningBtn') : t('scenarios.runNight0Btn')}
            </button>
          </div>
        </div>
      </div>

      <div className="split-grid">
        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">{t('scenarios.listTitle')}</h3>
            <button type="button" className="btn btn-sm" onClick={startNewScenario}>
              <Plus size={14} /> {t('scenarios.newScenarioBtn')}
            </button>
          </div>
          <div className="panel-body list-stack">
            {scenarios.map((sc) => (
              <div
                key={sc.id}
                className={`list-item ${!creatingNew && sc.id === selectedId ? 'selected' : ''}`}
                onClick={() => {
                  setCreatingNew(false);
                  setEditing(false);
                  setSelectedId(sc.id);
                }}
              >
                <div className="row-between">
                  <strong style={{ fontSize: 13 }}>{sc.name}</strong>
                  {sc.lastRunResult ? (
                    <StatusBadge
                      ok={sc.lastRunResult.passed}
                      trueLabel={`${sc.lastRunResult.passedChecks}/${sc.lastRunResult.totalChecks}`}
                      falseLabel="FAIL"
                    />
                  ) : (
                    <span className="badge badge-muted">{t('scenarios.notRun')}</span>
                  )}
                </div>
                <div
                  className="row-between"
                  style={{ marginTop: 6, fontSize: 11, color: 'var(--text-secondary)' }}
                >
                  <span className="mono">{sc.night}</span>
                  <span>
                    {(sc.deliveries || []).length} {t('scenarios.deliveriesCount')}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="list-stack" style={{ gap: 18 }}>
          {editing ? (
            <form className="panel" onSubmit={handleSaveScenario}>
              <div className="panel-header">
                <h3 className="panel-title">
                  {creatingNew ? t('scenarios.createTitle') : `${t('scenarios.editTitle')} ${form.name}`}
                </h3>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => {
                      setEditing(false);
                      setCreatingNew(false);
                    }}
                  >
                    {t('scenarios.cancel')}
                  </button>
                  <button type="submit" className="btn btn-sm btn-primary" disabled={running}>
                    <Save size={13} /> {t('scenarios.saveScenario')}
                  </button>
                </div>
              </div>
              <div className="panel-body list-stack">
                <div className="form-grid">
                  <div className="field">
                    <label>{t('scenarios.nameLabel')}</label>
                    <input
                      className="input"
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      required
                    />
                  </div>
                  <div className="field">
                    <label>{t('scenarios.nightCodeLabel')}</label>
                    <input
                      className="input mono"
                      value={form.night}
                      onChange={(e) => setForm({ ...form, night: e.target.value })}
                      required
                    />
                  </div>
                  <div className="field">
                    <label>{t('scenarios.pathLabel')}</label>
                    <input
                      className="input mono"
                      value={form.path}
                      onChange={(e) => setForm({ ...form, path: e.target.value })}
                    />
                  </div>
                </div>
                <div className="field">
                  <label>{t('scenarios.descLabel')}</label>
                  <input
                    className="input"
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label>{t('scenarios.wavesJsonLabel')}</label>
                  <textarea
                    rows={3}
                    className="textarea"
                    value={form.wavesJson}
                    onChange={(e) => setForm({ ...form, wavesJson: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label>{t('scenarios.deliveriesJsonLabel')}</label>
                  <textarea
                    rows={12}
                    className="textarea"
                    value={form.deliveriesJson}
                    onChange={(e) => setForm({ ...form, deliveriesJson: e.target.value })}
                  />
                </div>
              </div>
            </form>
          ) : (
            activeScenario && (
              <div className="panel">
                <div className="panel-header">
                  <div>
                    <h3 className="panel-title">
                      {activeScenario.name}
                      <span className="badge badge-muted">{activeScenario.night}</span>
                    </h3>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>
                      {activeScenario.description}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      disabled={running}
                      onClick={handleRunSelected}
                    >
                      <Play size={13} /> {t('scenarios.runScenarioBtn')}
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => setEditing(true)}
                    >
                      <FileJson size={13} /> {t('scenarios.editJsonBtn')}
                    </button>
                    {!activeScenario.isBuiltin && (
                      <button
                        type="button"
                        className="btn btn-sm btn-danger"
                        disabled={running}
                        onClick={() => handleDeleteScenario(activeScenario.id)}
                      >
                        <Trash2 size={13} /> {t('scenarios.deleteBtn')}
                      </button>
                    )}
                  </div>
                </div>

                <div className="panel-body">
                  <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 12, color: 'var(--text-secondary)' }}>
                    <span>
                      {t('scenarios.deliveriesLabel')}{' '}
                      <strong className="mono">{(activeScenario.deliveries || []).length}</strong>
                    </span>
                    <span>
                      {t('scenarios.wavesLabel')}{' '}
                      <strong className="mono">
                        {(activeScenario.waves || []).length > 0
                          ? JSON.stringify(activeScenario.waves)
                          : t('scenarios.sequential')}
                      </strong>
                    </span>
                    {activeScenario.saved_reference !== null && (
                      <span>
                        {t('scenarios.savedRefLabel')}{' '}
                        <strong className="mono">{activeScenario.saved_reference} ৳</strong>
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )
          )}

          {runReport && (
            <div className="panel" ref={reportRef}>
              <div className="panel-header">
                <h3 className="panel-title">
                  {runReport.passed ? (
                    <CheckCircle2 size={17} color="#10b981" />
                  ) : (
                    <XCircle size={17} color="#ef4444" />
                  )}
                  {t('scenarios.reportTitle')} {runReport.night}
                </h3>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <StatusBadge
                    ok={runReport.passed}
                    trueLabel={t('scenarios.allChecksPassed', {
                      passed: runReport.passedChecks,
                      total: runReport.totalChecks
                    })}
                    falseLabel={t('scenarios.checksPassed', {
                      passed: runReport.passedChecks,
                      total: runReport.totalChecks
                    })}
                  />
                  <span className="badge badge-muted">
                    <Clock size={11} /> {runReport.totalDurationMs}ms
                  </span>
                </div>
              </div>

              <div className="panel-body table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>{t('scenarios.deliveryCol')}</th>
                      <th>{t('scenarios.seqCol')}</th>
                      <th>{t('scenarios.waveCol')}</th>
                      <th>{t('scenarios.typeCol')}</th>
                      <th>{t('scenarios.actualCol')}</th>
                      <th>{t('scenarios.checksCol')}</th>
                      <th>{t('scenarios.inspectCol')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {runReport.deliveries.map((d) => (
                      <React.Fragment key={d.index}>
                        <tr className="report-row">
                          <td className="mono">#{d.index + 1}</td>
                          <td className="mono">seq {d.seq}</td>
                          <td>
                            <span className={`badge ${d.wave === 'ooo' ? 'badge-hold' : 'badge-muted'}`}>
                              {d.wave}
                              {d.block !== null ? `:${d.block}` : ''}
                            </span>
                          </td>
                          <td className="mono">{d.type}</td>
                          <td>
                            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                              <DecisionBadge decision={d.actualBody?.decision || `HTTP ${d.actualStatus}`} />
                              <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                                ({d.durationMs}ms)
                              </span>
                            </div>
                          </td>
                          <td>
                            <StatusBadge
                              ok={d.passed}
                              trueLabel={`${d.checks.filter((c) => c.passed).length}/${d.checks.length}`}
                              falseLabel={`${d.checks.filter((c) => c.passed).length}/${d.checks.length}`}
                            />
                          </td>
                          <td>
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() => setExpandedIdx(expandedIdx === d.index ? null : d.index)}
                            >
                              {expandedIdx === d.index ? t('scenarios.hideBtn') : t('scenarios.detailsBtn')}
                            </button>
                          </td>
                        </tr>
                        {expandedIdx === d.index && (
                          <tr>
                            <td colSpan={7} style={{ background: 'rgba(255,255,255,0.02)' }}>
                              <div className="two-col">
                                <div>
                                  <strong style={{ fontSize: 12 }}>{t('scenarios.fieldChecksTitle')}</strong>
                                  <table style={{ marginTop: 8 }}>
                                    <thead>
                                      <tr>
                                        <th>{t('scenarios.fieldCol')}</th>
                                        <th>{t('scenarios.expectedCol')}</th>
                                        <th>{t('scenarios.actualValCol')}</th>
                                        <th>{t('scenarios.resultCol')}</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {d.checks.map((chk, ci) => (
                                        <tr key={ci}>
                                          <td className="mono">{chk.field}</td>
                                          <td className="mono">{JSON.stringify(chk.expected)}</td>
                                          <td className="mono">{JSON.stringify(chk.actual)}</td>
                                          <td>
                                            <StatusBadge ok={chk.passed} />
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                                <div>
                                  <strong style={{ fontSize: 12 }}>{t('scenarios.actualJsonTitle')}</strong>
                                  <pre className="code-block" style={{ marginTop: 8 }}>
                                    {JSON.stringify(d.actualBody, null, 2)}
                                  </pre>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
