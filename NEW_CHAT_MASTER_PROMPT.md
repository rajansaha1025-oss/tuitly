# TUITLY — Master Project Handoff (Up to V17: Security Hardened + Pro Schedule Hisab)
> **How to use in a New Chat:** Upload this ZIP (`tuitly-v17-full-handoff-pack.zip`) or attach `NEW_CHAT_MASTER_PROMPT.md` + `app.js` + `index.html` + `Tuitly_AllInOne_Patch_V6_to_V15.sql` + `Tuitly_V17_Hardening_and_Schedule_Patch.sql` in a new chat, and say:
> *"Read NEW_CHAT_MASTER_PROMPT.md and the attached Tuitly V17 files. Continue development from V17 following all rules and Banglish style."*

---

## 1. Project Overview
- **App Name:** **Tuitly** (originally Gurukul, renamed to Tuitly)
- **Purpose:** Zero-cost (**৳0/month**) Bangladesh Tuition, Batch Management & Teacher-Student Network **Web/PWA + Auto-Updating Android APK**.
- **Design System:** Emerald (`#1B4332`) & Gold (`#D9A026`) responsive mobile-first UI, pure zero-framework HTML/CSS/ES-Module JS (no build step, directly deployable to GitHub Pages).

---

## 2. Live Infrastructure & Credentials
- **Live Website / PWA URL:** `https://rajansaha1025-oss.github.io/tuitly/`
- **GitHub Frontend Repo:** `rajansaha1025-oss/tuitly`
- **GitHub Root Repo (TWA Asset Links):** `rajansaha1025-oss.github.io` (has `.well-known/assetlinks.json` + `.nojekyll`)
- **Android APK:** Generated via PWABuilder (`app.tuitly.bd`) — TWA auto-updates whenever GitHub Pages is updated and `sw.js` cache version is bumped.
- **Supabase Project URL:** `https://difghtawksyjgukngiez.supabase.co`
- **Supabase Publishable/Anon Key:** `sb_publishable_9n0q-CFJRkutcF0xQ2C8LA_-_m0MP3H`
  - **IMPORTANT:** Requires `@supabase/supabase-js@2.49.4/+esm`.
- **Developer Admin Email:** `mitulroy1111@gmail.com`
- **Keep-Alive:** `cron-job.org` daily ping to Supabase REST endpoint so free tier never pauses.
- **Auth Setup:** Google OAuth Web Client ID + Email/Password ("Confirm email" is turned OFF in Supabase Auth).
- **Web Push Setup:** Supabase Edge Function `send-push` (JWT verification OFF) + ECDSA P-256 VAPID Secrets + `pg_net` DB trigger `t_push_webhook` on `public.notifications`.
- **Monetization:** Teacher commission / Pro tier is OFF (`0%`) at launch; toggleable later from Developer Admin Panel (`platform_settings`).

---

## 3. Database Deployment Status
- **Already Deployed on Supabase:**
  1. `Tuitly_Schema_V3.sql` (24 tables, 79 Bangladesh NCTB Class 6–8, SSC 9–10, HSC 11–12 English+Bangla subjects, hardened RLS, `profile_contacts` + `profile_private`, private `chat-files` storage bucket, core RPCs: `generate_sessions`, `mark_session_missed`, `generate_fees`, `redeem_invite`, `accept_enroll_request`, `open_direct_chat`)
  2. `ADMIN_UNLOCK.sql`
  3. `Tuitly_V4_Chat_Patch.sql`
  4. `Tuitly_V5_Notif_Patch.sql`
  5. `supabase_send_push_edge_function.ts` (`send-push` Edge Function + `t_push_webhook` trigger)
- **Ready to Run (idempotent, run in this order):**
  1. `Tuitly_AllInOne_Patch_V6_to_V15.sql` (V6 → V15)
  2. `Tuitly_V17_Hardening_and_Schedule_Patch.sql` (security + schedule RPCs: `ensure_sessions`, `cancel_session`, `reopen_session`, `remove_routine`)
  3. `Tuitly_V15_Push_Webhook_Security.sql` — replace `PASTE_YOUR_NEW_SECRET_HERE` with a NEW secret (also set `PUSH_WEBHOOK_SECRET` in Edge Function secrets). NEVER commit the real secret.

---

