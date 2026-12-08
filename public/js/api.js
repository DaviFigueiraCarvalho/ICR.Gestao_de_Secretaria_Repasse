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

/** Tempo real (SSE): chama onEvent(recurso) quando a API avisa que algo mudou ("repasses", "calculadora"...). Só com login. */
function subscribeEvents(onEvent) {
  const token = getToken();
  if (!token) return () => {};
  const ctrl = new AbortController();
  (async () => {
    let retry = 2000;
    while (!ctrl.signal.aborted) {
      try {
        const res = await fetch(`${API_BASE}/api/v1/events`, { headers: { Authorization: `Bearer ${token}` }, signal: ctrl.signal });
        if (res.status === 401 || res.status === 403) return;
        if (!res.ok || !res.body) throw new Error('events');
        retry = 2000;
        const reader = res.body.getReader(), decoder = new TextDecoder();
        let buf = '';
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          let i;
          while ((i = buf.indexOf('\n\n')) >= 0) {
            const block = buf.slice(0, i); buf = buf.slice(i + 2);
            for (const line of block.split('\n')) if (line.startsWith('data: ')) onEvent(line.slice(6).trim());
          }
        }
      } catch { if (ctrl.signal.aborted) return; }
      await new Promise((r) => setTimeout(r, retry));
      retry = Math.min(retry * 2, 15000);
    }
  })();
  return () => ctrl.abort();
}
