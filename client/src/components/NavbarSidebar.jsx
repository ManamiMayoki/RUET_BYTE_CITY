import React, { useState } from 'react';
import {
  ShieldAlert,
  Activity,
  BookOpen,
  PlayCircle,
  Terminal,
  RefreshCw,
  Server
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
  const [editingBase, setEditingBase] = useState(false);
  const [baseDraft, setBaseDraft] = useState(getDefaultApiBase());

  const navItems = [
    { id: 'sessions', label: t('nav.sessions'), icon: Activity },
    { id: 'rulesets', label: t('nav.rulesets'), icon: BookOpen },
    { id: 'scenarios', label: t('nav.scenarios'), icon: PlayCircle },
    { id: 'sandbox', label: t('nav.sandbox'), icon: Terminal }
  ];

  const saveBase = (e) => {
    e.preventDefault();
    setApiBaseOverride(baseDraft);
    setEditingBase(false);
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

        <div className="row-between" style={{ color: 'var(--text-secondary)' }}>
          <span>
            <Server size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} />
            <span className="mono">{getDefaultApiBase() || t('status.sameOrigin')}</span>
          </span>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setEditingBase((v) => !v)}
            title="Configure Backend Base URL"
          >
            {t('status.editUrl')}
          </button>
        </div>

        {editingBase && (
          <form onSubmit={saveBase} style={{ display: 'flex', gap: 6 }}>
            <input
              className="input"
              value={baseDraft}
              onChange={(e) => setBaseDraft(e.target.value)}
              placeholder="https://your-render-api.onrender.com"
            />
            <button type="submit" className="btn btn-sm btn-primary">
              {t('status.save')}
            </button>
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
