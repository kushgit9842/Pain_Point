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
import {
  apiLimiter, searchLimiter, searchDailyLimiter, autocompleteLimiter, detailsLimiter,
  photoLimiter, reverseGeocodeLimiter, invitationLimiter,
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
  allowedHeaders: ['Content-Type', 'x-admin-token'],
}));

// Refuse browser requests that come from a website that is not allowed
app.use('/api', (req, res, next) => {
  const origin = req.headers.origin;
  if (origin && !allowedOrigins.has(origin)) {
    return res.status(403).json({ error: 'This website is not allowed to use the API.', code: 'FORBIDDEN_ORIGIN' });
  }
  next();
});

app.use(express.json({ limit: '20kb' }));
app.use('/api', apiLimiter);

// ── Routes ───────────────────────────────────────────────────────────────

// Address suggestions while typing
app.get('/api/autocomplete', autocompleteLimiter, async (req, res) => {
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
app.get('/api/reverse_geocode', reverseGeocodeLimiter, async (req, res) => {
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

// The main search: places that are about the same trip for everyone
app.post('/api/find_midway_restaurant', searchLimiter, searchDailyLimiter, async (req, res) => {
  try {
    const q = parseSearchBody(req.body);
    usage.search();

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
    res.json(results);
  } catch (error) {
    const { status, body } = toResponse(error);
    res.status(status).json(body);
  }
});

// Reviews, photos, phone, website and opening hours for one place
app.get('/api/place_details', detailsLimiter, async (req, res) => {
  try {
    const placeId = parsePlaceId(req.query.place_id);
    const details = await getPlaceDetails(placeId);
    if (!details) throw new AppError(404, 'NOT_FOUND', 'Details for this place are not available.');
    res.set('Cache-Control', 'public, max-age=300');
    res.json(details);
  } catch (error) {
    const { status, body } = toResponse(error);
    res.status(status).json(body);
  }
});

// Photos are fetched through here so the Google key stays private and photos are cached
app.get('/api/place_photo', photoLimiter, async (req, res) => {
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
