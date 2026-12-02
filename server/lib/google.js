// Everything that talks to Google. Each call is counted (usage.js), checked against
// the daily spending limit, and answered from a short-lived cache when possible.
import axios from 'axios';
import { AppError } from './errors.js';
import { TTLCache, memo } from './cache.js';
import { usage } from './usage.js';
import { assertTimeLeft } from './deadline.js';
import { distanceMeters, roundTo } from './geo.js';

const MAPS_KEY = process.env.VITE_GOOGLE_MAPS_API_KEY;
const MIN = 60 * 1000;

// ── Caches ───────────────────────────────────────────────────────────────
const geocodeCache = new TTLCache({ name: 'geocode', ttlMs: 6 * 60 * MIN, max: 2000 });
const autocompleteCache = new TTLCache({ name: 'autocomplete', ttlMs: 10 * MIN, max: 2000 });
const placesCache = new TTLCache({ name: 'places', ttlMs: 15 * MIN, max: 300 });
const directionsCache = new TTLCache({ name: 'directions', ttlMs: 15 * MIN, max: 5000 });
const detailsCache = new TTLCache({ name: 'details', ttlMs: 30 * MIN, max: 1000 });
const reverseCache = new TTLCache({ name: 'reverse_geocode', ttlMs: 60 * MIN, max: 1000 });
const photoCache = new TTLCache({ name: 'photo', ttlMs: 6 * 60 * MIN, max: 150 });

// ── The one place a Google request is made ───────────────────────────────
// `countFailures: false` (photos) counts the call only when Google really answered, so
// invalid photo references cannot use up the budget.
async function googleGet(api, url, config = {}, { countFailures = true } = {}) {
  assertTimeLeft(); // the search's overall time limit
  usage.assertBudget(api); // throws if today's budget for this kind of request is used up
  if (countFailures) usage.track(api);
  const response = await axios.get(url, { timeout: 12000, ...config });
  if (!countFailures) usage.track(api);
  const status = response.data?.status;
  if (status === 'OVER_QUERY_LIMIT') {
    throw new AppError(503, 'GOOGLE_QUOTA', 'Maps is very busy right now. Please try again in a few minutes.');
  }
  if (status === 'REQUEST_DENIED') {
    console.error(`Google denied the ${api} request:`, response.data.error_message);
    throw new AppError(503, 'GOOGLE_UNAVAILABLE', 'Maps is temporarily unavailable. Please try again later.');
  }
  return response;
}

// Network failures and timeouts become one friendly error; our own errors pass through.
function rethrow(error) {
  if (error instanceof AppError) throw error;
  console.error('Google request failed:', error.message);
  throw new AppError(503, 'GOOGLE_UNAVAILABLE', 'Maps is temporarily unavailable. Please try again later.');
}

// Run `fn` over `items` with at most `size` running at once
async function mapLimit(items, size, fn) {
  const results = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i], i);
    }
  });
  await Promise.all(workers);
  return results;
}

// ── Geocoding ────────────────────────────────────────────────────────────
export async function geocodeAddress(address) {
  const key = address.trim().toLowerCase();
  try {
    return await memo(geocodeCache, key, async () => {
      const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(address)}&key=${MAPS_KEY}`;
      const { data } = await googleGet('geocode', url);
      if (data.status !== 'OK') return null;
      const { lat, lng } = data.results[0].geometry.location;
      return { lat, lng };
    });
  } catch (error) {
    return rethrow(error);
  }
}

export async function reverseGeocode(lat, lng) {
  const key = `${roundTo(lat, 4)},${roundTo(lng, 4)}`;
  try {
    return await memo(reverseCache, key, async () => {
      const url = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&key=${MAPS_KEY}`;
      const { data } = await googleGet('reverse_geocode', url);
      if (data.status !== 'OK' || !data.results.length) return null;
      // Skip Plus Codes (e.g. "7J4V+HM") when a real street address is available.
      const best = data.results.find((r) => !r.types.includes('plus_code')) || data.results[0];
      return best.formatted_address;
    });
  } catch (error) {
    return rethrow(error);
  }
}

// ── Address suggestions ──────────────────────────────────────────────────
export async function getAutocompletePredictions(input) {
  const key = input.trim().toLowerCase();
  try {
    return await memo(autocompleteCache, key, async () => {
      const url = `https://maps.googleapis.com/maps/api/place/autocomplete/json?input=${encodeURIComponent(input)}&components=country:in&key=${MAPS_KEY}`;
      const { data } = await googleGet('autocomplete', url);
      return data.status === 'OK' ? data.predictions : [];
    });
  } catch (error) {
    return rethrow(error);
  }
}

