-- ============================================================================
-- TUITLY V18 -> V24 ALL-IN-ONE SUPABASE UPGRADE SCRIPT
-- Run THIS SINGLE FILE ONCE in Supabase Dashboard -> SQL Editor -> New Query.
-- Covers: V18 (Feature Flags, Receipts, Exams, Guardian Portal, NID Verify)
--       + V19 (Homework, Syllabus, Expenses, Privacy Controls, Referrals)
--       + V20 (Broadcast All, Featured Teachers, Pro Batch Limits, 26 Flags)
--       + V21-V24 (Pro Notifications, Pro Chat, Pro UI — zero extra SQL needed)
-- 100% Idempotent & Safe to re-run (৳0/month Supabase Free Tier).
-- ============================================================================


-- >>>>> BEGIN Tuitly_V18_FeatureFlags_and_ProSuite.sql <<<<<
-- ============================================================================
-- TUITLY V18 — ADMIN FEATURE FLAGS + PRO SUITE (Holiday, Receipt, Exams,
--              Guardian Portal, Teacher NID Verification)
-- Run ONCE in Supabase Dashboard -> SQL Editor -> New Query (after V17 patch).
-- 100% Idempotent & Security-Hardened (৳0/month).
-- ============================================================================

-- 1. ADMIN FEATURE FLAGS on platform_settings
-- Default ON: dark_mode, today_dashboard, holiday_calendar
-- Default OFF (Admin can flip ON anytime in 1 click): fee_receipt, exam_marks, guardian_link, teacher_nid_verify
ALTER TABLE public.platform_settings
  ADD COLUMN IF NOT EXISTS feature_flags jsonb NOT NULL DEFAULT '{
    "dark_mode": true,
    "today_dashboard": true,
    "holiday_calendar": true,
    "fee_receipt": false,
    "exam_marks": false,
    "guardian_link": false,
    "teacher_nid_verify": false
  }'::jsonb;

UPDATE public.platform_settings
SET feature_flags = '{
  "dark_mode": true,
  "today_dashboard": true,
  "holiday_calendar": true,
  "fee_receipt": false,
  "exam_marks": false,
  "guardian_link": false,
  "teacher_nid_verify": false
}'::jsonb || COALESCE(feature_flags, '{}'::jsonb)
WHERE id = 1;

