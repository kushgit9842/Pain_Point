// Sorting of the venue list shown in the sidebar and on the map.
//
// Google gives each place a price level from 1 (cheap) to 4 (expensive), but only
// for some places: cafes and restaurants mostly have one, hotels and parks do not.
// Price sorting therefore only works when price data exists.

export const SORT_OPTIONS = [
  { id: 'default', label: 'Default order' },
  { id: 'price_asc', label: 'Price: low to high' },
  { id: 'price_desc', label: 'Price: high to low' },
  { id: 'reviews', label: 'Most reviewed' },
];

export const DEFAULT_SORT = 'default';

// Links shared before the rename used these ids
const LEGACY_SORT_IDS = { budget_asc: 'price_asc', budget_desc: 'price_desc' };

// Turn a value from a shared link into a valid sort id
export const parseSort = (value) => {
  const id = LEGACY_SORT_IDS[value] || value;
  return SORT_OPTIONS.some((o) => o.id === id) ? id : DEFAULT_SORT;
};

export const isPriceSort = (sortBy) => sortBy === 'price_asc' || sortBy === 'price_desc';

export const hasPrice = (v) => v.price_level !== undefined && v.price_level !== null;

// Does any place in the list have a price? Decides whether price sorting can work.
export const anyPriceAvailable = (venues) => venues.some(hasPrice);

// Places with no price are always listed last, whichever way the price is sorted
const byPrice = (direction) => (a, b) => {
  const pa = hasPrice(a);
  const pb = hasPrice(b);
  if (pa !== pb) return pa ? -1 : 1;
  if (pa && a.price_level !== b.price_level) {
    return direction === 'asc' ? a.price_level - b.price_level : b.price_level - a.price_level;
  }
  // same price: more reviewed first
  return (b.user_ratings_total ?? 0) - (a.user_ratings_total ?? 0);
};

// Most reviews first; places without reviews last. Ties go to the better rating.
const byReviews = (a, b) =>
  (b.user_ratings_total ?? 0) - (a.user_ratings_total ?? 0) ||
  (b.rating ?? 0) - (a.rating ?? 0);

export function applyVenueView(venues, sortBy) {
  const list = [...venues];
  if (sortBy === 'price_asc') return list.sort(byPrice('asc'));
  if (sortBy === 'price_desc') return list.sort(byPrice('desc'));
  if (sortBy === 'reviews') return list.sort(byReviews);
  return list; // default: the order the server returned
}
