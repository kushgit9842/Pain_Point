// Midway API. It answers the website's searches by calling Google, with limits and
// caching so that a few visitors (or one bad actor) cannot run up the bill.
// The first import must stay 'dotenv/config' so the keys are loaded before anything else.
import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';

import { AppError, badRequest, toResponse } from './lib/errors.js';
import { usage } from './lib/usage.js';
import { findCenter, pickCandidates } from './lib/geo.js';
import {
  geocodeAddress, reverseGeocode, getAutocompletePredictions, findPlaces,
  getAllTravel, getPlaceDetails, fetchPhoto,
} from './lib/google.js';
import {
  parseSearchBody, parsePlaceId, parsePhotoRequest, parseAutocompleteInput,
  parseCoordinates, parseInvitationBody,
} from './lib/validate.js';
import { draftInvitation, geminiConfigured } from './lib/gemini.js';
import { config, describeConfig, assertProductionConfig } from './lib/config.js';
import { withDeadline, SEARCH_DEADLINE_MS } from './lib/deadline.js';
import { publicPlans, getPlan } from './lib/plans.js';
import {
  initDb, upsertGoogleUser, getUserById, consumeCredit, refundCredit, grantBonusCredits,
  createPayment, getPayment, listPayments, completePayment, adminStats,
} from './lib/db.js';
import {
  verifyGoogleIdToken, signSession, attachUser, requireUser, requireAdmin, isAdmin, accountSummary,
} from './lib/auth.js';
import {
  createOrder, verifyCheckoutSignature, verifyWebhookSignature, mockSignature,
} from './lib/razorpay.js';
import {
  apiLimiter, searchLimiter, searchDailyLimiter, autocompleteLimiter, autocompleteDailyLimiter, detailsLimiter,
  photoLimiter, photoDailyLimiter, reverseGeocodeLimiter, reverseGeocodeDailyLimiter, invitationLimiter,
} from './lib/limits.js';

const app = express();
const PORT = process.env.PORT || 8080;

// How many places get a real travel-time lookup per search (each costs Google calls)
const MAX_CANDIDATES = Math.min(Number(process.env.MAX_CANDIDATES) || 10, 20);

if (!process.env.VITE_GOOGLE_MAPS_API_KEY) {
  console.warn('WARNING: VITE_GOOGLE_MAPS_API_KEY is not set. Searches will fail.');
}
if (!geminiConfigured()) {
  console.warn('Note: GEMINI_API_KEY is not set. Invitation drafting is switched off.');
}

// The server sits behind Render's proxy, so trust one hop to see the real visitor IP
app.set('trust proxy', 1);

// ── Security ─────────────────────────────────────────────────────────────
// Security headers. Photos are loaded by the website from another address, so allow that.
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));

// Which websites may use this API. FRONTEND_URL can hold several addresses separated by commas.
const allowedOrigins = new Set(
  [
    ...(process.env.FRONTEND_URL || '').split(','),
    'https://midwaymeet.vercel.app',
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'http://localhost:4173',
  ]
    .map((o) => o.trim().replace(/\/$/, ''))
    .filter((o) => o && o !== '*')
);

app.use(cors({
  origin: (origin, callback) => callback(null, !origin || allowedOrigins.has(origin)),
  methods: ['GET', 'POST', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'x-admin-token'],
  exposedHeaders: ['X-Credits-Left', 'X-Plan'],
}));

// Refuse browser requests that come from a website that is not allowed
app.use('/api', (req, res, next) => {
  const origin = req.headers.origin;
  if (origin && !allowedOrigins.has(origin)) {
    return res.status(403).json({ error: 'This website is not allowed to use the API.', code: 'FORBIDDEN_ORIGIN' });
  }
  next();
});

// Keep the exact bytes of the body: Razorpay's webhook signature is calculated over them
app.use(express.json({
  limit: '20kb',
  verify: (req, res, buf) => { if (req.originalUrl.startsWith('/api/billing/webhook')) req.rawBody = buf.toString('utf8'); },
}));
app.use('/api', apiLimiter);
app.use('/api', attachUser);

// ── Accounts, credits and payments ───────────────────────────────────────
// When accounts are switched off (no Google sign-in / database set up yet) all of this
// is skipped and the site is open to everyone, exactly as before.
assertProductionConfig(); // in production, stop with a clear message if a required setting is missing
const accountsOn = config.authEnabled;
if (accountsOn) await initDb();
console.log('Accounts & payments:', describeConfig());

const needAccounts = (req, res, next) =>
  accountsOn ? next() : res.status(404).json({ error: 'Not found.', code: 'NOT_FOUND' });
