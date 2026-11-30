// Sorting and filtering of the venue list shown in the sidebar and on the map.

export const SORT_OPTIONS = [
  { id: 'fairest', label: 'Fairest first' },
  { id: 'shortest', label: 'Shortest trip' },
  { id: 'rating', label: 'Top rated' },
  { id: 'reviews', label: 'Most reviewed' },
];

export const RATING_OPTIONS = [
  { value: 0, label: 'Any rating' },
  { value: 3.5, label: '3.5 and up' },
  { value: 4, label: '4.0 and up' },
  { value: 4.5, label: '4.5 and up' },
];

export const PRICE_OPTIONS = [
  { value: 0, label: 'Any price' },
  { value: 1, label: 'Budget (₹)' },
  { value: 2, label: 'Up to ₹₹' },
  { value: 3, label: 'Up to ₹₹₹' },
];

export const DEFAULT_FILTERS = { hideClosed: false, minRating: 0, maxPrice: 0 };

export const countActiveFilters = (filters) =>
  (filters.hideClosed ? 1 : 0) + (filters.minRating ? 1 : 0) + (filters.maxPrice ? 1 : 0);

const totalTrip = (v) =>
  (v.travel_time_from_loc1_min ?? 0) + (v.travel_time_from_loc2_min ?? 0);

const comparators = {
  // Smallest gap between the two people's travel times, then the shorter total trip
  fairest: (a, b) =>
    (a.time_difference_min ?? Infinity) - (b.time_difference_min ?? Infinity) ||
    totalTrip(a) - totalTrip(b),
  shortest: (a, b) => totalTrip(a) - totalTrip(b),
  rating: (a, b) => (b.rating ?? 0) - (a.rating ?? 0) || (b.user_ratings_total ?? 0) - (a.user_ratings_total ?? 0),
  reviews: (a, b) => (b.user_ratings_total ?? 0) - (a.user_ratings_total ?? 0),
};

export function applyVenueView(venues, sortBy, filters) {
  const list = venues.filter((v) => {
    // Only hide places Google says are closed; places without hours (parks, hotels) stay.
    if (filters.hideClosed && v.open_now === false) return false;
    if (filters.minRating && !(v.rating >= filters.minRating)) return false;
    // Places with no price info are kept so they don't vanish unfairly.
    if (filters.maxPrice && v.price_level !== undefined && v.price_level !== null && v.price_level > filters.maxPrice) return false;
    return true;
  });
  return list.sort(comparators[sortBy] || comparators.fairest);
}
