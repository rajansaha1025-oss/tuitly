# Tuitly V28-5 — Fixes & Deploy Checklist

## What changed
**Security**
- `PUSH_DEPLOY_GUIDE.txt`: the real VAPID **private key was written in plain text** — removed. Rotate the keys (guide step 2).
- `ADMIN_UNLOCK.sql`: placeholder email. `send-push`: no hardcoded email.
- Edge Function now needs only secrets from Supabase (never from repo files).
- FCM token table: new RPC `register_fcm_token` (shared-phone safe) + token removed on sign-out (stops a logged-out phone getting that user's notifications).
- APK update bar: version + `https://` link validated before being injected into the page.

**Bugs fixed**
- Admin "Save Feature Switches" **overwrote the whole `feature_flags` JSON** → hidden keys (`_latest_apk_*`) were wiped. Now preserved.
- `send-push` had **no FCM sender** (only Web Push), so Android native push could never be delivered. Added FCM HTTP v1 (data-only, HIGH priority, auto-clean dead tokens).
- Lock-screen **Direct Reply** never had a login token (nothing saved it). Web app now stores it through `@capacitor/preferences`; Kotlin reads it (skips when expired).
- Native repo: `DirectReplyReceiver.kt` stray copy had a broken string literal → synced with the fixed drop-in.
- CI: `versionCode` was always `1` (Play Store rejects updates) → now = GitHub run number, `versionName` = `package.json` version (so the in-app update bar can compare versions).
- **Repeated login after closing the app:** login session is now mirrored into Android SharedPreferences (`durableAuthStorage` in `js/native-bridge.js`, used by the Supabase client) and restored if WebView storage was wiped. Needs the new APK build (plugin `@capacitor/preferences`); web/PWA unchanged.
- 7 native flags missing from DB defaults → synced.

**New**
- Admin Panel card **🚀 Android APK Update Notice** (version + https download link).
- `Tuitly_V28_FCM_and_Flags_Sync.sql`, updated `NEW_CHAT_MASTER_PROMPT.md` (V28-5), `.gitignore` (native repo).

## Deploy (in this order)
1. **Rotate VAPID keys** → `npx web-push generate-vapid-keys` → put the PUBLIC key in `app.js` (`VAPID_PUBLIC_KEY`) and both keys in Supabase Edge Secrets.
2. Supabase SQL Editor → run `Tuitly_V28_FCM_and_Flags_Sync.sql`.
3. Firebase Console → Project settings → Service accounts → *Generate new private key* → paste the whole JSON into Supabase secret `FCM_SERVICE_ACCOUNT`.
4. Supabase → Edge Functions → `send-push` → paste new `supabase_send_push_edge_function.ts` → Deploy (Verify JWT OFF).
5. GitHub Pages repo: upload `app.js`, `sw.js`, `js/native-bridge.js` (+ docs). Web + installed APKs update automatically.
6. Native repo: upload changed files, then run **Actions → Build Tuitly Android APK & AAB** (needed once, because of the new `@capacitor/preferences` plugin and Kotlin change).
7. On GitHub (native repo) **delete** `build/` and `local.properties` if they still exist (they are now in `.gitignore`).

## Test
- Web: send a chat message → push arrives (`send-push` log shows `{"web":1,"fcm":0}`).
- Android: log in, close the app, message from another account → notification with Reply button (log shows `fcm:1`).
- Reply from lock screen → message appears in chat (works while the login token is fresh; otherwise it asks to open the app).
- Admin → save switches → APK Update Notice values still there.
