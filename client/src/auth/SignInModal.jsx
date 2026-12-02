import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { apiFetch } from './session';
import { loadScript } from './loadScript';

const REASONS = {
  search: 'Sign in to see your results',
  buy: 'Sign in to choose a plan',
  default: 'Sign in to continue',
};

export default function SignInModal({ config, reloadConfig, reason, onSignedIn, onClose }) {
  const buttonRef = useRef(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const exchange = async (path, body) => {
    setBusy(true);
    setError('');
    try {
      const r = await apiFetch(path, { method: 'POST', body: JSON.stringify(body) });
      const data = await r.json().catch(() => null);
      if (!r.ok) throw new Error(data?.error || 'Sign-in failed. Please try again.');
      onSignedIn(data);
    } catch (e) {
      setError(e.message || 'Sign-in failed. Please try again.');
      setBusy(false);
    }
  };

  // Google's own "Sign in with Google" button
  useEffect(() => {
    if (!config?.googleClientId) return undefined;
    let cancelled = false;
    loadScript('https://accounts.google.com/gsi/client')
      .then(() => {
        if (cancelled || !buttonRef.current || !window.google?.accounts?.id) return;
        window.google.accounts.id.initialize({
          client_id: config.googleClientId,
          callback: ({ credential }) => exchange('/api/auth/google', { credential }),
        });
        // Start from an empty box so the button can never show up twice
        buttonRef.current.innerHTML = '';
        window.google.accounts.id.renderButton(buttonRef.current, {
          theme: 'outline', size: 'large', shape: 'pill', text: 'continue_with', width: 280,
        });
      })
      .catch(() => setError("Google sign-in could not load. Check your connection and try again."));
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config?.googleClientId]);

  // No Google client id yet (the server is still waking up, or could not be reached): keep asking
  const waitingForServer = !config?.googleClientId && !config?.devLogin;
  useEffect(() => {
    if (!waitingForServer || !reloadConfig) return undefined;
    reloadConfig();
    const t = setInterval(reloadConfig, 3000);
    return () => clearInterval(t);
  }, [waitingForServer, reloadConfig]);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="mm-modal-backdrop" onClick={onClose}>
      <div className="mm-modal" role="dialog" aria-modal="true" aria-label="Sign in" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="mm-modal-close" onClick={onClose} aria-label="Close"><X size={18} /></button>
        <h2 className="mm-modal-title">{REASONS[reason] || REASONS.default}</h2>
        <p className="mm-modal-text">
          {config?.freeSearches
            ? `New accounts get ${config.freeSearches} free searches. After that you can pick a monthly or yearly plan.`
            : 'Sign in with your Google account to start searching.'}
        </p>

        <div className="mm-signin-buttons">
          {config?.googleClientId && <div ref={buttonRef} className={busy ? 'mm-busy' : ''} />}
          {waitingForServer && <p className="mm-modal-text" role="status">Connecting to sign-in…</p>}
          {config?.devLogin && (
            <button type="button" className="mm-btn mm-btn-ghost" disabled={busy}
              onClick={() => exchange('/api/auth/dev', { email: 'tester@example.com' })}>
              Test sign-in (local only)
            </button>
          )}
        </div>

        {error && <p className="mm-modal-error" role="alert">{error}</p>}
        <p className="mm-modal-fine">
          We only use your name, email and photo to run your account. See our{' '}
          <a href="/privacy" target="_blank" rel="noreferrer">Privacy Policy</a> and{' '}
          <a href="/terms" target="_blank" rel="noreferrer">Terms</a>.
        </p>
      </div>
    </div>
  );
}
