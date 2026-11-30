import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { analyticsEnabled } from '../utils/analytics';

const STORAGE_KEY = 'midway-notice-ack';

const wasAcknowledged = () => {
  try {
    return localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
};

// A short notice about browser storage and cookies. Midway sets no advertising or
// tracking cookies, so this only informs; it is shown once and remembered.
const CookieNotice = () => {
  const [visible, setVisible] = useState(() => !wasAcknowledged());
  if (!visible) return null;

  const dismiss = () => {
    setVisible(false);
    try { localStorage.setItem(STORAGE_KEY, '1'); } catch { /* shown again next visit */ }
  };

  return (
    <div className="mm-notice" role="region" aria-label="Cookies and privacy">
      <p className="mm-notice-text">
        Midway has no ads or tracking cookies. We save your theme and layout choices in your browser,
        and Google Maps may use cookies to show the map.
        {analyticsEnabled ? ' We also count visits anonymously, without cookies.' : ''}{' '}
        <Link to="/privacy">Read our privacy policy</Link>.
      </p>
      <button type="button" className="mm-notice-btn" onClick={dismiss}>Got it</button>
    </div>
  );
};

export default CookieNotice;
