import React, { useState, useEffect } from 'react';
import {
  Plus,
  Save,
  Trash2,
  Cpu,
  BookOpen,
  CheckCircle2,
  AlertCircle,
  Send
} from 'lucide-react';
import { api } from '../services/api';
import { StatusBadge } from '../components/Badge';
import { useLanguage } from '../i18n/LanguageContext';

const EMPTY_RULE = {
  id: 'R-NEW-01',
  priority: 10,
  enabled: true,
  text: "If the customer's SIM was swapped 60 minutes ago or less, and it's a transfer to a payee they have never paid before, then hold it for the analysts as an account takeover, and keep checking the rest."
};

export function RulesetsStudio({ rulesets, sessions, keywords, onRefresh, notify }) {
  const { t } = useLanguage();
  const [selectedId, setSelectedId] = useState(null);
  const [creatingNew, setCreatingNew] = useState(false);
  const [showKeywords, setShowKeywords] = useState(false);
  const [kwSearch, setKwSearch] = useState('');
  const [busy, setBusy] = useState(false);

  const [draft, setDraft] = useState({
    name: '',
    version: 'R-CUSTOM-1',
    description: '',
    default: { decision: 'APPROVE', reason: 'NONE' },
    rules: [{ ...EMPTY_RULE }]
  });

  const [compileResult, setCompileResult] = useState(null);
  const [targetSessionId, setTargetSessionId] = useState('');

  useEffect(() => {
    if (!creatingNew && !selectedId && rulesets.length > 0) {
      setSelectedId(rulesets[0].id);
    }
  }, [rulesets, selectedId, creatingNew]);

  useEffect(() => {
    if (sessions.length > 0 && !targetSessionId) {
      setTargetSessionId(sessions[0].session_id);
    }
  }, [sessions, targetSessionId]);

  useEffect(() => {
    if (creatingNew) return;
    const found = rulesets.find((r) => r.id === selectedId);
    if (found) {
      setDraft({
        name: found.name,
        version: found.version,
        description: found.description || '',
        default: found.default || { decision: 'APPROVE', reason: 'NONE' },
        rules: (found.rules || []).map((r) => ({ ...r }))
      });
      setCompileResult(
        found.compiledPreview
          ? { valid: true, compiled: found.compiledPreview }
          : found.compilationError
            ? { valid: false, message: found.compilationError }
            : null
      );
    }
  }, [selectedId, rulesets, creatingNew]);

  const startNew = () => {
    setCreatingNew(true);
    setSelectedId(null);
    setDraft({
      name: 'Custom Fraud Desk Ruleset',
      version: `R-${Date.now().toString().slice(-4)}`,
      description: 'Natural English rule set following Rule Language §1.7',
      default: { decision: 'APPROVE', reason: 'NONE' },
      rules: [{ ...EMPTY_RULE }]
    });
    setCompileResult(null);
  };

  const handleCompilePreview = async () => {
    setBusy(true);
    try {
      const res = await api.compilePreview({
        version: draft.version,
        default: draft.default,
        rules: draft.rules
      });
      setCompileResult(res);
      notify('success', `Compiled ${res.compiled.compiledRules.length} rule(s) cleanly`);
    } catch (err) {
      setCompileResult({ valid: false, message: err.message });
      notify('error', `Compilation failed: ${err.message}`);
    } finally {
      setBusy(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (creatingNew) {
        const created = await api.createRuleset(draft);
        setCreatingNew(false);
        await onRefresh({ silent: true });
        setSelectedId(created.id);
        notify('success', `Created ruleset "${created.name}"`);
      } else if (selectedId) {
        const updated = await api.updateRuleset(selectedId, draft);
        await onRefresh({ silent: true });
        notify('success', `Saved changes to "${updated.name}"`);
      }
    } catch (err) {
      notify('error', err.message || 'Save failed');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm(t('rulesets.deleteConfirm'))) return;
    setBusy(true);
    try {
      await api.deleteRuleset(id);
      setSelectedId(null);
      await onRefresh({ silent: true });
      notify('success', 'Ruleset deleted');
    } catch (err) {
      notify('error', err.message || 'Delete failed');
    } finally {
      setBusy(false);
    }
  };

  const handlePushToSession = async () => {
    if (!targetSessionId) return;
    setBusy(true);
    try {
      await api.updateSession(targetSessionId, {
        rules: {
          version: draft.version,
          default: draft.default,
          rules: draft.rules
        }
      });
      await onRefresh({ silent: true });
      notify('success', `Pushed RULES_UPDATE (${draft.version}) to session ${targetSessionId}`);
    } catch (err) {
      notify('error', err.message || 'Failed to push RULES_UPDATE');
    } finally {
      setBusy(false);
    }
  };

  const updateRuleRow = (idx, patch) => {
    setDraft((prev) => {
      const next = [...prev.rules];
      next[idx] = { ...next[idx], ...patch };
      return { ...prev, rules: next };
    });
  };

  const addRuleRow = () => {
    setDraft((prev) => ({
      ...prev,
      rules: [
        ...prev.rules,
        {
          id: `R-CUSTOM-${prev.rules.length + 1}`,
          priority: (prev.rules.length + 1) * 10,
          enabled: true,
          text: 'If the amount is 20000 Taka or more, then hold it for the analysts as an account takeover, and keep checking the rest.'
        }
      ]
    }));
  };

  const removeRuleRow = (idx) => {
    setDraft((prev) => ({
      ...prev,
      rules: prev.rules.filter((_, i) => i !== idx)
    }));
  };

  const filterKw = (arr = []) =>
    arr.filter((item) => String(item).toLowerCase().includes(kwSearch.trim().toLowerCase()));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="split-grid">
        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">{t('rulesets.savedTitle')}</h3>
            <button type="button" className="btn btn-sm btn-primary" onClick={startNew}>
              <Plus size={14} /> {t('rulesets.newBtn')}
            </button>
          </div>
          <div className="panel-body list-stack">
            {rulesets.map((rs) => (
              <div
                key={rs.id}
                className={`list-item ${!creatingNew && rs.id === selectedId ? 'selected' : ''}`}
                onClick={() => {
                  setCreatingNew(false);
                  setSelectedId(rs.id);
                }}
              >
                <div className="row-between">
                  <strong style={{ fontSize: 13 }}>{rs.name}</strong>
                  <StatusBadge ok={!rs.compilationError} trueLabel="VALID" falseLabel="ERR" />
                </div>
                <div
                  className="row-between"
                  style={{ marginTop: 6, fontSize: 11, color: 'var(--text-secondary)' }}
                >
                  <span className="mono">{rs.version}</span>
                  <span>
                    {(rs.rules || []).length} {t('rulesets.rulesCount')}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="list-stack" style={{ gap: 18 }}>
          <form className="panel" onSubmit={handleSave}>
            <div className="panel-header">
              <h3 className="panel-title">
                {creatingNew ? t('rulesets.createTitle') : `${t('rulesets.editTitle')} ${draft.name}`}
              </h3>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setShowKeywords((v) => !v)}
                >
                  <BookOpen size={13} /> {t('rulesets.keywordTableBtn')}
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-amber"
                  onClick={handleCompilePreview}
                  disabled={busy}
                >
                  <Cpu size={13} /> {t('rulesets.compilePreviewBtn')}
                </button>
                <button type="submit" className="btn btn-sm btn-primary" disabled={busy}>
                  <Save size={13} />{' '}
                  {creatingNew ? t('rulesets.createSaveBtn') : t('rulesets.updateSaveBtn')}
                </button>
                {!creatingNew && selectedId && (
                  <button
                    type="button"
                    className="btn btn-sm btn-danger"
                    onClick={() => handleDelete(selectedId)}
                    disabled={busy}
                  >
                    <Trash2 size={13} /> {t('rulesets.deleteBtn')}
                  </button>
                )}
              </div>
            </div>

            <div className="panel-body list-stack" style={{ gap: 16 }}>
              <div className="form-grid">
                <div className="field">
                  <label>{t('rulesets.nameLabel')}</label>
                  <input
                    className="input"
                    value={draft.name}
                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                    required
                  />
                </div>
                <div className="field">
                  <label>{t('rulesets.versionLabel')}</label>
                  <input
                    className="input mono"
                    value={draft.version}
                    onChange={(e) => setDraft({ ...draft, version: e.target.value })}
                    required
                  />
                </div>
                <div className="field">
                  <label>{t('rulesets.defaultDecisionLabel')}</label>
                  <select
                    className="select"
                    value={draft.default.decision}
                    onChange={(e) =>
                      setDraft({ ...draft, default: { ...draft.default, decision: e.target.value } })
                    }
                  >
                    <option value="APPROVE">APPROVE</option>
                    <option value="HOLD">HOLD</option>
                    <option value="DECLINE">DECLINE</option>
                  </select>
                </div>
                <div className="field">
                  <label>{t('rulesets.defaultReasonLabel')}</label>
                  <select
                    className="select"
                    value={draft.default.reason}
                    onChange={(e) =>
                      setDraft({ ...draft, default: { ...draft.default, reason: e.target.value } })
                    }
                  >
                    <option value="NONE">NONE</option>
                    <option value="ACCOUNT_TAKEOVER">ACCOUNT_TAKEOVER</option>
                    <option value="MULE_ACTIVITY">MULE_ACTIVITY</option>
                    <option value="SOCIAL_ENGINEERING_SCAM">SOCIAL_ENGINEERING_SCAM</option>
                    <option value="CARD_TESTING">CARD_TESTING</option>
                    <option value="DORMANT_REACTIVATION">DORMANT_REACTIVATION</option>
                  </select>
                </div>
              </div>

              <div className="field">
                <label>{t('rulesets.descLabel')}</label>
                <input
                  className="input"
                  value={draft.description}
                  onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                />
              </div>

              <div className="row-between">
                <strong style={{ fontSize: 13 }}>
                  {t('rulesets.spokenRulesHeading')} ({draft.rules.length})
                </strong>
                <button type="button" className="btn btn-sm" onClick={addRuleRow}>
                  <Plus size={13} /> {t('rulesets.addRuleBtn')}
                </button>
              </div>

              <div className="list-stack">
                {draft.rules.map((rule, idx) => (
                  <div key={idx} className="list-item" style={{ cursor: 'default' }}>
                    <div className="form-grid" style={{ marginBottom: 10 }}>
                      <div className="field">
                        <label>{t('rulesets.ruleIdLabel')}</label>
                        <input
                          className="input mono"
                          value={rule.id}
                          onChange={(e) => updateRuleRow(idx, { id: e.target.value })}
                          required
                        />
                      </div>
                      <div className="field">
                        <label>{t('rulesets.priorityLabel')}</label>
                        <input
                          type="number"
                          className="input mono"
                          value={rule.priority}
                          onChange={(e) => updateRuleRow(idx, { priority: Number(e.target.value) })}
                          required
                        />
                      </div>
                      <div className="field">
                        <label>{t('rulesets.enabledLabel')}</label>
                        <select
                          className="select"
                          value={String(rule.enabled)}
                          onChange={(e) => updateRuleRow(idx, { enabled: e.target.value === 'true' })}
                        >
                          <option value="true">{t('rulesets.enabledTrue')}</option>
                          <option value="false">{t('rulesets.enabledFalse')}</option>
                        </select>
                      </div>
                      <div className="field" style={{ justifyContent: 'flex-end' }}>
                        <button
                          type="button"
                          className="btn btn-sm btn-danger"
                          onClick={() => removeRuleRow(idx)}
                        >
                          <Trash2 size={13} /> {t('rulesets.removeRuleBtn')}
                        </button>
                      </div>
                    </div>
                    <div className="field">
                      <label>{t('rulesets.ruleTextLabel')}</label>
                      <textarea
                        rows={3}
                        className="textarea"
                        value={rule.text}
                        onChange={(e) => updateRuleRow(idx, { text: e.target.value })}
                        required
                      />
                    </div>
                  </div>
                ))}
              </div>

              {sessions.length > 0 && (
                <div
                  className="row-between"
                  style={{
                    paddingTop: 12,
                    borderTop: '1px solid var(--border-subtle)',
                    flexWrap: 'wrap'
                  }}
                >
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                      {t('rulesets.pushTargetLabel')}
                    </span>
                    <select
                      className="select"
                      style={{ width: 170 }}
                      value={targetSessionId}
                      onChange={(e) => setTargetSessionId(e.target.value)}
                    >
                      {sessions.map((s) => (
                        <option key={s.session_id} value={s.session_id}>
                          {s.session_id}
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm btn-success"
                    disabled={busy}
                    onClick={handlePushToSession}
                  >
                    <Send size={13} /> {t('rulesets.pushBtn')}
                  </button>
                </div>
              )}
            </div>
          </form>

          {compileResult && (
            <div className="panel">
              <div className="panel-header">
                <h3 className="panel-title">
                  {compileResult.valid ? (
                    <>
                      <CheckCircle2 size={16} color="#10b981" /> {t('rulesets.compiledAstTitle')}
                    </>
                  ) : (
                    <>
                      <AlertCircle size={16} color="#ef4444" /> {t('rulesets.compileFailedTitle')}
                    </>
                  )}
                </h3>
                {compileResult.referencedFacts && (
                  <span className="badge badge-ack">
                    {compileResult.referencedFacts.builtinAndFeatures.length} {t('rulesets.trackedFacts')}
                  </span>
                )}
              </div>
              <div className="panel-body">
                {compileResult.valid ? (
                  <pre className="code-block">
                    {JSON.stringify(compileResult.compiled, null, 2)}
                  </pre>
                ) : (
                  <div className="alert alert-error">{compileResult.message}</div>
                )}
              </div>
            </div>
          )}

          {showKeywords && keywords && (
            <div className="panel">
              <div className="panel-header">
                <h3 className="panel-title">{t('rulesets.keywordRefTitle')}</h3>
                <input
                  className="input"
                  style={{ width: 220 }}
                  placeholder={t('rulesets.filterKeywords')}
                  value={kwSearch}
                  onChange={(e) => setKwSearch(e.target.value)}
                />
              </div>
              <div className="panel-body list-stack">
                <div>
                  <strong style={{ fontSize: 12, color: 'var(--accent-amber)' }}>
                    {t('rulesets.builtinFacts')} ({filterKw(keywords.builtinFacts).length})
                  </strong>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                    {filterKw(keywords.builtinFacts).map((f) => (
                      <span key={f} className="badge badge-ack">
                        {f}
                      </span>
                    ))}
                  </div>
                </div>
                <div>
                  <strong style={{ fontSize: 12, color: 'var(--accent-pink)' }}>
                    {t('rulesets.features')} ({filterKw(keywords.features).length})
                  </strong>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                    {filterKw(keywords.features).map((f) => (
                      <span key={f} className="badge badge-hold">
                        {f}
                      </span>
                    ))}
                  </div>
                </div>
                <div>
                  <strong style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    {t('rulesets.eventFields')} ({filterKw(keywords.eventFields).length})
                  </strong>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                    {filterKw(keywords.eventFields).map((f) => (
                      <span key={f} className="badge badge-muted">
                        {f}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
