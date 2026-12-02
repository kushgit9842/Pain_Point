// Accounts, credits and payments live in a Postgres database.
//  - Production: DATABASE_URL points at a hosted Postgres (a free Neon or Supabase one works).
//  - Local testing (ALLOW_DEV_LOGIN=1, no DATABASE_URL): an in-memory database that is
//    wiped on restart, so nothing needs installing.
// Every change to credits is a single conditional UPDATE, so two searches at the same
// moment can never spend the same credit twice.
import crypto from 'crypto';
import { config } from './config.js';
import { getPlan } from './plans.js';

let pool = null;

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    google_sub TEXT UNIQUE NOT NULL,
    email TEXT NOT NULL,
    name TEXT,
    picture TEXT,
    free_used INTEGER NOT NULL DEFAULT 0,
    bonus_credits INTEGER NOT NULL DEFAULT 0,
    plan TEXT,
    plan_credits INTEGER NOT NULL DEFAULT 0,
    plan_started_at TIMESTAMPTZ,
    plan_expires_at TIMESTAMPTZ,
    searches_total INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL,
    last_login_at TIMESTAMPTZ NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS payments (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    plan TEXT NOT NULL,
    amount_paise INTEGER NOT NULL,
    currency TEXT NOT NULL,
    status TEXT NOT NULL,
    payment_id TEXT,
    created_at TIMESTAMPTZ NOT NULL,
    paid_at TIMESTAMPTZ
  )`,
];

export async function initDb() {
  if (pool) return pool;
  if (config.databaseUrl) {
    const { default: pg } = await import('pg');
    const local = /localhost|127\.0\.0\.1/.test(config.databaseUrl);
    pool = new pg.Pool({
      connectionString: config.databaseUrl,
      ssl: local ? false : { rejectUnauthorized: false },
      max: 5,
      // Never wait forever: a sleeping or unreachable database must fail fast, not hang every request
      connectionTimeoutMillis: 10000,
      idleTimeoutMillis: 30000,
      statement_timeout: 15000,
    });
    // The hosted database closes idle connections. Without this listener Node would treat
    // that as an unhandled error and shut the whole server down.
    pool.on('error', (error) => console.error('Database connection error (will reconnect):', error.message));
  } else if (config.devMode) {
    const { newDb } = await import('pg-mem');
    const mem = newDb();
    const { Pool } = mem.adapters.createPg();
    pool = new Pool();
    console.warn('Using a temporary in-memory database (local test mode). Data is lost on restart.');
  } else {
    throw new Error('No database configured.');
  }
  for (const statement of SCHEMA) await pool.query(statement);
  return pool;
}

const run = async (text, params = []) => (await pool.query(text, params)).rows;
const one = async (text, params = []) => (await run(text, params))[0] || null;

// A database row as the rest of the app sees it
const toUser = (r) =>
  r && {
    id: r.id,
    googleSub: r.google_sub,
    email: r.email,
    name: r.name,
    picture: r.picture,
    freeUsed: r.free_used,
    bonusCredits: r.bonus_credits,
    plan: r.plan,
    planCredits: r.plan_credits,
    planStartedAt: r.plan_started_at ? new Date(r.plan_started_at) : null,
    planExpiresAt: r.plan_expires_at ? new Date(r.plan_expires_at) : null,
    searchesTotal: r.searches_total,
    createdAt: new Date(r.created_at),
  };

const toPayment = (r) =>
  r && {
    id: r.id,
    userId: r.user_id,
    plan: r.plan,
    amountPaise: r.amount_paise,
    currency: r.currency,
    status: r.status,
    paymentId: r.payment_id,
    createdAt: new Date(r.created_at),
    paidAt: r.paid_at ? new Date(r.paid_at) : null,
  };

// ── Users ────────────────────────────────────────────────────────────────
export async function upsertGoogleUser({ sub, email, name, picture }) {
  const now = new Date();
  const existing = await one('SELECT * FROM users WHERE google_sub = $1', [sub]);
  if (existing) {
    return toUser(await one(
      'UPDATE users SET email = $2, name = $3, picture = $4, last_login_at = $5 WHERE google_sub = $1 RETURNING *',
      [sub, email, name || null, picture || null, now]
    ));
  }
  const id = crypto.randomUUID();
  try {
    return toUser(await one(
      'INSERT INTO users (id, google_sub, email, name, picture, created_at, last_login_at) VALUES ($1, $2, $3, $4, $5, $6, $6) RETURNING *',
      [id, sub, email, name || null, picture || null, now]
    ));
  } catch (error) {
    // two sign-ins at the same moment: the other one created the account first
    const again = await one('SELECT * FROM users WHERE google_sub = $1', [sub]);
    if (again) return toUser(again);
    throw error;
  }
}

export async function getUserById(id) {
  return toUser(await one('SELECT * FROM users WHERE id = $1', [id]));
}

export async function getUserByEmail(email) {
  return toUser(await one('SELECT * FROM users WHERE email = $1 ORDER BY created_at LIMIT 1', [String(email).toLowerCase()]));
}

// ── Credits ──────────────────────────────────────────────────────────────
// Spend one search. Free searches go first, then admin-granted bonus credits, then the
// paid plan. Returns { ok: true, source } or { ok: false }.
export async function consumeCredit(userId, freeLimit) {
  const now = new Date();
  if (await one(
    'UPDATE users SET free_used = free_used + 1, searches_total = searches_total + 1 WHERE id = $1 AND free_used < $2 RETURNING id',
    [userId, freeLimit]
  )) return { ok: true, source: 'free' };

  if (await one(
    'UPDATE users SET bonus_credits = bonus_credits - 1, searches_total = searches_total + 1 WHERE id = $1 AND bonus_credits > 0 RETURNING id',
    [userId]
  )) return { ok: true, source: 'bonus' };

  if (await one(
    'UPDATE users SET plan_credits = plan_credits - 1, searches_total = searches_total + 1 WHERE id = $1 AND plan_credits > 0 AND plan_expires_at > $2 RETURNING id',
    [userId, now]
  )) return { ok: true, source: 'plan' };

  return { ok: false };
}

// Give a credit back (the search failed or found nothing)
export async function refundCredit(userId, source) {
  if (source === 'free') {
    await run('UPDATE users SET free_used = free_used - 1, searches_total = searches_total - 1 WHERE id = $1 AND free_used > 0', [userId]);
  } else if (source === 'bonus') {
    await run('UPDATE users SET bonus_credits = bonus_credits + 1, searches_total = searches_total - 1 WHERE id = $1', [userId]);
  } else if (source === 'plan') {
    await run('UPDATE users SET plan_credits = plan_credits + 1, searches_total = searches_total - 1 WHERE id = $1', [userId]);
  }
}

export async function grantBonusCredits(email, count) {
  return toUser(await one(
    'UPDATE users SET bonus_credits = CASE WHEN bonus_credits + $2 < 0 THEN 0 ELSE bonus_credits + $2 END WHERE email = $1 RETURNING *',
    [String(email).toLowerCase(), count]
  ));
}

// ── Payments ─────────────────────────────────────────────────────────────
export async function createPayment({ id, userId, plan, amountPaise, currency }) {
  return toPayment(await one(
    "INSERT INTO payments (id, user_id, plan, amount_paise, currency, status, created_at) VALUES ($1, $2, $3, $4, $5, 'created', $6) RETURNING *",
    [id, userId, plan, amountPaise, currency, new Date()]
  ));
}

export async function getPayment(id) {
  return toPayment(await one('SELECT * FROM payments WHERE id = $1', [id]));
}

export async function listPayments(userId) {
  return (await run('SELECT * FROM payments WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50', [userId])).map(toPayment);
}

/**
 * A payment succeeded. Marks it paid and gives the person their plan.
 * Safe to call more than once for the same payment (the website's confirmation and
 * Razorpay's webhook can both arrive): the plan is only ever added once.
 * Returns { activated: true, user } the first time, { activated: false } afterwards.
 */
// Payments are handled one at a time inside this server, on top of the database lock below
let paymentQueue = Promise.resolve();
export function completePayment(orderId, paymentId) {
  const run = paymentQueue.then(() => completePaymentNow(orderId, paymentId));
  paymentQueue = run.catch(() => {});
  return run;
}

async function completePaymentNow(orderId, paymentId) {
  const now = new Date();
  // Marking the payment paid and giving the plan happen together: either both are saved or
  // neither is, so a dropped connection can never leave someone charged with no plan.
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // The first caller to flip 'created' to 'paid' wins; everyone else does nothing.
    const paid = (await client.query(
      "UPDATE payments SET status = 'paid', payment_id = $2, paid_at = $3 WHERE id = $1 AND status = 'created' RETURNING *",
      [orderId, paymentId, now]
    )).rows[0];
    if (!paid) {
      await client.query('COMMIT');
      return { activated: false };
    }

    const plan = getPlan(paid.plan);
    if (!plan) throw new Error(`Unknown plan on payment ${orderId}`);

    // Lock this person's row while the plan is added, so two purchases at the same moment
    // (or a search spending a credit) cannot overwrite each other.
    const lock = config.devMode ? '' : ' FOR UPDATE';
    const row = (await client.query('SELECT * FROM users WHERE id = $1' + lock, [paid.user_id])).rows[0];
    const user = toUser(row);
    if (!user) throw new Error(`Unknown user on payment ${orderId}`);

    // Buying again while a plan is still running adds time and searches to it
    const stillActive = user.planExpiresAt && user.planExpiresAt > now;
    const base = stillActive ? user.planExpiresAt : now;
    const expires = new Date(base.getTime() + plan.days * 86400000);
    const credits = (stillActive ? user.planCredits : 0) + plan.searches;

    const updated = (await client.query(
      'UPDATE users SET plan = $2, plan_credits = $3, plan_started_at = $4, plan_expires_at = $5 WHERE id = $1 RETURNING *',
      [user.id, plan.id, credits, stillActive ? user.planStartedAt : now, expires]
    )).rows[0];

    await client.query('COMMIT');
    return { activated: true, user: toUser(updated), payment: toPayment(paid) };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

// ── Admin numbers ────────────────────────────────────────────────────────
export async function adminStats() {
  const now = new Date();
  const users = await one(
    'SELECT COUNT(*) AS total, SUM(searches_total) AS searches FROM users'
  );
  const active = await one('SELECT COUNT(*) AS n FROM users WHERE plan_expires_at > $1', [now]);
  const exhausted = await one('SELECT COUNT(*) AS n FROM users WHERE free_used >= $1', [config.freeSearches]);
  const money = await one("SELECT COUNT(*) AS n, SUM(amount_paise) AS paise FROM payments WHERE status = 'paid'");
  return {
    users: Number(users.total || 0),
    searchesByAllUsers: Number(users.searches || 0),
    usersWithActivePlan: Number(active.n || 0),
    usersWhoUsedAllFreeSearches: Number(exhausted.n || 0),
    paidPayments: Number(money.n || 0),
    revenueRupees: Math.round(Number(money.paise || 0)) / 100,
  };
}

export const dbReady = () => Boolean(pool);
