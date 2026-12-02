import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import useTheme from '../hooks/useTheme';
import useDocumentTitle from '../hooks/useDocumentTitle';
import { useAuth } from '../auth/AuthProvider';
import Plans from '../auth/Plans';
import AccountMenu from '../auth/AccountMenu';
import { SITE } from '../constants/site';
import '../auth/auth.css';

const FAQ = [
  ['What counts as a search?', 'Each time you press Find, or change a filter that runs the search again, one search is used. Repeating the exact same search within 15 minutes is free, and a search that finds nothing is not charged (up to 8 such searches a day).'],
  ['Do plans renew by themselves?', 'No. You pay once for the time you choose. When it ends nothing is charged. You can buy again whenever you like.'],
  ['What if I buy again before my plan ends?', 'The new time and searches are added on top of what you have left.'],
  ['What happens to unused searches?', 'They expire when the plan ends, so choose the size that fits how often you meet up.'],
  ['How do I pay?', 'Cards, UPI, net banking and wallets, through Razorpay. We never see your card details.'],
];

export default function Pricing() {
  useTheme(); // applies light or dark
  useDocumentTitle('Plans & pricing');
  const { config, user, requireSignIn, setUser } = useAuth();

  return (
    <div className="mm-page">
      <header className="mm-page-top">
        <Link to="/dashboard" className="mm-back"><ArrowLeft size={16} /> {SITE.name}</Link>
        <AccountMenu />
      </header>
      <main className="mm-page-body">
        <h1>Plans &amp; pricing</h1>
        <p className="mm-lead">
          {config.freeSearches ? `Every new Google account gets ${config.freeSearches} free searches. ` : ''}
          After that, pick the plan that suits you.
        </p>
        {config.authEnabled
          ? <Plans config={config} user={user} onBought={setUser} onNeedSignIn={() => requireSignIn('buy')} />
          : <p>Midway is free to use right now.</p>}

        <h2>Questions</h2>
        <dl className="mm-faq">
          {FAQ.map(([q, a]) => (
            <div key={q}><dt>{q}</dt><dd>{a}</dd></div>
          ))}
        </dl>
        <p className="mm-modal-fine">
          <Link to="/terms">Terms</Link> · <Link to="/privacy">Privacy</Link> · <Link to="/refunds">Refunds</Link>
        </p>
      </main>
    </div>
  );
}
