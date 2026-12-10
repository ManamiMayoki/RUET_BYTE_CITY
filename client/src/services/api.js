const STORAGE_KEY = 'nw_api_base_url';

function normalizeBaseUrl(raw) {
  return String(raw || '')
    .trim()
    .replace(/\/+$/, '')
    .replace(/\/api$/i, '');
}

export function getDefaultApiBase() {
  const saved = typeof window !== 'undefined' ? window.localStorage.getItem(STORAGE_KEY) : null;
  if (saved) return normalizeBaseUrl(saved);
  if (import.meta.env.VITE_API_URL) {
    return normalizeBaseUrl(import.meta.env.VITE_API_URL);
  }
  if (import.meta.env.DEV) {
    return '';
  }
  if (typeof window !== 'undefined') {
    const isLocalHost =
      window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
    if (isLocalHost && (window.location.port === '3000' || window.location.port === '80' || window.location.port === '')) {
      return `${window.location.protocol}//${window.location.hostname}:5000`;
    }
  }
  return '';
}

export function setApiBaseOverride(url) {
  if (typeof window === 'undefined') return;
  const cleaned = normalizeBaseUrl(url);
  if (!cleaned) {
    window.localStorage.removeItem(STORAGE_KEY);
  } else {
    window.localStorage.setItem(STORAGE_KEY, cleaned);
  }
}

async function request(path, options = {}) {
  const base = getDefaultApiBase();
  const url = `${base}${path}`;
  const res = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    },
    ...options
  });

  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }

  if (!res.ok) {
    const err = new Error(
      (data && (data.message || data.error)) || `HTTP ${res.status} ${res.statusText}`
    );
    err.status = res.status;
    err.data = data;
    throw err;
  }

  return data;
}

export const api = {
  getHealth: () => request('/api/health'),
  getRootHealth: () => request('/health'),

  // Raw /decide endpoint (returns status + body even on 4xx)
  postDecideRaw: async (rawBodyString) => {
    const base = getDefaultApiBase();
    const res = await fetch(`${base}/decide`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: rawBodyString
    });
    const text = await res.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = { raw: text };
    }
    return { status: res.status, body: data };
  },

  // Sessions CRUD
  listSessions: () => request('/api/sessions'),
  getSession: (id) => request(`/api/sessions/${encodeURIComponent(id)}`),
  createSession: (payload) =>
    request('/api/sessions', { method: 'POST', body: JSON.stringify(payload) }),
  updateSession: (id, payload) =>
    request(`/api/sessions/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteSession: (id) =>
    request(`/api/sessions/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  dispatchSessionEvent: (id, eventPayload) =>
    request(`/api/sessions/${encodeURIComponent(id)}/events`, {
      method: 'POST',
      body: JSON.stringify(eventPayload)
    }),

  // Rulesets CRUD & Compiler
  listRulesets: () => request('/api/rulesets'),
  getRuleset: (id) => request(`/api/rulesets/${encodeURIComponent(id)}`),
  createRuleset: (payload) =>
    request('/api/rulesets', { method: 'POST', body: JSON.stringify(payload) }),
  updateRuleset: (id, payload) =>
    request(`/api/rulesets/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteRuleset: (id) =>
    request(`/api/rulesets/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  compilePreview: (payload) =>
    request('/api/rulesets/compile', { method: 'POST', body: JSON.stringify(payload) }),
  getKeywords: () => request('/api/keywords'),

  // Scenarios CRUD & Night 0 Runner
  listScenarios: () => request('/api/scenarios'),
  getScenario: (id) => request(`/api/scenarios/${encodeURIComponent(id)}`),
  createScenario: (payload) =>
    request('/api/scenarios', { method: 'POST', body: JSON.stringify(payload) }),
  updateScenario: (id, payload) =>
    request(`/api/scenarios/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteScenario: (id) =>
    request(`/api/scenarios/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  runScenario: (id, options = {}) =>
    request(`/api/scenarios/${encodeURIComponent(id)}/run`, {
      method: 'POST',
      body: JSON.stringify(options)
    }),
  getNight0: () => request('/api/night0'),
  runNight0: (options = {}) =>
    request('/api/night0/run', { method: 'POST', body: JSON.stringify(options) })
};
