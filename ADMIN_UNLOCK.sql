-- Run this in Supabase SQL Editor AFTER signing up once with mitulroy1111@gmail.com:
UPDATE public.profiles
SET is_developer = true
WHERE id = (SELECT id FROM auth.users WHERE email = 'mitulroy1111@gmail.com');
