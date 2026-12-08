TUITLY — Zero-Cost Website + Android APK Launch Guide
1. Open supabase.com -> Create Free Project ("tuitly", Region: Singapore).
2. Open SQL Editor -> New Query -> Paste & Run Tuitly_Schema_V3.sql.
3. Open Project Settings -> API -> Copy Project URL & Anon Public Key -> Paste into config.js.
4. Create a public GitHub repo ("tuitly") -> Upload: index.html, app.js, config.js, manifest.webmanifest, sw.js, icon-192.png, icon-512.png.
5. GitHub Repo Settings -> Pages -> Branch: main -> Save -> Your Website is live!
6. Sign up once on your live website -> Run in Supabase SQL Editor:
   UPDATE public.profiles SET is_developer = true WHERE id = (SELECT id FROM auth.users WHERE email = 'YOUR_EMAIL@gmail.com');
7. Android APK: Paste your live GitHub Pages URL into pwabuilder.com -> Android -> Generate -> Download APK.
8. Keep-Alive: Add a free 3-day ping on cron-job.org to https://YOUR_PROJECT.supabase.co/rest/v1/subjects?select=id&limit=1 with header apikey: YOUR_ANON_KEY.
