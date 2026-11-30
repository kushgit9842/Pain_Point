// Checks every value that comes from a visitor before it is used.
// Anything unexpected is rejected with a clear message, never passed on to Google.
import { badRequest } from './errors.js';
import { CATEGORY_TYPES } from './google.js';

export const PLACE_TYPES = [...Object.keys(CATEGORY_TYPES), 'custom'];
export const TRAVEL_MODES = ['driving', 'walking', 'bicycling'];
export const SEARCH_MODES = ['distance', 'time'];

// Remove control characters and tidy spaces
const clean = (value) =>
  String(value).replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim();

const num = (value, name, min, max, fallback) => {
  if (value === undefined || value === null || value === '') return fallback;
  const n = Number(value);
  if (!Number.isFinite(n) || n < min || n > max) throw badRequest(`${name} must be between ${min} and ${max}.`);
  return n;
};

function location(value, label) {
  if (typeof value !== 'string') throw badRequest(`${label} is required.`);
  const text = clean(value);
  if (text.length < 2) throw badRequest(`${label} is too short.`);
  if (text.length > 200) throw badRequest(`${label} is too long.`);
  return text;
}

// The body of a venue search
export function parseSearchBody(body = {}) {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) throw badRequest('Invalid request.');

  const placeType = body.placeType ?? 'restaurant';
  if (!PLACE_TYPES.includes(placeType)) throw badRequest('Unknown place type.');

  const travelMode = body.travelMode ?? 'driving';
  if (!TRAVEL_MODES.includes(travelMode)) throw badRequest('Unknown travel mode.');

  const searchMode = body.searchMode ?? 'distance';
  if (!SEARCH_MODES.includes(searchMode)) throw badRequest('Unknown search mode.');

  const locations = [location(body.location1, 'Location 1'), location(body.location2, 'Location 2')];
  if (body.extraLocations !== undefined && !Array.isArray(body.extraLocations)) {
    throw badRequest('Invalid extra locations.');
  }
  const extras = (body.extraLocations || [])
    .filter((l) => typeof l === 'string' && l.trim())
    .map((l, i) => location(l, `Location ${i + 3}`));
  if (extras.length > 2) throw badRequest('You can compare at most 4 locations.');

  let customQuery = '';
  if (placeType === 'custom') {
    customQuery = clean(body.searchQuery ?? '').slice(0, 80);
    if (customQuery.length < 2) throw badRequest('Please say what you are looking for (at least 2 letters).');
  }

  // Distance in km (0.5 to 10) and the allowed gap in travel time (0 to 60 minutes)
  const searchRadius = num(body.searchRadius, 'Distance', 0.5, 10, 2);
  const timeDifferenceMargin = num(body.timeDifferenceMargin, 'Time difference', 0, 60, 10);

  // Departure time: a Unix time within the next 30 days (a little in the past is fine)
  const nowSec = Math.floor(Date.now() / 1000);
  let departureTime = null;
  if (body.departureTime !== undefined && body.departureTime !== null) {
    const t = Number(body.departureTime);
    if (!Number.isFinite(t) || t < nowSec - 3600 || t > nowSec + 30 * 86400) {
      throw badRequest('The meeting time must be within the next 30 days.');
    }
    departureTime = t;
  }
  if (departureTime !== null) departureTime = Math.max(Math.floor(departureTime), nowSec);

  return {
    locations: [...locations, ...extras],
    placeType,
    customQuery,
    travelMode,
    searchMode,
    searchRadius,
    timeDifferenceMargin,
    departureTime,
  };
}

export function parsePlaceId(value) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{10,200}$/.test(value)) throw badRequest('Invalid place id.');
  return value;
}

export function parsePhotoRequest(query) {
  const ref = query.photoreference;
  if (typeof ref !== 'string' || !/^[A-Za-z0-9_-]{20,1500}$/.test(ref)) throw badRequest('Invalid photo reference.');
  const maxWidth = Math.round(num(query.maxwidth, 'maxwidth', 50, 800, 400));
  return { ref, maxWidth };
}

export function parseAutocompleteInput(query) {
  if (typeof query.input !== 'string') throw badRequest('Missing required query parameter: input');
  const text = clean(query.input);
  if (text.length < 3) return ''; // too short to be worth a Google call
  if (text.length > 100) throw badRequest('That is too long to search for.');
  return text;
}

export function parseCoordinates(query) {
  const lat = Number(query.lat);
  const lng = Number(query.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    throw badRequest('Valid lat and lng are required.');
  }
  return { lat, lng };
}

// Details used to draft an invitation message
export function parseInvitationBody(body = {}) {
  if (typeof body !== 'object' || body === null) throw badRequest('Invalid request.');
  const text = (value, label, max = 200) => {
    if (typeof value !== 'string' || !clean(value)) throw badRequest(`${label} is required.`);
    return clean(value).slice(0, max);
  };
  const minutes = (value, label) => {
    const n = Number(value);
    if (value === undefined || value === null || !Number.isFinite(n) || n < 0 || n > 600) {
      throw badRequest(`${label} is invalid.`);
    }
    return Math.round(n);
  };
  return {
    placeName: text(body.place_name, 'Place name'),
    placeAddress: text(body.place_address, 'Place address', 300),
    minutes1: minutes(body.travel_time_from_loc1, 'Travel time 1'),
    minutes2: minutes(body.travel_time_from_loc2, 'Travel time 2'),
    name1: text(body.location1_name, 'Location 1 name'),
    name2: text(body.location2_name, 'Location 2 name'),
  };
}
