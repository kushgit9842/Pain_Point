// Straight-line maths: distances, the fair centre of a group, and ranking places
// before spending any Google calls on them.

// Straight-line distance in metres between two coordinates
export function distanceMeters(a, b) {
  const R = 6371000;
  const rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/**
 * Fair meeting centre for 2 to 4 people.
 * Two people: the simple midpoint. Three or more: the geometric median
 * (the point with the smallest total distance to everyone), found with
 * Weiszfeld's algorithm, which is fairer than a plain average.
 */
export function findCenter(points) {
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

export const roundTo = (n, decimals) => Number(n.toFixed(decimals));

/**
 * Pick the places worth looking up in detail. Travel times cost money per place, so
 * instead of checking every place Google returned we:
 *   1. keep the 20 places whose straight-line distances to everyone are most alike
 *      (free to work out), then
 *   2. keep the `limit` best known of those (rating, weighted by how many reviews).
 */
export function pickCandidates(places, people, limit) {
  const withGap = places.map((place) => {
    const distances = people.map((p) => distanceMeters(p, place.geometry.location));
    return { place, gap: Math.max(...distances) - Math.min(...distances) };
  });
  withGap.sort((a, b) => a.gap - b.gap);

  const score = (p) => (p.rating || 0) * Math.log10((p.user_ratings_total || 0) + 10);
  return withGap
    .slice(0, 20)
    .map((x) => x.place)
    .sort((a, b) => score(b) - score(a))
    .slice(0, limit);
}
