-- ============================================================================
-- TUITLY: Final Hardened Supabase (PostgreSQL) Schema v3
-- Zero-Cost Stack (Supabase Free Tier + Private Storage + Realtime + Web Push)
-- ============================================================================
-- Includes all fixes:
--   1. Phone/WhatsApp/Address privacy hardened (removed Follow leak)
--   2. accept_enroll_request duplicate-member guard + default_fee fallback
--   3. mark_session_missed null-schedule guard + case-insensitive redeem_invite
--   4. All RPCs secured with SET search_path = public
--   5. 79 Bangladesh NCTB subjects (Class 6-8, SSC 9-10, HSC 11-12) with
--      English + Bangla names and separate HSC 1st/2nd paper rows
--   6. Safe re-run guards (IF NOT EXISTS / CREATE OR REPLACE / DROP IF EXISTS)
--
-- V3 FIXES (over v2):
--   1. enroll_requests: student insert-e status='pending' + shothik teacher force; update shudhu teacher;
--      immutable column trigger; accept_enroll_request ekhon 'accepted' age set thakleo member add kore
--   2. teacher_profiles INSERT-e is_verified/plan_tier/rating/follower fake kora jabe na
--   3. cycle_12 fee: class 'held' hole cycle_number auto-set (agey shob Cycle-1 thakto)
--   4. reviews: shudhu je student oi teacher-er batch-e chhilo
--   5. email + address alada profile_private table (shudhu nijer/developer); profile_contacts = phone + whatsapp
--   6. notification: 'held' e spam nai; teacher ke CR-er change-er notification jay
--   7. mark_session_missed: shudhu 'scheduled' class ar valid policy
--
-- HOW TO RUN (FRESH Supabase project-e. v1/v2 age run korle notun project nin):
--   1. Supabase Dashboard -> SQL Editor -> New Query -> Paste -> RUN
--   2. After signing in once, promote yourself to Developer Admin:
--      UPDATE public.profiles SET is_developer = true
--      WHERE id = (SELECT id FROM auth.users WHERE email = 'YOUR_EMAIL@gmail.com');
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ===== 1. TABLES =====

CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  name text,
  photo_url text,
  gender text,
  area text,
  roles text[] NOT NULL DEFAULT '{student}'
    CHECK (roles <@ ARRAY['teacher','student'] AND cardinality(roles) > 0),
  is_developer boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.profile_contacts (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  phone text,
  whatsapp text
);

-- Shudhu nijer + developer dekhbe (public toggle / batch shombondhe leak hobe na)
CREATE TABLE IF NOT EXISTS public.profile_private (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  email text,
  address text
);

CREATE TABLE IF NOT EXISTS public.teacher_profiles (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  bio text,
  qualification text,
  experience_years int,
  teaching_mode text DEFAULT 'both' CHECK (teaching_mode IN ('home','online','both')),
  subject_ids uuid[] DEFAULT '{}',
  levels text[] DEFAULT '{}',
  show_phone_public boolean NOT NULL DEFAULT false,
  follower_count int NOT NULL DEFAULT 0,
  rating_avg numeric(3,2) NOT NULL DEFAULT 0,
  rating_count int NOT NULL DEFAULT 0,
  is_verified boolean NOT NULL DEFAULT false,
  plan_tier text NOT NULL DEFAULT 'free' CHECK (plan_tier IN ('free','pro'))
);

CREATE TABLE IF NOT EXISTS public.student_profiles (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  class_level text,
  group_name text,
  institute text,
  guardian_name text,
  guardian_phone text
);

CREATE TABLE IF NOT EXISTS public.subjects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text UNIQUE,
  name_en text NOT NULL,
  name_bn text,
  level text NOT NULL CHECK (level IN ('6-8','9-10','hsc')),
  group_name text NOT NULL DEFAULT 'common'
    CHECK (group_name IN ('common','science','humanities','business','optional')),
  paper int CHECK (paper IN (1, 2) OR paper IS NULL),
  is_active boolean NOT NULL DEFAULT true,
  sort_order int NOT NULL DEFAULT 100
);

CREATE TABLE IF NOT EXISTS public.batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id uuid NOT NULL REFERENCES public.profiles(id),
  name text NOT NULL,
  type text NOT NULL DEFAULT 'batch' CHECK (type IN ('single','batch')),
  subject_ids uuid[] DEFAULT '{}',
  level text,
  group_name text,
  description text,
  visibility text NOT NULL DEFAULT 'private' CHECK (visibility IN ('public','private')),
  status text NOT NULL DEFAULT 'running' CHECK (status IN ('open','running','archived')),
  member_mode text NOT NULL DEFAULT 'linked_or_named'
    CHECK (member_mode IN ('linked_or_named','count_only')),
  member_count int NOT NULL DEFAULT 0 CHECK (member_count >= 0),
  seat_limit int,
  fee_type text NOT NULL DEFAULT 'monthly' CHECK (fee_type IN ('monthly','per_class','cycle_12')),
  classes_per_cycle int NOT NULL DEFAULT 12 CHECK (classes_per_cycle > 0),
  default_fee numeric(10,2) DEFAULT 0,
  fee_negotiable boolean NOT NULL DEFAULT true,
  cr_user_id uuid REFERENCES public.profiles(id),
  location text,
  mode text DEFAULT 'home' CHECK (mode IN ('home','online','both')),
  start_date date,
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- No ON DELETE CASCADE on batches/members/fees: soft-archive preserves full history
CREATE TABLE IF NOT EXISTS public.batch_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id uuid NOT NULL REFERENCES public.batches(id),
  member_type text NOT NULL DEFAULT 'named' CHECK (member_type IN ('linked','named')),
  student_id uuid REFERENCES public.profiles(id),
  display_name text,
  phone text,
  guardian_phone text,
  fee_amount numeric(10,2),
  invite_code text UNIQUE DEFAULT lower(substr(md5(random()::text || clock_timestamp()::text), 1, 8)),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived')),
  joined_at timestamptz NOT NULL DEFAULT now(),
  left_at timestamptz,
  left_reason text
);

CREATE TABLE IF NOT EXISTS public.schedules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id uuid NOT NULL REFERENCES public.batches(id),
  teacher_id uuid NOT NULL REFERENCES public.profiles(id),
  subject_id uuid REFERENCES public.subjects(id),
  days_of_week int[] NOT NULL, -- 0=Sun ... 6=Sat
  start_time time NOT NULL,
  end_time time,
  place text,
  is_active boolean NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS public.class_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  schedule_id uuid REFERENCES public.schedules(id),
  batch_id uuid NOT NULL REFERENCES public.batches(id),
  teacher_id uuid NOT NULL REFERENCES public.profiles(id),
  subject_id uuid REFERENCES public.subjects(id),
  session_date date NOT NULL,
  start_time time,
  end_time time,
  place text,
  status text NOT NULL DEFAULT 'scheduled'
    CHECK (status IN ('scheduled','held','missed','rescheduled','cancelled')),
  missed_policy text CHECK (missed_policy IN ('makeup','skip','extend')),
  is_makeup boolean NOT NULL DEFAULT false,
  rescheduled_to_session_id uuid REFERENCES public.class_sessions(id),
  cycle_number int NOT NULL DEFAULT 1,
  reason text,
  changed_by uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_session_day
  ON public.class_sessions(schedule_id, session_date) WHERE NOT is_makeup;

CREATE TABLE IF NOT EXISTS public.attendance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.class_sessions(id) ON DELETE CASCADE,
  member_id uuid NOT NULL REFERENCES public.batch_members(id),
  status text NOT NULL CHECK (status IN ('present','absent','late')),
  note text,
  marked_by uuid DEFAULT auth.uid(),
  marked_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (session_id, member_id)
);

