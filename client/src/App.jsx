import React, { useState, useCallback, useEffect, useRef } from 'react';
import gsap from 'gsap';
import { X, Languages } from 'lucide-react';
import { useNightWatchData } from './hooks/useNightWatchData';
import { LanguageProvider, useLanguage } from './i18n/LanguageContext';
import { NavbarSidebar } from './components/NavbarSidebar';
import { NightWatchScene } from './components/NightWatchScene';
import { SessionsWorkspace } from './pages/SessionsWorkspace';
import { RulesetsStudio } from './pages/RulesetsStudio';
import { ScenariosRunner } from './pages/ScenariosRunner';
import { ApiSandbox } from './pages/ApiSandbox';

function AppShell() {
  const { lang, setLang, t } = useLanguage();
  const [activeTab, setActiveTab] = useState('scenarios');
  const [toast, setToast] = useState(null);
  const contentRef = useRef(null);
  const toastRef = useRef(null);

  const {
    health,
    sessions,
    rulesets,
    scenarios,
    keywords,
    loading,
    error,
    setError,
    refreshAll
  } = useNightWatchData();

  const notify = useCallback((type, message) => {
    setToast({ type, message, id: Date.now() });
  }, []);

  // GSAP subtle entrance animation on tab transition
  useEffect(() => {
    const el = contentRef.current;
    if (!el) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        '.gsap-enter',
        { opacity: 0, y: 10 },
        { opacity: 1, y: 0, duration: 0.3, stagger: 0.04, ease: 'power2.out', clearProps: 'transform' }
      );
    }, el);
    return () => ctx.revert();
  }, [activeTab]);

  useEffect(() => {
    if (!toast || !toastRef.current) return;
    gsap.fromTo(
      toastRef.current,
      { opacity: 0, y: -8 },
      { opacity: 1, y: 0, duration: 0.25, ease: 'power2.out' }
    );
  }, [toast]);

  const openHoldsCount = sessions.reduce(
    (sum, s) => sum + (s.openHolds || []).filter((h) => !h.resolved).length,
    0
  );
  const frozenCount = sessions.reduce((sum, s) => sum + (s.frozenAccounts || []).length, 0);

  return (
    <div className="app-shell">
      <NavbarSidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        health={health}
        counts={{
          sessions: sessions.length,
          rulesets: rulesets.length,
          scenarios: scenarios.length
        }}
        onRefresh={() => refreshAll()}
      />

      <main className="main-area">
        <header className="topbar">
          <div className="topbar-title">
            <h1>{t(`tabs.${activeTab}.title`)}</h1>
            <p>{t(`tabs.${activeTab}.sub`)}</p>
          </div>
          <div className="topbar-actions">
            {loading && <span className="badge badge-ack">{t('status.syncing')}</span>}
            <div className="lang-toggle" role="group" aria-label="Language toggle">
              <Languages size={14} style={{ marginLeft: 7, marginRight: 3, color: 'var(--text-secondary)' }} />
              <button
                type="button"
                className={`lang-btn ${lang === 'en' ? 'active' : ''}`}
                onClick={() => setLang('en')}
              >
                EN
              </button>
              <button
                type="button"
                className={`lang-btn ${lang === 'bn' ? 'active' : ''}`}
                onClick={() => setLang('bn')}
              >
                বাংলা
              </button>
            </div>
          </div>
        </header>

        <div className="content-wrap" ref={contentRef}>
          <div className="nw-scene-banner gsap-enter">
            <NightWatchScene
              online={health.online}
              activeNights={sessions.length}
              openHolds={openHoldsCount}
              frozenCount={frozenCount}
            />
            <div className="nw-scene-overlay">
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--accent-amber)' }}>
                  {t('status.sceneLabel')}
                </div>
                <div style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 600 }}>
                  {t('status.sceneSub')}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <span className="badge badge-ack">{t('kpi.activeNights')}: {sessions.length}</span>
                <span className="badge badge-hold">{t('kpi.openHolds')}: {openHoldsCount}</span>
                <span className="badge badge-decline">{t('kpi.frozenAccounts')}: {frozenCount}</span>
              </div>
            </div>
          </div>

          {error && (
            <div className="alert alert-error">
              <span>{error}</span>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setError(null)}
                aria-label="Dismiss error"
              >
                <X size={13} />
              </button>
            </div>
          )}

          {toast && (
            <div
              ref={toastRef}
              className={`alert ${toast.type === 'error' ? 'alert-error' : 'alert-success'}`}
            >
              <span>{toast.message}</span>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setToast(null)}
                aria-label="Dismiss notification"
              >
                <X size={13} />
              </button>
            </div>
          )}

          <div className="gsap-enter">
            {activeTab === 'sessions' && (
              <SessionsWorkspace
                sessions={sessions}
                rulesets={rulesets}
                onRefresh={refreshAll}
                notify={notify}
              />
            )}

            {activeTab === 'rulesets' && (
              <RulesetsStudio
                rulesets={rulesets}
                sessions={sessions}
                keywords={keywords}
                onRefresh={refreshAll}
                notify={notify}
              />
            )}

            {activeTab === 'scenarios' && (
              <ScenariosRunner
                scenarios={scenarios}
                onRefresh={refreshAll}
                notify={notify}
              />
            )}

            {activeTab === 'sandbox' && (
              <ApiSandbox onRefresh={refreshAll} notify={notify} />
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <AppShell />
    </LanguageProvider>
  );
}