const needBilling = (req, res, next) =>
  config.billingEnabled ? next() : res.status(503).json({ error: 'Payments are not available yet.', code: 'NOT_CONFIGURED' });
const safe = (handler) => async (req, res) => {
  try {
    await handler(req, res);
  } catch (error) {
    const { status, body } = toResponse(error);
    res.status(status).json(body);
  }
};

// What the website needs to start up (public)
app.get('/api/config', (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({
    authEnabled: accountsOn,
    billingEnabled: config.billingEnabled,
    devLogin: config.devMode,
    googleClientId: config.googleClientId || null,
    freeSearches: config.freeSearches,
    plans: publicPlans(),
  });
});

// Sign in: the website sends the Google sign-in token, we answer with our own session
app.post('/api/auth/google', needAccounts, safe(async (req, res) => {
  const profile = await verifyGoogleIdToken(req.body?.credential);
  const user = await upsertGoogleUser(profile);
  res.json({ token: signSession(user), user: accountSummary(user) });
}));

// Local testing only: sign in as a made-up person (needs ALLOW_DEV_LOGIN=1, never in production)
app.post('/api/auth/dev', needAccounts, safe(async (req, res) => {
  if (!config.devMode) return res.status(404).json({ error: 'Not found.', code: 'NOT_FOUND' });
  const email = String(req.body?.email || 'tester@example.com').toLowerCase().slice(0, 100);
  const user = await upsertGoogleUser({ sub: 'dev:' + email, email, name: email.split('@')[0], picture: '' });
  res.json({ token: signSession(user), user: accountSummary(user) });
}));

app.get('/api/me', needAccounts, requireUser, (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({ user: accountSummary(req.user) });
});

app.get('/api/billing/history', needAccounts, requireUser, safe(async (req, res) => {
  const payments = await listPayments(req.user.id);
  res.json({ payments: payments.map((p) => ({
    id: p.id, plan: p.plan, amountRupees: p.amountPaise / 100, status: p.status, date: (p.paidAt || p.createdAt).toISOString(),
  })) });
}));

// Step 1 of buying: start a payment for a plan (the price comes from the server, never the browser)
app.post('/api/billing/order', needBilling, requireUser, safe(async (req, res) => {
  const plan = getPlan(req.body?.plan);
  if (!plan) throw badRequest('Choose a plan.');
  const amountPaise = Math.round(plan.priceRupees * 100);
  const order = await createOrder({
    amountPaise, receipt: plan.id + '-' + Date.now(), notes: { plan: plan.id, user: req.user.id },
  });
  await createPayment({ id: order.id, userId: req.user.id, plan: plan.id, amountPaise, currency: 'INR' });
  const reply = {
    orderId: order.id, amount: order.amount, currency: order.currency, keyId: order.keyId, mock: config.razorpay.mock,
    planName: plan.name, email: req.user.email, name: req.user.name || '',
  };
  if (config.razorpay.mock) {
    reply.mockPaymentId = 'pay_mock_' + order.id.slice(-8);
    reply.mockSignature = mockSignature(order.id, reply.mockPaymentId);
  }
  res.json(reply);
}));

// Step 2: the website reports a finished payment. We check Razorpay's signature first.
app.post('/api/billing/verify', needBilling, requireUser, safe(async (req, res) => {
  const { orderId, paymentId, signature } = req.body || {};
  const payment = typeof orderId === 'string' ? await getPayment(orderId) : null;
  if (!payment || payment.userId !== req.user.id) throw new AppError(404, 'NOT_FOUND', 'Payment not found.');
  if (typeof paymentId !== 'string' || !verifyCheckoutSignature(orderId, paymentId, signature)) {
    throw new AppError(400, 'PAYMENT_INVALID', 'We could not confirm this payment. If money was taken, it will be matched automatically, or contact us.');
  }
  await completePayment(orderId, paymentId); // does nothing if the webhook already did it
  res.json({ user: accountSummary(await getUserById(req.user.id)) });
}));

// Razorpay tells us directly too, in case the person closed the page right after paying
app.post('/api/billing/webhook', needBilling, async (req, res) => {
  try {
    if (!verifyWebhookSignature(req.rawBody, req.headers['x-razorpay-signature'])) {
      console.warn('Razorpay webhook rejected: the signature did not match (check RAZORPAY_WEBHOOK_SECRET).');
      return res.status(400).json({ error: 'Bad signature.', code: 'BAD_REQUEST' });
    }
    const event = req.body?.event;
    if (event === 'payment.captured' || event === 'order.paid') {
      const payment = req.body?.payload?.payment?.entity;
      if (payment?.order_id && payment?.id) await completePayment(payment.order_id, payment.id);
    }
    res.json({ ok: true });
  } catch (error) {
    console.error('Webhook error:', error.message);
    res.status(500).json({ error: 'Webhook failed.', code: 'SERVER_ERROR' }); // Razorpay retries
  }
});

