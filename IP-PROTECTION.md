# IP Protection — Outlaw Gospels Live (honest version)

© Outlaw Gospels / Mercy. Single-host license, no resale/redistribution.
See `LICENSE`.

## What is in place now (test-drive)
- Copyright + proprietary license notice in the app header/footer,
  backdrop, guide, Settings, and repo `LICENSE`.
- License-key gate placeholder in Settings → License
  (`OG-XXXX-XXXX-XXXX`, saved on device). Test-drive never locks;
  paid builds must verify per-buyer keys **server-side** (revocable).
- Paid backdrop/sound packs: watermarked PREVIEW only in the page.
  **No raw paid assets in this repo or frontend** (verified: no media
  files ship). Licensed files unlock from hosted, license-checked
  storage per buyer — never as public static files.
- Secrets stay server-side: Supabase service-role key, payment webhook
  secret, and host token live only in Vercel env vars, never in code.
- Host-action enforcement ready: set `REQUIRE_HOST_TOKEN=1` plus a
  strong `HOST_ADMIN_TOKEN` in Vercel before selling. Host actions
  (queue PATCH, whisper/block/thanks/mode) then fail closed without
  the token — including when the token env var is missing.

## Honest limits (do not oversell)
- Anything shipped to a browser can be viewed and copied. Copyright,
  license terms, branding, and takedowns deter and remedy theft; no
  frontend trick makes theft impossible. Obfuscation only slows it.
- This test-drive repo/page is public so Mercy and testers can reach
  it. Before selling: move delivery to a private repo / per-buyer
  hosted build, keep paid assets off public hosting entirely, and
  turn on server-side license verification + `REQUIRE_HOST_TOKEN=1`.
- A license key typed into a page is only a gate if a server checks
  it. The current box is a placeholder by design.
- Names/formats (Outlaw Gospels Live, Midnight Outlaw Gospels, The
  Outlaw Jury, Top 5, Bandit Boost, Take the Throne) are claimed as
  branding; formal trademark registration is a separate legal step.
- If copied: preserve evidence (screenshots, dates, URLs), then DMCA
  takedown to the host/GitHub/Vercel and payment-processor complaint.

## Before-selling checklist
1. `REQUIRE_HOST_TOKEN=1` + strong `HOST_ADMIN_TOKEN` in Vercel.
2. Server-side per-buyer license keys (issue, verify, revoke).
3. Paid packs in license-checked storage; previews watermarked only.
4. Private delivery (no public repo for paid build/assets).
5. Square/payment link only after Mercy approves the exact version.
