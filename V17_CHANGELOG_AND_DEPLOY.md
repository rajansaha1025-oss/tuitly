# Tuitly V17 — Changelog & Deploy

## Fixed (from V16 review)
1. XSS: 17 inline-handler sites switched to `jsq()` (user/batch names, invite fields, file_url).
2. Webhook secret removed from repo file (rotate it — the old one was exposed). Edge Function now fails closed.
3. Missing SQL hardening merged: seat limit, unique active membership, avatar MIME allowlist, anon EXECUTE revoked, teacher-only account linker.
4. SW: only successful responses cached, offline fallback for deep links; manifest `id/scope/lang`; stale docs fixed.

## New: Schedule / Class Hisab
See master prompt §4 V17. Files: `js/schedule-utils.js`, Classes tab + Schedule page + student cards in `app.js`, 4 RPCs in the V17 SQL.

## Deploy order
1. Supabase SQL Editor: run `Tuitly_V17_Hardening_and_Schedule_Patch.sql` (after V6→V15 patch).
2. Generate a NEW secret. Edge Functions → Secrets: set `PUSH_WEBHOOK_SECRET`. Redeploy `send-push` with the new .ts.
   Put the same secret in `Tuitly_V15_Push_Webhook_Security.sql` (local copy only), run it. Insert a test notification → push should arrive.
3. Upload app.js, index.html, sw.js, manifest.webmanifest and the whole `js/` folder to GitHub Pages.
4. Test: open a batch → Classes → Postpone one class, Class Off another, Undo one; check student account sees the status.

## Tests
`node tests/schedule.test.mjs` (pure schedule logic) and `node --check` on every .js file.
