-- =====================================================================
-- Tuitly V28 — FCM tokens (secure) + native feature-flag sync
-- Idempotent: safe to run more than once. Run in Supabase SQL Editor.
-- (Replaces native-android-dropin/Tuitly_FCM_Tokens.sql — that old file can be skipped.)
-- =====================================================================

-- 1) FCM device tokens for native Android push
CREATE TABLE IF NOT EXISTS public.fcm_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE,
  platform text NOT NULL DEFAULT 'android',
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_fcm_tokens_user ON public.fcm_tokens(user_id);

ALTER TABLE public.fcm_tokens ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users manage own FCM tokens" ON public.fcm_tokens;
CREATE POLICY "Users manage own FCM tokens"
  ON public.fcm_tokens FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 2) Token registration RPC.
--    Why: token is UNIQUE. If user B logs in on a phone that user A used before, a plain upsert is
--    blocked by RLS and A would keep receiving B's notifications. This RPC moves the token to the caller.
CREATE OR REPLACE FUNCTION public.register_fcm_token(p_token text, p_platform text DEFAULT 'android')
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;
  IF p_token IS NULL OR length(p_token) < 20 OR length(p_token) > 4096 THEN
    RAISE EXCEPTION 'invalid token';
  END IF;
  INSERT INTO public.fcm_tokens (user_id, token, platform, updated_at)
  VALUES (auth.uid(), p_token, COALESCE(NULLIF(p_platform, ''), 'android'), now())
  ON CONFLICT (token) DO UPDATE
    SET user_id = auth.uid(), platform = EXCLUDED.platform, updated_at = now();
END;
$$;
REVOKE ALL ON FUNCTION public.register_fcm_token(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.register_fcm_token(text, text) TO authenticated;

-- 3) Sync the 7 native/chat flags into platform_settings (existing values always win)
UPDATE public.platform_settings
SET feature_flags = '{
  "chat_heads_quick_reply": true,
  "native_haptics": true,
  "native_back_nav": true,
  "native_local_alarms": true,
  "native_share_sheet": true,
  "native_biometric_lock": true,
  "native_apk_updater": true
}'::jsonb || COALESCE(feature_flags, '{}'::jsonb)
WHERE id = 1;

-- 4) (Optional) Announce a new Android APK — or use Admin Panel -> "Android APK Update Notice".
-- UPDATE public.platform_settings
-- SET feature_flags = feature_flags || '{"_latest_apk_version":"2.7.0","_latest_apk_url":"https://YOUR-HTTPS-APK-LINK"}'::jsonb
-- WHERE id = 1;
