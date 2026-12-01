// The paid plans. Prices are in rupees and are the single source of truth: the website
// reads them from /api/config, and the server charges exactly these amounts (never an
// amount sent from the browser).
//
// These are STARTING numbers. Watch the real cost per search in /api/usage and adjust
// with the environment variables below or by editing this file. See docs/PRICING_PLAN.md.
const env = process.env;
const num = (value, fallback) => {
  const n = Number(value);
  return value !== undefined && value !== '' && Number.isFinite(n) && n > 0 ? n : fallback;
};

const monthly = {
  id: 'monthly',
  name: 'Monthly',
  priceRupees: num(env.PLAN_MONTHLY_PRICE, 99),
  days: 30,
  searches: Math.floor(num(env.PLAN_MONTHLY_SEARCHES, 40)),
};
const yearly = {
  id: 'yearly',
  name: 'Yearly',
  priceRupees: num(env.PLAN_YEARLY_PRICE, 749),
  days: 365,
  searches: Math.floor(num(env.PLAN_YEARLY_SEARCHES, 600)),
};

export const PLANS = { monthly, yearly };

export function getPlan(id) {
  return Object.prototype.hasOwnProperty.call(PLANS, id) ? PLANS[id] : null;
}

// What the website shows
export function publicPlans() {
  const yearlyIfMonthly = monthly.priceRupees * 12;
  return Object.values(PLANS).map((p) => ({
    id: p.id,
    name: p.name,
    priceRupees: p.priceRupees,
    pricePaise: Math.round(p.priceRupees * 100),
    days: p.days,
    searches: p.searches,
    rupeesPerSearch: Math.round((p.priceRupees / p.searches) * 100) / 100,
    // how much cheaper than paying monthly all year (yearly only)
    savePercent: p.id === 'yearly' ? Math.max(0, Math.round((1 - p.priceRupees / yearlyIfMonthly) * 100)) : 0,
  }));
}
