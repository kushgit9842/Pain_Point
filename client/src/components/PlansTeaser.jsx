import React from 'react';
import { Check } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import './topPicks.css';

const rupees = (n) => `₹${Number(n).toLocaleString('en-IN')}`;

// A short look at the prices on the landing page. Hidden while accounts are switched off.
export default function PlansTeaser({ onStart }) {
  const { config, ready, user } = useAuth();
  if (!ready || !config.authEnabled || !config.plans?.length) return null;

  const soon = !config.billingEnabled;
  return (
    <section className="tp pt" id="pricing">
      <div className="tp-head"><h2>Simple pricing</h2></div>
      <p className="tp-sub">Start free. Pay only if you need more searches. No subscription, no auto-renewal.</p>
      <div className="pt-grid">
        <div className="pt-card">
          <h3>Free</h3>
          <p className="pt-price">₹0</p>
          <p className="pt-note">{config.freeSearches} searches when you sign in with Google</p>
          <ul>
            <li><Check size={14} /> Real travel time for everyone</li>
            <li><Check size={14} /> Photos, reviews, opening hours</li>
          </ul>
          <button type="button" className="mm-btn mm-btn-outline" onClick={onStart}>
            {user ? 'Search now' : 'Start free'}
          </button>
        </div>
        {config.plans.map((plan) => {
          const best = plan.id === 'yearly';
          return (
            <div key={plan.id} className={`pt-card ${best ? 'pt-best' : ''}`}>
              {best && plan.savePercent > 0 && <span className="pt-badge">Save {plan.savePercent}%</span>}
              <h3>{plan.name}</h3>
              <p className="pt-price">{rupees(plan.priceRupees)}<span> / {best ? 'year' : 'month'}</span></p>
              <p className="pt-note">{plan.searches} searches · about {rupees(plan.rupeesPerSearch)} each</p>
              <ul>
                <li><Check size={14} /> Valid for {plan.days} days</li>
                <li><Check size={14} /> Everything in Free</li>
              </ul>
              {soon
                ? <span className="pt-soon">Opening soon</span>
                : <Link to="/pricing" className={`mm-btn ${best ? 'mm-btn-primary' : 'mm-btn-outline'}`}>Choose {plan.name}</Link>}
            </div>
          );
        })}
      </div>
    </section>
  );
}
