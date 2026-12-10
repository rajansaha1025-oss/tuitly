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