// Admin tools (only emails in ADMIN_EMAILS)
app.get('/api/admin/stats', needAccounts, requireAdmin, safe(async (req, res) => {
  res.json({ ...(await adminStats()), usageToday: usage.summary() });
}));
app.post('/api/admin/grant', needAccounts, requireAdmin, safe(async (req, res) => {
  const count = Math.trunc(Number(req.body?.searches));
  if (!req.body?.email || !Number.isFinite(count) || Math.abs(count) > 1000) {
    throw badRequest('Send an email and a number of searches.');
  }
  const user = await grantBonusCredits(req.body.email, count);
  if (!user) throw new AppError(404, 'NOT_FOUND', 'That person has not signed in yet.');
  res.json({ user: accountSummary(user) });
}));

// Remembered briefly: "the same search again is free" and the daily fair-use count
const REPEAT_FREE_MS = 15 * 60 * 1000;
const recentSearches = new Map(); // person + search -> time
const searchesRunning = new Map(); // person + search -> promise, while that search is still running
const dailyCount = new Map(); // person -> { day, n }
// A search that finds nothing is not charged, but that is limited per person per day so nobody can
// run costly empty searches for free. Failures on our side (Google down, time-outs) are always refunded.
const MAX_EMPTY_REFUNDS_PER_DAY = Number(process.env.MAX_EMPTY_REFUNDS_PER_DAY) || 8;
const emptyRefunds = new Map(); // person -> { day, n }
const PERSON_CAUSED = new Set(['NO_RESULTS', 'LOCATION_NOT_FOUND']);
const today = () => new Date().toISOString().slice(0, 10);
setInterval(() => {
  const cutoff = Date.now() - REPEAT_FREE_MS;
  for (const [key, time] of recentSearches) if (time < cutoff) recentSearches.delete(key);
  for (const [key, v] of dailyCount) if (v.day !== today()) dailyCount.delete(key);
  for (const [key, v] of emptyRefunds) if (v.day !== today()) emptyRefunds.delete(key);
}, 5 * 60 * 1000).unref();

// ── Routes ───────────────────────────────────────────────────────────────

// Address suggestions while typing
app.get('/api/autocomplete', autocompleteLimiter, autocompleteDailyLimiter, async (req, res) => {
  try {
    const input = parseAutocompleteInput(req.query);
    const predictions = input ? await getAutocompletePredictions(input) : [];
    res.json({ predictions });
  } catch (error) {
    const { status, body } = toResponse(error);
    res.status(status).json(body);
  }
});

// Turn the browser's coordinates into a readable address
app.get('/api/reverse_geocode', reverseGeocodeLimiter, reverseGeocodeDailyLimiter, async (req, res) => {
  try {
    const { lat, lng } = parseCoordinates(req.query);
    const address = await reverseGeocode(lat, lng);
    if (!address) throw new AppError(404, 'NOT_FOUND', 'Could not find an address for this location.');
    res.json({ address });
  } catch (error) {
    const { status, body } = toResponse(error);
    res.status(status).json(body);
  }
});

