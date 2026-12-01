import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from './AuthProvider';

// Sign-in button, or the person's picture and remaining searches with a small menu.
// Renders nothing while accounts are switched off on the server.
export default function AccountMenu({ compact = false }) {
  const { config, user, requireSignIn, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  if (!config.authEnabled) return null;

  if (!user) {
    return (
      <button type="button" className="mm-btn mm-btn-small mm-btn-outline" onClick={() => requireSignIn('default')}>
        Sign in
      </button>
    );
  }

  const initial = (user.name || user.email || '?').trim()[0].toUpperCase();
  return (
    <div className="mm-account" ref={ref}>
      <button type="button" className="mm-account-btn" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-label={`Your account, ${user.searchesLeft} searches left`} title={`${user.searchesLeft} searches left`}>
        {user.picture
          ? <img src={user.picture} alt="" referrerPolicy="no-referrer" className="mm-avatar" />
          : <span className="mm-avatar mm-avatar-letter">{initial}</span>}
        <span className="mm-credit-chip">{user.searchesLeft}{compact ? "" : " left"}</span>
      </button>
      {open && (
        <div className="mm-account-menu" role="menu">
          <div className="mm-account-who">
            <strong>{user.name || 'Your account'}</strong>
            <span>{user.email}</span>
          </div>
          <Link to="/account" role="menuitem" onClick={() => setOpen(false)}>My account</Link>
          <Link to="/pricing" role="menuitem" onClick={() => setOpen(false)}>Plans &amp; pricing</Link>
          <button type="button" role="menuitem" onClick={() => { setOpen(false); signOut(); }}>Sign out</button>
        </div>
      )}
    </div>
  );
}
