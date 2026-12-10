import React, { useState } from 'react';
import { Send } from 'lucide-react';
import { api } from '../services/api';
import { useLanguage } from '../i18n/LanguageContext';

const PRESETS = {
  SESSION_START: {
    session_id: 'S-SANDBOX-1',
    seq: 1,
    type: 'SESSION_START',
    ts: '2026-12-10T22:30:00+06:00',
    received_at: '2026-12-10T22:30:00+06:00',
    config: {
      night_start: '2026-12-10T22:30:00+06:00',
      night_end: '2026-12-11T04:00:00+06:00',
      hold_capacity_per_hour: 5,
      gap_timeout_ms: 1500,
      accounts: [{ account_id: 'A-113', customer_id: 'C-113', balance: 80000 }],
      rules: {
        version: 'R-SB-1',
        default: { decision: 'APPROVE', reason: 'NONE' },
        rules: [
          {
            id: 'R-ATO-02',
            priority: 10,
            enabled: true,
            text: "If the customer's SIM was swapped 60 minutes ago or less, and it's a transfer to a payee they have never paid before, then decline it as an account takeover, freeze the account, and don't check any further rules."
          }
        ]
      }
    }
  },
  SIM_SWAP: {
    session_id: 'S-SANDBOX-1',
    seq: 2,
    type: 'SIM_SWAP',
    ts: '2026-12-10T23:05:00+06:00',
    received_at: '2026-12-10T23:05:01+06:00',
    customer: {
      id: 'C-113',
      segment: 'SALARIED',
      age_band: '26-35',
      account_age_days: 1460,
      last_active_days: 1,
      avg_monthly_out: 30000,
      home_geo: 'Rajshahi'
    }
  },
  TRANSFER: {
    session_id: 'S-SANDBOX-1',
    seq: 3,
    type: 'TRANSFER',
    ts: '2026-12-10T23:20:00+06:00',
    received_at: '2026-12-10T23:20:03+06:00',
    customer: {
      id: 'C-113',
      segment: 'SALARIED',
      age_band: '26-35',
      account_age_days: 1460,
      last_active_days: 1,
      avg_monthly_out: 30000,
      home_geo: 'Rajshahi'
    },
    account_id: 'A-113',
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
  },
  MALFORMED_JSON: '{ "session_id": "S-SANDBOX-1", invalid json '
};

export function ApiSandbox({ onRefresh, notify }) {
  const { t } = useLanguage();
  const [rawBody, setRawBody] = useState(JSON.stringify(PRESETS.SESSION_START, null, 2));
  const [sending, setSending] = useState(false);
  const [response, setResponse] = useState(null);

  const loadPreset = (key) => {
    const val = PRESETS[key];
    setRawBody(typeof val === 'string' ? val : JSON.stringify(val, null, 2));
  };

  const handleSend = async (e) => {
    e.preventDefault();
    setSending(true);
    try {
      const res = await api.postDecideRaw(rawBody);
      setResponse(res);
      await onRefresh({ silent: true });
      notify('success', `POST /decide returned HTTP ${res.status}`);
    } catch (err) {
      notify('error', err.message || 'Request failed');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="two-col">
      <form className="panel" onSubmit={handleSend}>
        <div className="panel-header">
          <h3 className="panel-title">{t('sandbox.requestTitle')}</h3>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {Object.keys(PRESETS).map((k) => (
              <button
                key={k}
                type="button"
                className="btn btn-sm"
                onClick={() => loadPreset(k)}
              >
                {k}
              </button>
            ))}
          </div>
        </div>
        <div className="panel-body list-stack">
          <textarea
            rows={18}
            className="textarea"
            value={rawBody}
            onChange={(e) => setRawBody(e.target.value)}
          />
          <div className="row-between">
            <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              {t('sandbox.hint')}
            </span>
            <button type="submit" className="btn btn-primary" disabled={sending}>
              <Send size={14} /> {sending ? t('sandbox.sendingBtn') : t('sandbox.executeBtn')}
            </button>
          </div>
        </div>
      </form>

      <div className="panel">
        <div className="panel-header">
          <h3 className="panel-title">{t('sandbox.responseTitle')}</h3>
          {response && (
            <span className={`badge ${response.status === 200 ? 'badge-approve' : 'badge-decline'}`}>
              HTTP {response.status}
            </span>
          )}
        </div>
        <div className="panel-body">
          {response ? (
            <pre className="code-block">{JSON.stringify(response.body, null, 2)}</pre>
          ) : (
            <div style={{ color: 'var(--text-secondary)', fontSize: 13 }}>
              {t('sandbox.emptyPrompt')}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