// The search itself: where everyone is, the fair centre, places around it, real travel times.
// Runs under a time limit (lib/deadline.js) so it can never hang for minutes.
async function findVenues(q) {
  // 1. Where is everyone?
  const people = await Promise.all(q.locations.map((name) => geocodeAddress(name)));
  const missing = people.findIndex((p) => !p);
  if (missing !== -1) {
    throw new AppError(404, 'LOCATION_NOT_FOUND',
      `We could not find "${q.locations[missing]}". Check the spelling or pick it from the suggestions.`);
  }

  // 2. The fair centre, and the places around it
  const midpoint = findCenter(people);
  const radiusKm = q.searchMode === 'distance' ? q.searchRadius : 20;
  const places = await findPlaces(midpoint, q.placeType, q.customQuery, radiusKm * 1000);
  if (places.length === 0) {
    throw new AppError(404, 'NO_RESULTS', 'No places found near the midpoint with the given criteria.');
  }

  // 3. Real travel times, but only for the most promising places
  const candidates = pickCandidates(places, people, MAX_CANDIDATES);
  const travels = await getAllTravel(people, candidates, q.travelMode, q.departureTime);

  const [loc1, loc2] = people;
  const venues = [];
  candidates.forEach((place, index) => {
    const trips = travels[index];
    if (!trips.every(Boolean)) return;

    const durations = trips.map((t) => t.duration_min);
    const distances = trips.map((t) => Number(t.distance_km));
    venues.push({
      // The basics, from the search itself. Reviews, photos and hours are loaded
      // later, only for cards that are on screen (see /api/place_details).
      place_id: place.place_id,
      name: place.name,
      address: place.vicinity || place.formatted_address || '',
      lat: place.geometry.location.lat,
      lon: place.geometry.location.lng,
      rating: place.rating,
      user_ratings_total: place.user_ratings_total,
      price_level: place.price_level,
      business_status: place.business_status,
      open_now: place.opening_hours?.open_now ?? null,
      photo_references: place.photos?.[0]?.photo_reference ? [place.photos[0].photo_reference] : [],

      travel_time_from_loc1_min: trips[0].duration_min,
      travel_distance_from_loc1_km: trips[0].distance_km,
      travel_time_from_loc2_min: trips[1].duration_min,
      travel_distance_from_loc2_km: trips[1].distance_km,
      time_difference_min: Math.max(...durations) - Math.min(...durations),
      distance_difference_km: Math.max(...distances) - Math.min(...distances),
      loc1_lat: loc1.lat,
      loc1_lon: loc1.lng,
      loc2_lat: loc2.lat,
      loc2_lon: loc2.lng,
      // Everyone (A, B and up to C, D), in order
      participants: people.map((p, i) => ({
        lat: p.lat,
        lng: p.lng,
        travel_time_min: trips[i].duration_min,
        travel_distance_km: trips[i].distance_km,
      })),
    });
  });

  // 4. Keep and order the results
  const results = q.searchMode === 'time'
    ? venues.filter((v) => v.time_difference_min <= q.timeDifferenceMargin)
        .sort((a, b) => a.time_difference_min - b.time_difference_min)
    : venues.sort((a, b) => a.distance_difference_km - b.distance_difference_km);

  if (results.length === 0) {
    throw new AppError(404, 'NO_RESULTS',
      'No suitable places found with travel details. Try adjusting the search radius or criteria.');
  }
  return results;
}

// The main search: places that are about the same trip for everyone
app.post('/api/find_midway_restaurant', searchLimiter, searchDailyLimiter, async (req, res) => {
  let charged = null; // where the credit came from, so it can be given back if the search fails
  const userId = req.user?.id;
  let searchKey = '';
  let releaseSearch = null;
  try {
    const q = parseSearchBody(req.body);

    if (accountsOn) {
      if (!req.user) return requireUser(req, res);
      // The same search repeated within 15 minutes is the same search, even though the exact
      // departure time sent with it is a moment later each time. So the time is rounded to 15 minutes.
      const keyQuery = { ...q, departureTime: q.departureTime ? Math.floor(q.departureTime / 900) : null };
      searchKey = userId + ':' + crypto.createHash('sha1').update(JSON.stringify(keyQuery)).digest('hex');
      // The page can ask for the same search twice at once. The second waits for the first, then counts as a repeat.
      let running;
      while ((running = searchesRunning.get(searchKey))) await running;
      const repeat = Date.now() - (recentSearches.get(searchKey) || 0) < REPEAT_FREE_MS;
      if (!repeat) {
        const day = today();
        const used = dailyCount.get(userId);
        if (used?.day === day && used.n >= config.fairUsePerDay) {
          throw new AppError(429, 'RATE_LIMITED', 'You have reached the daily fair-use limit. Please try again tomorrow.');
        }
        // Everything up to here runs without waiting, so this search is registered as "running" before
        // anything else can start the same search: two identical requests can never both be charged.
        let finish;
        searchesRunning.set(searchKey, new Promise((resolve) => { finish = resolve; }));
        releaseSearch = () => { searchesRunning.delete(searchKey); finish(); };
        dailyCount.set(userId, { day, n: (used?.day === day ? used.n : 0) + 1 });
        const credit = await consumeCredit(userId, config.freeSearches);
        if (!credit.ok) {
          const d = dailyCount.get(userId);
          if (d && d.n > 0) d.n -= 1;
          return res.status(402).json({
            error: config.freeSearches
              ? 'You have used your ' + config.freeSearches + ' free searches. Choose a plan to keep searching.'
              : 'Choose a plan to start searching.',
            code: 'PAYMENT_REQUIRED',
          });
        }
        charged = credit.source;
      }
    }
    usage.search();

    const results = await withDeadline(SEARCH_DEADLINE_MS, () => findVenues(q));

    if (accountsOn) {
      recentSearches.set(searchKey, Date.now());
      try {
        const summary = accountSummary(await getUserById(userId));
        res.set({ 'X-Credits-Left': String(summary.searchesLeft), 'X-Plan': summary.plan || 'free' });
      } catch (e) {
        // only the "searches left" header is missing; the search worked, so it stays charged
        console.error('Could not read the credit balance:', e.message);
      }
    }
    res.json(results);
  } catch (error) {
    if (charged) {
      // Nothing useful came back, so the person is not charged. Searches that found nothing are
      // refunded only up to a daily limit, and still count towards the daily fair-use limit.
      let giveBack = true;
      const personCaused = PERSON_CAUSED.has(error?.code);
      if (personCaused) {
        const day = today();
        const r = emptyRefunds.get(userId);
        const n = r?.day === day ? r.n : 0;
        if (n >= MAX_EMPTY_REFUNDS_PER_DAY) giveBack = false;
        else emptyRefunds.set(userId, { day, n: n + 1 });
      }
      if (giveBack) {
        await refundCredit(userId, charged).catch((e) => console.error('Refund failed:', e.message));
        if (!personCaused) {
          const d = dailyCount.get(userId);
          if (d && d.n > 0) d.n -= 1; // our fault, so it does not count against the person
        }
      }
    }
    const { status, body } = toResponse(error);
    res.status(status).json(body);
  } finally {
    releaseSearch?.();
  }
});

