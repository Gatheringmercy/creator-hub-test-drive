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

## 2026-12-30 compact UI + whisper/block/thanks
- Compact tabs (Control Room / Jury+Top 5 / Audio+Encore+BRB / Drops+Soundboard / Settings), chat always visible, no page scroll on laptop; Backdrop unchanged/clean plus Host Thanks box.
- `GET/POST /api/social` — host side-chat whisper (host-initiates default / anyone-can-request / off), viewer tracking reply by submission code, Whisper/Mute/Block/Report-Ban per person, Blocked List + unblock, audit log, Send Thanks (Velvet Rose/Gold Mic/Crown Salute/custom, +1 Top 5, backdrop alert + chime).
- Block/mute closes side-chat, removes active queue entries, blocks submit/vote/checkout/whisper with "You have been blocked from this show.", hides them from queue/Top 5/Backdrop.
- New tables in `supabase/schema.sql` (idempotent): side_chats, side_chat_messages, blocked_viewers, thanks_events, audit_log + sessions.side_chat_mode. **Re-run schema.sql once in Supabase SQL Editor** to enable live social; until then API returns schema_needed and Hub uses local fallback.
- Host social actions are token-optional in test-drive for ease; set `REQUIRE_HOST_TOKEN=1` in Vercel before selling to enforce `HOST_ADMIN_TOKEN`.

## 2026-12-30 shared Crew Room + IP protection
- Crew Room is the default and only chat mode: every docked, unmuted AI (Gemini / DeepSeek / Local / Generic) sees the same labeled shared history (persisted on device, last 60) and all answer each host message in turn, each seeing replies just given. Host mutes/unmutes any one AI from Crew Room toggles (persisted). No Talk-to / ASK ALL option.
- IP: `LICENSE` + `IP-PROTECTION.md`, copyright in header/footer/backdrop/guide, license-key gate placeholder in Settings (test-drive never locks; server-side per-buyer verification required before selling), paid packs watermarked PREVIEW only, no raw paid assets in repo/frontend.
- Host-token enforcement before selling: `REQUIRE_HOST_TOKEN=1` + strong `HOST_ADMIN_TOKEN`; queue PATCH and social host actions fail closed (503 if token env missing, 401 if wrong/absent).
- Honest limit: browser-shipped code can be copied; protection = copyright/license/branding + server secrets + license-gated paid assets + private delivery before sale. See IP-PROTECTION.md.