-- 2. HOLIDAY CALENDAR (Bulk Class Off across Teacher's Batches)
CREATE TABLE IF NOT EXISTS public.holidays (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text NOT NULL,
  start_date date NOT NULL,
  end_date date NOT NULL,
  batch_ids uuid[],
  affected_count int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.holidays ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS hol_all ON public.holidays;
CREATE POLICY hol_all ON public.holidays FOR ALL TO authenticated
  USING (teacher_id = auth.uid() OR public.is_developer())
  WITH CHECK (teacher_id = auth.uid());

CREATE OR REPLACE FUNCTION public.apply_bulk_holiday(
  p_title text,
  p_start date,
  p_end date,
  p_batch_ids uuid[] DEFAULT NULL
)
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_cnt int := 0;
  v_tname text;
  v_clean text := NULLIF(trim(COALESCE(p_title, '')), '');
  v_affected_batches uuid[];
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'login required'; END IF;
  IF v_clean IS NULL THEN RAISE EXCEPTION 'holiday title required'; END IF;
  IF p_end < p_start THEN RAISE EXCEPTION 'end date must be on or after start date'; END IF;
  IF (p_end - p_start) > 60 THEN RAISE EXCEPTION 'holiday range cannot exceed 60 days'; END IF;

  WITH upd AS (
    UPDATE public.class_sessions cs
    SET status = 'cancelled',
        missed_policy = NULL,
        reason = 'Holiday: ' || v_clean,
        changed_by = auth.uid()
    WHERE cs.teacher_id = auth.uid()
      AND cs.status = 'scheduled'
      AND cs.session_date BETWEEN p_start AND p_end
      AND (p_batch_ids IS NULL OR cardinality(p_batch_ids) = 0 OR cs.batch_id = ANY(p_batch_ids))
    RETURNING cs.batch_id
  )
  SELECT count(*)::int, array_agg(DISTINCT batch_id)
  INTO v_cnt, v_affected_batches
  FROM upd;

  INSERT INTO public.holidays(teacher_id, title, start_date, end_date, batch_ids, affected_count)
  VALUES (auth.uid(), v_clean, p_start, p_end, p_batch_ids, COALESCE(v_cnt, 0));

  -- Notify linked active students in affected batches
  IF v_affected_batches IS NOT NULL AND cardinality(v_affected_batches) > 0 THEN
    SELECT COALESCE(NULLIF(trim(name), ''), 'Your teacher') INTO v_tname FROM public.profiles WHERE id = auth.uid();
    INSERT INTO public.notifications(user_id, title, body, type, ref_id)
    SELECT DISTINCT bm.student_id,
      'Holiday Notice: ' || v_clean,
      v_tname || ' marked classes OFF (' || to_char(p_start, 'DD Mon') ||
        CASE WHEN p_end > p_start THEN ' - ' || to_char(p_end, 'DD Mon') ELSE '' END || ') for ' || v_clean || '.',
      'schedule',
      bm.batch_id
    FROM public.batch_members bm
    WHERE bm.batch_id = ANY(v_affected_batches)
      AND bm.status = 'active'
      AND bm.student_id IS NOT NULL
      AND bm.student_id <> auth.uid();
  END IF;

  RETURN COALESCE(v_cnt, 0);
END $$;

REVOKE ALL ON FUNCTION public.apply_bulk_holiday(text, date, date, uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.apply_bulk_holiday(text, date, date, uuid[]) TO authenticated;

-- 3. EXAM / CLASS TEST MARKS TRACKER
CREATE TABLE IF NOT EXISTS public.exams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id uuid NOT NULL REFERENCES public.batches(id) ON DELETE CASCADE,
  teacher_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text NOT NULL,
  subject_id uuid REFERENCES public.subjects(id),
  exam_date date NOT NULL DEFAULT CURRENT_DATE,
  total_marks numeric(6,2) NOT NULL DEFAULT 100 CHECK (total_marks > 0),
  pass_marks numeric(6,2) NOT NULL DEFAULT 33 CHECK (pass_marks >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_exams_batch ON public.exams(batch_id, exam_date DESC);

CREATE TABLE IF NOT EXISTS public.exam_marks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id uuid NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
  member_id uuid NOT NULL REFERENCES public.batch_members(id) ON DELETE CASCADE,
  marks_obtained numeric(6,2) NOT NULL CHECK (marks_obtained >= 0),
  remark text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (exam_id, member_id)
);
CREATE INDEX IF NOT EXISTS idx_exam_marks_member ON public.exam_marks(member_id);

ALTER TABLE public.exams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_marks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS ex_sel ON public.exams;
CREATE POLICY ex_sel ON public.exams FOR SELECT TO authenticated USING (
  teacher_id = auth.uid() OR public.is_developer()
  OR EXISTS (SELECT 1 FROM public.batch_members m WHERE m.batch_id = exams.batch_id AND m.student_id = auth.uid() AND m.status = 'active')
);
DROP POLICY IF EXISTS ex_mut ON public.exams;
CREATE POLICY ex_mut ON public.exams FOR ALL TO authenticated
  USING (teacher_id = auth.uid() OR public.is_developer())
  WITH CHECK (teacher_id = auth.uid() AND public.is_batch_teacher(batch_id));

DROP POLICY IF EXISTS exm_sel ON public.exam_marks;
CREATE POLICY exm_sel ON public.exam_marks FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.exams e WHERE e.id = exam_id AND (e.teacher_id = auth.uid() OR public.is_developer()))
  OR EXISTS (SELECT 1 FROM public.batch_members m WHERE m.id = member_id AND m.student_id = auth.uid())
);
DROP POLICY IF EXISTS exm_mut ON public.exam_marks;
CREATE POLICY exm_mut ON public.exam_marks FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.exams e WHERE e.id = exam_id AND (e.teacher_id = auth.uid() OR public.is_developer())))
  WITH CHECK (EXISTS (SELECT 1 FROM public.exams e WHERE e.id = exam_id AND e.teacher_id = auth.uid()));

-- 4. GUARDIAN READ-ONLY PORTAL LINK (?guardian=<token>)
ALTER TABLE public.batch_members
  ADD COLUMN IF NOT EXISTS guardian_token text UNIQUE;