// ── Travel time ──────────────────────────────────────────────────────────
// Travel time and distance from one point to another. Answers are shared between
// searches made within the same 15 minutes.
export async function getTravelDetails(origin, destinationKey, destination, travelMode, departureTime = null) {
  const useTraffic = departureTime && travelMode === 'driving';
  const bucket = useTraffic ? Math.floor(departureTime / 900) : 'x';
  const key = `${roundTo(origin.lat, 4)},${roundTo(origin.lng, 4)}|${destinationKey}|${travelMode}|${bucket}`;
  try {
    return await memo(directionsCache, key, async () => {
      let url = `https://maps.googleapis.com/maps/api/directions/json?origin=${origin.lat},${origin.lng}&destination=${destination.lat},${destination.lng}&mode=${travelMode}&key=${MAPS_KEY}`;
      if (useTraffic) url += `&departure_time=${departureTime}`;
      const { data } = await googleGet('directions', url);
      if (data.status !== 'OK' || !data.routes.length) return null;
      const leg = data.routes[0].legs[0];
      return {
        duration_min: Math.round((leg.duration_in_traffic || leg.duration).value / 60),
        distance_km: (leg.distance.value / 1000).toFixed(2),
      };
    });
  } catch (error) {
    return rethrow(error);
  }
}

// Travel details from every person to every place, a few at a time
export async function getAllTravel(people, places, travelMode, departureTime) {
  const jobs = places.flatMap((place) => people.map((person, i) => ({ place, person, i })));
  const done = await mapLimit(jobs, 6, ({ place, person }) =>
    getTravelDetails(
      person,
      place.place_id,
      { lat: place.geometry.location.lat, lng: place.geometry.location.lng },
      travelMode,
      departureTime
    )
  );
  // regroup: one row per place, one entry per person
  return places.map((_, pi) => people.map((__, i) => done[pi * people.length + i]));
}

// ── Finding places ───────────────────────────────────────────────────────
// What each category in the UI means: the Google place types it covers.
// "bar" also covers clubs/party places; "hotel" is Google's "lodging".
export const CATEGORY_TYPES = {
  restaurant: ['restaurant'],
  cafe: ['cafe'],
  bar: ['bar', 'night_club'],
  park: ['park'],
  gym: ['gym'],
  hotel: ['lodging'],
  bakery: ['bakery'],
  movie_theater: ['movie_theater'],
  shopping_mall: ['shopping_mall'],
};

// Types that say nothing about what a place mainly is.
const GENERIC_PLACE_TYPES = new Set([
  'point_of_interest', 'establishment', 'food', 'store', 'health',
  'meal_takeaway', 'meal_delivery', 'political', 'premise',
]);

/**
 * True only if the requested type is the place's main (first specific) type.
 * Google lists the most relevant type first, so a hotel that also has a cafe
 * (["lodging","cafe",...]) or a restaurant tagged cafe (["restaurant","cafe",...])
 * is rejected when the user picked "cafe".
 */
function isPrimaryPlaceType(types, acceptedTypes) {
  if (!Array.isArray(types)) return false;
  // Hotels are never a restaurant/cafe/bar/etc., even if Google tags them so.
  if (!acceptedTypes.includes('lodging') && types.includes('lodging')) return false;
  const specific = types.filter((t) => !GENERIC_PLACE_TYPES.has(t));
  return acceptedTypes.includes(specific[0]);
}

// Page through Google's results until enough usable places are found
async function pagedSearch(api, baseUrl, accept) {
  const MIN_MATCHES = 10;
  const MAX_PAGES = 3; // Google allows at most 3 pages (60 places)
  const matches = [];
  const seen = new Set();
  let pageToken = null;

  for (let page = 0; page < MAX_PAGES; page++) {
    // A next_page_token only becomes valid after a short delay.
    if (pageToken) {
      assertTimeLeft();
      await new Promise((r) => setTimeout(r, 2000));
    }
    const { data } = await googleGet(api, pageToken ? `${baseUrl}&pagetoken=${pageToken}` : baseUrl);
    if (data.status !== 'OK' && data.status !== 'ZERO_RESULTS') {
      console.error(`${api} error:`, data.status, data.error_message);
      break;
    }
    for (const place of data.results || []) {
      if (!place.place_id || seen.has(place.place_id)) continue;
      if (!place.name || !place.geometry?.location) continue;
      if (place.business_status === 'CLOSED_PERMANENTLY') continue;
      if (!accept(place)) continue;
      seen.add(place.place_id);
      matches.push(place);
    }
    pageToken = data.next_page_token;
    if (!pageToken || matches.length >= MIN_MATCHES) break;
  }
  return matches;
}

