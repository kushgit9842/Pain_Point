import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import Plans from './Plans';

export default function PaywallModal({ config, user, reason, onPurchased, onClose, onNeedSignIn }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const used = reason === 'out_of_credits';
  return (
    <div className="mm-modal-backdrop" onClick={onClose}>
      <div className="mm-modal mm-modal-wide" role="dialog" aria-modal="true" aria-label="Choose a plan" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="mm-modal-close" onClick={onClose} aria-label="Close"><X size={18} /></button>
        <h2 className="mm-modal-title">{used ? "You've used your free searches" : 'Choose a plan'}</h2>
        <p className="mm-modal-text">
          {used
            ? 'Pick a plan to keep finding fair meeting places.'
            : 'More searches, whenever you need them.'}
        </p>
        <Plans config={config} user={user} onBought={onPurchased} onNeedSignIn={onNeedSignIn} />
      </div>
    </div>
  );
}