CREATE TABLE IF NOT EXISTS public.fees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id uuid NOT NULL REFERENCES public.profiles(id),
  batch_id uuid NOT NULL REFERENCES public.batches(id),
  member_id uuid REFERENCES public.batch_members(id), -- NULL = count_only batch
  billing_period text NOT NULL,                       -- '2026-12' or 'Cycle-3'
  amount_due numeric(10,2) NOT NULL DEFAULT 0,
  amount_paid numeric(10,2) NOT NULL DEFAULT 0,
  discount numeric(10,2) NOT NULL DEFAULT 0,
  paid_member_count int NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'unpaid' CHECK (status IN ('unpaid','partial','paid')),
  due_date date,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_fee
  ON public.fees(batch_id, COALESCE(member_id, '00000000-0000-0000-0000-000000000000'::uuid), billing_period);

CREATE TABLE IF NOT EXISTS public.fee_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fee_id uuid NOT NULL REFERENCES public.fees(id),
  amount numeric(10,2) NOT NULL CHECK (amount > 0),
  method text DEFAULT 'cash' CHECK (method IN ('cash','bkash','nagad','rocket','bank','other')),
  trx_id text,
  proof_url text,
  note text,
  paid_at timestamptz NOT NULL DEFAULT now(),
  received_by uuid DEFAULT auth.uid()
);

CREATE TABLE IF NOT EXISTS public.follows (
  teacher_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  student_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (teacher_id, student_id),
  CHECK (teacher_id <> student_id)
);

CREATE TABLE IF NOT EXISTS public.enroll_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id uuid NOT NULL REFERENCES public.batches(id),
  teacher_id uuid NOT NULL REFERENCES public.profiles(id),
  student_id uuid NOT NULL REFERENCES public.profiles(id),
  message text,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','contacted','accepted','rejected','waitlisted')),
  agreed_fee numeric(10,2),
  commission_amount numeric(10,2) NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  responded_at timestamptz,
  UNIQUE (batch_id, student_id)
);

CREATE TABLE IF NOT EXISTS public.chat_rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  type text NOT NULL CHECK (type IN ('batch','direct')),
  batch_id uuid REFERENCES public.batches(id),
  user_a uuid REFERENCES public.profiles(id),
  user_b uuid REFERENCES public.profiles(id),
  UNIQUE (batch_id),
  UNIQUE (user_a, user_b)
);

CREATE TABLE IF NOT EXISTS public.messages (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  room_id uuid NOT NULL REFERENCES public.chat_rooms(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id),
  msg_type text NOT NULL DEFAULT 'text' CHECK (msg_type IN ('text','image','pdf','file')),
  body text,
  file_url text,
  file_name text,
  file_size bigint,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id uuid NOT NULL REFERENCES public.batches(id),
  teacher_id uuid NOT NULL REFERENCES public.profiles(id),
  type text NOT NULL DEFAULT 'general'
    CHECK (type IN ('time_change','place_change','holiday','general')),
  title text NOT NULL,
  body text,
  is_pinned boolean NOT NULL DEFAULT false,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text,
  body text,
  type text,
  ref_id uuid,
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  endpoint text NOT NULL UNIQUE,
  keys jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  rating smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (teacher_id, student_id)
);

CREATE TABLE IF NOT EXISTS public.platform_settings (
  id int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  app_name text NOT NULL DEFAULT 'Tuitly',
  commission_enabled boolean NOT NULL DEFAULT false,
  commission_percent numeric(4,1) NOT NULL DEFAULT 0,
  free_batch_limit int NOT NULL DEFAULT 999,
  app_notice text
);
INSERT INTO public.platform_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id),
  target_type text,
  target_id uuid,
  reason text,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','resolved')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id uuid DEFAULT auth.uid(),
  action text,
  details jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_bm_batch ON public.batch_members(batch_id);
CREATE INDEX IF NOT EXISTS idx_bm_student ON public.batch_members(student_id);
CREATE INDEX IF NOT EXISTS idx_cs_batch_date ON public.class_sessions(batch_id, session_date);
CREATE INDEX IF NOT EXISTS idx_fees_teacher_period ON public.fees(teacher_id, billing_period);
CREATE INDEX IF NOT EXISTS idx_messages_room ON public.messages(room_id, id);
CREATE INDEX IF NOT EXISTS idx_notif_user ON public.notifications(user_id, created_at DESC);

-- ===== 2. HELPER FUNCTIONS (SECURITY DEFINER — ZERO RLS RECURSION) =====

CREATE OR REPLACE FUNCTION public.is_developer() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
$$ SELECT COALESCE((SELECT is_developer FROM public.profiles WHERE id = auth.uid() AND status = 'active'), false) $$;

CREATE OR REPLACE FUNCTION public.is_teacher() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
$$ SELECT COALESCE((SELECT 'teacher' = ANY(roles) FROM public.profiles WHERE id = auth.uid()), false) $$;