async function searchPlacesOfType(midpoint, type, accepted, radius) {
  const baseUrl = `https://maps.googleapis.com/maps/api/place/nearbysearch/json?location=${midpoint.lat},${midpoint.lng}&radius=${radius}&type=${type}&key=${MAPS_KEY}`;
  // Google's `type=` matches any place that merely HAS the type; keep main-category matches only.
  return pagedSearch('nearby', baseUrl, (place) => isPrimaryPlaceType(place.types, accepted));
}

async function findPlacesNearMidpoint(midpoint, category, radius) {
  const accepted = CATEGORY_TYPES[category] || [category];
  const seen = new Set();
  const merged = [];
  // Nearby Search takes one type per request, so search each and merge.
  for (const googleType of accepted) {
    for (const place of await searchPlacesOfType(midpoint, googleType, accepted, radius)) {
      if (!seen.has(place.place_id)) {
        seen.add(place.place_id);
        merged.push(place);
      }
    }
  }
  return merged;
}

// "Something else": a free-text request such as "vegan food" or "dentist". Text Search
// only leans toward the area, so places farther than the radius are dropped.
async function findPlacesByText(midpoint, query, radius) {
  const baseUrl = `https://maps.googleapis.com/maps/api/place/textsearch/json?query=${encodeURIComponent(query)}&location=${midpoint.lat},${midpoint.lng}&radius=${radius}&key=${MAPS_KEY}`;
  return pagedSearch('text_search', baseUrl, (place) => distanceMeters(midpoint, place.geometry.location) <= radius);
}

// Places for a search, shared between people who search the same area within 15 minutes
export async function findPlaces(midpoint, placeType, customQuery, radiusMeters) {
  const key = `${placeType === 'custom' ? `q:${customQuery.toLowerCase()}` : placeType}|${roundTo(midpoint.lat, 3)},${roundTo(midpoint.lng, 3)}|${radiusMeters}`;
  try {
    return await memo(placesCache, key, () =>
      placeType === 'custom'
        ? findPlacesByText(midpoint, customQuery, radiusMeters)
        : findPlacesNearMidpoint(midpoint, placeType, radiusMeters),
      (list) => Array.isArray(list) && list.length > 0
    );
  } catch (error) {
    return rethrow(error);
  }
}

// ── Details for one place (fetched only when a card is on screen) ────────
export async function getPlaceDetails(placeId) {
  try {
    return await memo(detailsCache, placeId, async () => {
      const fields = 'photos,reviews,formatted_phone_number,website,opening_hours,url';
      const url = `https://maps.googleapis.com/maps/api/place/details/json?place_id=${placeId}&fields=${fields}&key=${MAPS_KEY}`;
      const { data } = await googleGet('details', url);
      if (data.status !== 'OK') return null;
      const d = data.result;
      return {
        place_id: placeId,
        photo_references: (d.photos || []).slice(0, 6).map((p) => p.photo_reference),
        reviews: (d.reviews || []).slice(0, 3).map((r) => ({
          author_name: String(r.author_name || '').slice(0, 80),
          profile_photo_url: r.profile_photo_url || null,
          rating: r.rating,
          text: String(r.text || '').slice(0, 700),
          relative_time_description: r.relative_time_description || '',
        })),
        phone: d.formatted_phone_number || null,
        website: d.website || null,
        maps_url: d.url || null,
        opening_hours: d.opening_hours
          ? {
              open_now: d.opening_hours.open_now ?? null,
              periods: d.opening_hours.periods || [],
              weekday_text: d.opening_hours.weekday_text || [],
            }
          : null,
      };
    });
  } catch (error) {
    return rethrow(error);
  }
}

// ── Photos ───────────────────────────────────────────────────────────────
export async function fetchPhoto(photoReference, maxWidth) {
  const key = `${photoReference}|${maxWidth}`;
  try {
    return await memo(photoCache, key, async () => {
      const url = `https://maps.googleapis.com/maps/api/place/photo?maxwidth=${maxWidth}&photoreference=${photoReference}&key=${MAPS_KEY}`;
      const response = await googleGet('photo', url, {
        responseType: 'arraybuffer',
        maxContentLength: 3 * 1024 * 1024,
        validateStatus: (s) => s === 200,
      }, { countFailures: false });
      const type = String(response.headers['content-type'] || '');
      if (!type.startsWith('image/')) return null;
      return { data: Buffer.from(response.data), type };
    });
  } catch (error) {
    if (error instanceof AppError) throw error;
    return null; // an invalid or expired photo reference is not worth an error page
  }
}
