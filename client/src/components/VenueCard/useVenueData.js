import { useEffect, useMemo, useState } from "react";

const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:8080";

// Photos go through our server so the Google key stays private and photos are cached.
export const photoUrl = (reference, maxWidth) =>
  `${API_BASE_URL}/api/place_photo?photoreference=${encodeURIComponent(reference)}&maxwidth=${maxWidth}`;

// Details already loaded in this visit, so scrolling back never asks again
const detailsStore = new Map();
const inflight = new Map();

function loadDetails(placeId) {
  if (detailsStore.has(placeId)) return Promise.resolve(detailsStore.get(placeId));
  if (!inflight.has(placeId)) {
    inflight.set(
      placeId,
      fetch(`${API_BASE_URL}/api/place_details?place_id=${encodeURIComponent(placeId)}`)
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null)
        .then((details) => {
          inflight.delete(placeId);
          if (details) detailsStore.set(placeId, details); // failures are retried next time
          return details;
        })
    );
  }
  return inflight.get(placeId);
}

// Open now, and when it closes today, from Google's opening hours
function getOpenStatus(openingHours) {
  if (!openingHours || openingHours.open_now === null || openingHours.open_now === undefined) return null;
  const isOpen = Boolean(openingHours.open_now);
  const today = new Date().getDay();
  const period = openingHours.periods?.find((p) => p.open?.day === today);
  if (period?.close?.time) {
    const h = parseInt(period.close.time.substring(0, 2), 10);
    const m = period.close.time.substring(2);
    return { isOpen, closeTime: `${h % 12 || 12}:${m} ${h >= 12 ? "pm" : "am"}` };
  }
  return { isOpen };
}

/**
 * Everything a venue card shows. The basics (name, rating, price, position, travel
 * times) arrive with the search results in `locationInfo`. The extras (photos,
 * reviews, phone, opening hours) are fetched only once the card is near the screen
 * (`active`), which keeps the number of paid Google lookups small.
 */
export const useVenueData = (placeId, locationInfo, active) => {
  const [details, setDetails] = useState(() => detailsStore.get(placeId) || null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!placeId || !active || details) return undefined;
    let cancelled = false;
    loadDetails(placeId).then((result) => {
      if (cancelled) return;
      if (result) setDetails(result);
      else setFailed(true);
    });
    return () => {
      cancelled = true;
    };
  }, [placeId, active, details]);

  // Shaped like the data the card was built for
  const placeData = useMemo(() => {
    if (!locationInfo) return null;
    const lat = locationInfo.lat;
    const lng = locationInfo.lon;
    return {
      name: locationInfo.name,
      rating: locationInfo.rating,
      user_ratings_total: locationInfo.user_ratings_total,
      price_level: locationInfo.price_level,
      geometry: { location: { lat: () => lat, lng: () => lng } },
      formatted_phone_number: details?.phone || null,
      reviews: details?.reviews || [],
    };
  }, [locationInfo, details]);

  const photoUris = useMemo(
    () =>
      (details?.photo_references || []).slice(0, 4).map((reference) => ({
        thumbnail: photoUrl(reference, 200),
        fullSize: photoUrl(reference, 800),
      })),
    [details]
  );

  const openStatus = details
    ? getOpenStatus(details.opening_hours)
    : locationInfo?.open_now === null || locationInfo?.open_now === undefined
      ? null
      : { isOpen: Boolean(locationInfo.open_now) };

  return {
    placeData,
    photoUris,
    // show the placeholder until the extras have arrived (or failed)
    isLoading: Boolean(placeId) && !details && !failed,
    openStatus,
    totalPhotoCount: details?.photo_references?.length ?? 0,
  };
};
