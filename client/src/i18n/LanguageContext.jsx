import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { TRANSLATIONS, interpolate } from './translations';

const LANG_KEY = 'nw_ui_lang';

const LanguageContext = createContext({
  lang: 'en',
  setLang: () => {},
  toggleLang: () => {},
  t: (path, vars) => path
});

export function LanguageProvider({ children }) {
  const [lang, setLangState] = useState(() => {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem(LANG_KEY);
      if (saved === 'en' || saved === 'bn') return saved;
    }
    return 'en';
  });

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = lang === 'bn' ? 'bn' : 'en';
    }
  }, [lang]);

  const setLang = useCallback((next) => {
    const normalized = next === 'bn' ? 'bn' : 'en';
    setLangState(normalized);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(LANG_KEY, normalized);
    }
  }, []);

  const toggleLang = useCallback(() => {
    setLang(lang === 'en' ? 'bn' : 'en');
  }, [lang, setLang]);

  const t = useCallback(
    (path, vars) => {
      const parts = path.split('.');
      let cur = TRANSLATIONS[lang] || TRANSLATIONS.en;
      for (const p of parts) {
        cur = cur?.[p];
      }
      if (cur === undefined) {
        let fb = TRANSLATIONS.en;
        for (const p of parts) fb = fb?.[p];
        cur = fb ?? path;
      }
      return vars ? interpolate(String(cur), vars) : String(cur);
    },
    [lang]
  );

  return (
    <LanguageContext.Provider value={{ lang, setLang, toggleLang, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}
