import React, { useState, useEffect } from 'react';
import {
  Plus,
  Trash2,
  Send,
  Edit3,
  Snowflake,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Zap
} from 'lucide-react';
import { api } from '../services/api';
import { DecisionBadge } from '../components/Badge';
import { useLanguage } from '../i18n/LanguageContext';

const EVENT_PRESETS = {
  TRANSFER: (session) => {
    const acct = (session.accounts && session.accounts[0]) || { account_id: 'A-101', customer_id: 'C-101' };
    return {
      type: 'TRANSFER',
      customer: {
        id: acct.customer_id,
        segment: 'SALARIED',
        age_band: '26-35',
        account_age_days: 730,
        last_active_days: 2,
        avg_monthly_out: 30000,
        home_geo: 'Rajshahi'
      },
      account_id: acct.account_id,
      amount: 15000,
      rail: 'NPSB',
      device_id: 'D-ff02',
      geo: 'Dhaka',
      counterparty: {
        account_id: 'X-771',
        bank: 'Eastern Bank',
        name: 'Rakib Traders',
        first_seen: null
      },
      memo: 'invest bonus'
    };
  },
  MFS_CASHOUT: (session) => {
    const acct = (session.accounts && session.accounts[0]) || { account_id: 'A-101', customer_id: 'C-101' };
    return {
      type: 'MFS_CASHOUT',
      customer: {
        id: acct.customer_id,
        segment: 'ELDERLY',
        age_band: '60+',
        account_age_days: 900,
        last_active_days: 15,
        avg_monthly_out: 10000,
        home_geo: 'Dhaka'
      },
      account_id: acct.account_id,
      amount: 8000,
      agent_id: 'AG-402',
      geo: 'Dhaka',
      memo: 'urgent lottery claim'
    };
  },
  CARD_TXN: (session) => {
    const acct = (session.accounts && session.accounts[0]) || { account_id: 'A-101', customer_id: 'C-101' };
    return {
      type: 'CARD_TXN',
      customer: {
        id: acct.customer_id,
        segment: 'GENERAL',
        age_band: '26-35',
        account_age_days: 400,
        last_active_days: 1,
        avg_monthly_out: 20000,
        home_geo: 'Dhaka'
      },
      account_id: acct.account_id,
      amount: 50,
      card_id: 'CARD-881',
      merchant: { id: 'M-55', category: 'DIGITAL', country: 'US' },
      entry_mode: 'ONLINE'
    };
  },
  BILL_PAY: (session) => {
    const acct = (session.accounts && session.accounts[0]) || { account_id: 'A-101', customer_id: 'C-101' };
    return {
      type: 'BILL_PAY',
      customer: {
        id: acct.customer_id,
        segment: 'SALARIED',
        age_band: '36-45',
        account_age_days: 800,
        last_active_days: 1,
        avg_monthly_out: 25000,
        home_geo: 'Dhaka'
      },
      account_id: acct.account_id,
      amount: 1200,
      biller_category: 'ELECTRICITY'
    };
  },
  SALARY_CREDIT: (session) => {
    const acct = (session.accounts && session.accounts[0]) || { account_id: 'A-101', customer_id: 'C-101' };
    return {
      type: 'SALARY_CREDIT',
      customer: {
        id: acct.customer_id,
        segment: 'SALARIED',
        age_band: '26-35',
        account_age_days: 730,
        last_active_days: 1,
        avg_monthly_out: 30000,
        home_geo: 'Dhaka'
      },
      account_id: acct.account_id,
      amount: 45000,
      source: 'Pubali Tech Ltd'
    };
  },
  LOGIN: (session) => {
    const acct = (session.accounts && session.accounts[0]) || { account_id: 'A-101', customer_id: 'C-101' };
    return {
      type: 'LOGIN',
      customer: {
        id: acct.customer_id,
        segment: 'SALARIED',
        age_band: '26-35',
        account_age_days: 730,
        last_active_days: 1,
        avg_monthly_out: 30000,
        home_geo: 'Rajshahi'
      },
      device_id: 'D-ff02',
      geo: 'Dhaka',
      success: false
    };
  },
  SIM_SWAP: (session) => {
    const acct = (session.accounts && session.accounts[0]) || { account_id: 'A-101', customer_id: 'C-101' };
    return {
      type: 'SIM_SWAP',
      customer: {
        id: acct.customer_id,
        segment: 'SALARIED',
        age_band: '26-35',
        account_age_days: 730,
        last_active_days: 1,
        avg_monthly_out: 30000,
        home_geo: 'Rajshahi'
      }
    };
  },
  BENEFICIARY_ADD: (session) => {
    const acct = (session.accounts && session.accounts[0]) || { account_id: 'A-101', customer_id: 'C-101' };
    return {
      type: 'BENEFICIARY_ADD',
      customer: {
        id: acct.customer_id,
        segment: 'SALARIED',
        age_band: '26-35',
        account_age_days: 730,
        last_active_days: 1,
        avg_monthly_out: 30000,
        home_geo: 'Rajshahi'
      },
      beneficiary: {
        account_id: 'X-771',
        bank: 'Eastern Bank',
        name: 'Rakib Traders'
      }
    };
  }
};

