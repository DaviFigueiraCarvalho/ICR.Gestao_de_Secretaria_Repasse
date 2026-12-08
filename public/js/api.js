const API_BASE = (window.ICR_CONFIG && window.ICR_CONFIG.apiBase) || '/api/icr';
const KEY = 'icr_repasse_token';
const SESSION_KEY = 'icr_repasse_session';

const getToken = () => sessionStorage.getItem(KEY);
const SCOPES = { CHURCH: 0, FEDERATION: 1, NATIONAL: 2 };
/** Dados do login: scope (0 igreja, 1 área, 2 nacional), churchId e federationId. */
function getSession() {
  try { return JSON.parse(sessionStorage.getItem(SESSION_KEY)) ?? {}; } catch { return {}; }
}
const getUser = () => getSession().username ?? '';
function logout() {
  sessionStorage.removeItem(KEY);
  sessionStorage.removeItem(SESSION_KEY);
  location.reload();
}

async function login(username, password) {
  const res = await fetch(`${API_BASE}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password, rememberMe: false }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.detail || data?.message || 'Credenciais inválidas');
  const header = res.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  const token = header || data?.token || data?.accessToken || data?.access_token || data?.jwt || data?.data?.token;
  if (typeof token !== 'string' || !token) throw new Error('Token inválido recebido da API.');
  sessionStorage.setItem(KEY, token.replace(/^Bearer\s+/i, ''));
  const raw = data?.scope;
  sessionStorage.setItem(SESSION_KEY, JSON.stringify({
    username: data?.username ?? username,
    scope: typeof raw === 'string' ? (SCOPES[raw.toUpperCase()] ?? 0) : Number(raw ?? 0),
    churchId: data?.churchId ?? null,
    federationId: data?.federationId ?? null,
  }));
}

async function fetchApi(path, options = {}) {
  const token = getToken();
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  });
  if (res.status === 401 && token) { logout(); throw new Error('Sessão expirada. Faça login novamente.'); }
  if (!res.ok) {
    const e = await res.json().catch(() => ({}));
    if (res.status === 403) throw new Error(e.detail || e.message || 'Você não tem permissão para cobrar o repasse desta igreja.');
    throw new Error(e.message || e.detail || `Erro ${res.status}`);
  }
  const text = await res.text();
  return text ? JSON.parse(text) : {};
}
