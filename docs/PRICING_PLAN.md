# Pricing plan

| Plan | Price | Searches | Valid | Per search |
|---|---|---|---|---|
| Free | ₹0 | 5, once per Google account | no expiry | n/a |
| Monthly | ₹99 | 40 | 30 days | about ₹2.5 |
| Yearly | ₹749 | 600 | 365 days | about ₹1.25 (37% cheaper than 12 months of Monthly = ₹1,188) |

One-time payments, no auto-renewal. Buying again adds time and searches. Searches that fail or find nothing are not
charged, and repeating the same search within 15 minutes is free.

## Why this shape

- **5 free searches** is enough to see the value without giving away much; one set per Google account limits repeat free use.
- **Monthly** suits someone planning a few meet-ups. **Yearly** rewards regular users and brings money in up front.
- A **search quota** (not "unlimited") protects you, because every search costs real money at Google.
- No automatic renewal: simpler, fewer disputes, no recurring-payment compliance work. The trade-off is that people must
  re-buy, so expect some drop-off.

## Be honest about the cost

At Google's list prices, a search with travel times and photos can cost roughly **₹15 to ₹40** (see COST_AND_SAFETY.md and
`/api/usage`), before Google's free monthly credit. The prices above are **starting points that can lose money** if
every search costs the high end. Before promoting this widely:

1. Look at `/api/usage` after a week of real use and note the average cost per search.
2. Revenue per search must be higher than cost per search **plus** Razorpay's fee (about 2% plus GST) **plus** tax.
3. If it is not, change one of these on Render (no code needed) and redeploy:
   `PLAN_MONTHLY_PRICE`, `PLAN_MONTHLY_SEARCHES`, `PLAN_YEARLY_PRICE`, `PLAN_YEARLY_SEARCHES`, `FREE_SEARCHES`.
   Fewer places per search is the other lever: `MAX_CANDIDATES` (6 is noticeably cheaper than 10).

Rough break-even: at ₹2.5 per search you only break even if a search costs under about ₹2. Real costs are likely higher, so
the quotas or prices probably need to move, for example 10 searches for ₹99 (about ₹10 each).
Pick the numbers from your own data, not from this table.

Free searches cost money too: 5 free searches × cost per search × number of new sign-ups. The daily cost limit
(`DAILY_COST_LIMIT_USD`) is your safety net.

## Legal and tax reminders (not legal advice)

- GST may apply to digital services depending on your registration and turnover. Check with an accountant.
- Razorpay requires KYC and a public site with Terms, Privacy and Refund pages (all included) and a contact email.
- Keep payment records for the period required by Indian law.