export function SessionsWorkspace({ sessions, rulesets, onRefresh, notify }) {
  const { t } = useLanguage();
  const [selectedId, setSelectedId] = useState(null);
  const [creating, setCreating] = useState(false);
  const [editingMeta, setEditingMeta] = useState(false);
  const [busy, setBusy] = useState(false);

  const [newForm, setNewForm] = useState({
    session_id: '',
    label: 'Evening Watch Shift',
    hold_capacity_per_hour: 5,
    gap_timeout_ms: 1500,
    rulesetId: '',
    accountsJson: JSON.stringify(
      [
        { account_id: 'A-113', customer_id: 'C-113', balance: 80000 },
        { account_id: 'A-114', customer_id: 'C-114', balance: 45000 }
      ],
      null,
      2
    )
  });

  const [editForm, setEditForm] = useState({ label: '', notes: '', pushRulesetId: '' });
  const [presetType, setPresetType] = useState('TRANSFER');
  const [eventJson, setEventJson] = useState('');

  useEffect(() => {
    if (!selectedId && sessions.length > 0) {
      setSelectedId(sessions[0].session_id);
    } else if (selectedId && !sessions.some((s) => s.session_id === selectedId)) {
      setSelectedId(sessions[0]?.session_id || null);
    }
  }, [sessions, selectedId]);

  useEffect(() => {
    if (rulesets.length > 0 && !newForm.rulesetId) {
      setNewForm((f) => ({ ...f, rulesetId: rulesets[0].id }));
    }
  }, [rulesets, newForm.rulesetId]);

  const activeSession = sessions.find((s) => s.session_id === selectedId) || null;

  useEffect(() => {
    if (activeSession) {
      setEditForm({
        label: activeSession.label || '',
        notes: activeSession.notes || '',
        pushRulesetId: ''
      });
      const builder = EVENT_PRESETS[presetType] || EVENT_PRESETS.TRANSFER;
      setEventJson(JSON.stringify(builder(activeSession), null, 2));
    }
  }, [activeSession?.session_id]); // eslint-disable-line react-hooks/exhaustive-deps

  const handlePresetChange = (nextType) => {
    setPresetType(nextType);
    if (activeSession) {
      const builder = EVENT_PRESETS[nextType] || EVENT_PRESETS.TRANSFER;
      setEventJson(JSON.stringify(builder(activeSession), null, 2));
    }
  };

  const handleCreateSession = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const accounts = JSON.parse(newForm.accountsJson);
      const res = await api.createSession({
        session_id: newForm.session_id.trim() || undefined,
        label: newForm.label.trim() || undefined,
        hold_capacity_per_hour: Number(newForm.hold_capacity_per_hour),
        gap_timeout_ms: Number(newForm.gap_timeout_ms),
        rulesetId: newForm.rulesetId || undefined,
        accounts
      });
      setCreating(false);
      await onRefresh({ silent: true });
      setSelectedId(res.session.session_id);
      notify('success', `Session ${res.session.session_id} started`);
    } catch (err) {
      notify('error', err.message || 'Failed to create session');
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateSession = async (e) => {
    e.preventDefault();
    if (!activeSession) return;
    setBusy(true);
    try {
      const patch = {
        label: editForm.label,
        notes: editForm.notes
      };
      if (editForm.pushRulesetId) {
        const rs = rulesets.find((r) => r.id === editForm.pushRulesetId);
        if (rs) {
          patch.rules = {
            version: rs.version,
            default: rs.default,
            rules: rs.rules
          };
        }
      }
      await api.updateSession(activeSession.session_id, patch);
      setEditingMeta(false);
      await onRefresh({ silent: true });
      notify('success', `Session ${activeSession.session_id} updated`);
    } catch (err) {
      notify('error', err.message || 'Failed to update session');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteSession = async (sessionId) => {
    if (!window.confirm(t('sessions.deleteConfirm', { id: sessionId }))) return;
    setBusy(true);
    try {
      await api.deleteSession(sessionId);
      await onRefresh({ silent: true });
      notify('success', `Deleted session ${sessionId}`);
    } catch (err) {
      notify('error', err.message || 'Failed to delete session');
    } finally {
      setBusy(false);
    }
  };

  const handleDispatchEvent = async (e) => {
    e.preventDefault();
    if (!activeSession) return;
    setBusy(true);
    try {
      const payload = JSON.parse(eventJson);
      const res = await api.dispatchSessionEvent(activeSession.session_id, payload);
      await onRefresh({ silent: true });
      notify(
        'success',
        `Event seq=${res.session?.nextExpectedSeq - 1} -> ${res.response.decision} (${(
          res.response.reason_codes || []
        ).join(', ')})`
      );
    } catch (err) {
      notify('error', err.message || 'Event dispatch failed');
    } finally {
      setBusy(false);
    }
  };

  const handleAnalystVerdict = async (refSeq, verdict) => {
    if (!activeSession) return;
    setBusy(true);
    try {
      await api.dispatchSessionEvent(activeSession.session_id, {
        type: 'ANALYST_VERDICT',
        ref_seq: refSeq,
        verdict
      });
      await onRefresh({ silent: true });
      notify('success', `Analyst verdict ${verdict} applied to seq #${refSeq}`);
    } catch (err) {
      notify('error', err.message || 'Failed to submit analyst verdict');
    } finally {
      setBusy(false);
    }
  };

  const totalOpenHolds = sessions.reduce(
    (sum, s) => sum + (s.openHolds || []).filter((h) => !h.resolved).length,
    0
  );
  const totalFrozen = sessions.reduce((sum, s) => sum + (s.frozenAccounts || []).length, 0);
  const totalEvents = sessions.reduce((sum, s) => sum + (s.events || []).length, 0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">{t('kpi.activeNights')}</div>
          <div className="kpi-val">{sessions.length}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">{t('kpi.processedEvents')}</div>
          <div className="kpi-val">{totalEvents}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">{t('kpi.openHolds')}</div>
          <div className="kpi-val" style={{ color: 'var(--accent-amber)' }}>
            {totalOpenHolds}
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">{t('kpi.frozenAccounts')}</div>
          <div className="kpi-val" style={{ color: 'var(--accent-red)' }}>
            {totalFrozen}
          </div>
        </div>
      </div>

      {creating && (
        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">{t('sessions.startTitle')}</h3>
            <button type="button" className="btn btn-sm" onClick={() => setCreating(false)}>
              {t('sessions.cancel')}
            </button>
          </div>
          <form className="panel-body list-stack" onSubmit={handleCreateSession}>
            <div className="form-grid">
              <div className="field">
                <label>{t('sessions.sessionIdOpt')}</label>
                <input
                  className="input mono"
                  value={newForm.session_id}
                  onChange={(e) => setNewForm({ ...newForm, session_id: e.target.value })}
                  placeholder="e.g. S-020"
                />
              </div>
              <div className="field">
                <label>{t('sessions.nightLabel')}</label>
                <input
                  className="input"
                  value={newForm.label}
                  onChange={(e) => setNewForm({ ...newForm, label: e.target.value })}
                  required
                />
              </div>
              <div className="field">
                <label>{t('sessions.holdCap')}</label>
                <input
                  type="number"
                  min={0}
                  className="input mono"
                  value={newForm.hold_capacity_per_hour}
                  onChange={(e) => setNewForm({ ...newForm, hold_capacity_per_hour: e.target.value })}
                />
              </div>
              <div className="field">
                <label>{t('sessions.gapTimeout')}</label>
                <input
                  type="number"
                  min={0}
                  className="input mono"
                  value={newForm.gap_timeout_ms}
                  onChange={(e) => setNewForm({ ...newForm, gap_timeout_ms: e.target.value })}
                />
              </div>
              <div className="field">
                <label>{t('sessions.initialRuleset')}</label>
                <select
                  className="select"
                  value={newForm.rulesetId}
                  onChange={(e) => setNewForm({ ...newForm, rulesetId: e.target.value })}
                >
                  <option value="">{t('sessions.emptyDefault')}</option>
                  {rulesets.map((rs) => (
                    <option key={rs.id} value={rs.id}>
                      {rs.name} ({rs.version})
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="field">
              <label>{t('sessions.openingAccounts')}</label>
              <textarea
                rows={4}
                className="textarea"
                value={newForm.accountsJson}
                onChange={(e) => setNewForm({ ...newForm, accountsJson: e.target.value })}
              />
            </div>
            <div className="row-between">
              <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                {t('sessions.startHint')}
              </span>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                <Plus size={15} /> {t('sessions.createStartBtn')}
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="split-grid">
        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">{t('sessions.listTitle')}</h3>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => setCreating((v) => !v)}
            >
              <Plus size={14} /> {t('sessions.newNight')}
            </button>
          </div>
          <div className="panel-body list-stack">
            {sessions.length === 0 ? (
              <div style={{ color: 'var(--text-secondary)', fontSize: 13 }}>
                {t('sessions.noSessions')}
              </div>
            ) : (
              sessions.map((s) => (
                <div
                  key={s.session_id}
                  className={`list-item ${s.session_id === selectedId ? 'selected' : ''}`}
                  onClick={() => setSelectedId(s.session_id)}
                >
                  <div className="row-between">
                    <strong className="mono">{s.session_id}</strong>
                    <span className="badge badge-muted">seq #{s.nextExpectedSeq - 1}</span>
                  </div>
                  <div style={{ fontSize: 13, marginTop: 4 }}>{s.label}</div>
                  <div
                    className="row-between"
                    style={{ marginTop: 8, fontSize: 11, color: 'var(--text-secondary)' }}
                  >
                    <span>
                      {t('sessions.rulesLabel')}: {s.activeRuleset?.version || 'none'}
                    </span>
                    <span>
                      {(s.accounts || []).length} {t('sessions.acctsLabel')}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {activeSession ? (
          <div className="list-stack" style={{ gap: 18 }}>
            <div className="panel">
              <div className="panel-header">
                <div>
                  <h3 className="panel-title">
                    <span className="mono">{activeSession.session_id}</span>
                    <span>— {activeSession.label}</span>
                    {activeSession.ended && <span className="badge badge-muted">ENDED</span>}
                  </h3>
                  {activeSession.notes && (
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>
                      {activeSession.notes}
                    </div>
                  )}
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => setEditingMeta((v) => !v)}
                  >
                    <Edit3 size={13} /> {t('sessions.editRulesUpdate')}
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-danger"
                    onClick={() => handleDeleteSession(activeSession.session_id)}
                    disabled={busy}
                  >
                    <Trash2 size={13} /> {t('sessions.delete')}
                  </button>
                </div>
              </div>

              {editingMeta && (
                <form
                  onSubmit={handleUpdateSession}
                  className="panel-body list-stack"
                  style={{ borderBottom: '1px solid var(--border-subtle)', background: 'rgba(255,255,255,0.02)' }}
                >
                  <div className="form-grid">
                    <div className="field">
                      <label>{t('sessions.labelField')}</label>
                      <input
                        className="input"
                        value={editForm.label}
                        onChange={(e) => setEditForm({ ...editForm, label: e.target.value })}
                      />
                    </div>
                    <div className="field">
                      <label>{t('sessions.notesField')}</label>
                      <input
                        className="input"
                        value={editForm.notes}
                        onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
                      />
                    </div>
                    <div className="field">
                      <label>{t('sessions.pushLiveRules')}</label>
                      <select
                        className="select"
                        value={editForm.pushRulesetId}
                        onChange={(e) => setEditForm({ ...editForm, pushRulesetId: e.target.value })}
                      >
                        <option value="">
                          {t('sessions.keepCurrent', { version: activeSession.activeRuleset?.version || 'none' })}
                        </option>
                        {rulesets.map((rs) => (
                          <option key={rs.id} value={rs.id}>
                            {rs.name} ({rs.version})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="row-between">
                    <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                      {t('sessions.updateHint')}
                    </span>
                    <button type="submit" className="btn btn-sm btn-primary" disabled={busy}>
                      {t('sessions.saveChanges')}
                    </button>
                  </div>
                </form>
              )}

              <div className="panel-body two-col">
                <div>
                  <h4 style={{ margin: '0 0 10px', fontSize: 13, color: 'var(--text-secondary)' }}>
                    {t('sessions.accountLedger')}
                  </h4>
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>{t('sessions.accountCol')}</th>
                          <th>{t('sessions.customerCol')}</th>
                          <th>{t('sessions.availableCol')}</th>
                          <th>{t('sessions.statusCol')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(activeSession.accounts || []).map((a) => {
                          const isFrozen = (activeSession.frozenAccounts || []).includes(a.account_id);
                          return (
                            <tr key={a.account_id}>
                              <td className="mono">{a.account_id}</td>
                              <td className="mono">{a.customer_id}</td>
                              <td className="mono">{a.balance.toLocaleString()} ৳</td>
                              <td>
                                {isFrozen ? (
                                  <span className="badge badge-decline">
                                    <Snowflake size={11} /> {t('sessions.frozen')}
                                  </span>
                                ) : (
                                  <span className="badge badge-approve">{t('sessions.active')}</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div>
                  <h4 style={{ margin: '0 0 10px', fontSize: 13, color: 'var(--text-secondary)' }}>
                    {t('sessions.holdsTitle')}
                  </h4>
                  {(activeSession.openHolds || []).length === 0 ? (
                    <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                      {t('sessions.noHolds')}
                    </div>
                  ) : (
                    <div className="list-stack">
                      {activeSession.openHolds.map((h) => (
                        <div key={h.seq} className="list-item" style={{ cursor: 'default' }}>
                          <div className="row-between">
                            <span className="mono">
                              seq #{h.seq} · {h.account_id} · {h.amount.toLocaleString()} ৳
                            </span>
                            {h.resolved ? (
                              <span
                                className={`badge ${
                                  h.verdict === 'FRAUD' ? 'badge-decline' : 'badge-approve'
                                }`}
                              >
                                {h.verdict}
                              </span>
                            ) : (
                              <div style={{ display: 'flex', gap: 6 }}>
                                <button
                                  type="button"
                                  className="btn btn-sm btn-success"
                                  disabled={busy}
                                  onClick={() => handleAnalystVerdict(h.seq, 'LEGIT')}
                                >
                                  <CheckCircle2 size={12} /> {t('sessions.legitBtn')}
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-sm btn-danger"
                                  disabled={busy}
                                  onClick={() => handleAnalystVerdict(h.seq, 'FRAUD')}
                                >
                                  <XCircle size={12} /> {t('sessions.fraudBtn')}
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {(activeSession.confirmedFraudPayees || []).length > 0 && (
                    <div style={{ marginTop: 12 }}>
                      <span style={{ fontSize: 12, color: 'var(--accent-red)', fontWeight: 600 }}>
                        <AlertTriangle size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                        {t('sessions.confirmedFraudPayees')}{' '}
                      </span>
                      {activeSession.confirmedFraudPayees.map((p) => (
                        <span key={p} className="badge badge-decline" style={{ marginRight: 4 }}>
                          {p}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="panel">
              <div className="panel-header">
                <h3 className="panel-title">
                  <Zap size={15} /> {t('sessions.dispatchTitle', { id: activeSession.session_id })}
                </h3>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <select
                    className="select"
                    value={presetType}
                    onChange={(e) => handlePresetChange(e.target.value)}
                    style={{ width: 200 }}
                  >
                    {Object.keys(EVENT_PRESETS).map((k) => (
                      <option key={k} value={k}>
                        {t('sessions.presetPrefix')} {k}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <form className="panel-body list-stack" onSubmit={handleDispatchEvent}>
                <textarea
                  rows={8}
                  className="textarea"
                  value={eventJson}
                  onChange={(e) => setEventJson(e.target.value)}
                />
                <div className="row-between">
                  <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    {t('sessions.dispatchHint', { seq: activeSession.nextExpectedSeq })}
                  </span>
                  <button type="submit" className="btn btn-primary" disabled={busy}>
                    <Send size={14} /> {t('sessions.sendEvent')}
                  </button>
                </div>
              </form>
            </div>

            <div className="panel">
              <div className="panel-header">
                <h3 className="panel-title">
                  {t('sessions.timelineTitle')} ({(activeSession.events || []).length})
                </h3>
                <span className="badge badge-muted">
                  {t('sessions.activeRuleset')} {activeSession.activeRuleset?.version}
                </span>
              </div>
              <div className="panel-body table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>{t('sessions.seqCol')}</th>
                      <th>{t('sessions.typeCol')}</th>
                      <th>{t('sessions.decisionCol')}</th>
                      <th>{t('sessions.reasonsCol')}</th>
                      <th>{t('sessions.balanceAfterCol')}</th>
                      <th>{t('sessions.factsCol')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(activeSession.events || []).map((ev) => (
                      <tr key={ev.seq}>
                        <td className="mono">#{ev.seq}</td>
                        <td className="mono">{ev.type}</td>
                        <td>
                          {ev.body?.decision ? (
                            <DecisionBadge decision={ev.body.decision} />
                          ) : (
                            <span className="badge badge-decline">
                              {ev.status} {ev.body?.error}
                            </span>
                          )}
                        </td>
                        <td>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                            {(ev.body?.reason_codes || []).map((rc) => (
                              <span key={rc} className="badge badge-muted">
                                {rc}
                              </span>
                            ))}
                            {(ev.body?.matched_rules || []).map((mr) => (
                              <span key={mr} className="badge badge-ack">
                                {mr}
                              </span>
                            ))}
                            {(ev.body?.actions || []).map((act, idx) => (
                              <span key={idx} className="badge badge-decline">
                                {act.type}:{act.account_id}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="mono">
                          {typeof ev.body?.balance_after === 'number'
                            ? `${ev.body.balance_after.toLocaleString()} ৳`
                            : '—'}
                        </td>
                        <td style={{ maxWidth: 420 }}>
                          {ev.body?.explanation && (
                            <div style={{ fontSize: 12, marginBottom: 4 }}>{ev.body.explanation}</div>
                          )}
                          {ev.body?.facts && Object.keys(ev.body.facts).length > 0 && (
                            <pre className="code-block" style={{ padding: 6, fontSize: 11 }}>
                              {JSON.stringify(ev.body.facts)}
                            </pre>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        ) : (
          <div className="panel">
            <div className="panel-body" style={{ color: 'var(--text-secondary)' }}>
              {t('sessions.selectPrompt')}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