CREATE OR REPLACE FUNCTION public.is_batch_teacher(b uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
$$ SELECT EXISTS (SELECT 1 FROM public.batches WHERE id = b AND teacher_id = auth.uid()) $$;

CREATE OR REPLACE FUNCTION public.is_batch_cr(b uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
$$ SELECT EXISTS (SELECT 1 FROM public.batches WHERE id = b AND cr_user_id = auth.uid()) $$;

CREATE OR REPLACE FUNCTION public.is_batch_member(b uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
$$ SELECT EXISTS (SELECT 1 FROM public.batch_members WHERE batch_id = b AND student_id = auth.uid() AND status = 'active') $$;

CREATE OR REPLACE FUNCTION public.can_access_batch(b uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
$$ SELECT public.is_batch_teacher(b) OR public.is_batch_cr(b) OR public.is_batch_member(b) $$;

CREATE OR REPLACE FUNCTION public.can_access_room(r uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
$$ SELECT EXISTS (
  SELECT 1 FROM public.chat_rooms c WHERE c.id = r AND (
    (c.type = 'direct' AND auth.uid() IN (c.user_a, c.user_b))
    OR (c.type = 'batch' AND public.can_access_batch(c.batch_id))
  )
) $$;

CREATE OR REPLACE FUNCTION public.has_studied_with(t uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
$$ SELECT EXISTS (
  SELECT 1 FROM public.batch_members m JOIN public.batches b ON b.id = m.batch_id
  WHERE m.student_id = auth.uid() AND b.teacher_id = t
) $$;

-- ===== 3. TRIGGERS =====

CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles(id, name, photo_url)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', split_part(COALESCE(NEW.email,'User'), '@', 1)),
    COALESCE(NEW.raw_user_meta_data->>'avatar_url', NEW.raw_user_meta_data->>'picture')
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.profile_contacts(user_id) VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.profile_private(user_id, email) VALUES (NEW.id, NEW.email)
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Privilege lock: non-developers cannot self-promote or unsuspend themselves
CREATE OR REPLACE FUNCTION public.protect_profile() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF pg_trigger_depth() = 1 AND auth.uid() IS NOT NULL AND NOT public.is_developer() THEN
    IF NEW.is_developer IS DISTINCT FROM OLD.is_developer OR NEW.status IS DISTINCT FROM OLD.status THEN
      RAISE EXCEPTION 'not allowed';
    END IF;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS t_protect_profile ON public.profiles;
CREATE TRIGGER t_protect_profile
  BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.protect_profile();

CREATE OR REPLACE FUNCTION public.protect_teacher() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF pg_trigger_depth() = 1 AND auth.uid() IS NOT NULL AND NOT public.is_developer() THEN
    IF NEW.is_verified IS DISTINCT FROM OLD.is_verified
       OR NEW.plan_tier IS DISTINCT FROM OLD.plan_tier
       OR NEW.follower_count IS DISTINCT FROM OLD.follower_count
       OR NEW.rating_avg IS DISTINCT FROM OLD.rating_avg
       OR NEW.rating_count IS DISTINCT FROM OLD.rating_count THEN
      RAISE EXCEPTION 'not allowed';
    END IF;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS t_protect_teacher ON public.teacher_profiles;
CREATE TRIGGER t_protect_teacher
  BEFORE UPDATE ON public.teacher_profiles FOR EACH ROW EXECUTE FUNCTION public.protect_teacher();

-- Auto-sync follower count
CREATE OR REPLACE FUNCTION public.trg_follow_count() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.teacher_profiles
  SET follower_count = (SELECT COUNT(*) FROM public.follows WHERE teacher_id = COALESCE(NEW.teacher_id, OLD.teacher_id))
  WHERE user_id = COALESCE(NEW.teacher_id, OLD.teacher_id);
  RETURN NULL;
END $$;

DROP TRIGGER IF EXISTS t_follow_count ON public.follows;
CREATE TRIGGER t_follow_count
  AFTER INSERT OR DELETE ON public.follows FOR EACH ROW EXECUTE FUNCTION public.trg_follow_count();

-- Auto-sync teacher rating avg/count
CREATE OR REPLACE FUNCTION public.trg_review_stats() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE tid uuid := COALESCE(NEW.teacher_id, OLD.teacher_id);
BEGIN
  UPDATE public.teacher_profiles
  SET rating_avg = COALESCE((SELECT ROUND(AVG(rating)::numeric, 2) FROM public.reviews WHERE teacher_id = tid), 0),
      rating_count = (SELECT COUNT(*) FROM public.reviews WHERE teacher_id = tid)
  WHERE user_id = tid;
  RETURN NULL;
END $$;

DROP TRIGGER IF EXISTS t_review_stats ON public.reviews;
CREATE TRIGGER t_review_stats
  AFTER INSERT OR UPDATE OR DELETE ON public.reviews FOR EACH ROW EXECUTE FUNCTION public.trg_review_stats();

-- Auto-create batch chat room
CREATE OR REPLACE FUNCTION public.trg_batch_room() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.chat_rooms(type, batch_id) VALUES ('batch', NEW.id)
  ON CONFLICT (batch_id) DO NOTHING;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS t_batch_room ON public.batches;
CREATE TRIGGER t_batch_room
  AFTER INSERT ON public.batches FOR EACH ROW EXECUTE FUNCTION public.trg_batch_room();

-- Auto-recalculate fee totals on payment change
CREATE OR REPLACE FUNCTION public.sync_fee() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  fid uuid := COALESCE(NEW.fee_id, OLD.fee_id);
  v_paid numeric(10,2);
  v_due numeric(10,2);
  v_disc numeric(10,2);
BEGIN
  SELECT COALESCE(SUM(amount), 0) INTO v_paid FROM public.fee_payments WHERE fee_id = fid;
  SELECT amount_due, discount INTO v_due, v_disc FROM public.fees WHERE id = fid;
  UPDATE public.fees
  SET amount_paid = v_paid,
      status = CASE
        WHEN v_paid >= GREATEST(v_due - v_disc, 0) AND v_due > 0 THEN 'paid'
        WHEN v_paid > 0 THEN 'partial'
        ELSE 'unpaid'
      END
  WHERE id = fid;
  RETURN NULL;
END $$;

DROP TRIGGER IF EXISTS t_sync_fee ON public.fee_payments;
CREATE TRIGGER t_sync_fee
  AFTER INSERT OR UPDATE OR DELETE ON public.fee_payments FOR EACH ROW EXECUTE FUNCTION public.sync_fee();

-- Batch notification helper
CREATE OR REPLACE FUNCTION public.notify_batch(p_batch uuid, p_title text, p_body text, p_type text, p_ref uuid)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO public.notifications(user_id, title, body, type, ref_id)
  SELECT DISTINCT u, p_title, p_body, p_type, p_ref FROM (
    SELECT student_id AS u FROM public.batch_members WHERE batch_id = p_batch AND status = 'active'
    UNION SELECT cr_user_id FROM public.batches WHERE id = p_batch
    UNION SELECT teacher_id FROM public.batches WHERE id = p_batch
  ) x
  WHERE u IS NOT NULL AND u <> COALESCE(auth.uid(), '00000000-0000-0000-0000-000000000000'::uuid);
$$;

CREATE OR REPLACE FUNCTION public.trg_announce() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.notify_batch(NEW.batch_id, NEW.title, NEW.body, 'announcement', NEW.id);
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS t_announce ON public.announcements;
CREATE TRIGGER t_announce
  AFTER INSERT ON public.announcements FOR EACH ROW EXECUTE FUNCTION public.trg_announce();

-- cycle_12: class 'held' hole cycle_number auto-set (proti classes_per_cycle held class-e notun cycle)
CREATE OR REPLACE FUNCTION public.trg_session_cycle() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_batch public.batches%rowtype; v_prev int;
BEGIN
  IF NEW.status = 'held' AND OLD.status IS DISTINCT FROM 'held' THEN
    SELECT * INTO v_batch FROM public.batches WHERE id = NEW.batch_id;
    IF v_batch.fee_type = 'cycle_12' THEN
      SELECT COUNT(*) INTO v_prev FROM public.class_sessions
      WHERE batch_id = NEW.batch_id AND status = 'held' AND id <> NEW.id;
      NEW.cycle_number := (v_prev / v_batch.classes_per_cycle) + 1;
    END IF;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS t_session_cycle ON public.class_sessions;
CREATE TRIGGER t_session_cycle
  BEFORE UPDATE ON public.class_sessions FOR EACH ROW EXECUTE FUNCTION public.trg_session_cycle();

-- enroll_requests: batch/teacher/student/commission kew bodlate parbe na
CREATE OR REPLACE FUNCTION public.protect_enroll() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF pg_trigger_depth() = 1 AND auth.uid() IS NOT NULL AND NOT public.is_developer() THEN
    IF NEW.batch_id IS DISTINCT FROM OLD.batch_id OR NEW.teacher_id IS DISTINCT FROM OLD.teacher_id
       OR NEW.student_id IS DISTINCT FROM OLD.student_id OR NEW.commission_amount IS DISTINCT FROM OLD.commission_amount THEN
      RAISE EXCEPTION 'not allowed';
    END IF;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS t_protect_enroll ON public.enroll_requests;
CREATE TRIGGER t_protect_enroll
  BEFORE UPDATE ON public.enroll_requests FOR EACH ROW EXECUTE FUNCTION public.protect_enroll();

-- Session change notification + 12-class cycle auto-fee trigger
CREATE OR REPLACE FUNCTION public.trg_session_change() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_batch public.batches%rowtype;
  v_held int;
  v_period text;
BEGIN
  IF (NEW.status IS DISTINCT FROM OLD.status AND NEW.status IN ('missed','rescheduled','cancelled'))
     OR NEW.session_date IS DISTINCT FROM OLD.session_date
     OR NEW.start_time IS DISTINCT FROM OLD.start_time
     OR NEW.place IS DISTINCT FROM OLD.place THEN
    PERFORM public.notify_batch(
      NEW.batch_id,
      'Class Update (' || NEW.session_date::text || ')',
      'Status: ' || NEW.status || COALESCE(' | ' || NULLIF(NEW.place, ''), '') || COALESCE(' | ' || NULLIF(NEW.reason, ''), ''),
      'session',
      NEW.id
    );
  END IF;

  -- Auto-generate fee when a cycle_12 batch completes classes_per_cycle held sessions
  IF NEW.status = 'held' AND OLD.status IS DISTINCT FROM 'held' THEN
    SELECT * INTO v_batch FROM public.batches WHERE id = NEW.batch_id;
    IF v_batch.fee_type = 'cycle_12' THEN
      SELECT COUNT(*) INTO v_held
      FROM public.class_sessions
      WHERE batch_id = NEW.batch_id AND status = 'held' AND cycle_number = NEW.cycle_number;

      IF v_held >= v_batch.classes_per_cycle THEN
        v_period := 'Cycle-' || NEW.cycle_number::text;
        IF v_batch.member_mode = 'count_only' THEN
          INSERT INTO public.fees(teacher_id, batch_id, billing_period, amount_due, due_date)
          VALUES (v_batch.teacher_id, v_batch.id, v_period, COALESCE(v_batch.default_fee, 0) * v_batch.member_count, CURRENT_DATE + 5)
          ON CONFLICT DO NOTHING;
        ELSE
          INSERT INTO public.fees(teacher_id, batch_id, member_id, billing_period, amount_due, due_date)
          SELECT v_batch.teacher_id, v_batch.id, m.id, v_period, COALESCE(m.fee_amount, v_batch.default_fee, 0), CURRENT_DATE + 5
          FROM public.batch_members m WHERE m.batch_id = v_batch.id AND m.status = 'active'
          ON CONFLICT DO NOTHING;
        END IF;
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS t_session_change ON public.class_sessions;
CREATE TRIGGER t_session_change
  AFTER UPDATE ON public.class_sessions FOR EACH ROW EXECUTE FUNCTION public.trg_session_change();

-- ===== 4. APP RPC FUNCTIONS (HARDENED) =====

CREATE OR REPLACE FUNCTION public.generate_sessions(p_schedule uuid, p_from date, p_to date)
RETURNS int LANGUAGE plpgsql SET search_path = public AS $$
DECLARE s public.schedules%rowtype; n int;
BEGIN
  SELECT * INTO s FROM public.schedules WHERE id = p_schedule AND teacher_id = auth.uid();
  IF NOT FOUND THEN RAISE EXCEPTION 'not your schedule'; END IF;
  INSERT INTO public.class_sessions(schedule_id, batch_id, teacher_id, subject_id, session_date, start_time, end_time, place)
  SELECT s.id, s.batch_id, s.teacher_id, s.subject_id, d::date, s.start_time, s.end_time, s.place
  FROM generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') d
  WHERE extract(dow FROM d)::int = ANY(s.days_of_week)
  ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$;

-- policy: makeup (new date) | skip | extend (pushes 1 class after last routine session)
CREATE OR REPLACE FUNCTION public.mark_session_missed(
  p_session uuid,
  p_policy text,
  p_reason text DEFAULT NULL,
  p_date date DEFAULT NULL,
  p_start time DEFAULT NULL,
  p_end time DEFAULT NULL
)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  s public.class_sessions%rowtype;
  sc public.schedules%rowtype;
  nd date;
  nid uuid;
  mx date;
BEGIN
  SELECT * INTO s FROM public.class_sessions WHERE id = p_session;
  IF NOT FOUND OR NOT (public.is_batch_teacher(s.batch_id) OR public.is_batch_cr(s.batch_id)) THEN
    RAISE EXCEPTION 'not allowed';
  END IF;

  IF s.status <> 'scheduled' THEN
    RAISE EXCEPTION 'only scheduled classes can be marked missed';
  END IF;
  IF p_policy NOT IN ('makeup','skip','extend') THEN
    RAISE EXCEPTION 'invalid policy';
  END IF;

  IF p_policy = 'makeup' THEN
    IF p_date IS NULL THEN RAISE EXCEPTION 'makeup date required'; END IF;
    nd := p_date;
  ELSIF p_policy = 'extend' THEN
    IF s.schedule_id IS NULL THEN
      RAISE EXCEPTION 'extend requires a linked routine schedule; use makeup with a specific date instead';
    END IF;
    SELECT * INTO sc FROM public.schedules WHERE id = s.schedule_id;
    SELECT COALESCE(MAX(session_date), s.session_date) INTO mx FROM public.class_sessions WHERE schedule_id = s.schedule_id;
    SELECT d::date INTO nd
    FROM generate_series((mx + 1)::timestamp, (mx + 14)::timestamp, interval '1 day') d
    WHERE extract(dow FROM d)::int = ANY(sc.days_of_week)
    ORDER BY d LIMIT 1;
    IF nd IS NULL THEN RAISE EXCEPTION 'could not compute next routine date'; END IF;
  END IF;

  IF p_policy IN ('makeup','extend') THEN
    INSERT INTO public.class_sessions(schedule_id, batch_id, teacher_id, subject_id, session_date, start_time, end_time, place, is_makeup, cycle_number, changed_by)
    VALUES (s.schedule_id, s.batch_id, s.teacher_id, s.subject_id, nd,
            COALESCE(p_start, s.start_time), COALESCE(p_end, s.end_time), s.place, true, s.cycle_number, auth.uid())
    RETURNING id INTO nid;
  END IF;

  UPDATE public.class_sessions
  SET status = CASE WHEN p_policy IN ('makeup','extend') THEN 'rescheduled' ELSE 'missed' END,
      missed_policy = p_policy,
      reason = p_reason,
      rescheduled_to_session_id = nid,
      changed_by = auth.uid()
  WHERE id = p_session;

  RETURN nid;
END $$;

CREATE OR REPLACE FUNCTION public.generate_fees(p_batch uuid, p_period text)
RETURNS int LANGUAGE plpgsql SET search_path = public AS $$
DECLARE b public.batches%rowtype; n int;
BEGIN
  SELECT * INTO b FROM public.batches WHERE id = p_batch AND teacher_id = auth.uid();
  IF NOT FOUND THEN RAISE EXCEPTION 'not your batch'; END IF;

  IF b.member_mode = 'count_only' THEN
    INSERT INTO public.fees(teacher_id, batch_id, billing_period, amount_due, due_date)
    VALUES (b.teacher_id, b.id, p_period, COALESCE(b.default_fee, 0) * b.member_count, CURRENT_DATE + 7)
    ON CONFLICT DO NOTHING;
  ELSE
    INSERT INTO public.fees(teacher_id, batch_id, member_id, billing_period, amount_due, due_date)
    SELECT b.teacher_id, b.id, m.id, p_period, COALESCE(m.fee_amount, b.default_fee, 0), CURRENT_DATE + 7
    FROM public.batch_members m WHERE m.batch_id = b.id AND m.status = 'active'
    ON CONFLICT DO NOTHING;
  END IF;

  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$;

-- Case-insensitive invite code claim
CREATE OR REPLACE FUNCTION public.redeem_invite(p_code text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE m public.batch_members%rowtype;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'login required'; END IF;
  SELECT * INTO m FROM public.batch_members
  WHERE lower(invite_code) = lower(trim(p_code)) AND student_id IS NULL AND status = 'active';
  IF NOT FOUND THEN RAISE EXCEPTION 'invalid or already used invite code'; END IF;

  UPDATE public.batch_members
  SET student_id = auth.uid(), member_type = 'linked'
  WHERE id = m.id;

  RETURN m.batch_id;
END $$;

-- Duplicate-safe enroll acceptance (status age 'accepted' set thakleo member add hobe)
CREATE OR REPLACE FUNCTION public.accept_enroll_request(p_request uuid, p_fee numeric DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  r public.enroll_requests%rowtype;
  v_def_fee numeric(10,2);
  v_final_fee numeric(10,2);
  v_added boolean := false;
BEGIN
  SELECT * INTO r FROM public.enroll_requests WHERE id = p_request AND teacher_id = auth.uid();
  IF NOT FOUND THEN RAISE EXCEPTION 'not allowed'; END IF;

  SELECT COALESCE(default_fee, 0) INTO v_def_fee FROM public.batches WHERE id = r.batch_id;
  v_final_fee := COALESCE(p_fee, r.agreed_fee, v_def_fee, 0);

  IF NOT EXISTS (
    SELECT 1 FROM public.batch_members
    WHERE batch_id = r.batch_id AND student_id = r.student_id AND status = 'active'
  ) THEN
    INSERT INTO public.batch_members(batch_id, member_type, student_id, display_name, fee_amount)
    SELECT r.batch_id, 'linked', r.student_id, COALESCE(p.name, 'Student'), v_final_fee
    FROM public.profiles p WHERE p.id = r.student_id;
    v_added := true;
  END IF;

  UPDATE public.enroll_requests
  SET status = 'accepted', agreed_fee = v_final_fee, responded_at = now()
  WHERE id = p_request;

  IF v_added THEN
    INSERT INTO public.notifications(user_id, title, body, type, ref_id)
    VALUES (r.student_id, 'Enroll Request Accepted', 'You have been added to the batch!', 'enroll', r.batch_id);
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.open_direct_chat(other uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  a uuid := LEAST(auth.uid(), other);
  b uuid := GREATEST(auth.uid(), other);
  rid uuid;
BEGIN
  IF auth.uid() IS NULL OR other IS NULL OR auth.uid() = other THEN
    RAISE EXCEPTION 'invalid chat user';
  END IF;
  SELECT id INTO rid FROM public.chat_rooms WHERE type = 'direct' AND user_a = a AND user_b = b;
  IF rid IS NULL THEN
    INSERT INTO public.chat_rooms(type, user_a, user_b) VALUES ('direct', a, b) RETURNING id INTO rid;
  END IF;
  RETURN rid;
END $$;

-- ===== 5. ROW LEVEL SECURITY (RLS) =====

DO $$ DECLARE t text; BEGIN
  FOR t IN SELECT unnest(ARRAY[
    'profiles','profile_contacts','profile_private','teacher_profiles','student_profiles','subjects',
    'batches','batch_members','schedules','class_sessions','attendance','fees','fee_payments',
    'follows','enroll_requests','chat_rooms','messages','announcements','notifications',
    'push_subscriptions','reviews','platform_settings','reports','audit_logs'
  ]) LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
  END LOOP;
END $$;

-- profiles
DROP POLICY IF EXISTS p_sel ON public.profiles;
CREATE POLICY p_sel ON public.profiles FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS p_upd ON public.profiles;
CREATE POLICY p_upd ON public.profiles FOR UPDATE TO authenticated USING (id = auth.uid() OR public.is_developer());

-- profile_contacts (HARDENED: no Follow leak! Only own, developer, public-toggle, active batch, or contacted/accepted enroll)
DROP POLICY IF EXISTS pc_sel ON public.profile_contacts;
CREATE POLICY pc_sel ON public.profile_contacts FOR SELECT TO authenticated USING (
  user_id = auth.uid()
  OR public.is_developer()
  OR EXISTS (SELECT 1 FROM public.teacher_profiles t WHERE t.user_id = profile_contacts.user_id AND t.show_phone_public)
  OR EXISTS (
    SELECT 1 FROM public.enroll_requests e
    WHERE e.status IN ('contacted','accepted')
      AND ((e.student_id = auth.uid() AND e.teacher_id = profile_contacts.user_id)
        OR (e.teacher_id = auth.uid() AND e.student_id = profile_contacts.user_id))
  )
  OR EXISTS (
    SELECT 1 FROM public.batch_members m JOIN public.batches b ON b.id = m.batch_id
    WHERE m.status = 'active'
      AND ((b.teacher_id = auth.uid() AND m.student_id = profile_contacts.user_id)
        OR (m.student_id = auth.uid() AND b.teacher_id = profile_contacts.user_id))
  )
);
DROP POLICY IF EXISTS pc_upd ON public.profile_contacts;
CREATE POLICY pc_upd ON public.profile_contacts FOR UPDATE TO authenticated USING (user_id = auth.uid());

DROP POLICY IF EXISTS pr_sel ON public.profile_private;
CREATE POLICY pr_sel ON public.profile_private FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_developer());
DROP POLICY IF EXISTS pr_upd ON public.profile_private;
CREATE POLICY pr_upd ON public.profile_private FOR UPDATE TO authenticated USING (user_id = auth.uid());

-- teacher & student profiles
DROP POLICY IF EXISTS tp_sel ON public.teacher_profiles;
CREATE POLICY tp_sel ON public.teacher_profiles FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS tp_ins ON public.teacher_profiles;
CREATE POLICY tp_ins ON public.teacher_profiles FOR INSERT TO authenticated WITH CHECK (
  user_id = auth.uid() AND public.is_teacher()
  AND is_verified = false AND plan_tier = 'free'
  AND follower_count = 0 AND rating_avg = 0 AND rating_count = 0
);
DROP POLICY IF EXISTS tp_upd ON public.teacher_profiles;
CREATE POLICY tp_upd ON public.teacher_profiles FOR UPDATE TO authenticated USING (user_id = auth.uid() OR public.is_developer());

DROP POLICY IF EXISTS sp_sel ON public.student_profiles;
CREATE POLICY sp_sel ON public.student_profiles FOR SELECT TO authenticated USING (
  user_id = auth.uid() OR public.is_developer()
  OR EXISTS (SELECT 1 FROM public.enroll_requests e WHERE e.student_id = student_profiles.user_id AND e.teacher_id = auth.uid())
  OR EXISTS (SELECT 1 FROM public.batch_members m JOIN public.batches b ON b.id = m.batch_id WHERE b.teacher_id = auth.uid() AND m.student_id = student_profiles.user_id)
);
DROP POLICY IF EXISTS sp_ins ON public.student_profiles;
CREATE POLICY sp_ins ON public.student_profiles FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
DROP POLICY IF EXISTS sp_upd ON public.student_profiles;
CREATE POLICY sp_upd ON public.student_profiles FOR UPDATE TO authenticated USING (user_id = auth.uid());

-- subjects
DROP POLICY IF EXISTS sub_sel ON public.subjects;
CREATE POLICY sub_sel ON public.subjects FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS sub_all ON public.subjects;
CREATE POLICY sub_all ON public.subjects FOR ALL TO authenticated USING (public.is_developer()) WITH CHECK (public.is_developer());

-- batches & members
DROP POLICY IF EXISTS b_sel ON public.batches;
CREATE POLICY b_sel ON public.batches FOR SELECT TO authenticated USING (
  teacher_id = auth.uid() OR public.can_access_batch(id) OR public.is_developer()
  OR (visibility = 'public' AND status <> 'archived')
);
DROP POLICY IF EXISTS b_ins ON public.batches;
CREATE POLICY b_ins ON public.batches FOR INSERT TO authenticated WITH CHECK (teacher_id = auth.uid() AND public.is_teacher());
DROP POLICY IF EXISTS b_upd ON public.batches;
CREATE POLICY b_upd ON public.batches FOR UPDATE TO authenticated USING (teacher_id = auth.uid() OR public.is_developer());

DROP POLICY IF EXISTS bm_sel ON public.batch_members;
CREATE POLICY bm_sel ON public.batch_members FOR SELECT TO authenticated USING (
  public.is_batch_teacher(batch_id) OR public.is_batch_cr(batch_id) OR student_id = auth.uid() OR public.is_developer()
);
DROP POLICY IF EXISTS bm_ins ON public.batch_members;
CREATE POLICY bm_ins ON public.batch_members FOR INSERT TO authenticated WITH CHECK (public.is_batch_teacher(batch_id));
DROP POLICY IF EXISTS bm_upd ON public.batch_members;
CREATE POLICY bm_upd ON public.batch_members FOR UPDATE TO authenticated USING (public.is_batch_teacher(batch_id));

-- schedules, sessions & attendance
DROP POLICY IF EXISTS sc_sel ON public.schedules;
CREATE POLICY sc_sel ON public.schedules FOR SELECT TO authenticated USING (public.can_access_batch(batch_id));
DROP POLICY IF EXISTS sc_all ON public.schedules;
CREATE POLICY sc_all ON public.schedules FOR ALL TO authenticated USING (public.is_batch_teacher(batch_id)) WITH CHECK (public.is_batch_teacher(batch_id));

DROP POLICY IF EXISTS cs_sel ON public.class_sessions;
CREATE POLICY cs_sel ON public.class_sessions FOR SELECT TO authenticated USING (public.can_access_batch(batch_id));
DROP POLICY IF EXISTS cs_ins ON public.class_sessions;
CREATE POLICY cs_ins ON public.class_sessions FOR INSERT TO authenticated WITH CHECK (public.is_batch_teacher(batch_id));
DROP POLICY IF EXISTS cs_upd ON public.class_sessions;
CREATE POLICY cs_upd ON public.class_sessions FOR UPDATE TO authenticated USING (public.is_batch_teacher(batch_id) OR public.is_batch_cr(batch_id));

DROP POLICY IF EXISTS at_sel ON public.attendance;
CREATE POLICY at_sel ON public.attendance FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.class_sessions s WHERE s.id = session_id AND (public.is_batch_teacher(s.batch_id) OR public.is_batch_cr(s.batch_id)))
  OR EXISTS (SELECT 1 FROM public.batch_members m WHERE m.id = member_id AND m.student_id = auth.uid())
);
DROP POLICY IF EXISTS at_all ON public.attendance;
CREATE POLICY at_all ON public.attendance FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.class_sessions s WHERE s.id = session_id AND (public.is_batch_teacher(s.batch_id) OR public.is_batch_cr(s.batch_id))))
  WITH CHECK (EXISTS (SELECT 1 FROM public.class_sessions s WHERE s.id = session_id AND (public.is_batch_teacher(s.batch_id) OR public.is_batch_cr(s.batch_id))));

-- fees & payments (CR has ZERO access)
DROP POLICY IF EXISTS f_sel ON public.fees;
CREATE POLICY f_sel ON public.fees FOR SELECT TO authenticated USING (
  teacher_id = auth.uid() OR public.is_developer()
  OR EXISTS (SELECT 1 FROM public.batch_members m WHERE m.id = member_id AND m.student_id = auth.uid())
);
DROP POLICY IF EXISTS f_ins ON public.fees;
CREATE POLICY f_ins ON public.fees FOR INSERT TO authenticated WITH CHECK (teacher_id = auth.uid() AND public.is_batch_teacher(batch_id));
DROP POLICY IF EXISTS f_upd ON public.fees;
CREATE POLICY f_upd ON public.fees FOR UPDATE TO authenticated USING (teacher_id = auth.uid());

DROP POLICY IF EXISTS fp_sel ON public.fee_payments;
CREATE POLICY fp_sel ON public.fee_payments FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.fees f WHERE f.id = fee_id AND (
    f.teacher_id = auth.uid()
    OR EXISTS (SELECT 1 FROM public.batch_members m WHERE m.id = f.member_id AND m.student_id = auth.uid())
  ))
);
DROP POLICY IF EXISTS fp_all ON public.fee_payments;
CREATE POLICY fp_all ON public.fee_payments FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.fees f WHERE f.id = fee_id AND f.teacher_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.fees f WHERE f.id = fee_id AND f.teacher_id = auth.uid()));

