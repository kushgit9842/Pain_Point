import React, { useState } from 'react';
import { Check } from 'lucide-react';
import { buyPlan } from './checkout';

const rupees = (n) => `₹${Number(n).toLocaleString('en-IN')}`;

const WHAT_YOU_GET = [
  'Midpoint search for 2 to 4 people',
  'Real travel times for everyone',
  'Photos, reviews and opening hours',
];

// The monthly and yearly cards. `onBought(user)` runs after a successful payment.
export default function Plans({ config, user, onBought, onNeedSignIn }) {
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  const choose = async (planId) => {
    setError('');
    if (!user && onNeedSignIn) {
      const signedIn = await onNeedSignIn();
      if (!signedIn) return;
    }
    setBusy(planId);
    try {
      const updated = await buyPlan(planId);
      if (updated) onBought?.(updated);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy('');
    }
  };

  if (!config?.billingEnabled) {
    return <p className="mm-modal-text">Paid plans are opening soon.</p>;
  }

  return (
    <div>
      <div className="mm-plans">
        {config.plans.map((plan) => {
          const best = plan.id === 'yearly';
          return (
            <div key={plan.id} className={`mm-plan ${best ? 'mm-plan-best' : ''}`}>
              {best && plan.savePercent > 0 && <span className="mm-plan-badge">Save {plan.savePercent}%</span>}
              <h3 className="mm-plan-name">{plan.name}</h3>
              <p className="mm-plan-price">
                {rupees(plan.priceRupees)}
                <span> / {best ? 'year' : 'month'}</span>
              </p>
              <p className="mm-plan-sub">{plan.searches} searches · about {rupees(plan.rupeesPerSearch)} each</p>
              <ul className="mm-plan-list">
                <li><Check size={14} /> Valid for {plan.days} days</li>
                {WHAT_YOU_GET.map((t) => <li key={t}><Check size={14} /> {t}</li>)}
              </ul>
              <button
                type="button"
                className={`mm-btn ${best ? 'mm-btn-primary' : 'mm-btn-outline'}`}
                disabled={Boolean(busy)}
                onClick={() => choose(plan.id)}
              >
                {busy === plan.id ? 'Please wait…' : `Get ${plan.name}`}
              </button>
            </div>
          );
        })}
      </div>
      {error && <p className="mm-modal-error" role="alert">{error}</p>}
      <p className="mm-modal-fine">
        One-time payment, no automatic renewal. Unused searches expire with the plan.
        Buying again adds time and searches. See the <a href="/refunds" target="_blank" rel="noreferrer">refund policy</a>.
      </p>
    </div>
  );
}
