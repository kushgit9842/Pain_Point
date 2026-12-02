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

// Render sets RENDER=true on every service, so a missing NODE_ENV can never make the live
// site behave like a local test machine.
const isProd = env.NODE_ENV === 'production' || env.RENDER === 'true';
// A real (hosted) database means this is not a local test machine.
const hasHostedDb = Boolean(env.DATABASE_URL) && !/localhost|127\.0\.0\.1/.test(env.DATABASE_URL);
// Local testing only: a fake sign-in button and an in-memory database.
// It can never be switched on in production or next to a hosted database.
const devMode = !isProd && !hasHostedDb && env.ALLOW_DEV_LOGIN === '1';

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
    mock: !isProd && !hasHostedDb && env.RAZORPAY_MOCK === '1',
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

// In production the server refuses to start with a missing setting, instead of quietly
// running open to everyone (no limits), signing people out on every restart, or dropping
// payment confirmations. The message says exactly which setting to add.
export function assertProductionConfig() {
  if (!config.isProd) return;
  const missing = [];
  if (!config.googleClientId) missing.push('GOOGLE_CLIENT_ID');
  if (!config.databaseUrl) missing.push('DATABASE_URL');
  if (!config.sessionSecret) missing.push('SESSION_SECRET');
  if ((config.razorpay.keyId || config.razorpay.keySecret) && !config.razorpay.webhookSecret) {
    missing.push('RAZORPAY_WEBHOOK_SECRET (needed whenever the Razorpay keys are set)');
  }
  if (missing.length) {
    throw new Error(`Missing settings in production: ${missing.join(', ')}. Add them in the hosting dashboard and redeploy.`);
  }
}

export function describeConfig() {
  return {
    accounts: config.authEnabled ? (devMode ? 'ON (local test mode)' : 'ON') : 'OFF (site is open to everyone)',
    payments: config.billingEnabled ? (config.razorpay.mock ? 'ON (mock)' : 'ON') : 'OFF',
    freeSearches: config.freeSearches,
  };
}
