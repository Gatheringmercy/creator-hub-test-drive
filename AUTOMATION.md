# Outlaw Gospels Live — automation wiring

Live test-drive: https://creator-hub-test-drive.vercel.app
Supabase project: https://gwdedjfuazpiahhypmwl.supabase.co
Dashboard: https://supabase.com/dashboard/project/gwdedjfuazpiahhypmwl

## Status honesty
Automated pay-to-skip is NOT live until: (1) `supabase/schema.sql` is run in Supabase SQL Editor,
(2) Vercel env vars below are set and redeployed, and (3) a real/test payment webhook confirms
and bumps a queue entry. Do not claim automation in a sales demo before that test passes.

## Vercel env vars (Settings > Environment Variables, then redeploy)
- `SUPABASE_URL` = https://gwdedjfuazpiahhypmwl.supabase.co
- `SUPABASE_ANON_KEY` = Supabase Settings > API > anon public
- `SUPABASE_SERVICE_ROLE_KEY` = Supabase Settings > API > service_role (server-only, never in browser/chat/git)
- `HOST_ADMIN_TOKEN` = host-chosen secret for PATCH /api/queue
- `PAYMENT_WEBHOOK_SECRET` = shared secret for generic/Square bridge webhooks
- Optional Stripe: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_BANDIT_BOOST`, `STRIPE_PRICE_THRONE`
- Optional manual links: `CHECKOUT_URL_BANDIT_BOOST`, `CHECKOUT_URL_THRONE`, `CHECKOUT_URL_TIP`

## API
- `GET /api/queue` — now_playing, auto-sorted up_next (Throne paid time > Bandit Boost paid time > Free FIFO), cohost, top5
- `POST /api/queue` — song submit (paid tiers start `pending_payment`), `{type:"cohost"}`, `{type:"vote"}`
- `PATCH /api/queue` — host status change, header `x-host-token`
- `POST /api/checkout` — creates pending payment, returns Stripe Checkout or host link
- `POST /api/webhook/payment` — Stripe signature or `x-webhook-secret`; idempotent confirm, auto-bump, Top 5 points

## Tables
hosts, sessions, song_queue, cohost_queue, votes, payments, top5_leaderboard — see `supabase/schema.sql`.
RLS: public read queue/votes/top5, public insert votes, payments service-role only. Realtime enabled on queue/votes/top5.
