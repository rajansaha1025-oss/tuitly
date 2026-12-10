# Tuitly V19 — Mega Pro Suite (All 20 Admin-Switchable Features + PWABuilder APK Ready)

## All 20 Features Controlled from Admin Panel (`🎛️ App Feature Switches`)
- **Default ON (Active Immediately):**
  1. 🌙 Dark Mode Toggle
  2. 📅 Aajker Class (Today's Classes) Hero
  3. 🎉 Holiday Calendar (Bulk Class Off)
  4. 🇧🇩 Bangla / English (`বাংলা / EN`) Instant Switch
  5. 🚀 First-Time Onboarding Slides + PWA Install Banner *(auto-hidden inside PWABuilder Android APK!)*
  6. ⚡ Pull-to-Refresh + Quick Teacher `+` FAB
  7. 🪪 Branded Teacher Digital Visiting Card (HD PNG Download)
  8. ✅ 1-Tap "All Present" Attendance + Absent WhatsApp Alert
  9. 📊 Monthly Income vs Due Visual Chart
  10. 📥 Fee Ledger CSV Export + Full Account JSON Backup
  11. 🔒 Teacher Phone/WhatsApp Privacy Controls (`Everyone / Enrolled / Hidden`)
  12. 🎁 Referral Invite Link (`?ref=<code>`) & Tracking
- **Default OFF (Built & Ready — Flip ON Anytime from Admin Panel!):**
  13. 🧾 Fee Payment Receipts (PDF / WhatsApp)
  14. 📝 Exam Marks & 1-Page Progress Report PDF
  15. 👨‍👩‍👧 Guardian Read-Only Portal Link (`?guardian=<token>`)
  16. 🪪 Teacher NID / Certificate Verification Upload & Admin Approve
  17. 📘 Homework / Assignment Tracker
  18. 📖 Syllabus / Chapter Progress Tracker
  19. 💸 Expense & Net Profit Tracker
  20. ⏰ Smart Auto-Reminder Cron Engine (`supabase_auto_reminder_edge_function.ts`)

## Deploy Steps (PWABuilder APK Auto-Updates Automatically!)
1. **Supabase SQL Editor:** Run `Tuitly_V18_FeatureFlags_and_ProSuite.sql` then `Tuitly_V19_MegaPro_Patch.sql`.
2. **GitHub Pages (`rajansaha1025-oss/tuitly`):** Replace `index.html`, `app.js`, `sw.js` and upload the full `js/` folder (`utils.js`, `bd-locations.js`, `schedule-utils.js`, `v18-features.js`, `i18n.js`, `v19-features.js`). Keep `config.js` & `manifest.webmanifest` untouched!
3. **PWABuilder Android APK:** Because your APK is a TWA pointing to `https://rajansaha1025-oss.github.io/tuitly/` and `sw.js` bumped to `tuitly-pro-v19`, you do NOT need to rebuild your APK — users automatically get V19 next time they open the app!