CREATE OR REPLACE FUNCTION public.get_or_create_guardian_token(p_member_id uuid, p_rotate boolean DEFAULT false)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  m public.batch_members%rowtype;
  v_tok text;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'login required'; END IF;
  SELECT * INTO m FROM public.batch_members WHERE id = p_member_id AND status = 'active';
  IF NOT FOUND THEN RAISE EXCEPTION 'active student not found'; END IF;
  IF NOT (public.is_batch_teacher(m.batch_id) OR public.is_developer()) THEN RAISE EXCEPTION 'not allowed'; END IF;

  IF m.guardian_token IS NULL OR p_rotate THEN
    v_tok := encode(gen_random_bytes(16), 'hex');
    UPDATE public.batch_members SET guardian_token = v_tok WHERE id = m.id;
    RETURN v_tok;
  END IF;
  RETURN m.guardian_token;
END $$;

REVOKE ALL ON FUNCTION public.get_or_create_guardian_token(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_or_create_guardian_token(uuid, boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_guardian_report(p_token text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_enabled boolean;
  m public.batch_members%rowtype;
  b public.batches%rowtype;
  v_tname text;
  v_att jsonb;
  v_up jsonb;
  v_fees jsonb;
  v_exams jsonb;
BEGIN
  SELECT COALESCE((feature_flags->>'guardian_link')::boolean, false) INTO v_enabled
  FROM public.platform_settings WHERE id = 1;
  IF NOT COALESCE(v_enabled, false) THEN
    RAISE EXCEPTION 'Guardian portal is currently disabled by administrator';
  END IF;

  IF length(trim(COALESCE(p_token, ''))) < 16 THEN RAISE EXCEPTION 'Invalid guardian link'; END IF;
  SELECT * INTO m FROM public.batch_members WHERE guardian_token = trim(p_token) AND status = 'active';
  IF NOT FOUND THEN RAISE EXCEPTION 'Guardian link not found or revoked'; END IF;

  SELECT * INTO b FROM public.batches WHERE id = m.batch_id;
  SELECT COALESCE(NULLIF(trim(name), ''), 'Teacher') INTO v_tname FROM public.profiles WHERE id = b.teacher_id;

  SELECT COALESCE(jsonb_agg(row_to_json(t) ORDER BY t.session_date DESC), '[]'::jsonb) INTO v_att
  FROM (
    SELECT cs.session_date, cs.start_time, cs.status AS class_status, a.status AS att_status
    FROM public.attendance a
    JOIN public.class_sessions cs ON cs.id = a.session_id
    WHERE a.member_id = m.id
    ORDER BY cs.session_date DESC LIMIT 20
  ) t;

  SELECT COALESCE(jsonb_agg(row_to_json(t) ORDER BY t.session_date ASC), '[]'::jsonb) INTO v_up
  FROM (
    SELECT cs.session_date, cs.start_time, cs.end_time, cs.status, cs.reason
    FROM public.class_sessions cs
    WHERE cs.batch_id = b.id AND cs.session_date >= (now() AT TIME ZONE 'Asia/Dhaka')::date
    ORDER BY cs.session_date ASC, cs.start_time ASC LIMIT 10
  ) t;

  SELECT COALESCE(jsonb_agg(row_to_json(t) ORDER BY t.created_at DESC), '[]'::jsonb) INTO v_fees
  FROM (
    SELECT billing_period, amount_due, discount, amount_paid, status, created_at
    FROM public.fees
    WHERE member_id = m.id
    ORDER BY created_at DESC LIMIT 12
  ) t;

  SELECT COALESCE(jsonb_agg(row_to_json(t) ORDER BY t.exam_date DESC), '[]'::jsonb) INTO v_exams
  FROM (
    SELECT e.title, e.exam_date, e.total_marks, e.pass_marks, em.marks_obtained, em.remark
    FROM public.exam_marks em
    JOIN public.exams e ON e.id = em.exam_id
    WHERE em.member_id = m.id
    ORDER BY e.exam_date DESC LIMIT 15
  ) t;

  RETURN jsonb_build_object(
    'student_name', COALESCE(m.display_name, 'Student'),
    'batch_name', b.name,
    'teacher_name', v_tname,
    'location', COALESCE(b.location, ''),
    'fee_amount', COALESCE(m.fee_amount, b.default_fee, 0),
    'attendance', v_att,
    'upcoming_classes', v_up,
    'fees', v_fees,
    'exams', v_exams
  );
END $$;

REVOKE ALL ON FUNCTION public.get_guardian_report(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_guardian_report(text) TO anon, authenticated;

-- 5. TEACHER NID / CERTIFICATE VERIFICATION UPLOAD (Private Bucket)
ALTER TABLE public.teacher_profiles
  ADD COLUMN IF NOT EXISTS verification_doc_url text,
  ADD COLUMN IF NOT EXISTS verification_status text NOT NULL DEFAULT 'none'
    CHECK (verification_status IN ('none','pending','approved','rejected')),
  ADD COLUMN IF NOT EXISTS verification_note text;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('verification-docs', 'verification-docs', false, 5242880, ARRAY['image/jpeg','image/png','image/webp','application/pdf'])
ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = 5242880, allowed_mime_types = ARRAY['image/jpeg','image/png','image/webp','application/pdf'];

DROP POLICY IF EXISTS vd_sel ON storage.objects;
CREATE POLICY vd_sel ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'verification-docs' AND ((storage.foldername(name))[1] = auth.uid()::text OR public.is_developer()));

DROP POLICY IF EXISTS vd_ins ON storage.objects;
CREATE POLICY vd_ins ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'verification-docs' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS vd_upd ON storage.objects;
CREATE POLICY vd_upd ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'verification-docs' AND (storage.foldername(name))[1] = auth.uid()::text);
-- >>>>> END Tuitly_V18_FeatureFlags_and_ProSuite.sql <<<<<


-- >>>>> BEGIN Tuitly_V19_MegaPro_Patch.sql <<<<<
-- ============================================================================
-- TUITLY V19 — MEGA PRO SUITE SQL PATCH (Homework, Syllabus, Expenses,
--              Privacy Controls, Referrals, All 20 Admin Feature Flags)
-- Run ONCE in Supabase Dashboard -> SQL Editor -> New Query (after V18 patch).
-- 100% Idempotent & Security-Hardened (৳0/month).
-- ============================================================================

-- 1. EXPAND ADMIN FEATURE FLAGS (All 20 toggles; preserves existing values)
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
  "referral_system": true
}'::jsonb || COALESCE(feature_flags, '{}'::jsonb)
WHERE id = 1;

-- 2. HOMEWORK / ASSIGNMENT TRACKER
CREATE TABLE IF NOT EXISTS public.homeworks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id uuid NOT NULL REFERENCES public.batches(id) ON DELETE CASCADE,
  teacher_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  due_date date,
  attachment_url text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_hw_batch ON public.homeworks(batch_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.homework_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  homework_id uuid NOT NULL REFERENCES public.homeworks(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  note text,
  attachment_url text,
  status text NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted','checked','redo')),
  submitted_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (homework_id, student_id)
);

ALTER TABLE public.homeworks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.homework_submissions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS hw_sel ON public.homeworks;
CREATE POLICY hw_sel ON public.homeworks FOR SELECT TO authenticated USING (
  teacher_id = auth.uid() OR public.is_developer()
  OR EXISTS (SELECT 1 FROM public.batch_members m WHERE m.batch_id = homeworks.batch_id AND m.student_id = auth.uid() AND m.status = 'active')
);
DROP POLICY IF EXISTS hw_mut ON public.homeworks;
CREATE POLICY hw_mut ON public.homeworks FOR ALL TO authenticated
  USING (teacher_id = auth.uid() OR public.is_developer())
  WITH CHECK (teacher_id = auth.uid() AND public.is_batch_teacher(batch_id));

DROP POLICY IF EXISTS hws_sel ON public.homework_submissions;
CREATE POLICY hws_sel ON public.homework_submissions FOR SELECT TO authenticated USING (
  student_id = auth.uid() OR public.is_developer()
  OR EXISTS (SELECT 1 FROM public.homeworks h WHERE h.id = homework_id AND h.teacher_id = auth.uid())
);
DROP POLICY IF EXISTS hws_stu_ins ON public.homework_submissions;
CREATE POLICY hws_stu_ins ON public.homework_submissions FOR INSERT TO authenticated
  WITH CHECK (
    student_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.homeworks h
      JOIN public.batch_members m ON m.batch_id = h.batch_id
      WHERE h.id = homework_id AND m.student_id = auth.uid() AND m.status = 'active'
    )
  );
DROP POLICY IF EXISTS hws_upd ON public.homework_submissions;
CREATE POLICY hws_upd ON public.homework_submissions FOR UPDATE TO authenticated USING (
  student_id = auth.uid()
  OR EXISTS (SELECT 1 FROM public.homeworks h WHERE h.id = homework_id AND h.teacher_id = auth.uid())
);

-- 3. SYLLABUS / CHAPTER PROGRESS TRACKER
CREATE TABLE IF NOT EXISTS public.syllabus_chapters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id uuid NOT NULL REFERENCES public.batches(id) ON DELETE CASCADE,
  teacher_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  subject_name text,
  chapter_title text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','in_progress','completed')),
  sort_order int NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_syl_batch ON public.syllabus_chapters(batch_id, sort_order, updated_at);

ALTER TABLE public.syllabus_chapters ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS syl_sel ON public.syllabus_chapters;
CREATE POLICY syl_sel ON public.syllabus_chapters FOR SELECT TO authenticated USING (
  teacher_id = auth.uid() OR public.is_developer()
  OR EXISTS (SELECT 1 FROM public.batch_members m WHERE m.batch_id = syllabus_chapters.batch_id AND m.student_id = auth.uid() AND m.status = 'active')
);
DROP POLICY IF EXISTS syl_mut ON public.syllabus_chapters;
CREATE POLICY syl_mut ON public.syllabus_chapters FOR ALL TO authenticated
  USING (teacher_id = auth.uid() OR public.is_developer())
  WITH CHECK (teacher_id = auth.uid() AND public.is_batch_teacher(batch_id));

-- 4. TEACHER EXPENSE & NET PROFIT TRACKER
CREATE TABLE IF NOT EXISTS public.teacher_expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  expense_date date NOT NULL DEFAULT CURRENT_DATE,
  category text NOT NULL DEFAULT 'Transport' CHECK (category IN ('Transport','Printing/Sheets','Room Rent','Internet/Tools','Other')),
  amount numeric(10,2) NOT NULL CHECK (amount > 0),
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_exp_teacher ON public.teacher_expenses(teacher_id, expense_date DESC);

ALTER TABLE public.teacher_expenses ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS exp_all ON public.teacher_expenses;
CREATE POLICY exp_all ON public.teacher_expenses FOR ALL TO authenticated
  USING (teacher_id = auth.uid() OR public.is_developer())
  WITH CHECK (teacher_id = auth.uid());

-- 5. TEACHER PHONE / WHATSAPP PRIVACY CONTROLS
ALTER TABLE public.teacher_profiles
  ADD COLUMN IF NOT EXISTS phone_visibility text NOT NULL DEFAULT 'enrolled'
    CHECK (phone_visibility IN ('everyone','enrolled','hidden'));

-- 6. REFERRAL / INVITE CODE SYSTEM
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS referral_code text UNIQUE,
  ADD COLUMN IF NOT EXISTS referred_by uuid REFERENCES public.profiles(id);

UPDATE public.profiles
SET referral_code = upper(substr(md5(id::text || 'tuitly'), 1, 7))
WHERE referral_code IS NULL;

CREATE OR REPLACE FUNCTION public.trg_set_referral_code()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.referral_code IS NULL THEN
    NEW.referral_code := upper(substr(md5(NEW.id::text || 'tuitly'), 1, 7));
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS t_set_referral_code ON public.profiles;
CREATE TRIGGER t_set_referral_code
  BEFORE INSERT ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.trg_set_referral_code();

CREATE OR REPLACE FUNCTION public.claim_referral(p_code text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_ref_id uuid;
  v_already uuid;
  v_my_name text;
BEGIN
  IF auth.uid() IS NULL THEN RETURN false; END IF;
  SELECT referred_by, COALESCE(NULLIF(trim(name), ''), 'A new user')
  INTO v_already, v_my_name FROM public.profiles WHERE id = auth.uid();
  IF v_already IS NOT NULL THEN RETURN false; END IF;

  SELECT id INTO v_ref_id FROM public.profiles
  WHERE upper(referral_code) = upper(trim(COALESCE(p_code, '')))
    AND id <> auth.uid() AND status = 'active';
  IF NOT FOUND THEN RETURN false; END IF;

  UPDATE public.profiles SET referred_by = v_ref_id WHERE id = auth.uid();
  INSERT INTO public.notifications(user_id, title, body, type)
  VALUES (v_ref_id, '🎁 New Referral Joined!', v_my_name || ' joined Tuitly using your invite link!', 'system');
  RETURN true;
END $$;

REVOKE ALL ON FUNCTION public.claim_referral(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_referral(text) TO authenticated;
-- >>>>> END Tuitly_V19_MegaPro_Patch.sql <<<<<


-- >>>>> BEGIN Tuitly_V20_Ultimate_Patch.sql <<<<<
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
-- >>>>> END Tuitly_V20_Ultimate_Patch.sql <<<<<

