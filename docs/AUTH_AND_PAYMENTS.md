# Accounts, free searches and payments

How it works: a person signs in with Google, gets **5 free searches** (once per Google account), then buys a
**Monthly** or **Yearly** plan through Razorpay. Everything is switched on by settings, so the live site
keeps working as it does today until you finish the steps below.

| Piece | What it does |
|---|---|
| Google sign-in | Proves who the person is. We never see their Google password. |
| Postgres database | Stores accounts, remaining searches, plans and payment records. |
| Razorpay | Takes the money (cards, UPI, net banking). We never see card details. |

Rollout is safe: **accounts stay OFF until both `GOOGLE_CLIENT_ID` and `DATABASE_URL` are set on the server.**
Payments stay OFF until Razorpay keys are set (sign-in and free searches still work without them).

## 1. Google sign-in (10 minutes, free)

1. Google Cloud Console → **APIs & Services → OAuth consent screen**. Choose *External*, fill the app name (Midway),
   your email, and publish it (Testing mode only allows listed test users).
2. **Credentials → Create credentials → OAuth client ID → Web application.**
3. **Authorized JavaScript origins:** `https://midwaymeet.vercel.app` and `http://localhost:5173`. (No redirect URIs needed.)
4. Copy the **Client ID**. It goes in Render as `GOOGLE_CLIENT_ID`. It is not secret.

## 2. Database (5 minutes, free)

1. Create a free Postgres at **https://neon.tech** (or Supabase). Pick a region near your Render server.
2. Copy the connection string (starts with `postgresql://`). It goes in Render as `DATABASE_URL`.
3. The tables are created automatically the first time the server starts.

## 3. Razorpay (payments)

1. Create an account at https://razorpay.com. Start in **Test mode** (no KYC needed) and use keys starting `rzp_test_`.
2. **Settings → API Keys → Generate.** Put them in Render as `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`.
3. **Settings → Webhooks → Add:** URL `https://forwardmeetbackend.onrender.com/api/billing/webhook`,
   a secret you choose (put it in Render as `RAZORPAY_WEBHOOK_SECRET`), events **payment.captured** and **order.paid**.
   The webhook credits the plan even if the buyer closes the page right after paying.
4. Test with Razorpay's test cards/UPI (see their "Test cards" docs).
5. To take real money, complete Razorpay KYC, switch to Live mode, and replace the three values with live ones.

## 4. Render environment variables

| Name | Value |
|---|---|
| `GOOGLE_CLIENT_ID` | from step 1 |
| `DATABASE_URL` | from step 2 |
| `SESSION_SECRET` | long random text (`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`) |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | from step 3 |
| `ADMIN_EMAILS` | your Google email (can use the admin tools) |
| `FREE_SEARCHES` | optional, default 5 |
| `FAIR_USE_SEARCHES_PER_DAY` | optional, default 40 |
| `PLAN_MONTHLY_PRICE/SEARCHES`, `PLAN_YEARLY_PRICE/SEARCHES` | optional price changes |
| `NODE_ENV` | `production` |

Redeploy Render. In the logs you should see `Accounts & payments: { accounts: 'ON', payments: 'ON' ... }`.
The website needs no new settings: it reads everything from `/api/config`.
Do **not** set `ALLOW_DEV_LOGIN` or `RAZORPAY_MOCK` on Render (they are ignored in production anyway).

## The rules

- A search costs 1 credit. Order spent: free, then admin-granted bonus, then plan.
- A failed search, or one with no places, **gives the credit back**.
- The exact same search again within 15 minutes is free.
- Each person is capped at `FAIR_USE_SEARCHES_PER_DAY` per day.
- Buying while a plan is running adds days and searches. No auto-renew. Unused searches expire with the plan.
- Prices come from the server; the browser cannot change what is charged. Payments are verified with the Razorpay signature.
- A payment can only ever activate one plan, even if the browser and the webhook both report it.

## Admin tools

Sign in with an email in `ADMIN_EMAILS`, then call these with the header `Authorization: Bearer <token>`
(the token is in the browser's local storage under `midway-session`):

- `GET /api/admin/stats`: users, plans sold, revenue, and today's Google usage.
- `POST /api/admin/grant` with `{ "email": "friend@gmail.com", "searches": 10 }`: gift (or remove, with a negative number) bonus searches.
- `GET /api/usage`: the Google cost estimate (also still works with `x-admin-token`).

## Try it on your computer

```powershell
cd server
$env:ALLOW_DEV_LOGIN="1"; $env:RAZORPAY_MOCK="1"; $env:FREE_SEARCHES="2"; node index.js
```

A "Test sign-in (local only)" button appears, an in-memory database is used, and "payments" succeed instantly.
Nothing is stored after the server stops.

## Before charging real money

- [ ] Add a contact email in `client/src/constants/site.js` (the Refund Policy refers to it).
- [ ] Razorpay KYC done and live keys in place.
- [ ] Check GST rules for your turnover with an accountant (prices are shown as final prices).
- [ ] Read the Privacy Policy, Terms and Refund Policy once and confirm they match how you operate.
- [ ] Watch `/api/usage` for a week and adjust prices (see PRICING_PLAN.md).