// Reviews, photos, phone, website and opening hours for one place
app.get('/api/place_details', detailsLimiter, (req, res, next) => (accountsOn ? requireUser(req, res, next) : next()), async (req, res) => {
  try {
    const placeId = parsePlaceId(req.query.place_id);
    const details = await getPlaceDetails(placeId);
    if (!details) throw new AppError(404, 'NOT_FOUND', 'Details for this place are not available.');
    res.set('Cache-Control', accountsOn ? 'private, max-age=300' : 'public, max-age=300');
    res.json(details);
  } catch (error) {
    const { status, body } = toResponse(error);
    res.status(status).json(body);
  }
});

// Photos are fetched through here so the Google key stays private and photos are cached
app.get('/api/place_photo', photoLimiter, photoDailyLimiter, async (req, res) => {
  try {
    const { ref, maxWidth } = parsePhotoRequest(req.query);
    const photo = await fetchPhoto(ref, maxWidth);
    if (!photo) throw new AppError(404, 'NOT_FOUND', 'Photo not found.');
    res.set({ 'Content-Type': photo.type, 'Cache-Control': 'public, max-age=86400' });
    res.send(photo.data);
  } catch (error) {
    const { status, body } = toResponse(error);
    res.status(status).json(body);
  }
});

// A short invitation message drafted by AI
app.post('/api/generate_invitation', invitationLimiter, async (req, res) => {
  try {
    const details = parseInvitationBody(req.body);
    res.json({ invitation: await draftInvitation(details) });
  } catch (error) {
    const { status, body } = toResponse(error);
    res.status(status).json(body);
  }
});

// Private usage report: how many Google calls were made today and what they roughly cost.
// Switched off unless ADMIN_TOKEN is set. Call it with the header  x-admin-token: <token>
app.get('/api/usage', (req, res) => {
  if (isAdmin(req.user)) return res.json(usage.summary());
  const token = process.env.ADMIN_TOKEN;
  if (!token) return res.status(404).json({ error: 'Not found.', code: 'NOT_FOUND' });
  const given = Buffer.from(String(req.headers['x-admin-token'] || ''));
  const expected = Buffer.from(token);
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) {
    return res.status(401).json({ error: 'Unauthorized.', code: 'UNAUTHORIZED' });
  }
  res.set('Cache-Control', 'no-store');
  res.json(usage.summary());
});

// Anything else under /api
app.use('/api', (req, res) => {
  res.status(404).json({ error: 'Not found.', code: 'NOT_FOUND' });
});

// Health checks (used by Render)
app.get('/', (req, res) => {
  res.status(200).send('Backend is running and healthy.');
});

app.get('/health', (req, res) => {
  res.status(200).send('OK');
});

// Bad or oversized request bodies
app.use((error, req, res, next) => {
  if (error?.type === 'entity.too.large') {
    return res.status(413).json({ error: 'That request is too large.', code: 'BAD_REQUEST' });
  }
  if (error?.type === 'entity.parse.failed') {
    const { status, body } = toResponse(badRequest('Invalid request.'));
    return res.status(status).json(body);
  }
  const { status, body } = toResponse(error);
  res.status(status).json(body);
});

app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});
