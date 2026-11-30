# Analytics with Umami (free)

Umami counts visits and actions anonymously: no cookies, no tracking across other websites.
Midway's tracking is **switched off until you add an Umami website id**, so nothing is counted
while you develop. Once it is on, the Privacy Policy and the cookie notice mention it automatically.

## Set it up (about 10 minutes)

1. Go to **https://cloud.umami.is** and create a free account (the free plan is enough to start;
   check https://umami.is/pricing for the current limits).
2. **Settings → Websites → Add website.** Name: `Midway`. Domain: `midwaymeet.vercel.app`. Save.
3. Open the website you created and copy its **Website ID** (a long code such as
   `12345678-abcd-...`). Umami also shows a tracking script; you only need the ID.
4. In **Vercel → your project → Settings → Environment Variables**, add:

   | Name | Value |
   |---|---|
   | `VITE_UMAMI_WEBSITE_ID` | the Website ID from step 3 |
   | `VITE_UMAMI_DOMAINS` | *(optional)* your site address(es), comma separated. Default: `midwaymeet.vercel.app`. Add a custom domain here later. |
   | `VITE_UMAMI_SCRIPT_URL` | *(optional)* only if you host Umami yourself. Default: `https://cloud.umami.is/script.js` |

5. **Redeploy** (Vercel → Deployments → Redeploy). The ID is built into the site, so a redeploy is needed.
6. Open your live site, click around, then look at the Umami dashboard. Visits show within a minute.

Only visits to the domains you listed are counted, so your own testing on localhost is ignored.

## What is counted

Page views (the web address **without** the part after `?`, because that part holds the searched
locations) plus these actions. None of them contain addresses or anything a person typed.

| Action | Extra facts recorded |
|---|---|
| `search_results` | place type, number of results, number of people, distance or time mode, travel mode |
| `search_no_results` | place type, number of people |
| `search_error` | a short reason such as `network` or `RATE_LIMITED` |
| `place_opened` | place type |
| `directions`, `book_cab`, `add_to_calendar`, `share_place`, `copy_phone` | nothing |
| `share_results` | nothing |
| `filters_opened` | nothing |
| `sort_changed` | which sort |
| `map_view_toggled` | `map` or `list` (phones) |
| `use_location`, `try_example`, `recent_search_used` | nothing |

In Umami, open **Events** to see these, and **Overview** for visitors, countries and devices.

Handy questions it answers: how many searches a day, which place types are popular, how often a
search finds nothing, whether people tap Directions, and whether visitors come from phones.

## Privacy rules (please keep them)

- Never add an event that sends an address, a name, a typed search or a phone number.
- Add events with `track("name", { ... })` from `client/src/utils/analytics.js`.
- The script honours the browser's Do Not Track setting.
- If you stop using Umami, remove the Vercel variable; the Privacy Policy text reverts on its own.

## Want to host Umami yourself?

Umami is open source (https://umami.is/docs). Self-hosting needs a small server and a database,
so it is more work than the cloud plan. If you do it, set `VITE_UMAMI_SCRIPT_URL` to your
own `script.js` address and use your own Website ID.