-- follows & enroll_requests
DROP POLICY IF EXISTS fo_sel ON public.follows;
CREATE POLICY fo_sel ON public.follows FOR SELECT TO authenticated USING (student_id = auth.uid() OR teacher_id = auth.uid());
DROP POLICY IF EXISTS fo_ins ON public.follows;
CREATE POLICY fo_ins ON public.follows FOR INSERT TO authenticated WITH CHECK (student_id = auth.uid());
DROP POLICY IF EXISTS fo_del ON public.follows;
CREATE POLICY fo_del ON public.follows FOR DELETE TO authenticated USING (student_id = auth.uid());

DROP POLICY IF EXISTS er_sel ON public.enroll_requests;
CREATE POLICY er_sel ON public.enroll_requests FOR SELECT TO authenticated USING (student_id = auth.uid() OR teacher_id = auth.uid() OR public.is_developer());
DROP POLICY IF EXISTS er_ins ON public.enroll_requests;
CREATE POLICY er_ins ON public.enroll_requests FOR INSERT TO authenticated WITH CHECK (
  student_id = auth.uid() AND teacher_id <> auth.uid()
  AND status = 'pending' AND agreed_fee IS NULL AND commission_amount = 0 AND responded_at IS NULL
  AND EXISTS (SELECT 1 FROM public.batches b
              WHERE b.id = batch_id AND b.teacher_id = enroll_requests.teacher_id
                AND b.visibility = 'public' AND b.status <> 'archived')
);
DROP POLICY IF EXISTS er_upd ON public.enroll_requests;
CREATE POLICY er_upd ON public.enroll_requests FOR UPDATE TO authenticated USING (teacher_id = auth.uid());