## 4. Complete Feature Inventory (V1 → V17)
- **V1:** Emerald/Gold Dashboard, 12-hr AM/PM + Bangla time-of-day (`Vhor/Sokal/Dupur/Bikal/Sondha/Rat`), weekday dates (`Fri, 4 Dec 2026`), Notification Bell, Batch Subject Chips, Admin NCTB Subject Manager, `count_only` mode, Archive Batch, CR + Pinned Notices, Attendance, WhatsApp Reminders.
- **V2:** Bangladesh 8 Divisions → 64 Districts → Popular Areas/Thanas picker + GPS `Use Current Location` + Explore `Nearby` sorting.
- **V3:** Split-screen Pro Login/Sign-Up (Google + Email), Any-File Chat (inline Photo preview, PDF, Word, Excel, Notes up to 20 MB) + Voice Notes (`MediaRecorder` + inline `<audio>`).
- **V4:** Chat tabs (`All / Notes-PDF / Photos / Voice`), In-Chat Search, Date Dividers, Timestamps, Reply Quote, Delete, 👍❤️✅ Reactions, Quiet Mode (Admin-Only), Searchable Multi-Subject Picker in New Batch.
- **V5:** Realtime Notification Bell + Chime Sound + Chat/Payment triggers + Lock-Screen Web Push (`sw.js` push handler + `send-push` Edge Function).
- **V6:** Direct Registered Student Search & Add in Members tab, Permanent Delete Batch & Delete Member RPCs, Full Teacher Public Profile Page, Followers Count & List modal (`👥 Followers`).
- **V7:** Real Profile Photo Upload (`avatars` public bucket), Teacher academic fields (`university`, `department`, `study_status`, `subject_ids` specialist picker), Student academic fields (`class_level`, `group_name`, `institute`, `medium`, guardian info).
- **V8:** Student `Leave Batch` RPC (keeps history + notifies teacher), Teacher `Remove (Keep History)` + `Delete`, Direct `💬 Message` & `WhatsApp` on Explore Teacher Cards without joining a batch.
- **V9:** 3-tab Search (`Teachers` | `Open Batches` | `Students`) in both Teacher & Student modes + quick `+ Add to Batch` from Students search + Auto-Notify Followers on new Public Batch + `⭐ New Batches From Teachers You Follow` home feed.
- **V10:** Teacher Free Time-Slot Availability (`free_slots`), 1-Day Free Demo Class Request (`request_type = 'demo'`), Verified Student Star Ratings & Reviews (`reviews`), 1-Click Shareable Teacher Profile Link (`?teacher=<uuid>`).
- **V11:** Direct Registered Student Search & Connect right inside **New Tuition / Batch** form (offline fallback if left empty) + **Per-Day Different Time Weekly Routine Builder** (separate Start/End time per weekday + Remove slot) + **`+ Add Specific Date Class`** modal.
- **V12:** **Offline → Registered Student Account Linker** (`link_offline_member` & `search_linkable_accounts` RPCs): connect any existing offline student record to their newly registered Tuitly account from Dashboard card or Members tab with **100% schedule, attendance & fee history preserved**.
- **V13:** **In-App Message Tuition Invitation Card** (`accept_chat_invite` RPC + `[TUITLY_INVITE|batchId|inviteCode|batchName]` interactive chat bubble with 1-tap `✓ Accept & Join Tuition`) + **Convert Single Tuition → Group Batch** (`convertToBatchModal`) + **Edit Tuition/Batch Details** (`editBatchModal`).
- **V14:** **Mixed Registered + Unregistered Member Summary** + **Individual Member Fee Edit** (`✏️ Edit Fee`) + **Dual-Mode Fee Accounting** (`👤 Generate Per-Person`, `👥 + Full-Batch Fee` lump-sum using `member_id: null`, `➕ Single Student Fee`, `Edit / Discount`, and `All / Per-Person / Full-Batch / Due` filters).

---

- **V15 (Security & Housekeeping Hardening):**
  - Fixed Chat Invite Card XSS (replaced inline `onclick` interpolation with `data-*` attributes + delegated click handler + strict UUID validation).
  - Hardened `accept_chat_invite` RPC (rejects invalid invite codes instead of falling back; verifies genuine teacher-sent direct chat invite message for non-code invites).
  - Hardened `send-push` Edge Function with `x-push-secret` shared header (`PUSH_WEBHOOK_SECRET`) + included `Tuitly_V15_Push_Webhook_Security.sql`.
  - Fixed email substring enumeration in `search_registered_students`, `search_students_directory`, and `search_linkable_accounts` (exact case-insensitive email match only).
  - Fixed Explore → Students Class/Group filter bug (`setExStuCls`, `setExStuGrp` properly exported on `window`).
  - Upgraded `sw.js` to `tuitly-pro-v16` (precaches manifest & icons, navigates existing window on notification click) and bundled `Tuitly_V4_Chat_Patch.sql` + `Tuitly_V5_Notif_Patch.sql` for complete reference.

- **V16 (Modular ES Architecture + Pro UI/UX Polish):**
  - Clean zero-build native ES module split: `js/utils.js` (formatters, `toast`, accessible `ask` modal with Escape/Enter/auto-focus, `emptyState`, `skeletonView`, `errorState`) & `js/bd-locations.js` (8 Divisions, 64 Districts, Areas, GPS picker).
  - Shimmer skeleton loading state (zero-flicker 180ms threshold), graceful error state with `↻ Retry`, live Offline/Online network banner, polished empty states, `.tag.ok`/`.tag.warn` badge styling, `:focus-visible` accessibility rings, smooth fade/slide animations (with `prefers-reduced-motion` support), and `sw.js` v16 precaching `js/` modules.

