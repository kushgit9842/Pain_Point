# Keeping Midway's Google costs near zero

Midway talks to Google (Maps, Places, Directions). Google gives a free monthly allowance, and
the app is built to stay inside it at low traffic. This page explains what protects you and
the few things you must set up yourself in the Google console.

## What the code already does

| Protection | What it means |
|---|---|
| **Fewer Google calls** | Only the 10 most promising places get a real travel-time lookup (was every place). Photos, reviews and opening hours load only for cards that are on screen. |
| **Caching** | Repeat searches within 15 minutes (shared links, going back and forth) cost **0** Google calls. Addresses, travel times, details and photos are cached too. |
| **Rate limits** | 12 searches a minute and 250 a day per visitor; looser limits on other endpoints. |
| **Input checks** | Only known place types, travel modes, sensible distances and short texts are accepted. Anything else is refused before Google is called. |
| **Closed endpoints** | Photos and invitations only accept expected values. Only the real website (and localhost) may call the API from a browser. |
| **Daily spending stop** | When today's estimated Google cost reaches a limit, the server stops calling Google and shows a friendly "try again tomorrow". |
| **Usage report** | A private page of today's Google calls and estimated cost (see below). |

Typical cost of one brand-new search: about 2 address lookups, 1–2 place searches, 20 travel
times, then about 4 details and 16 photos for the first page of cards. The same search again is free.

## Things you do in the Google Cloud console (about 15 minutes)

Open https://console.cloud.google.com and pick your project.

### 1. Use two keys (recommended)

The website's key is visible to anyone who views the page source, so it must be locked to your
site. The server's key stays private on the server and has different limits.

1. **APIs & Services → Credentials → Create credentials → API key.** Name it `midway-browser`.
   - *Application restrictions:* **Websites**, then add
     `https://midwaymeet.vercel.app/*` and `http://localhost:5173/*`
     (add your custom domain and any Vercel preview address here too).
   - *API restrictions:* **Restrict key**, tick **Maps JavaScript API** and **Places API**.
   - Put this key in **Vercel → Settings → Environment Variables → `VITE_GOOGLE_MAPS_API_KEY`**, then redeploy.
2. Create a second key named `midway-server`.
   - *Application restrictions:* **None** (Render's address changes, so it can't be locked to an IP).
   - *API restrictions:* **Restrict key**, tick **Geocoding API**, **Places API** and **Directions API**.
   - Put it in **Render → Environment → `VITE_GOOGLE_MAPS_API_KEY`** (same variable name, different value).

### 2. Set daily quotas (the real hard stop)

**APIs & Services → Enabled APIs & services →** click an API **→ Quotas & System Limits**. Tick the
"per day" row, click **Edit quota**, enter a number, save. Suggested starting numbers for a few
dozen searches a day (raise them when you grow):

| API | Daily limit to set |
|---|---|
| Geocoding API | 300 |
| Directions API | 1,500 |
| Places API: Nearby Search / Text Search | 200 |
| Places API: Place Details | 500 |
| Places API: Place Photos | 2,000 |
| Places API: Autocomplete | 1,000 |
| Maps JavaScript API: Map loads | 500 |

When a limit is reached Google refuses further calls instead of charging you, and the app shows a
friendly message.

### 3. Add a budget alert

**Billing → Budgets & alerts → Create budget.** Amount **$1**, alert thresholds **50%, 90%, 100%**,
add your email. (Alerts warn you; the quotas above are what actually stop spending.)

### 4. Where to watch usage in Google's console

- **APIs & Services → Metrics:** requests per API per day (updates within minutes).
- **Billing → Reports:** cost per API (can lag by several hours).

Check Google's price list and free allowances at https://mapsplatform.google.com/pricing, since
they change.

## Settings on Render (the server)

Environment variables (all optional except the Google key):

| Variable | What it does |
|---|---|
| `VITE_GOOGLE_MAPS_API_KEY` | The **server** key from step 1. |
| `FRONTEND_URL` | Extra websites allowed to call the API, comma separated (your custom domain, preview URLs). |
| `ADMIN_TOKEN` | Turns on the private usage report. Use a long random value. |
| `DAILY_COST_LIMIT_USD` | Daily spending stop, in estimated list-price dollars (default 4, 0 = off). |
| `MAX_CANDIDATES` | Places that get travel times per search (default 10; lower = cheaper). |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Only for invitation drafting. |
| `USAGE_PRICES` | Override the estimated prices, for example `{"photo":5}`. |

## The usage report

With `ADMIN_TOKEN` set, this shows today's and recent days' Google calls, cache hits, estimated cost
and cost per search:

```
curl https://forwardmeetbackend.onrender.com/api/usage -H "x-admin-token: YOUR_TOKEN"
```

Notes: costs are **list-price estimates before Google's free allowance**, and the counters live in
the server's memory, so they reset when Render restarts or sleeps. Google's console above is the
permanent record.

## Good to know

- Render's free plan puts the server to sleep when idle, so the first search after a quiet period can
  take up to a minute. The website shows a friendly message if the server can't be reached.
- The rate limits and cache are per server. If you ever run more than one server, add a shared store
  (for example Redis) so limits and caches are shared.