-- chat, announcements, notifications, push, reviews
DROP POLICY IF EXISTS cr_sel ON public.chat_rooms;
CREATE POLICY cr_sel ON public.chat_rooms FOR SELECT TO authenticated USING (public.can_access_room(id));
DROP POLICY IF EXISTS m_sel ON public.messages;
CREATE POLICY m_sel ON public.messages FOR SELECT TO authenticated USING (public.can_access_room(room_id));
DROP POLICY IF EXISTS m_ins ON public.messages;
CREATE POLICY m_ins ON public.messages FOR INSERT TO authenticated WITH CHECK (sender_id = auth.uid() AND public.can_access_room(room_id));

DROP POLICY IF EXISTS an_sel ON public.announcements;
CREATE POLICY an_sel ON public.announcements FOR SELECT TO authenticated USING (public.can_access_batch(batch_id));
DROP POLICY IF EXISTS an_ins ON public.announcements;
CREATE POLICY an_ins ON public.announcements FOR INSERT TO authenticated WITH CHECK (
  created_by = auth.uid() AND (public.is_batch_teacher(batch_id) OR public.is_batch_cr(batch_id))
);
DROP POLICY IF EXISTS an_upd ON public.announcements;
CREATE POLICY an_upd ON public.announcements FOR UPDATE TO authenticated USING (public.is_batch_teacher(batch_id) OR public.is_batch_cr(batch_id));

