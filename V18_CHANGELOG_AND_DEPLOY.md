# Tuitly V18 — Admin Feature Switches + Pro Suite

## Admin ON/OFF Feature Control (`platform_settings.feature_flags`)
Open **Admin Panel** (logged in as `mitulroy1111@gmail.com`) to turn any feature ON or OFF globally in 1 click:
- **Default ON:**
  1. `🌙 Dark Mode Toggle` — Auto + manual Light/Dark switch in header & sidebar
  2. `📅 Today's Classes Hero` — "Aajker Class" priority card at the top of Teacher & Student dashboards
  3. `🎉 Holiday Calendar (Bulk Class Off)` — 1-click Eid/Puja/Exam holiday marks all batches' classes OFF & notifies linked students
- **Default OFF (Built & Ready — Turn ON Anytime from Admin Panel!):**
  4. `🧾 Fee Payment Receipts` — Official printable/PDF receipt + 1-click WhatsApp share on paid/partial fees
  5. `📝 Exam Marks & Progress Report PDF` — Batch `Exams` tab, marks entry, auto-rank, class average, & 1-page printable Student Progress Report
  6. `👨‍👩‍👧 Guardian Read-Only Portal Link` — Secure login-free `?guardian=<token>` link for parents (attendance, upcoming classes, fees, exams) with copy, WhatsApp share & link rotation
  7. `🪪 Teacher NID / Certificate Verification` — Teacher uploads NID/Varsity ID into private `verification-docs` bucket; Admin reviews & clicks Approve ✔ or Reject

## Deploy Steps (2 Minutes)
1. **Supabase SQL Editor:** Run `Tuitly_V18_FeatureFlags_and_ProSuite.sql` once (after V17 patch).
2. **GitHub Pages (`rajansaha1025-oss/tuitly`):** Upload & replace `index.html`, `app.js`, `sw.js`, and the `js/` folder (including new `js/v18-features.js`). Keep `config.js` untouched.
