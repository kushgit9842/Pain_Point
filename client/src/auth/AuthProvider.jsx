import React, {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState,
} from 'react';
import { apiFetch, getToken, setToken, onTokenChange } from './session';
import { track } from '../utils/analytics';
import { clearTopPicks } from '../utils/topPicks';
import { clearSavedPlaces } from '../utils/savedPlaces';
import SlowNotice from '../components/SlowNotice';
import SignInModal from './SignInModal';
import PaywallModal from './PaywallModal';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

const DEFAULT_CONFIG = { authEnabled: false, billingEnabled: false, devLogin: false, googleClientId: null, freeSearches: 0, plans: [] };

export default function AuthProvider({ children }) {
  const [config, setConfig] = useState(null); // null until the server has answered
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

  // 1. Ask the server what is switched on. If it cannot be reached the site stays usable.
  useEffect(() => {
    let cancelled = false;
    configPromise.current = apiFetch('/api/config')
      .then((r) => (r.ok ? r.json() : DEFAULT_CONFIG))
      .catch(() => DEFAULT_CONFIG)
      .then(async (cfg) => {
        if (cancelled) return cfg;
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
  }, []);

  // Signed out (token expired or removed): forget the account
  useEffect(() => onTokenChange((t) => { if (!t) setUser(null); }), []);

  const refresh = useCallback(async () => {
    if (!getToken()) return null;
    try {
      const r = await apiFetch('/api/me');
      if (r.ok) {
        const { user: next } = await r.json();
        setUser(next);
        return next;
      }
    } catch {
      /* keep what we have */
    }
    return null;
  }, []);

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
      const current = await refresh();
      if (current) return current;
    }
    if (signInPending.current) return signInPending.current; // already asking
    signInPending.current = new Promise((resolve) => {
      signInResolver.current = resolve;
      setSignInOpen({ reason });
      track('sign_in_prompt', { reason });
    });
    return signInPending.current;
  }, [refresh]);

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
    config: config || DEFAULT_CONFIG,
    configLoaded: Boolean(config),
    ready,
    user,
    setUser,
    refresh,
    requireSignIn,
    signOut,
    openPaywall,
  }), [config, ready, user, refresh, requireSignIn, signOut, openPaywall]);

  return (
    <AuthContext.Provider value={value}>
      {children}
      <SlowNotice active={!ready} after={4000} />
      {signInOpen && (
        <SignInModal
          config={config}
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
