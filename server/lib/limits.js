// Per-visitor limits. A visitor is identified by IP address. Searches are the costly
// action, so they have the tightest limits; the rest are looser.
import rateLimit from 'express-rate-limit';

const make = (windowMs, limit, message) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (req, res) => res.status(429).json({ error: message, code: 'RATE_LIMITED' }),
  });

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
const TOO_FAST = 'You are searching very quickly. Please wait a minute and try again.';

// Everything under /api
export const apiLimiter = make(MINUTE, 200, TOO_FAST);

// Searches: 12 a minute and 250 a day per visitor
export const searchLimiter = make(MINUTE, 12, TOO_FAST);
export const searchDailyLimiter = make(DAY, 250, 'You have reached today\'s search limit. Please try again tomorrow.');

// Endpoints anyone can call without an account are also capped per day for each visitor,
// so one person cannot use up the shared map budget.
const BUSY_TODAY = "You have reached today's limit for this. Please try again tomorrow.";
export const autocompleteLimiter = make(MINUTE, 60, TOO_FAST);
export const autocompleteDailyLimiter = make(DAY, 1500, BUSY_TODAY);
export const detailsLimiter = make(MINUTE, 90, TOO_FAST);
export const photoLimiter = make(MINUTE, 200, TOO_FAST);
export const photoDailyLimiter = make(DAY, 3000, BUSY_TODAY);
export const reverseGeocodeLimiter = make(MINUTE, 10, TOO_FAST);
export const reverseGeocodeDailyLimiter = make(DAY, 60, BUSY_TODAY);
export const invitationLimiter = make(MINUTE, 6, TOO_FAST);