DROP POLICY IF EXISTS n_sel ON public.notifications;
CREATE POLICY n_sel ON public.notifications FOR SELECT TO authenticated USING (user_id = auth.uid());
DROP POLICY IF EXISTS n_upd ON public.notifications;
CREATE POLICY n_upd ON public.notifications FOR UPDATE TO authenticated USING (user_id = auth.uid());

DROP POLICY IF EXISTS ps_all ON public.push_subscriptions;
CREATE POLICY ps_all ON public.push_subscriptions FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS rv_sel ON public.reviews;
CREATE POLICY rv_sel ON public.reviews FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS rv_all ON public.reviews;
DROP POLICY IF EXISTS rv_ins ON public.reviews;
CREATE POLICY rv_ins ON public.reviews FOR INSERT TO authenticated
  WITH CHECK (student_id = auth.uid() AND public.has_studied_with(teacher_id));
DROP POLICY IF EXISTS rv_upd ON public.reviews;
CREATE POLICY rv_upd ON public.reviews FOR UPDATE TO authenticated
  USING (student_id = auth.uid()) WITH CHECK (student_id = auth.uid() AND public.has_studied_with(teacher_id));
DROP POLICY IF EXISTS rv_del ON public.reviews;
CREATE POLICY rv_del ON public.reviews FOR DELETE TO authenticated
  USING (student_id = auth.uid() OR public.is_developer());

