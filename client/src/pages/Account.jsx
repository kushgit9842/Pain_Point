import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import useTheme from '../hooks/useTheme';
import useDocumentTitle from '../hooks/useDocumentTitle';
import { useAuth } from '../auth/AuthProvider';
import { apiFetch } from '../auth/session';
import AccountMenu from '../auth/AccountMenu';
import { SITE } from '../constants/site';
import '../auth/auth.css';

const date = (iso) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

export default function Account() {
  useTheme();
  useDocumentTitle('My account');
  const { config, user, ready, requireSignIn, openPaywall, refresh } = useAuth();
  const [payments, setPayments] = useState([]);

  useEffect(() => { if (user) refresh(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!user) return;
    apiFetch('/api/billing/history').then((r) => (r.ok ? r.json() : null)).then((d) => d && setPayments(d.payments)).catch(() => {});
  }, [user?.id, user?.plan]); // eslint-disable-line react-hooks/exhaustive-deps

  let body;
  if (!ready) body = <p>Loading…</p>;
  else if (!config.authEnabled) body = <p>Accounts are not switched on yet. Midway is free to use.</p>;
  else if (!user) {
    body = (
      <>
        <p>Sign in to see your searches and plan.</p>
        <button type="button" className="mm-btn mm-btn-primary" onClick={() => requireSignIn('default')}>Sign in with Google</button>
      </>
    );
  } else {
    body = (
      <>
        <div className="mm-card">
          <div className="mm-account-head">
            {user.picture && <img src={user.picture} alt="" referrerPolicy="no-referrer" className="mm-avatar mm-avatar-lg" />}
            <div><strong>{user.name || 'Your account'}</strong><br /><span className="mm-muted">{user.email}</span></div>
          </div>
        </div>

        <div className="mm-card">
          <h2>Searches left: {user.searchesLeft}</h2>
          <ul className="mm-stats">
            <li><span>Free searches</span><b>{user.freeSearchesLeft} of {config.freeSearches}</b></li>
            {user.bonusSearches > 0 && <li><span>Bonus searches</span><b>{user.bonusSearches}</b></li>}
            <li><span>Plan</span><b>{user.plan ? `${user.plan[0].toUpperCase()}${user.plan.slice(1)}, ${user.planSearchesLeft} left` : 'None'}</b></li>
            {user.planExpiresAt && <li><span>Plan ends</span><b>{date(user.planExpiresAt)}</b></li>}
            <li><span>Searches used so far</span><b>{user.searchesUsed}</b></li>
          </ul>
          {config.billingEnabled && (
            <button type="button" className="mm-btn mm-btn-primary" onClick={() => openPaywall('manual')}>
              {user.plan ? 'Add more searches' : 'Choose a plan'}
            </button>
          )}
        </div>

        {payments.length > 0 && (
          <div className="mm-card">
            <h2>Payments</h2>
            <ul className="mm-stats">
              {payments.map((p) => (
                <li key={p.id}>
                  <span>{date(p.date)} · {p.plan} · {p.status}</span>
                  <b>₹{p.amountRupees.toLocaleString('en-IN')}</b>
                </li>
              ))}
            </ul>
            <p className="mm-modal-fine">Need help with a payment? See the <Link to="/refunds">refund policy</Link>.</p>
          </div>
        )}
      </>
    );
  }

  return (
    <div className="mm-page">
      <header className="mm-page-top">
        <Link to="/dashboard" className="mm-back"><ArrowLeft size={16} /> {SITE.name}</Link>
        <AccountMenu />
      </header>
      <main className="mm-page-body">
        <h1>My account</h1>
        {body}
      </main>
    </div>
  );
}
