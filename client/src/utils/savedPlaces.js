// Places a person has hearted. Kept in this browser only (local storage); only public
// place details are saved, never the addresses the person typed.
import { useSyncExternalStore } from 'react';

const KEY = 'midway-saved-places';
const MAX = 30;
const EVENT = 'midway-saved-places-changed';

let cache = null; // parsed list, so React sees the same array until something changes

function read() {
  if (cache) return cache;
  try {
    const list = JSON.parse(localStorage.getItem(KEY) || '[]');
    cache = Array.isArray(list) ? list : [];
  } catch {
    cache = [];
  }
  return cache;
}

function write(list) {
  cache = list;
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* private mode: it lasts until the tab closes */
  }
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(callback) {
  const onStorage = (e) => {
    if (e.key === KEY) { cache = null; callback(); }
  };
  window.addEventListener(EVENT, callback);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(EVENT, callback);
    window.removeEventListener('storage', onStorage);
  };
}

export const useSavedPlaces = () => useSyncExternalStore(subscribe, read, () => []);

export const isSaved = (placeId) => read().some((p) => p.place_id === placeId);

// Add the place if it is not saved, remove it if it is. Returns true when it is now saved.
export function toggleSavedPlace(venue) {
  const list = read();
  if (list.some((p) => p.place_id === venue.place_id)) {
    write(list.filter((p) => p.place_id !== venue.place_id));
    return false;
  }
  const entry = {
    place_id: venue.place_id,
    name: venue.name,
    address: venue.address || '',
    rating: venue.rating || 0,
    reviews: venue.user_ratings_total || 0,
    photo: venue.photo_references?.[0] || '',
    savedAt: Date.now(),
  };
  write([entry, ...list].slice(0, MAX));
  return true;
}

export const removeSavedPlace = (placeId) => write(read().filter((p) => p.place_id !== placeId));

export function clearSavedPlaces() {
  write([]);
}
