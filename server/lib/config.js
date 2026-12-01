// All settings that decide how accounts, credits and payments behave.
// Everything comes from environment variables; see docs/AUTH_AND_PAYMENTS.md.
//
// Safe rollout: until Google sign-in AND a database are configured, "accounts" stay
// switched off and the site works exactly as it did before (no login, no limits).
const env = process.env;
const num = (value, fallback) => {
  const n = Number(value);
  return value !== undefined && value !== '' && Number.isFinite(n) ? n : fallback;
};

const isProd = env.NODE_ENV === 'production';
// Local testing only: a fake sign-in button and an in-memory database.
// It can never be switched on in production.
const devMode = !isProd && env.ALLOW_DEV_LOGIN === '1';

export const config = {
  isProd,
  devMode,
  googleClientId: env.GOOGLE_CLIENT_ID || '',
  databaseUrl: env.DATABASE_URL || '',
  sessionSecret: env.SESSION_SECRET || '',
  sessionDays: num(env.SESSION_DAYS, 30),

  // Searches every new account gets for free (once, per Google account)
  freeSearches: Math.max(0, Math.floor(num(env.FREE_SEARCHES, 5))),
  // Safety cap on searches per signed-in person per day, even on a paid plan
  fairUsePerDay: Math.max(1, Math.floor(num(env.FAIR_USE_SEARCHES_PER_DAY, 40))),

  adminEmails: new Set(
    (env.ADMIN_EMAILS || '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean)
  ),

  razorpay: {
    keyId: env.RAZORPAY_KEY_ID || '',
    keySecret: env.RAZORPAY_KEY_SECRET || '',
    webhookSecret: env.RAZORPAY_WEBHOOK_SECRET || '',
    // Local testing only: pretend payments succeed (never allowed in production)
    mock: !isProd && env.RAZORPAY_MOCK === '1',
  },
};

// Accounts need a way to sign in and somewhere to keep the data
config.authEnabled = Boolean(
  (config.googleClientId && config.databaseUrl) || devMode
);
// Payments need accounts plus Razorpay keys (or the local mock)
config.billingEnabled = Boolean(
  config.authEnabled && ((config.razorpay.keyId && config.razorpay.keySecret) || config.razorpay.mock)
);

export function describeConfig() {
  return {
    accounts: config.authEnabled ? (devMode ? 'ON (local test mode)' : 'ON') : 'OFF (site is open to everyone)',
    payments: config.billingEnabled ? (config.razorpay.mock ? 'ON (mock)' : 'ON') : 'OFF',
    freeSearches: config.freeSearches,
  };
}
