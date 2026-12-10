-- ============================================================================
-- TUITLY V20 — ULTIMATE LAUNCH PATCH (Broadcast All, Featured Teachers,
--              Pro Batch Limits, All 26 Admin Feature Flags)
-- Run ONCE in Supabase Dashboard -> SQL Editor -> New Query (after V19 patch).
-- 100% Idempotent & Security-Hardened (৳0/month).
-- ============================================================================

-- 1. EXPAND ADMIN FEATURE FLAGS (All 26 toggles; preserves existing values)
UPDATE public.platform_settings
SET feature_flags = '{
  "dark_mode": true,
  "today_dashboard": true,
  "holiday_calendar": true,
  "fee_receipt": false,
  "exam_marks": false,
  "guardian_link": false,
  "teacher_nid_verify": false,
  "bn_en_toggle": true,
  "onboarding_pwa": true,
  "quick_fab_refresh": true,
  "visiting_card": true,
  "homework_tracker": false,
  "syllabus_tracker": false,
  "quick_attendance": true,
  "income_charts": true,
  "expense_tracker": false,
  "data_export": true,
  "auto_reminders": false,
  "privacy_controls": true,
  "referral_system": true,
  "image_compress": true,
  "attendance_register": true,
  "broadcast_notice": true,
  "clash_detector": true,
  "featured_teachers": false,
  "pro_limits": false
}'::jsonb || COALESCE(feature_flags, '{}'::jsonb)
WHERE id = 1;

-- 2. FEATURED TEACHER BOOST SLOT (Admin-controlled only)
ALTER TABLE public.teacher_profiles
  ADD COLUMN IF NOT EXISTS is_featured boolean NOT NULL DEFAULT false;

-- 3. BROADCAST ANNOUNCEMENT TO ALL ACTIVE BATCHES RPC
CREATE OR REPLACE FUNCTION public.broadcast_all_batches(
  p_title text,
  p_body text DEFAULT '',
  p_type text DEFAULT 'general'
)
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_clean text := NULLIF(trim(COALESCE(p_title, '')), '');
  v_tname text;
  v_batch_ids uuid[];
  v_cnt int := 0;
  v_safe_type text := CASE WHEN p_type IN ('time_change','place_change','holiday','general') THEN p_type ELSE 'general' END;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'login required'; END IF;
  IF v_clean IS NULL THEN RAISE EXCEPTION 'announcement title required'; END IF;

  SELECT array_agg(id) INTO v_batch_ids
  FROM public.batches
  WHERE teacher_id = auth.uid() AND status <> 'archived';

  IF v_batch_ids IS NULL OR cardinality(v_batch_ids) = 0 THEN
    RETURN 0;
  END IF;

  -- Pin announcement in every active batch
  INSERT INTO public.announcements(batch_id, teacher_id, type, title, body, is_pinned)
  SELECT unnest(v_batch_ids), auth.uid(), v_safe_type, v_clean, COALESCE(trim(p_body), ''), true;

  -- Notify every unique linked active student across those batches
  SELECT COALESCE(NULLIF(trim(name), ''), 'Your teacher') INTO v_tname FROM public.profiles WHERE id = auth.uid();
  WITH ins AS (
    INSERT INTO public.notifications(user_id, title, body, type)
    SELECT DISTINCT bm.student_id,
      '📢 ' || v_tname || ': ' || v_clean,
      COALESCE(NULLIF(trim(p_body), ''), 'Broadcast notice across your batch.'),
      'announcement'
    FROM public.batch_members bm
    WHERE bm.batch_id = ANY(v_batch_ids)
      AND bm.status = 'active'
      AND bm.student_id IS NOT NULL
      AND bm.student_id <> auth.uid()
    RETURNING 1
  )
  SELECT count(*)::int INTO v_cnt FROM ins;

  RETURN cardinality(v_batch_ids);
END $$;

REVOKE ALL ON FUNCTION public.broadcast_all_batches(text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.broadcast_all_batches(text, text, text) TO authenticated;
