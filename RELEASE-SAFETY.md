# Outlaw Gospels Live — Release Safety

Built after the 2026-12-30 buyer-path failures: dead buttons/Send, Settings
Close/Esc doing nothing, Settings cards taking over the front screen, Local AI
Test hanging, Local chat disagreeing with Test, silent Connect, and stale
cached pages.

## The gate (blocks deploy)

`node tests/release-check.mjs` runs automatically:

- **Vercel:** wired as `buildCommand` in `vercel.json`. If any check fails,
  the build fails and that version does not deploy.
- **By hand:** `npm test` before pushing.
- A GitHub Actions workflow file is prepared locally, but the GitHub
  integration was refused permission to create workflow files (403), so it
  is not in the repo yet. The Vercel build gate above is the active blocker.

It checks: every inline script parses; required buttons/inputs exist once;
Send/Enter, Close, Esc, and scrim paths exist with visible feedback; the
front screen can only show Queue + Live Feed Preview + Show Assistant
(Seller Tools only in Seller Live); Local Test and chat share
`resolveLocalConnection` (same helper proxy + exact installed model) with
10-second test and 120-second chat timeouts; Connect/Test plain-word
feedback; buyer self-check and Quick Fixes present; build marker and
no-cache headers present; no published Square/Stripe payment link.

## Buyer first-open self-check

On first open of each Hub version, buyers see **Hub Self-Check**: plain
green ✓ / red ! rows for page errors, clean front screen, Send ready,
Settings/Backdrop/Close ready, Settings opens and Esc + Close return,
Connect always answers, Local AI (on localhost), and fresh version loaded.
All green = ready. Red names the one fix. Re-run anytime:
**Settings → Connect Your AIs → Run Hub Self-Check**.

## Fresh-version rule

Always give buyers/Mercy a fresh link ending in `?v=<commit>`. The page also
sends no-cache headers so old broken pages do not stick.

## Troubleshooting

In the Hub: **Guide → 17) If Something Looks Wrong — Quick Fixes**.
Never ask a buyer to paste keys or passwords in chat; a screenshot of the
red self-check line is enough.
