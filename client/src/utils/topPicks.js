// "Top rated from your last search": after a search, the best few places are kept in this
// browser only (local storage) for 7 days, and shown back on the landing page.
// Only public place details are kept (name, rating, address, photo reference).
// Never the addresses the person typed.
const KEY = 'midway-top-picks';
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const KEEP = 6;

export function saveTopPicks({ placeType, query = '', venues }) {
  try {
    const picks = (venues || [])
      .filter((v) => v.place_id && v.name && v.rating && v.business_status !== 'CLOSED_PERMANENTLY')
      // good rating AND enough reviews to trust it
      .map((v) => ({ v, score: v.rating * Math.log10((v.user_ratings_total || 0) + 10) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, KEEP)
      .map(({ v }) => ({
        place_id: v.place_id,
        name: v.name,
        address: v.address || '',
        rating: v.rating,
        reviews: v.user_ratings_total || 0,
        photo: v.photo_references?.[0] || '',
      }));
    if (picks.length < 2) return;
    localStorage.setItem(KEY, JSON.stringify({ savedAt: Date.now(), placeType, query, picks }));
  } catch {
    /* private mode or full storage: simply nothing is saved */
  }
}

export function readTopPicks() {
  try {
    const data = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!data || !Array.isArray(data.picks) || !data.picks.length) return null;
    if (Date.now() - data.savedAt > MAX_AGE_MS) {
      localStorage.removeItem(KEY);
      return null;
    }
    return data;
  } catch {
    return null;
  }
}

export function clearTopPicks() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* nothing to clear */
  }
}