-- admin
DROP POLICY IF EXISTS pl_sel ON public.platform_settings;
CREATE POLICY pl_sel ON public.platform_settings FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS pl_upd ON public.platform_settings;
CREATE POLICY pl_upd ON public.platform_settings FOR UPDATE TO authenticated USING (public.is_developer());
DROP POLICY IF EXISTS rp_ins ON public.reports;
CREATE POLICY rp_ins ON public.reports FOR INSERT TO authenticated WITH CHECK (reporter_id = auth.uid());
DROP POLICY IF EXISTS rp_sel ON public.reports;
CREATE POLICY rp_sel ON public.reports FOR SELECT TO authenticated USING (reporter_id = auth.uid() OR public.is_developer());
DROP POLICY IF EXISTS rp_upd ON public.reports;
CREATE POLICY rp_upd ON public.reports FOR UPDATE TO authenticated USING (public.is_developer());
DROP POLICY IF EXISTS au_all ON public.audit_logs;
CREATE POLICY au_all ON public.audit_logs FOR ALL TO authenticated USING (public.is_developer()) WITH CHECK (public.is_developer());

-- ===== 6. PRIVATE STORAGE BUCKET (chat-files: path = <room_id>/<filename>) =====

INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('chat-files', 'chat-files', false, 20971520)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS cf_sel ON storage.objects;
CREATE POLICY cf_sel ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'chat-files' AND public.can_access_room(((storage.foldername(name))[1])::uuid));

DROP POLICY IF EXISTS cf_ins ON storage.objects;
CREATE POLICY cf_ins ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'chat-files' AND public.can_access_room(((storage.foldername(name))[1])::uuid));

-- ===== 7. REALTIME PUBLICATION =====

DO $$
DECLARE tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['messages','notifications','class_sessions','announcements'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = tbl) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tbl);
    END IF;
  END LOOP;
END $$;

-- ===== 8. SEED DATA: 79 BANGLADESH NCTB SUBJECTS (ENGLISH + BANGLA) =====

INSERT INTO public.subjects (code, name_en, name_bn, level, group_name, paper, sort_order) VALUES
-- Class 6-8
('68_BAN_1', 'Bangla 1st Paper', 'বাংলা ১ম পত্র', '6-8', 'common', 1, 10),
('68_BAN_2', 'Bangla 2nd Paper (Grammar)', 'বাংলা ২য় পত্র (ব্যাকরণ)', '6-8', 'common', 2, 11),
('68_ENG_1', 'English 1st Paper', 'ইংরেজি ১ম পত্র', '6-8', 'common', 1, 12),
('68_ENG_2', 'English 2nd Paper (Grammar)', 'ইংরেজি ২য় পত্র (গ্রামার)', '6-8', 'common', 2, 13),
('68_MATH',  'Mathematics', 'গণিত', '6-8', 'common', NULL, 14),
('68_SCI',   'Science', 'বিজ্ঞান', '6-8', 'common', NULL, 15),
('68_BGS',   'Bangladesh & Global Studies', 'বাংলাদেশ ও বিশ্বপরিচয়', '6-8', 'common', NULL, 16),
('68_ICT',   'Information & Communication Technology (ICT)', 'তথ্য ও যোগাযোগ প্রযুক্তি', '6-8', 'common', NULL, 17),
('68_REL',   'Religion & Moral Education', 'ধর্ম ও নৈতিক শিক্ষা', '6-8', 'common', NULL, 18),
('68_AGRI',  'Agriculture Studies', 'কৃষিশিক্ষা', '6-8', 'optional', NULL, 19),
('68_HOME',  'Home Science', 'গার্হস্থ্য বিজ্ঞান', '6-8', 'optional', NULL, 20),

-- SSC (9-10) Common
('910_BAN_1', 'Bangla 1st Paper', 'বাংলা ১ম পত্র', '9-10', 'common', 1, 30),
('910_BAN_2', 'Bangla 2nd Paper', 'বাংলা ২য় পত্র', '9-10', 'common', 2, 31),
('910_ENG_1', 'English 1st Paper', 'ইংরেজি ১ম পত্র', '9-10', 'common', 1, 32),
('910_ENG_2', 'English 2nd Paper', 'ইংরেজি ২য় পত্র', '9-10', 'common', 2, 33),
('910_MATH',  'General Mathematics', 'সাধারণ গণিত', '9-10', 'common', NULL, 34),
('910_ICT',   'ICT', 'তথ্য ও যোগাযোগ প্রযুক্তি', '9-10', 'common', NULL, 35),
('910_REL',   'Religion & Moral Education', 'ধর্ম ও নৈতিক শিক্ষা', '9-10', 'common', NULL, 36),

-- SSC Science
('910_PHY',   'Physics', 'পদার্থবিজ্ঞান', '9-10', 'science', NULL, 40),
('910_CHEM',  'Chemistry', 'রসায়ন', '9-10', 'science', NULL, 41),
('910_BIO',   'Biology', 'জীববিজ্ঞান', '9-10', 'science', NULL, 42),
('910_HMATH', 'Higher Mathematics', 'উচ্চতর গণিত', '9-10', 'science', NULL, 43),
('910_BGS',   'Bangladesh & Global Studies', 'বাংলাদেশ ও বিশ্বপরিচয়', '9-10', 'science', NULL, 44),

-- SSC Humanities
('910_HIST',  'History of Bangladesh & World Civilization', 'বাংলাদেশের ইতিহাস ও বিশ্বসভ্যতা', '9-10', 'humanities', NULL, 50),
('910_GEO',   'Geography & Environment', 'ভূগোল ও পরিবেশ', '9-10', 'humanities', NULL, 51),
('910_CIV',   'Civics & Citizenship', 'পৌরনীতি ও নাগরিকতা', '9-10', 'humanities', NULL, 52),
('910_ECON',  'Economics', 'অর্থনীতি', '9-10', 'humanities', NULL, 53),
('910_GSCI_H','General Science', 'সাধারণ বিজ্ঞান', '9-10', 'humanities', NULL, 54),

-- SSC Business Studies
('910_ACC',   'Accounting', 'হিসাববিজ্ঞান', '9-10', 'business', NULL, 60),
('910_FIN',   'Finance & Banking', 'ফিন্যান্স ও ব্যাংকিং', '9-10', 'business', NULL, 61),
('910_BENT',  'Business Entrepreneurship', 'ব্যবসায় উদ্যোগ', '9-10', 'business', NULL, 62),
('910_GSCI_B','General Science', 'সাধারণ বিজ্ঞান', '9-10', 'business', NULL, 63),

-- SSC Optional
('910_AGRI',  'Agriculture Studies', 'কৃষিশিক্ষা', '9-10', 'optional', NULL, 68),
('910_HOME',  'Home Science', 'গার্হস্থ্য বিজ্ঞান', '9-10', 'optional', NULL, 69),

