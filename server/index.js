// Import necessary modules
import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import axios from 'axios';
import path from 'path';

// const express = import("express");
// const cors = import("cors"); // For handling Cross-Origin Resource Sharing
// const axios = import("axios"); // For making HTTP requests to external APIs

// Initialize the Express application
const app = express();
const PORT = process.env.PORT || 8080; // Use port 5000 or an environment variable
const _dirname = path.resolve();

// Middleware
app.use(cors({
  origin: process.env.FRONTEND_URL || '*',
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
})); // Enable CORS for all routes
app.use(express.json()); // Enable parsing of JSON request bodies

// --- Configuration (IMPORTANT: Replace with your actual API Keys) ---
// These keys are for the BACKEND (Geocoding, Places, Directions, and Gemini APIs)
// Keep these keys secure and do not expose them in your client code.
const Maps_API_KEY = process.env.VITE_GOOGLE_MAPS_API_KEY;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || ""; // Gemini API key from environment variables

// Debug: Check if Gemini API key is loaded
if (GEMINI_API_KEY) {
  console.log('✅ Gemini API key loaded successfully (length:', GEMINI_API_KEY.length, 'characters)');
} else {
  console.warn('⚠️  WARNING: Gemini API key is not set! Review summaries will not work.');
  console.warn('   Please add GEMINI_API_KEY to your .env file');
}

// --- Helper Functions ---

/**
 * Converts an address string to latitude and longitude coordinates
 * using the Google Geocoding API.
 * @param {string} address - The address string to geocode.
 * @returns {Promise<{lat: number, lng: number}|null>} - A promise that resolves to an object with lat/lng or null.
 */
async function geocodeAddress(address) {
  const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(
    address
  )}&key=${Maps_API_KEY}`;
  try {
    const response = await axios.get(url);
    if (response.data.status === "OK") {
      const location = response.data.results[0].geometry.location;
      return { lat: location.lat, lng: location.lng };
    } else {
      console.error(
        `Geocoding error for ${address}:`,
        response.data.status,
        response.data.error_message
      );
      return null;
    }
  } catch (error) {
    console.error(`Error geocoding address ${address}:`, error.message);
    return null;
  }
}

/**
 * Calculates travel time and distance between two points using Google Directions API.
 * @param {{lat: number, lng: number}} origin - Origin coordinates.
 * @param {{lat: number, lng: number}} destination - Destination coordinates.
 * @param {string} travelMode - 'driving', 'walking', 'bicycling', 'transit'.
 * @param {number} [departureTime] - Unix timestamp for departure time (for traffic prediction).
 * @returns {Promise<{duration_min: number, distance_km: number}|null>} - Travel time in minutes and distance in km.
 */
async function getTravelDetails(
  origin,
  destination,
  travelMode,
  departureTime = null
) {
  let url = `https://maps.googleapis.com/maps/api/directions/json?origin=${origin.lat},${origin.lng}&destination=${destination.lat},${destination.lng}&mode=${travelMode}&key=${Maps_API_KEY}`;

  if (departureTime && travelMode === "driving") {
    url += `&departure_time=${departureTime}`;
    // You can also add 'traffic_model=best_guess' or 'optimistic' or 'pessimistic'
    // url += `&traffic_model=best_guess`;
  }

  try {
    const response = await axios.get(url);
    if (response.data.status === "OK" && response.data.routes.length > 0) {
      const route = response.data.routes[0].legs[0];
      const duration_min = route.duration_in_traffic
        ? Math.round(route.duration_in_traffic.value / 60)
        : Math.round(route.duration.value / 60);
      const distance_km = (route.distance.value / 1000).toFixed(2);
      return { duration_min, distance_km };
    } else {
      console.error(
        `Directions API error (${travelMode}):`,
        response.data.status,
        response.data.error_message
      );
      return null;
    }
  } catch (error) {
    console.error(
      `Error getting travel details (${travelMode}):`,
      error.message
    );
    return null;
  }
}

