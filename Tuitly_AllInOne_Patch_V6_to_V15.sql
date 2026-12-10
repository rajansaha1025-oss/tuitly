-- ============================================================================
-- TUITLY ALL-IN-ONE PATCH (V6 through V15 — Security Hardened)
-- Run ONCE in Supabase Dashboard -> SQL Editor -> New Query -> Paste -> RUN
-- Safe to run even if some parts were run earlier.
-- ============================================================================

-- [V6] Public follower list (names/areas only; contacts stay private)
DROP POLICY IF EXISTS fo_sel ON public.follows;
CREATE POLICY fo_sel ON public.follows FOR SELECT TO authenticated USING (true);

CREATE OR REPLACE FUNCTION public.search_registered_students(p_q text)
RETURNS TABLE (id uuid, name text, area text, email_hint text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.id, p.name, COALESCE(p.area, '') AS area,
         CASE WHEN pr.email IS NOT NULL THEN left(pr.email, 3) || '***@' || split_part(pr.email, '@', 2) ELSE '' END AS email_hint
  FROM public.profiles p
  LEFT JOIN public.profile_private pr ON pr.user_id = p.id
  WHERE p.status = 'active' AND p.id <> auth.uid()
    AND (p.name ILIKE '%' || trim(p_q) || '%' OR lower(COALESCE(pr.email, '')) = lower(trim(p_q)))
  ORDER BY p.name LIMIT 12;
$$;

CREATE OR REPLACE FUNCTION public.delete_batch_permanently(p_batch uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT (public.is_batch_teacher(p_batch) OR public.is_developer()) THEN RAISE EXCEPTION 'not allowed'; END IF;
  DELETE FROM public.fee_payments WHERE fee_id IN (SELECT id FROM public.fees WHERE batch_id = p_batch);
  DELETE FROM public.fees WHERE batch_id = p_batch;
  DELETE FROM public.attendance WHERE session_id IN (SELECT id FROM public.class_sessions WHERE batch_id = p_batch);
  DELETE FROM public.class_sessions WHERE batch_id = p_batch;
  DELETE FROM public.schedules WHERE batch_id = p_batch;
  DELETE FROM public.announcements WHERE batch_id = p_batch;
  DELETE FROM public.enroll_requests WHERE batch_id = p_batch;
  DELETE FROM public.messages WHERE room_id IN (SELECT id FROM public.chat_rooms WHERE batch_id = p_batch);
  DELETE FROM public.chat_rooms WHERE batch_id = p_batch;
  DELETE FROM public.batch_members WHERE batch_id = p_batch;
  DELETE FROM public.batches WHERE id = p_batch;
END $$;

CREATE OR REPLACE FUNCTION public.delete_member_permanently(p_member uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_batch uuid;
BEGIN
  SELECT batch_id INTO v_batch FROM public.batch_members WHERE id = p_member;
  IF NOT FOUND OR NOT (public.is_batch_teacher(v_batch) OR public.is_developer()) THEN RAISE EXCEPTION 'not allowed'; END IF;
  DELETE FROM public.fee_payments WHERE fee_id IN (SELECT id FROM public.fees WHERE member_id = p_member);
  DELETE FROM public.fees WHERE member_id = p_member;
  DELETE FROM public.attendance WHERE member_id = p_member;
  DELETE FROM public.batch_members WHERE id = p_member;
END $$;

-- [V7] Profile Photos ('avatars' bucket) + Teacher/Student Academic Columns
ALTER TABLE public.teacher_profiles
  ADD COLUMN IF NOT EXISTS university text,
  ADD COLUMN IF NOT EXISTS department text,
  ADD COLUMN IF NOT EXISTS study_status text DEFAULT 'pursuing' CHECK (study_status IN ('pursuing','graduate','professional')),
  ADD COLUMN IF NOT EXISTS free_slots text DEFAULT '';

ALTER TABLE public.student_profiles
  ADD COLUMN IF NOT EXISTS medium text DEFAULT 'Bangla Version';

INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('avatars', 'avatars', true, 5242880) ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS av_sel ON storage.objects;
CREATE POLICY av_sel ON storage.objects FOR SELECT USING (bucket_id = 'avatars');
DROP POLICY IF EXISTS av_ins ON storage.objects;
CREATE POLICY av_ins ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);
DROP POLICY IF EXISTS av_upd ON storage.objects;
CREATE POLICY av_upd ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);

-- [V8] Student Leave Batch RPC
CREATE OR REPLACE FUNCTION public.leave_batch(p_member_id uuid, p_reason text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE m public.batch_members%rowtype; b public.batches%rowtype; v_sname text;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'login required'; END IF;
  SELECT * INTO m FROM public.batch_members WHERE id = p_member_id AND student_id = auth.uid() AND status = 'active';
  IF NOT FOUND THEN RAISE EXCEPTION 'active membership not found'; END IF;
  SELECT * INTO b FROM public.batches WHERE id = m.batch_id;
  SELECT COALESCE(name, m.display_name, 'Student') INTO v_sname FROM public.profiles WHERE id = auth.uid();
  UPDATE public.batch_members SET status = 'archived', left_at = now(), left_reason = NULLIF(trim(COALESCE(p_reason, '')), '') WHERE id = m.id;
  IF b.cr_user_id = auth.uid() THEN UPDATE public.batches SET cr_user_id = NULL WHERE id = b.id; END IF;
  INSERT INTO public.notifications(user_id, title, body, type, ref_id)
  VALUES (b.teacher_id, 'Student Left: ' || v_sname, v_sname || ' left "' || b.name || '"' || COALESCE(' · Reason: ' || NULLIF(trim(COALESCE(p_reason, '')), ''), ''), 'system', b.id);
END $$;

-- [V9] Student Search Directory + Notify Followers on New Public Batch
CREATE OR REPLACE FUNCTION public.search_students_directory(p_q text DEFAULT '', p_class text DEFAULT '', p_group text DEFAULT '', p_area text DEFAULT '')
RETURNS TABLE (id uuid, name text, photo_url text, area text, class_level text, group_name text, institute text, medium text, email_hint text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.id, COALESCE(p.name, 'Student') AS name, p.photo_url, COALESCE(p.area, '') AS area,
         COALESCE(sp.class_level, '') AS class_level, COALESCE(sp.group_name, '') AS group_name,
         COALESCE(sp.institute, '') AS institute, COALESCE(sp.medium, '') AS medium,
         CASE WHEN pr.email IS NOT NULL THEN left(pr.email, 3) || '***@' || split_part(pr.email, '@', 2) ELSE '' END AS email_hint
  FROM public.profiles p
  LEFT JOIN public.student_profiles sp ON sp.user_id = p.id
  LEFT JOIN public.profile_private pr ON pr.user_id = p.id
  WHERE p.status = 'active' AND p.id <> auth.uid() AND ('student' = ANY(p.roles) OR sp.user_id IS NOT NULL)
    AND (trim(COALESCE(p_q, '')) = '' OR p.name ILIKE '%' || trim(p_q) || '%' OR COALESCE(sp.institute, '') ILIKE '%' || trim(p_q) || '%' OR lower(COALESCE(pr.email, '')) = lower(trim(p_q)) OR COALESCE(p.area, '') ILIKE '%' || trim(p_q) || '%')
    AND (trim(COALESCE(p_class, '')) = '' OR COALESCE(sp.class_level, '') = trim(p_class))
    AND (trim(COALESCE(p_group, '')) = '' OR COALESCE(sp.group_name, '') = trim(p_group))
    AND (trim(COALESCE(p_area, '')) = '' OR COALESCE(p.area, '') ILIKE '%' || trim(p_area) || '%')
  ORDER BY p.created_at DESC LIMIT 40;
$$;

CREATE OR REPLACE FUNCTION public.trg_notify_followers_new_batch() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_tname text;
BEGIN
  IF NEW.visibility = 'public' AND NEW.status <> 'archived' THEN
    SELECT COALESCE(name, 'A teacher you follow') INTO v_tname FROM public.profiles WHERE id = NEW.teacher_id;
    INSERT INTO public.notifications(user_id, title, body, type, ref_id)
    SELECT f.student_id, '⭐ New Batch by ' || v_tname, NEW.name || COALESCE(' (' || UPPER(NEW.level) || ')', '') || COALESCE(' · 📍 ' || NULLIF(NEW.location, ''), ''), 'announcement', NEW.id
    FROM public.follows f WHERE f.teacher_id = NEW.teacher_id AND f.student_id <> NEW.teacher_id;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS t_notify_followers_new_batch ON public.batches;
CREATE TRIGGER t_notify_followers_new_batch
  AFTER INSERT ON public.batches FOR EACH ROW EXECUTE FUNCTION public.trg_notify_followers_new_batch();

-- [V10] Free Demo Class Request Flag on enroll_requests
ALTER TABLE public.enroll_requests
  ADD COLUMN IF NOT EXISTS request_type text NOT NULL DEFAULT 'enroll' CHECK (request_type IN ('enroll','demo'));

-- [V12] Search Linkable Registered Accounts + Link Existing Offline Student (100% History Preserved)
CREATE OR REPLACE FUNCTION public.search_linkable_accounts(p_q text DEFAULT '')
RETURNS TABLE (id uuid, name text, photo_url text, area text, class_level text, institute text, email_hint text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.id, COALESCE(NULLIF(trim(p.name), ''), 'User') AS name, p.photo_url, COALESCE(p.area, '') AS area,
         COALESCE(sp.class_level, '') AS class_level, COALESCE(sp.institute, '') AS institute,
         CASE WHEN pr.email IS NOT NULL THEN left(pr.email, 3) || '***@' || split_part(pr.email, '@', 2) ELSE '' END AS email_hint
  FROM public.profiles p
  LEFT JOIN public.student_profiles sp ON sp.user_id = p.id
  LEFT JOIN public.profile_private pr ON pr.user_id = p.id
  WHERE p.status = 'active' AND p.id <> auth.uid()
    AND (
      trim(COALESCE(p_q, '')) = ''
      OR p.name ILIKE '%' || trim(p_q) || '%'
      OR lower(COALESCE(pr.email, '')) = lower(trim(p_q))
      OR COALESCE(sp.institute, '') ILIKE '%' || trim(p_q) || '%'
      OR COALESCE(p.area, '') ILIKE '%' || trim(p_q) || '%'
    )
  ORDER BY p.created_at DESC LIMIT 15;
$$;

CREATE OR REPLACE FUNCTION public.link_offline_member(p_member_id uuid, p_student_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  m public.batch_members%rowtype;
  b public.batches%rowtype;
  v_sname text;
  v_tname text;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'login required'; END IF;
  SELECT * INTO m FROM public.batch_members WHERE id = p_member_id AND status = 'active';
  IF NOT FOUND THEN RAISE EXCEPTION 'active student record not found'; END IF;
  IF NOT (public.is_batch_teacher(m.batch_id) OR public.is_developer()) THEN RAISE EXCEPTION 'not allowed'; END IF;
  IF m.student_id IS NOT NULL THEN RAISE EXCEPTION 'this student record is already linked to an account'; END IF;
  IF p_student_id = auth.uid() THEN RAISE EXCEPTION 'cannot link your own teacher account'; END IF;

  SELECT COALESCE(NULLIF(trim(name), ''), 'Student') INTO v_sname
  FROM public.profiles WHERE id = p_student_id AND status = 'active';
  IF NOT FOUND THEN RAISE EXCEPTION 'registered student account not found'; END IF;

  IF EXISTS (
    SELECT 1 FROM public.batch_members
    WHERE batch_id = m.batch_id AND student_id = p_student_id AND status = 'active'
  ) THEN
    RAISE EXCEPTION 'this registered student is already connected to this batch';
  END IF;

  SELECT * INTO b FROM public.batches WHERE id = m.batch_id;
  SELECT COALESCE(NULLIF(trim(name), ''), 'Your teacher') INTO v_tname FROM public.profiles WHERE id = b.teacher_id;

  -- Update the EXACT existing member row so 100% of past schedule, attendance & fee history stays synced
  UPDATE public.batch_members
  SET student_id = p_student_id,
      member_type = 'linked',
      display_name = v_sname
  WHERE id = m.id;

  -- Ensure student role is enabled on the connected profile
  UPDATE public.profiles
  SET roles = array_append(roles, 'student')
  WHERE id = p_student_id AND NOT ('student' = ANY(roles));

  -- Notify the student immediately (in-app bell + lock-screen push)
  INSERT INTO public.notifications(user_id, title, body, type, ref_id)
  VALUES (
    p_student_id,
    'Account Connected to Tuition!',
    v_tname || ' connected your Tuitly account to "' || b.name || '" — your class schedule, attendance & fee history are now synced.',
    'enroll',
    b.id
  );
END $$;

-- [V13 + V15 Hardened] Accept In-App Chat Tuition/Batch Invite
-- Security: Rejects invalid invite codes and verifies genuine teacher-sent direct chat invite
CREATE OR REPLACE FUNCTION public.accept_chat_invite(p_batch_id uuid, p_code text DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  b public.batches%rowtype;
  m public.batch_members%rowtype;
  v_sname text;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'login required'; END IF;
  SELECT * INTO b FROM public.batches WHERE id = p_batch_id AND status <> 'archived';
  IF NOT FOUND THEN RAISE EXCEPTION 'tuition or batch not found'; END IF;
  IF b.teacher_id = auth.uid() THEN RAISE EXCEPTION 'you are the teacher of this batch'; END IF;

  SELECT COALESCE(NULLIF(trim(name), ''), 'Student') INTO v_sname FROM public.profiles WHERE id = auth.uid();

  -- Already an active member -> return cleanly
  IF EXISTS (SELECT 1 FROM public.batch_members WHERE batch_id = b.id AND student_id = auth.uid() AND status = 'active') THEN
    RETURN b.id;
  END IF;

  -- Case 1: Offline-slot invite code provided -> MUST match an active unlinked slot (no unauthorized fallback)
  IF NULLIF(trim(COALESCE(p_code, '')), '') IS NOT NULL THEN
    SELECT * INTO m FROM public.batch_members
    WHERE batch_id = b.id AND lower(invite_code) = lower(trim(p_code)) AND student_id IS NULL AND status = 'active';
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Invalid or already used invite code';
    END IF;
    UPDATE public.batch_members
    SET student_id = auth.uid(), member_type = 'linked', display_name = v_sname
    WHERE id = m.id;
  ELSE
    -- Case 2: Direct chat invite without offline code -> MUST verify teacher actually sent this invite in direct chat
    IF NOT EXISTS (
      SELECT 1
      FROM public.messages msg
      JOIN public.chat_rooms cr ON cr.id = msg.room_id
      WHERE cr.type = 'direct'
        AND (cr.user_a = auth.uid() OR cr.user_b = auth.uid())
        AND msg.sender_id = b.teacher_id
        AND msg.body LIKE '[TUITLY_INVITE|' || b.id::text || '|%'
    ) THEN
      RAISE EXCEPTION 'No valid teacher invitation found for this batch';
    END IF;
    INSERT INTO public.batch_members(batch_id, member_type, student_id, display_name, fee_amount)
    VALUES (b.id, 'linked', auth.uid(), v_sname, COALESCE(b.default_fee, 0));
  END IF;

  UPDATE public.profiles SET roles = array_append(roles, 'student')
  WHERE id = auth.uid() AND NOT ('student' = ANY(roles));

  INSERT INTO public.notifications(user_id, title, body, type, ref_id)
  VALUES (b.teacher_id, 'Invite Accepted: ' || v_sname, v_sname || ' accepted your chat invite and joined "' || b.name || '".', 'enroll', b.id);

  RETURN b.id;
END $$;
