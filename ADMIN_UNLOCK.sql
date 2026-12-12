-- Run in Supabase SQL Editor AFTER signing up once with your admin email.
-- Replace YOUR_EMAIL@example.com with the email you signed up with.
UPDATE public.profiles
SET is_developer = true
WHERE id = (SELECT id FROM auth.users WHERE email = 'YOUR_EMAIL@example.com');