// What each category in the UI means: the Google place types it covers.
// "bar" also covers clubs/party places; "hotel" is Google's "lodging".
const CATEGORY_TYPES = {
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

/**
 * Finds places near a given midpoint using Google Places API (Text Search).
 * @param {{lat: number, lng: number}} midpoint - The central point for the search.
 * @param {string} type - Type of place (e.g., 'restaurant', 'cafe', 'bar').
 * @param {number} radius - Search radius in meters.
 * @returns {Promise<Array<Object>>} - A promise that resolves to an array of place objects.
 */
// Straight-line distance in metres between two coordinates
function distanceMeters(a, b) {
  const R = 6371000;
  const rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/**
 * "Something else": find places for a free-text request such as "vegan food" or
 * "dentist" using Google's Text Search around the midpoint. Text Search only
 * leans toward the area, so results farther than the radius are dropped.
 */
async function findPlacesByText(midpoint, query, radius) {
  const MIN_MATCHES = 10;
  const MAX_PAGES = 3;
  const baseUrl = `https://maps.googleapis.com/maps/api/place/textsearch/json?query=${encodeURIComponent(query)}&location=${midpoint.lat},${midpoint.lng}&radius=${radius}&key=${Maps_API_KEY}`;
  const matches = [];
  const seen = new Set();
  let pageToken = null;

  try {
    for (let page = 0; page < MAX_PAGES; page++) {
      if (pageToken) await new Promise((r) => setTimeout(r, 2000));
      const response = await axios.get(pageToken ? `${baseUrl}&pagetoken=${pageToken}` : baseUrl);
      const { status, results, next_page_token, error_message } = response.data;
      if (status !== "OK" && status !== "ZERO_RESULTS") {
        console.error("Text search error:", status, error_message);
        break;
      }
      for (const place of results || []) {
        if (!place.place_id || seen.has(place.place_id)) continue;
        if (!place.name || !place.geometry?.location) continue;
        if (place.business_status === "CLOSED_PERMANENTLY") continue;
        if (distanceMeters(midpoint, place.geometry.location) > radius) continue;
        seen.add(place.place_id);
        matches.push(place);
      }
      pageToken = next_page_token;
      if (!pageToken || matches.length >= MIN_MATCHES) break;
    }
  } catch (error) {
    console.error("Error in text search:", error.message);
  }
  return matches;
}

async function findPlacesNearMidpoint(midpoint, category, radius) {
  const accepted = CATEGORY_TYPES[category] || [category];
  // Google's Nearby Search takes one type per request, so search each and merge.
  const seen = new Set();
  const merged = [];
  for (const googleType of accepted) {
    const found = await searchPlacesOfType(midpoint, googleType, accepted, radius);
    for (const place of found) {
      if (!seen.has(place.place_id)) {
        seen.add(place.place_id);
        merged.push(place);
      }
    }
  }
  return merged;
}

async function searchPlacesOfType(midpoint, type, accepted, radius) {
  const MIN_MATCHES = 10; // keep paging until we have this many true matches
  const MAX_PAGES = 3; // Google allows at most 3 pages (60 places)
  const baseUrl = `https://maps.googleapis.com/maps/api/place/nearbysearch/json?location=${midpoint.lat},${midpoint.lng}&radius=${radius}&type=${type}&key=${Maps_API_KEY}`;
  const matches = [];
  let pageToken = null;

  try {
    for (let page = 0; page < MAX_PAGES; page++) {
      if (pageToken) {
        // A next_page_token only becomes valid after a short delay.
        await new Promise((r) => setTimeout(r, 2000));
      }
      const response = await axios.get(
        pageToken ? `${baseUrl}&pagetoken=${pageToken}` : baseUrl
      );
      const { status, results, next_page_token, error_message } = response.data;

      if (status !== "OK" && status !== "ZERO_RESULTS") {
        console.error("Places API error:", status, error_message);
        break;
      }

      // Google's `type=` matches any place that merely HAS the type (hotels with
      // a restaurant, bars tagged "restaurant"...). Keep only places whose main
      // category is the one the user chose.
      matches.push(
        ...(results || []).filter(
          (place) =>
            place.name &&
            place.geometry &&
            place.geometry.location &&
            isPrimaryPlaceType(place.types, accepted)
        )
      );

      pageToken = next_page_token;
      if (!pageToken || matches.length >= MIN_MATCHES) break;
    }
  } catch (error) {
    console.error("Error finding places:", error.message);
  }
  return matches;
}

/**
 * Fetches detailed information for a specific place using Google Places API (Place Details).
 * @param {string} placeId - The Place ID of the establishment.
 * @returns {Promise<Object|null>} - A promise that resolves to a detailed place object or null.
 */
async function getPlaceDetails(placeId) {
  // Request comprehensive fields including opening_hours, website, formatted_phone_number,
  // and all photo references for a richer display.
  // Also include business_status, price_level, reviews for a complete card.
  // New: Added 'serves_vegetarian_food', 'serves_vegan_food', 'serves_gluten_free_food'
  const fields =
    "name,formatted_address,geometry,rating,user_ratings_total,photos,url,website,formatted_phone_number,opening_hours,business_status,price_level,serves_vegetarian_food,reviews";
  const url = `https://maps.googleapis.com/maps/api/place/details/json?place_id=${placeId}&fields=${fields}&key=${Maps_API_KEY}`;

  try {
    const response = await axios.get(url);
    if (response.data.status === "OK") {
      const details = response.data.result;
      // Extract photo references if available
      const photo_references = details.photos
        ? details.photos.map((photo) => photo.photo_reference)
        : [];

      // Generate review summary if reviews are available
      let review_summary = null;
      if (details.reviews && details.reviews.length > 0) {
        review_summary = await generateReviewSummary(details.reviews);
      }

      return {
        place_id: placeId,
        name: details.name,
        address: details.formatted_address,
        lat: details.geometry.location.lat,
        lon: details.geometry.location.lng,
        rating: details.rating,
        user_ratings_total: details.user_ratings_total,
        Maps_url: details.url,
        website: details.website,
        phone: details.formatted_phone_number,
        opening_hours: details.opening_hours?.weekday_text || null,
        open_now: details.opening_hours?.open_now ?? null,
        business_status: details.business_status,
        price_level: details.price_level, // 1-4, or undefined
        photo_references: photo_references, // Array of photo_reference strings
        serves_vegetarian_food: details.serves_vegetarian_food || false,
        serves_vegan_food: details.serves_vegan_food || false,
        serves_gluten_free_food: details.serves_gluten_free_food || false,
        reviews: details.reviews || [],
        review_summary: review_summary, // AI-generated summary
      };
    } else {
      console.error(
        "Place Details API error:",
        response.data.status,
        response.data.error_message
      );
      return null;
    }
  } catch (error) {
    console.error("Error fetching place details:", error.message);
    return null;
  }
}

/**
 * Generates a concise summary of reviews using Gemini API.
 * @param {Array} reviews - Array of review objects from Google Places API.
 * @returns {Promise<string|null>} - A promise that resolves to a summary string or null.
 */
async function generateReviewSummary(reviews) {
  if (!reviews || reviews.length === 0) {
    return null;
  }

  // Temporarily disabled due to API model compatibility issues
  // The Gemini API models are not accessible with the current API key configuration
  console.warn('⚠️  Review summary generation is temporarily disabled');
  console.warn('   To enable: Verify your Gemini API key has access to the required models');
  console.warn('   Visit: https://ai.google.dev/gemini-api/docs/models/gemini');
  return null;

  /* Original implementation - uncomment when API access is resolved
  const topReviews = reviews
    .slice(0, 5)
    .map(r => `Rating: ${r.rating}/5 - "${r.text}"`)
    .join('\n');

  const prompt = `Based on these customer reviews for a venue, write a concise 2-3 sentence summary highlighting the key themes, strengths, and any notable concerns. Be objective and balanced.

Reviews:
${topReviews}

Summary:`;

  // Using v1 API with gemini-1.5-flash-latest for better compatibility
  const geminiApiUrl = `https://generativelanguage.googleapis.com/v1/models/gemini-1.5-flash-latest:generateContent?key=${GEMINI_API_KEY}`;

  const payload = {
    contents: [{ role: "user", parts: [{ text: prompt }] }],
  };

  try {
    console.log('🤖 Generating review summary for', reviews.length, 'reviews...');
    const geminiResponse = await axios.post(geminiApiUrl, payload, {
      headers: { "Content-Type": "application/json" },
    });

    if (
      geminiResponse.data.candidates &&
      geminiResponse.data.candidates[0] &&
      geminiResponse.data.candidates[0].content &&
      geminiResponse.data.candidates[0].content.parts &&
      geminiResponse.data.candidates[0].content.parts[0] &&
      geminiResponse.data.candidates[0].content.parts[0].text
    ) {
      const summary = geminiResponse.data.candidates[0].content.parts[0].text.trim();
      console.log('✅ Review summary generated successfully');
      return summary;
    } else {
      console.error('Unexpected Gemini API response structure:', JSON.stringify(geminiResponse.data, null, 2));
      return null;
    }
  } catch (error) {
    console.error('❌ Error generating review summary:', error.message);
    if (error.response) {
      console.error('Response status:', error.response.status);
      console.error('Response data:', JSON.stringify(error.response.data, null, 2));
    }
    return null;
  }
  */
}

// --- Routes ---

/**
 * Fetches autocomplete predictions using Google Places API (Autocomplete).
 * @param {string} input - The user's input string.
 * @returns {Promise<Array<Object>>} - A promise that resolves to an array of predictions.
 */
async function getAutocompletePredictions(input) {
  const url = `https://maps.googleapis.com/maps/api/place/autocomplete/json?input=${encodeURIComponent(input)}&components=country:in&key=${Maps_API_KEY}`;
  try {
    const response = await axios.get(url);
    if (response.data.status === "OK") {
      return response.data.predictions;
    } else {
      console.error(
        "Autocomplete API error:",
        response.data.status,
        response.data.error_message
      );
      return [];
    }
  } catch (error) {
    console.error("Error fetching autocomplete predictions:", error.message);
    return [];
  }
}

// API endpoint for Autocomplete
app.get("/api/autocomplete", async (req, res) => {
  const { input } = req.query;
  if (!input) {
    return res.status(400).json({ error: "Missing required query parameter: input" });
  }

  const predictions = await getAutocompletePredictions(input);
  res.json({ predictions });
});

/**
 * Fair meeting centre for 2 to 4 people.
 * Two people: the simple midpoint. Three or more: the geometric median
 * (the point with the smallest total distance to everyone), found with
 * Weiszfeld's algorithm, which is fairer than a plain average.
 */
function findCenter(points) {
  const avg = {
    lat: points.reduce((sum, p) => sum + p.lat, 0) / points.length,
    lng: points.reduce((sum, p) => sum + p.lng, 0) / points.length,
  };
  if (points.length < 3) return avg;

  let center = { ...avg };
  for (let i = 0; i < 50; i++) {
    let num = { lat: 0, lng: 0 };
    let den = 0;
    for (const p of points) {
      const d = Math.hypot(p.lat - center.lat, p.lng - center.lng) || 1e-9;
      num.lat += p.lat / d;
      num.lng += p.lng / d;
      den += 1 / d;
    }
    const next = { lat: num.lat / den, lng: num.lng / den };
    const moved = Math.hypot(next.lat - center.lat, next.lng - center.lng);
    center = next;
    if (moved < 1e-7) break;
  }
  return center;
}

// API endpoint: turn the browser's coordinates into a readable address
app.get("/api/reverse_geocode", async (req, res) => {
  const lat = Number(req.query.lat);
  const lng = Number(req.query.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return res.status(400).json({ error: "Valid lat and lng are required." });
  }
  try {
    const response = await axios.get(
      `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&key=${Maps_API_KEY}`
    );
    if (response.data.status !== "OK" || !response.data.results.length) {
      return res.status(404).json({ error: "Could not find an address for this location." });
    }
    // Skip Plus Codes (e.g. "7J4V+HM") when a real street address is available.
    const best =
      response.data.results.find((r) => !r.types.includes("plus_code")) ||
      response.data.results[0];
    res.json({ address: best.formatted_address });
  } catch (error) {
    console.error("Reverse geocode error:", error.message);
    res.status(500).json({ error: "Failed to look up your location." });
  }
});

// API endpoint to find a midway restaurant
app.post("/api/find_midway_restaurant", async (req, res) => {

  const {
    location1,
    location2,
    extraLocations,
    searchMode,
    searchRadius,
    timeDifferenceMargin,
    travelMode,
    departureTime,
    placeType,
    searchQuery,
  } = req.body;

  // Debug: Log the received departureTime and its readable value
  if (departureTime) {
    console.log('Received departureTime (UNIX):', departureTime, '| Date:', new Date(departureTime * 1000).toString());
  } else {
    console.log('No departureTime received');
  }

  if (!location1 || !location2) {
    return res.status(400).json({ error: "Please provide both locations." });
  }

  // "Something else": a free-text request instead of one of the fixed categories
  const customQuery = placeType === "custom"
    ? String(searchQuery || "").replace(/\s+/g, " ").trim().slice(0, 80)
    : "";
  if (placeType === "custom" && customQuery.length < 2) {
    return res.status(400).json({ error: "Please say what you are looking for (at least 2 letters)." });
  }

  // Up to two more people can join (C and D)
  const extras = Array.isArray(extraLocations)
    ? extraLocations.filter((l) => typeof l === "string" && l.trim()).map((l) => l.trim().slice(0, 300))
    : [];
  if (extras.length > 2) {
    return res.status(400).json({ error: "You can compare at most 4 locations." });
  }
  const locationNames = [location1, location2, ...extras];

  // Validate that the correct parameter is provided based on searchMode
  if (searchMode === 'time' && timeDifferenceMargin === undefined) {
    return res.status(400).json({ error: "timeDifferenceMargin is required when searchMode is 'time'." });
  }
  
  if (searchMode === 'distance' && searchRadius === undefined) {
    return res.status(400).json({ error: "searchRadius is required when searchMode is 'distance'." });
  }

  try {
    // 1. Geocode every location
    const allCoords = await Promise.all(locationNames.map((name) => geocodeAddress(name)));
    const missing = allCoords.findIndex((c) => !c);
    if (missing !== -1) {
      return res.status(404).json({ error: `Could not find Location ${missing + 1}.` });
    }
    const [loc1Coords, loc2Coords] = allCoords;

    // 2. Find the fair centre of everyone
    const midpoint = findCenter(allCoords);

    // Determine search radius based on mode
    // For distance mode: use the provided searchRadius
    // For time mode: use a larger default radius (20km) since we'll filter by time difference
    let radiusInKm = searchMode === 'distance' ? searchRadius : 20;
    const searchRadiusMeters = radiusInKm * 1000;

    // 3. Find places near the midpoint
    const places = placeType === "custom"
      ? await findPlacesByText(midpoint, customQuery, searchRadiusMeters)
      : await findPlacesNearMidpoint(midpoint, placeType, searchRadiusMeters);

    if (places.length === 0) {
      return res.status(404).json({
        error: "No places found near the midpoint with the given criteria.",
      });
    }

    const restaurantsWithDetails = [];

    // Process places in parallel to speed up responses
    await Promise.all(
      places.map(async (place) => {
        const placeDetails = await getPlaceDetails(place.place_id);

        if (placeDetails) {
          // Calculate travel times and distances from both locations to the current place
          console.log('place details', placeDetails)
          const placeCoords = { lat: placeDetails.lat, lng: placeDetails.lon };
          const travels = await Promise.all(
            allCoords.map((from) => getTravelDetails(from, placeCoords, travelMode, departureTime))
          );

          if (travels.every(Boolean)) {
            const durations = travels.map((t) => t.duration_min);
            const distances = travels.map((t) => Number(t.distance_km));
            const timeDifference = Math.max(...durations) - Math.min(...durations);
            const distanceDifference = Math.max(...distances) - Math.min(...distances);
            const [travel1, travel2] = travels;

            restaurantsWithDetails.push({
              ...placeDetails, // Spread all fetched details
              travel_time_from_loc1_min: travel1.duration_min,
              travel_distance_from_loc1_km: travel1.distance_km,
              travel_time_from_loc2_min: travel2.duration_min,
              travel_distance_from_loc2_km: travel2.distance_km,
              time_difference_min: timeDifference,
              distance_difference_km: distanceDifference,
              loc1_lat: loc1Coords.lat, // Include original location coordinates for map
              loc1_lon: loc1Coords.lng,
              loc2_lat: loc2Coords.lat,
              loc2_lon: loc2Coords.lng,
              // Everyone (A, B and up to C, D), in order
              participants: allCoords.map((coords, i) => ({
                lat: coords.lat,
                lng: coords.lng,
                travel_time_min: travels[i].duration_min,
                travel_distance_km: travels[i].distance_km,
              })),
            });
          }
        }
      })
    );

    // Filter restaurants based on margin constraints
    let filteredRestaurants = restaurantsWithDetails;
    
    if (searchMode === "time" && timeDifferenceMargin !== undefined) {
      // Filter by time difference margin (in minutes)
      filteredRestaurants = restaurantsWithDetails.filter(
        (restaurant) => restaurant.time_difference_min <= timeDifferenceMargin
      );
    } else if (searchMode === "distance" && searchRadius !== undefined) {
      // For distance mode, searchRadius is already applied in the initial search
      // But we can also filter by distance difference if needed
      // filteredRestaurants = restaurantsWithDetails; // No additional filtering needed
    }

    // Sort the filtered restaurants based on the selected search mode
    if (searchMode === "time") {
      filteredRestaurants.sort(
        (a, b) => a.time_difference_min - b.time_difference_min
      );
    } else {
      // Default to distance if searchMode is 'distance' or any other value
      filteredRestaurants.sort(
        (a, b) => a.distance_difference_km - b.distance_difference_km
      );
    }

    if (filteredRestaurants.length === 0) {
      return res.status(404).json({
        error:
          "No suitable places found with travel details. Try adjusting the search radius or criteria.",
      });
    }

    res.json(filteredRestaurants);
  } catch (error) {
    console.error("Error in find_midway_restaurant:", error);
    res.status(500).json({ error: "An internal server error occurred." });
  }
});

// New API endpoint to proxy Google Place Photos
app.get("/api/place_photo", async (req, res) => {
  const { photoreference, maxwidth = 400 } = req.query; // Default maxwidth to 400

  if (!photoreference) {
    return res.status(400).json({ error: "Missing photoreference." });
  }

  const url = `https://maps.googleapis.com/maps/api/place/photo?maxwidth=${maxwidth}&photoreference=${photoreference}&key=${Maps_API_KEY}`;

  try {
    const response = await axios.get(url, { responseType: "arraybuffer" }); // Important for image data

    // Set the appropriate content type based on the response from Google
    // Google Photos API redirects, and the final URL's content-type might be what we need
    // Or we can assume JPEG for typical photo references.
    res.setHeader(
      "Content-Type",
      response.headers["content-type"] || "image/jpeg"
    );
    res.send(response.data);
  } catch (error) {
    console.error("Error proxying place photo:", error.message);
    // Google's API might return 404 for invalid photo references or other errors
    const statusCode = error.response ? error.response.status : 500;
    const errorMessage = error.response
      ? error.response.statusText
      : "Failed to fetch image";
    res
      .status(statusCode)
      .json({ error: `Failed to load image: ${errorMessage}` });
  }
});

// API endpoint to generate an invitation using Gemini API
app.post("/api/generate_invitation", async (req, res) => {
  const {
    place_name,
    place_address,
    travel_time_from_loc1,
    travel_time_from_loc2,
    location1_name,
    location2_name,
  } = req.body;

  if (
    !place_name ||
    !place_address ||
    !travel_time_from_loc1 ||
    !travel_time_from_loc2 ||
    !location1_name ||
    !location2_name
  ) {
    return res.status(400).json({
      error: "Missing required information for invitation generation.",
    });
  }

  const prompt = `Draft a friendly and concise invitation message for two people meeting at a midway location.
  Location 1: ${location1_name}
  Location 2: ${location2_name}
  Midway Place: ${place_name} at ${place_address}
  Travel time from ${location1_name} to ${place_name}: approximately ${travel_time_from_loc1} minutes.
  Travel time from ${location2_name} to ${place_name}: approximately ${travel_time_from_loc2} minutes.
  
  The invitation should:
  - Be warm and inviting.
  - Clearly state the name and address of the meeting place.
  - Mention the approximate travel times for both parties to show it's a convenient midway point.
  - Suggest a casual tone suitable for friends or colleagues.
  - Keep it under 100 words.
  
  Example: "Hey [Friend's Name]! How about we meet at [Place Name] ([Address])? It's roughly X mins for you and Y mins for me. Looking forward to it!"`;

  const geminiApiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${GEMINI_API_KEY}`;

  const payload = {
    contents: [{ role: "user", parts: [{ text: prompt }] }],
  };

  try {
    const geminiResponse = await axios.post(geminiApiUrl, payload, {
      headers: { "Content-Type": "application/json" },
    });

    if (
      geminiResponse.data.candidates &&
      geminiResponse.data.candidates[0] &&
      geminiResponse.data.candidates[0].content &&
      geminiResponse.data.candidates[0].content.parts &&
      geminiResponse.data.candidates[0].content.parts[0] &&
      geminiResponse.data.candidates[0].content.parts[0].text
    ) {
      const generatedText =
        geminiResponse.data.candidates[0].content.parts[0].text;
      return res.json({ invitation: generatedText });
    } else {
      console.error(
        `Unexpected Gemini API response structure:`,
        geminiResponse.data
      );
      return res.status(500).json({
        error:
          "Failed to get text from Gemini API. Unexpected response structure.",
      });
    }
  } catch (error) {
    console.error(
      `Error calling Gemini API:`,
      error.response ? error.response.data : error.message
    );
    return res.status(500).json({
      error: `Failed to connect to Gemini API: ${error.message}. Please check your API key and network connection.`,
    });
  }
});

// Health check route for Render
app.get("/", (req, res) => {
  res.status(200).send("Backend is running and healthy.");
});

app.get("/health", (req, res) => {
  res.status(200).send("OK");
});

// Start the server
app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});