- **V17 (Security completion + Pro Schedule Hisab):**
  - XSS: every inline-handler string now goes through `jsq()` (exported from `js/utils.js`). **RULE: inside `onclick="fn(...)"` ALWAYS use `${jsq(value)}`; never `'${esc(value)}'`.**
  - `Tuitly_V17_Hardening_and_Schedule_Patch.sql`: invite-join verification + seat limit, exact-email search, teacher-only linker, unique active membership, avatar MIME allowlist, RPC EXECUTE revoked from anon.
  - Edge Function `send-push` fails closed (needs `PUSH_WEBHOOK_SECRET`); secret removed from repo files.
  - **Schedule system (Classes tab, `js/schedule-utils.js` pure + unit-tested via `node tests/schedule.test.mjs`):**
    - 📅 *Standard Weekly Routine* table (week runs Sat→Fri) with per-day times, remove slot.
    - 🗓️ *Week Calendar* with ◀ This week ▶ navigation; each class shows ✅ Held / 🔁 Postponed (→ new date/time) / 🚫 Class Off (reason) / ⚠️ Missed / 🕒 Upcoming; makeup classes show "Makeup for <date>".
    - 📒 *Class Log & Hisab* per month: Held, Postponed, Class Off, Missed, Upcoming, Not-updated counts, Held-rate bar, every-class list, WhatsApp "Share Report".
    - ⏰ Past classes still `scheduled` are flagged "Needs update" (banner + card badge).
    - Actions: ✅ Held, 🔁 Postpone (specific date or end-of-routine; RPC `mark_session_missed` makeup/extend), 🚫 Class Off (`cancel_session`), ⚠️ Missed (policy skip), ↩ Undo (`reopen_session`).
    - Rolling generation: `ensure_sessions` keeps the next 30 days generated (Asia/Dhaka date) whenever a teacher opens a batch's Classes tab or the Schedule page.
    - Students see Postponed / Class Off / Makeup status on their Upcoming Classes cards.
    - Stat definition: `slots` = all classes except 'rescheduled' originals (their makeup counts instead) → Held rate = held / slots.

## 5. Critical Technical Rules & Constraints (DO NOT BREAK)
1. **Zero-Cost Strictly (৳0/month):** Never introduce paid APIs or services requiring an international credit card.
2. **No Browser Dialogs:** Never use `alert()`, `confirm()`, or `prompt()`. Always use in-page `ask()` modals and `toast()`.
3. **ESM Syntax & Window Exports:** `app.js` is loaded as `<script type="module">`. Every function called from inline HTML `onclick="..."` MUST be exported in `Object.assign(window, { ... })` at the bottom of `app.js`. Always verify with `cp app.js /tmp/check.mjs && node --check /tmp/check.mjs`.
4. **Service Worker Cache Bump:** Always bump `const C = 'tuitly-pro-vXX';` in `sw.js` on every update (current: `tuitly-pro-v17`) so GitHub Pages + PWABuilder Android APK auto-update cleanly. Never leave `sw.js` empty.
5. **Existing DB Constraints:**
   - `messages.msg_type` CHECK only allows `('text','image','pdf','file')`. Voice notes intentionally use `msg_type: 'file'` with `file_name: 'voice_note_<ts>.webm'`. In-app tuition invites use `msg_type: 'text'` with `[TUITLY_INVITE|batchId|inviteCode|batchName]` prefix.
   - `fees.member_id` is nullable (`NULL` = Full-Batch lump-sum fee, UUID = Per-Person fee).
6. **User Communication Style:**
   - Respond in warm, crisp, practical **Banglish** (Bengali in Latin script).
   - Always format dates with weekday (`Fri, 4 Dec 2026`) and 12-hour AM/PM time with Bangla time-of-day in brackets (`Vhor`, `Sokal`, `Dupur`, `Bikal`, `Sondha`, `Rat`).

---

## 6. Included Files in This Handoff Pack
- `NEW_CHAT_MASTER_PROMPT.md` — This complete master context file
- `index.html` — Current V17 frontend shell & CSS
- `app.js` — Current V17 application logic (ESM verified)
- `config.js` — Live Supabase URL & publishable key
- `manifest.webmanifest` — PWA manifest (`Tuitly`)
- `sw.js` — Service Worker (`tuitly-pro-v16`, cache cleanup + push notifications)
- `icon-192.png`, `icon-512.png` — Tuitly PWA/APK app icons
- `Tuitly_Schema_V3.sql` — Base PostgreSQL schema & RLS reference
- `Tuitly_AllInOne_Patch_V6_to_V15.sql` — Single idempotent SQL patch for V6–V15
- `Tuitly_V17_Hardening_and_Schedule_Patch.sql` — V17 security + schedule RPCs
- `js/schedule-utils.js` + `tests/schedule.test.mjs` — schedule logic + unit tests
- `V17_CHANGELOG_AND_DEPLOY.md` — what changed + deploy steps
- `supabase_send_push_edge_function.ts` — Supabase Edge Function for Web Push
- `ADMIN_UNLOCK.sql` — Developer admin promotion query

---

## 7. Planned Future Backlog (If User Requests Later)
- Fee Payment Receipt (Image / Printable PDF)
- Weekly Exam / Class Test Marks Tracker
- Homework / Assignment Tracker
- Guardian Read-Only Progress Link
- Bangla / English UI Toggle
- Chapter / Syllabus Progress Tracker
