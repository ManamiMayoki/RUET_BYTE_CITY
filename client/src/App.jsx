import React, { useState, useCallback, useEffect, useRef } from 'react';
import gsap from 'gsap';
import { X, Languages, HelpCircle } from 'lucide-react';
import { useNightWatchData } from './hooks/useNightWatchData';
import { LanguageProvider, useLanguage } from './i18n/LanguageContext';
import { NavbarSidebar } from './components/NavbarSidebar';
import { SessionsWorkspace } from './pages/SessionsWorkspace';
import { RulesetsStudio } from './pages/RulesetsStudio';
import { ScenariosRunner } from './pages/ScenariosRunner';
import { ApiSandbox } from './pages/ApiSandbox';
import { TRANSLATIONS } from './i18n/translations';

function AppShell() {
  const { lang, setLang, t } = useLanguage();
  const [activeTab, setActiveTab] = useState('scenarios');
  const [showGuide, setShowGuide] = useState(false);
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
        { opacity: 1, y: 0, duration: 0.28, stagger: 0.04, ease: 'power2.out', clearProps: 'transform' }
      );
    }, el);
    return () => ctx.revert();
  }, [activeTab]);

  useEffect(() => {
    if (!toast || !toastRef.current) return;
    gsap.fromTo(
      toastRef.current,
      { opacity: 0, y: -8 },
      { opacity: 1, y: 0, duration: 0.22, ease: 'power2.out' }
    );
  }, [toast]);

  const guideSteps = (TRANSLATIONS[lang] || TRANSLATIONS.en).guide.steps;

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
            <button
              type="button"
              className={`btn btn-sm ${showGuide ? 'btn-primary' : ''}`}
              onClick={() => setShowGuide((v) => !v)}
            >
              <HelpCircle size={14} />
              {t('status.howToUse')}
            </button>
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
          {showGuide && (
            <div className="panel gsap-enter">
              <div className="panel-header">
                <h3 className="panel-title">{t('guide.title')}</h3>
                <button type="button" className="btn btn-sm" onClick={() => setShowGuide(false)}>
                  {t('guide.close')}
                </button>
              </div>
              <div className="panel-body guide-grid">
                {guideSteps.map((st, idx) => (
                  <div key={idx} className="guide-step">
                    <div className="guide-step-num">{st.num}</div>
                    <strong style={{ fontSize: 13 }}>{st.title}</strong>
                    <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--text-secondary)' }}>
                      {st.desc}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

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
