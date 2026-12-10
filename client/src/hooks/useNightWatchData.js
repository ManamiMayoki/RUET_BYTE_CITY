import { useState, useEffect, useCallback } from 'react';
import { api } from '../services/api';

export function useNightWatchData() {
  const [health, setHealth] = useState({ status: 'checking', online: false });
  const [sessions, setSessions] = useState([]);
  const [rulesets, setRulesets] = useState([]);
  const [scenarios, setScenarios] = useState([]);
  const [keywords, setKeywords] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const refreshAll = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const [h, sRes, rRes, scRes, kwRes] = await Promise.all([
        api.getHealth(),
        api.listSessions(),
        api.listRulesets(),
        api.listScenarios(),
        api.getKeywords()
      ]);
      setHealth({ ...h, online: true });
      setSessions(sRes.sessions || []);
      setRulesets(rRes.rulesets || []);
      setScenarios(scRes.scenarios || []);
      setKeywords(kwRes);
      setError(null);
    } catch (err) {
      setHealth({ status: 'offline', online: false });
      setError(err.message || 'Failed to connect to Night Watch server');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshAll();
    const id = setInterval(() => {
      refreshAll({ silent: true });
    }, 10000);
    return () => clearInterval(id);
  }, [refreshAll]);

  return {
    health,
    sessions,
    rulesets,
    scenarios,
    keywords,
    loading,
    error,
    setError,
    refreshAll
  };
}