-- HSC (11-12) Common
('HSC_BAN_1', 'Bangla 1st Paper', 'বাংলা ১ম পত্র', 'hsc', 'common', 1, 70),
('HSC_BAN_2', 'Bangla 2nd Paper', 'বাংলা ২য় পত্র', 'hsc', 'common', 2, 71),
('HSC_ENG_1', 'English 1st Paper', 'ইংরেজি ১ম পত্র', 'hsc', 'common', 1, 72),
('HSC_ENG_2', 'English 2nd Paper', 'ইংরেজি ২য় পত্র', 'hsc', 'common', 2, 73),
('HSC_ICT',   'Information & Communication Technology (ICT)', 'তথ্য ও যোগাযোগ প্রযুক্তি', 'hsc', 'common', NULL, 74),

-- HSC Science (1st & 2nd Paper separate)
('HSC_PHY_1',   'Physics 1st Paper', 'পদার্থবিজ্ঞান ১ম পত্র', 'hsc', 'science', 1, 80),
('HSC_PHY_2',   'Physics 2nd Paper', 'পদার্থবিজ্ঞান ২য় পত্র', 'hsc', 'science', 2, 81),
('HSC_CHEM_1',  'Chemistry 1st Paper', 'রসায়ন ১ম পত্র', 'hsc', 'science', 1, 82),
('HSC_CHEM_2',  'Chemistry 2nd Paper', 'রসায়ন ২য় পত্র', 'hsc', 'science', 2, 83),
('HSC_BIO_1',   'Biology 1st Paper', 'জীববিজ্ঞান ১ম পত্র', 'hsc', 'science', 1, 84),
('HSC_BIO_2',   'Biology 2nd Paper', 'জীববিজ্ঞান ২য় পত্র', 'hsc', 'science', 2, 85),
('HSC_HMATH_1', 'Higher Mathematics 1st Paper', 'উচ্চতর গণিত ১ম পত্র', 'hsc', 'science', 1, 86),
('HSC_HMATH_2', 'Higher Mathematics 2nd Paper', 'উচ্চতর গণিত ২য় পত্র', 'hsc', 'science', 2, 87),

-- HSC Humanities
('HSC_CIV_1',  'Civics & Good Governance 1st Paper', 'পৌরনীতি ও সুশাসন ১ম পত্র', 'hsc', 'humanities', 1, 90),
('HSC_CIV_2',  'Civics & Good Governance 2nd Paper', 'পৌরনীতি ও সুশাসন ২য় পত্র', 'hsc', 'humanities', 2, 91),
('HSC_ECON_1', 'Economics 1st Paper', 'অর্থনীতি ১ম পত্র', 'hsc', 'humanities', 1, 92),
('HSC_ECON_2', 'Economics 2nd Paper', 'অর্থনীতি ২য় পত্র', 'hsc', 'humanities', 2, 93),
('HSC_SOCW_1', 'Social Work 1st Paper', 'সমাজকর্ম ১ম পত্র', 'hsc', 'humanities', 1, 94),
('HSC_SOCW_2', 'Social Work 2nd Paper', 'সমাজকর্ম ২য় পত্র', 'hsc', 'humanities', 2, 95),
('HSC_SOCI_1', 'Sociology 1st Paper', 'সমাজবিজ্ঞান ১ম পত্র', 'hsc', 'humanities', 1, 96),
('HSC_SOCI_2', 'Sociology 2nd Paper', 'সমাজবিজ্ঞান ২য় পত্র', 'hsc', 'humanities', 2, 97),
('HSC_IHIS_1', 'Islamic History & Culture 1st Paper', 'ইসলামের ইতিহাস ও সংস্কৃতি ১ম পত্র', 'hsc', 'humanities', 1, 98),
('HSC_IHIS_2', 'Islamic History & Culture 2nd Paper', 'ইসলামের ইতিহাস ও সংস্কৃতি ২য় পত্র', 'hsc', 'humanities', 2, 99),
('HSC_LOG_1',  'Logic 1st Paper', 'যুক্তিবিদ্যা ১ম পত্র', 'hsc', 'humanities', 1, 100),
('HSC_LOG_2',  'Logic 2nd Paper', 'যুক্তিবিদ্যা ২য় পত্র', 'hsc', 'humanities', 2, 101),
('HSC_GEO_1',  'Geography 1st Paper', 'ভূগোল ১ম পত্র', 'hsc', 'humanities', 1, 102),
('HSC_GEO_2',  'Geography 2nd Paper', 'ভূগোল ২য় পত্র', 'hsc', 'humanities', 2, 103),
('HSC_PSY_1',  'Psychology 1st Paper', 'মনোবিজ্ঞান ১ম পত্র', 'hsc', 'humanities', 1, 104),
('HSC_PSY_2',  'Psychology 2nd Paper', 'মনোবিজ্ঞান ২য় পত্র', 'hsc', 'humanities', 2, 105),
('HSC_ISLM_1', 'Islamic Studies 1st Paper', 'ইসলাম শিক্ষা ১ম পত্র', 'hsc', 'humanities', 1, 106),
('HSC_ISLM_2', 'Islamic Studies 2nd Paper', 'ইসলাম শিক্ষা ২য় পত্র', 'hsc', 'humanities', 2, 107),

-- HSC Business Studies
('HSC_ACC_1',  'Accounting 1st Paper', 'হিসাববিজ্ঞান ১ম পত্র', 'hsc', 'business', 1, 110),
('HSC_ACC_2',  'Accounting 2nd Paper', 'হিসাববিজ্ঞান ২য় পত্র', 'hsc', 'business', 2, 111),
('HSC_BOM_1',  'Business Organization & Management 1st Paper', 'ব্যবসায় সংগঠন ও ব্যবস্থাপনা ১ম পত্র', 'hsc', 'business', 1, 112),
('HSC_BOM_2',  'Business Organization & Management 2nd Paper', 'ব্যবসায় সংগঠন ও ব্যবস্থাপনা ২য় পত্র', 'hsc', 'business', 2, 113),
('HSC_FBI_1',  'Finance, Banking & Insurance 1st Paper', 'ফিন্যান্স, ব্যাংকিং ও বীমা ১ম পত্র', 'hsc', 'business', 1, 114),
('HSC_FBI_2',  'Finance, Banking & Insurance 2nd Paper', 'ফিন্যান্স, ব্যাংকিং ও বীমা ২য় পত্র', 'hsc', 'business', 2, 115),
('HSC_PMM_1',  'Production Management & Marketing 1st Paper', 'উৎপাদন ব্যবস্থাপনা ও বিপণন ১ম পত্র', 'hsc', 'business', 1, 116),
('HSC_PMM_2',  'Production Management & Marketing 2nd Paper', 'উৎপাদন ব্যবস্থাপনা ও বিপণন ২য় পত্র', 'hsc', 'business', 2, 117),

-- HSC Optional
('HSC_STAT_1', 'Statistics 1st Paper', 'পরিসংখ্যান ১ম পত্র', 'hsc', 'optional', 1, 120),
('HSC_STAT_2', 'Statistics 2nd Paper', 'পরিসংখ্যান ২য় পত্র', 'hsc', 'optional', 2, 121),
('HSC_AGRI_1', 'Agriculture Studies 1st Paper', 'কৃষিশিক্ষা ১ম পত্র', 'hsc', 'optional', 1, 122),
('HSC_AGRI_2', 'Agriculture Studies 2nd Paper', 'কৃষিশিক্ষা ২য় পত্র', 'hsc', 'optional', 2, 123),
('HSC_HOME_1', 'Home Science 1st Paper', 'গার্হস্থ্যবিজ্ঞান ১ম পত্র', 'hsc', 'optional', 1, 124),
('HSC_HOME_2', 'Home Science 2nd Paper', 'গার্হস্থ্যবিজ্ঞান ২য় পত্র', 'hsc', 'optional', 2, 125)
ON CONFLICT (code) DO NOTHING;