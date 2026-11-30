// Small in-memory caches. The server runs as one long-lived process, so repeat
// requests can be answered here instead of paying Google again.
import { usage } from './usage.js';

export class TTLCache {
  constructor({ name, ttlMs, max = 500 }) {
    this.name = name;
    this.ttlMs = ttlMs;
    this.max = max;
    this.map = new Map();
  }

  get(key) {
    const entry = this.map.get(key);
    if (!entry) return undefined;
    if (entry.expires < Date.now()) {
      this.map.delete(key);
      return undefined;
    }
    // move to the end so the least recently used entry is dropped first
    this.map.delete(key);
    this.map.set(key, entry);
    return entry.value;
  }

  set(key, value, ttlMs = this.ttlMs) {
    if (this.map.size >= this.max) {
      this.map.delete(this.map.keys().next().value);
    }
    this.map.set(key, { value, expires: Date.now() + ttlMs });
  }

  get size() {
    return this.map.size;
  }
}

const inflight = new Map();

// Return the cached value, or run `producer` once and cache what it returns.
// Two people asking for the same thing at the same moment share one Google call.
// Results for which `keep` returns false (failures, empty answers) are not cached.
export async function memo(cache, key, producer, keep = (v) => v !== undefined && v !== null) {
  const hit = cache.get(key);
  if (hit !== undefined) {
    usage.cacheHit(cache.name);
    return hit;
  }
  const flightKey = `${cache.name}:${key}`;
  if (inflight.has(flightKey)) {
    usage.cacheHit(cache.name);
    return inflight.get(flightKey);
  }
  const promise = (async () => {
    try {
      const value = await producer();
      if (keep(value)) cache.set(key, value);
      return value;
    } finally {
      inflight.delete(flightKey);
    }
  })();
  inflight.set(flightKey, promise);
  return promise;
}
