import React, {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState,
} from 'react';
import { apiFetch, getToken, setToken, onTokenChange } from './session';
import { track } from '../utils/analytics';
import { clearTopPicks } from '../utils/topPicks';
import { clearSavedPlaces } from '../utils/savedPlaces';
import SignInModal from './SignInModal';
import PaywallModal from './PaywallModal';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);


// What the site looked like last time. The server can take a while to wake up, so the Sign in
// button and the prices are drawn from this at once, and replaced when the server answers.
const CONFIG_KEY = 'midway-config';
const FIRST_VISIT_CONFIG = {
  authEnabled: true, billingEnabled: false, devLogin: false, googleClientId: null, freeSearches: 5,
  plans: [
    { id: 'monthly', name: 'Monthly', priceRupees: 99, searches: 40, days: 30, savePercent: 0 },
    { id: 'yearly', name: 'Yearly', priceRupees: 749, searches: 600, days: 365, savePercent: 37 },
  ],
};
const readSavedConfig = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(CONFIG_KEY) || 'null');
    if (saved && typeof saved === 'object' && 'authEnabled' in saved) return saved;
  } catch { /* nothing saved */ }
  return null;
};
const saveConfig = (cfg) => {
  try { localStorage.setItem(CONFIG_KEY, JSON.stringify(cfg)); } catch { /* private mode */ }
};

export default function AuthProvider({ children }) {
  const [config, setConfig] = useState(null); // null until the server has answered
  const [shownConfig] = useState(() => readSavedConfig() || FIRST_VISIT_CONFIG); // used until then
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const [signInOpen, setSignInOpen] = useState(null); // { reason } while the modal is open
  const [paywall, setPaywall] = useState(null); // { reason } while the plans modal is open
  const signInResolver = useRef(null);
  const paywallResolver = useRef(null);
  // The promise of a window that is open right now, so a second request for it joins the first
  const signInPending = useRef(null);
  const paywallPending = useRef(null);
  const configPromise = useRef(null);
  const userRef = useRef(null);
  useEffect(() => { userRef.current = user; }, [user]);

  // 1. Ask the server what is switched on. If it cannot be reached the site stays usable.
  useEffect(() => {
    let cancelled = false;
    configPromise.current = apiFetch('/api/config')
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)
      .then(async (fetched) => {
        // If the server cannot be reached, keep showing what we had instead of hiding Sign in and prices
        const cfg = fetched || shownConfig;
        if (cancelled) return cfg;
        if (fetched) saveConfig(fetched);
        setConfig(cfg);
        // 2. If someone was signed in before, restore them
        if (cfg.authEnabled && getToken()) {
          try {
            const r = await apiFetch('/api/me');
            if (r.ok && !cancelled) setUser((await r.json()).user);
          } catch {
            /* offline: they stay signed in, we just do not know their credits yet */
          }
        }
        if (!cancelled) setReady(true);
        return cfg;
      });
    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Asks the server for the settings again (used by the sign-in window when the server was asleep
  // the first time and the Google button therefore had no client id)
  const reloadConfig = useCallback(async () => {
    try {
      const r = await apiFetch('/api/config');
      if (!r.ok) return;
      const fresh = await r.json();
      saveConfig(fresh);
      setConfig(fresh);
    } catch { /* still unreachable: the window tries again */ }
  }, []);

  // Signed out (token expired or removed): forget the account
  useEffect(() => onTokenChange((t) => { if (!t) setUser(null); }), []);

  // Asks the server who is signed in. The answer says WHY there is no account:
  //  'signed_out'  = no sign-in, or the server said it is no longer valid
  //  'unavailable' = the server could not be reached or was busy (for example still waking up)
  const fetchMe = useCallback(async () => {
    if (!getToken()) return { status: 'signed_out' };
    try {
      const r = await apiFetch('/api/me');
      if (r.ok) {
        const { user: next } = await r.json();
        setUser(next);
        return { status: 'ok', user: next };
      }
      if (r.status === 401) return { status: 'signed_out' };
    } catch {
      /* fall through */
    }
    return { status: 'unavailable' };
  }, []);

  const refresh = useCallback(async () => (await fetchMe()).user || null, [fetchMe]);

  const finishSignIn = useCallback((data) => {
    setToken(data.token);
    setUser(data.user);
    track('sign_in');
    setSignInOpen(null);
    signInResolver.current?.(data.user);
    signInResolver.current = null;
    signInPending.current = null;
  }, []);

  const closeSignIn = useCallback(() => {
    setSignInOpen(null);
    signInResolver.current?.(null);
    signInResolver.current = null;
    signInPending.current = null;
  }, []);

  // Make sure someone is signed in. Resolves with the account, or null if they closed the window.
  // When accounts are switched off on the server, it resolves at once (the site stays open).
  const requireSignIn = useCallback(async (reason = 'search') => {
    const cfg = await configPromise.current;
    if (!cfg?.authEnabled) return { open: true };
    if (getToken()) {
      const me = await fetchMe();
      if (me.status === 'ok') return me.user;
      // The server is only slow or busy: they are still signed in, so do not ask them to sign in again.
      // (If the sign-in really is invalid, the server will say so when the search is sent.)
      if (me.status === 'unavailable') return userRef.current || { unverified: true };
    }
    if (signInPending.current) return signInPending.current; // already asking
    signInPending.current = new Promise((resolve) => {
      signInResolver.current = resolve;
      setSignInOpen({ reason });
      track('sign_in_prompt', { reason });
    });
    return signInPending.current;
  }, [fetchMe]);

  const signOut = useCallback(() => {
    setToken(null);
    clearTopPicks(); // saved picks belong to the person who searched
    clearSavedPlaces();
    track('sign_out');
  }, []);

  // Show the plans. Resolves true if the person bought one, false if they closed it.
  const openPaywall = useCallback((reason = 'out_of_credits') => {
    if (paywallPending.current) return paywallPending.current;
    track('paywall_shown', { reason });
    paywallPending.current = new Promise((resolve) => {
      paywallResolver.current = resolve;
      setPaywall({ reason });
    });
    return paywallPending.current;
  }, []);

  const closePaywall = useCallback((bought = false) => {
    setPaywall(null);
    paywallResolver.current?.(bought);
    paywallResolver.current = null;
    paywallPending.current = null;
  }, []);

  const value = useMemo(() => ({
    config: config || shownConfig,
    configLoaded: Boolean(config),
    ready,
    user,
    setUser,
    refresh,
    requireSignIn,
    signOut,
    openPaywall,
  }), [config, shownConfig, ready, user, refresh, requireSignIn, signOut, openPaywall]);

  return (
    <AuthContext.Provider value={value}>
      {children}
      {signInOpen && (
        <SignInModal
          config={config}
          reloadConfig={reloadConfig}
          reason={signInOpen.reason}
          onSignedIn={finishSignIn}
          onClose={closeSignIn}
        />
      )}
      {paywall && (
        <PaywallModal
          config={config}
          user={user}
          reason={paywall.reason}
          onPurchased={(next) => { setUser(next); closePaywall(true); }}
          onClose={() => closePaywall(false)}
          onNeedSignIn={() => requireSignIn('buy')}
        />
      )}
    </AuthContext.Provider>
  );
}
