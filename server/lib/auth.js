// Signing in with Google, and keeping people signed in.
//  1. The website gets a Google "ID token" when someone signs in with Google.
//  2. We check that token really came from Google and was meant for this app.
//  3. We create (or find) the person's account and give them our own session token,
//     which the website sends with each request.
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { OAuth2Client } from 'google-auth-library';
import { config } from './config.js';
import { AppError } from './errors.js';
import { getUserById } from './db.js';

// Session tokens are signed with SESSION_SECRET. In local test mode a random secret is
// used (sessions end when the server restarts).
const SECRET = config.sessionSecret || crypto.randomBytes(32).toString('hex');
if (config.authEnabled && !config.sessionSecret && !config.devMode) {
  console.warn('WARNING: SESSION_SECRET is not set. People will be signed out whenever the server restarts.');
}

const googleClient = config.googleClientId ? new OAuth2Client(config.googleClientId) : null;

// Confirm a Google ID token and return the person's details
export async function verifyGoogleIdToken(idToken) {
  if (!googleClient) throw new AppError(503, 'NOT_CONFIGURED', 'Sign-in is not available right now.');
  if (typeof idToken !== 'string' || idToken.length < 20 || idToken.length > 4096) {
    throw new AppError(400, 'BAD_REQUEST', 'Invalid sign-in.');
  }
  try {
    const ticket = await googleClient.verifyIdToken({ idToken, audience: config.googleClientId });
    const p = ticket.getPayload();
    if (!p?.sub || !p.email || p.email_verified === false) {
      throw new Error('Google account has no verified email');
    }
    return { sub: p.sub, email: String(p.email).toLowerCase(), name: p.name || '', picture: p.picture || '' };
  } catch (error) {
    console.error('Google sign-in check failed:', error.message);
    throw new AppError(401, 'AUTH_INVALID', 'We could not verify your Google sign-in. Please try again.');
  }
}

export function signSession(user) {
  return jwt.sign({ sub: user.id }, SECRET, { algorithm: 'HS256', expiresIn: `${config.sessionDays}d` });
}

function readToken(req) {
  const header = String(req.headers.authorization || '');
  return header.startsWith('Bearer ') ? header.slice(7).trim() : '';
}

// Attach req.user when a valid session is sent. Never rejects by itself.
export async function attachUser(req, res, next) {
  req.user = null;
  const token = readToken(req);
  if (!token) return next();
  try {
    const { sub } = jwt.verify(token, SECRET, { algorithms: ['HS256'] });
    req.user = await getUserById(sub);
    if (!req.user) req.authProblem = 'expired';
  } catch {
    req.authProblem = 'expired'; // bad, tampered or old token
  }
  next();
}

// Use after attachUser on routes that need a signed-in person
export function requireUser(req, res, next) {
  if (req.user) return next();
  const message = req.authProblem === 'expired'
    ? 'Your sign-in has expired. Please sign in again.'
    : 'Please sign in with Google to continue.';
  res.status(401).json({ error: message, code: 'AUTH_REQUIRED' });
}

export const isAdmin = (user) => Boolean(user && config.adminEmails.has(user.email.toLowerCase()));

export function requireAdmin(req, res, next) {
  if (isAdmin(req.user)) return next();
  res.status(req.user ? 403 : 401).json({ error: 'Not allowed.', code: req.user ? 'FORBIDDEN' : 'AUTH_REQUIRED' });
}

// What the website needs to know about a person's account
export function accountSummary(user) {
  const now = new Date();
  const planActive = Boolean(user.planExpiresAt && user.planExpiresAt > now);
  const freeLeft = Math.max(0, config.freeSearches - user.freeUsed);
  const planCredits = planActive ? user.planCredits : 0;
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    picture: user.picture,
    isAdmin: isAdmin(user),
    freeSearchesLeft: freeLeft,
    bonusSearches: user.bonusCredits,
    plan: planActive ? user.plan : null,
    planSearchesLeft: planCredits,
    planExpiresAt: planActive ? user.planExpiresAt.toISOString() : null,
    searchesLeft: freeLeft + user.bonusCredits + planCredits,
    searchesUsed: user.searchesTotal,
  };
}
