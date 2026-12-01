// The signed-in session, kept outside React so any file (the search, the venue cards)
// can call the server with the person's sign-in attached.
export const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8080';

const KEY = 'midway-session';
let token = null;
try {
  token = localStorage.getItem(KEY) || null;
} catch {
  token = null;
}

const listeners = new Set();

export const getToken = () => token;

export function setToken(next) {
  token = next || null;
  try {
    if (token) localStorage.setItem(KEY, token);
    else localStorage.removeItem(KEY);
  } catch {
    /* private mode: the session simply lasts until the tab closes */
  }
  listeners.forEach((fn) => fn(token));
}

export function onTokenChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

// fetch() to our server, adding the sign-in when there is one.
// If the server says the sign-in is no longer valid, the session is cleared.
export async function apiFetch(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (options.body && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
  const response = await fetch(`${API_BASE_URL}${path}`, { ...options, headers });
  if (response.status === 401 && token) {
    const data = await response.clone().json().catch(() => null);
    if (data?.code === 'AUTH_REQUIRED') setToken(null);
  }
  return response;
}
