// Anonymous usage counts with Umami (https://umami.is): no cookies, no tracking across
// other websites. It stays switched off until a website id is set (see docs/ANALYTICS.md),
// so nothing is counted on your computer while developing.
//
// Privacy rules for this app:
//  - never send addresses, names or anything a person typed;
//  - events carry only broad facts such as the type of place or how many results.
const SCRIPT_URL = import.meta.env.VITE_UMAMI_SCRIPT_URL || 'https://cloud.umami.is/script.js';
const WEBSITE_ID = import.meta.env.VITE_UMAMI_WEBSITE_ID || '';
// Only count visits to the real website (so localhost and previews are ignored)
const DOMAINS = import.meta.env.VITE_UMAMI_DOMAINS || 'midwaymeet.vercel.app';

export const analyticsEnabled = Boolean(WEBSITE_ID);

export function initAnalytics() {
  if (!analyticsEnabled || typeof document === 'undefined') return;
  if (document.querySelector('script[data-website-id]')) return;

  const script = document.createElement('script');
  script.defer = true;
  script.src = SCRIPT_URL;
  script.setAttribute('data-website-id', WEBSITE_ID);
  script.setAttribute('data-domains', DOMAINS);
  // Respect the browser's Do Not Track setting
  script.setAttribute('data-do-not-track', 'true');
  // The page address of a results page contains the locations that were searched.
  // Leave everything after the "?" out of the page views.
  script.setAttribute('data-exclude-search', 'true');
  script.setAttribute('data-exclude-hash', 'true');
  document.head.appendChild(script);
}

// Record something that happened, for example track('directions').
// Does nothing when analytics is off or blocked, and never throws.
export function track(name, data) {
  try {
    window.umami?.track?.(name, data);
  } catch {
    /* analytics must never break the app */
  }
}
