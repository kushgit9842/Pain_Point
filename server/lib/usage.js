// Counts every call made to Google and estimates what it would cost, so you can see
// daily usage, and stops calling Google if a daily spending limit is reached.
//
// Numbers live in memory: they reset when the server restarts. Google's own
// console (APIs & Services, Billing) is the permanent record. The prices below are
// LIST prices per 1,000 calls and are only estimates: they ignore Google's free
// monthly allowance, and Google changes prices, so confirm them on Google's price
// list. Override any of them with the USAGE_PRICES environment variable, for
// example USAGE_PRICES='{"photo":5,"nearby":30}'.
import { AppError } from './errors.js';

const DEFAULT_PRICES = {
  geocode: 5,
  reverse_geocode: 5,
  autocomplete: 2.83,
  nearby: 32,
  text_search: 32,
  details: 25,
  directions: 10, // 5 without live traffic, 10 with it; the higher figure is used
  photo: 7,
};

function loadPrices() {
  try {
    return { ...DEFAULT_PRICES, ...JSON.parse(process.env.USAGE_PRICES || '{}') };
  } catch {
    return DEFAULT_PRICES;
  }
}

const PRICES = loadPrices();
// Two separate daily budgets in US dollars (0 = no limit). Searches have their own budget so
// that a flood of anonymous requests (address suggestions, photos, current-location lookups,
// none of which need an account) can never use up the money that paying customers' searches need.
const DAILY_COST_LIMIT = Number(process.env.DAILY_COST_LIMIT_USD ?? 4); // searches and place details
const DAILY_PUBLIC_COST_LIMIT = Number(process.env.DAILY_PUBLIC_COST_LIMIT_USD ?? 1.5); // anonymous endpoints
const PUBLIC_APIS = new Set(['autocomplete', 'reverse_geocode', 'photo']);

const startedAt = new Date().toISOString();
const days = new Map(); // 'YYYY-MM-DD' -> { calls, cacheHits, searches }

const today = () => new Date().toISOString().slice(0, 10);

function bucket() {
  const key = today();
  if (!days.has(key)) {
    days.set(key, { calls: {}, cacheHits: {}, searches: 0 });
    // keep about two months of history
    while (days.size > 62) days.delete(days.keys().next().value);
  }
  return days.get(key);
}

const costOf = (calls, only = () => true) =>
  Object.entries(calls).filter(([api]) => only(api)).reduce((sum, [api, n]) => sum + ((PRICES[api] ?? 0) * n) / 1000, 0);

export const usage = {
  // Called before every Google request. Throws when that kind of request has used up today's budget.
  assertBudget(api) {
    const isPublic = PUBLIC_APIS.has(api);
    const limit = isPublic ? DAILY_PUBLIC_COST_LIMIT : DAILY_COST_LIMIT;
    if (limit > 0 && costOf(bucket().calls, (a) => PUBLIC_APIS.has(a) === isPublic) >= limit) {
      throw new AppError(
        503,
        'DAILY_LIMIT',
        isPublic
          ? 'Address suggestions and photos are paused for today because of heavy use. Searching still works.'
          : 'Midway has reached its daily limit for map lookups. Please try again tomorrow.'
      );
    }
  },
  track(api) {
    const b = bucket();
    b.calls[api] = (b.calls[api] || 0) + 1;
  },
  cacheHit(name) {
    const b = bucket();
    b.cacheHits[name] = (b.cacheHits[name] || 0) + 1;
  },
  search() {
    bucket().searches += 1;
  },
  summary() {
    bucket(); // make sure today appears even before the first call
    const round = (n) => Math.round(n * 100) / 100;
    const perDay = [...days.entries()].map(([date, d]) => ({
      date,
      searches: d.searches,
      googleCalls: d.calls,
      totalGoogleCalls: Object.values(d.calls).reduce((a, b) => a + b, 0),
      cacheHits: d.cacheHits,
      estimatedListPriceUsd: round(costOf(d.calls)),
      estimatedUsdPerSearch: d.searches ? round(costOf(d.calls) / d.searches) : null,
    }));
    return {
      note: 'Estimates at list price, before Google\'s free monthly allowance. Counts reset when the server restarts; Google\'s console keeps the permanent record.',
      serverStartedAt: startedAt,
      dailyCostLimitUsd: DAILY_COST_LIMIT,
      dailyPublicCostLimitUsd: DAILY_PUBLIC_COST_LIMIT,
      pricesPer1000: PRICES,
      today: perDay[perDay.length - 1],
      days: perDay.reverse(),
    };
  },
};
