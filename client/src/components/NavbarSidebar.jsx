import React, { useState } from 'react';
import {
  ShieldAlert,
  Activity,
  BookOpen,
  PlayCircle,
  Terminal,
  RefreshCw
} from 'lucide-react';
import { getDefaultApiBase, setApiBaseOverride } from '../services/api';
import { useLanguage } from '../i18n/LanguageContext';

export function NavbarSidebar({
  activeTab,
  onSelectTab,
  health,
  counts,
  onRefresh
}) {
  const { t } = useLanguage();
  const [baseDraft, setBaseDraft] = useState(getDefaultApiBase());

  const navItems = [
    { id: 'scenarios', label: t('nav.scenarios'), icon: PlayCircle },
    { id: 'sessions', label: t('nav.sessions'), icon: Activity },
    { id: 'rulesets', label: t('nav.rulesets'), icon: BookOpen },
    { id: 'sandbox', label: t('nav.sandbox'), icon: Terminal }
  ];

  const saveBase = (e) => {
    e.preventDefault();
    setApiBaseOverride(baseDraft);
    onRefresh();
  };

  return (
    <aside className="sidebar">
      <div className="brand-box">
        <div className="brand-kicker">{t('brand.kicker')}</div>
        <div className="brand-title">
          <ShieldAlert size={18} style={{ verticalAlign: 'text-bottom', marginRight: 6 }} />
          {t('brand.title')}
        </div>
        <div className="brand-sub">{t('brand.sub')}</div>
      </div>

      <nav className="nav-list" aria-label="Main navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          const count = counts[item.id];
          return (
            <button
              key={item.id}
              type="button"
              className={`nav-btn ${activeTab === item.id ? 'active' : ''}`}
              onClick={() => onSelectTab(item.id)}
            >
              <Icon size={17} />
              <span>{item.label}</span>
              {typeof count === 'number' && <span className="nav-pill">{count}</span>}
            </button>
          );
        })}
      </nav>

      <div className="sidebar-footer">
        <div className={`health-chip ${health.online ? '' : 'offline'}`}>
          <span className="dot" />
          <span>{health.online ? t('status.online') : t('status.offline')}</span>
        </div>

        {!health.online && (
          <form onSubmit={saveBase} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <label style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
              {t('status.connectUrl')}
            </label>
            <div style={{ display: 'flex', gap: 6 }}>
              <input
                className="input"
                value={baseDraft}
                onChange={(e) => setBaseDraft(e.target.value)}
                placeholder="https://your-api.onrender.com"
              />
              <button type="submit" className="btn btn-sm btn-primary">
                {t('status.save')}
              </button>
            </div>
          </form>
        )}

        <button type="button" className="btn btn-sm" onClick={onRefresh}>
          <RefreshCw size={13} />
          {t('status.refresh')}
        </button>
      </div>
    </aside>
  );
}
