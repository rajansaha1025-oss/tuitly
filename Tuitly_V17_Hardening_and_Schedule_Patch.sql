-- ============================================================================
-- TUITLY V17 PATCH  (idempotent — safe to re-run)
-- PREREQUISITE: Tuitly_AllInOne_Patch_V6_to_V15.sql already run.
-- Run in Supabase Dashboard -> SQL Editor -> New Query -> Paste -> RUN
--
-- PART A  Security hardening (invite join, search RPCs, storage, privileges)
-- PART B  Schedule engine: Class Off (cancel), Undo (reopen), rolling generation,
--         clean routine removal  — all dates use Bangladesh time (Asia/Dhaka)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.like_escape(p text)
RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT replace(replace(replace(COALESCE(p, ''), '\', '\\'), '%', '\%'), '_', '\_');
$$;

-- ============================ PART A : SECURITY ============================

-- A1. accept_chat_invite: code path links an existing offline slot; no-code path needs a REAL teacher invite + seat limit
CREATE OR REPLACE FUNCTION public.accept_chat_invite(p_batch_id uuid, p_code text DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  b public.batches%rowtype;
  m public.batch_members%rowtype;
  v_sname text;
  v_prefix text;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'login required'; END IF;
  SELECT * INTO b FROM public.batches WHERE id = p_batch_id AND status <> 'archived';
  IF NOT FOUND THEN RAISE EXCEPTION 'tuition or batch not found'; END IF;
  IF b.teacher_id = auth.uid() THEN RAISE EXCEPTION 'you are the teacher of this batch'; END IF;

  IF EXISTS (SELECT 1 FROM public.batch_members WHERE batch_id = b.id AND student_id = auth.uid() AND status = 'active') THEN
    RETURN b.id;
  END IF;

  SELECT COALESCE(NULLIF(trim(name), ''), 'Student') INTO v_sname FROM public.profiles WHERE id = auth.uid();

  IF NULLIF(trim(COALESCE(p_code, '')), '') IS NOT NULL THEN
    -- Case 1: offline-slot code must match an active, unlinked slot (history preserved)
    SELECT * INTO m FROM public.batch_members
    WHERE batch_id = b.id AND lower(invite_code) = lower(trim(p_code)) AND student_id IS NULL AND status = 'active';
    IF NOT FOUND THEN RAISE EXCEPTION 'Invalid or already used invite code'; END IF;
    UPDATE public.batch_members SET student_id = auth.uid(), member_type = 'linked', display_name = v_sname WHERE id = m.id;
  ELSE
    -- Case 2: must hold a genuine invite message sent by THIS batch's teacher in their direct chat
    v_prefix := '[TUITLY_INVITE|' || b.id::text || '|';
    IF NOT EXISTS (
      SELECT 1 FROM public.messages ms JOIN public.chat_rooms r ON r.id = ms.room_id
      WHERE r.type = 'direct'
        AND ((r.user_a = b.teacher_id AND r.user_b = auth.uid()) OR (r.user_a = auth.uid() AND r.user_b = b.teacher_id))
        AND ms.sender_id = b.teacher_id
        AND starts_with(COALESCE(ms.body, ''), v_prefix)
    ) THEN RAISE EXCEPTION 'No valid teacher invitation found for this batch'; END IF;

    IF b.seat_limit IS NOT NULL AND
       (SELECT count(*) FROM public.batch_members WHERE batch_id = b.id AND status = 'active') >= b.seat_limit THEN
      RAISE EXCEPTION 'this batch is full';
    END IF;
    INSERT INTO public.batch_members(batch_id, member_type, student_id, display_name, fee_amount)
    VALUES (b.id, 'linked', auth.uid(), v_sname, COALESCE(b.default_fee, 0));
  END IF;

  UPDATE public.profiles SET roles = array_append(roles, 'student') WHERE id = auth.uid() AND NOT ('student' = ANY(roles));
  INSERT INTO public.notifications(user_id, title, body, type, ref_id)
  VALUES (b.teacher_id, 'Invite Accepted: ' || v_sname, v_sname || ' accepted your chat invite and joined "' || b.name || '".', 'enroll', b.id);
  RETURN b.id;
END $$;

-- A2. Search RPCs: exact-email only, LIKE-escaped, min length, linker = teachers only
CREATE OR REPLACE FUNCTION public.search_registered_students(p_q text)
RETURNS TABLE (id uuid, name text, area text, email_hint text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.id, p.name, COALESCE(p.area, '') AS area,
         CASE WHEN pr.email IS NOT NULL THEN left(pr.email, 3) || '***@' || split_part(pr.email, '@', 2) ELSE '' END AS email_hint
  FROM public.profiles p LEFT JOIN public.profile_private pr ON pr.user_id = p.id
  WHERE auth.uid() IS NOT NULL AND length(trim(COALESCE(p_q, ''))) >= 2
    AND p.status = 'active' AND p.id <> auth.uid()
    AND (p.name ILIKE '%' || public.like_escape(trim(p_q)) || '%' OR lower(COALESCE(pr.email, '')) = lower(trim(p_q)))
  ORDER BY p.name LIMIT 12;
$$;

CREATE OR REPLACE FUNCTION public.search_students_directory(p_q text DEFAULT '', p_class text DEFAULT '', p_group text DEFAULT '', p_area text DEFAULT '')
RETURNS TABLE (id uuid, name text, photo_url text, area text, class_level text, group_name text, institute text, medium text, email_hint text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.id, COALESCE(p.name, 'Student'), p.photo_url, COALESCE(p.area, ''),
         COALESCE(sp.class_level, ''), COALESCE(sp.group_name, ''), COALESCE(sp.institute, ''), COALESCE(sp.medium, ''),
         CASE WHEN pr.email IS NOT NULL THEN left(pr.email, 3) || '***@' || split_part(pr.email, '@', 2) ELSE '' END
  FROM public.profiles p
  LEFT JOIN public.student_profiles sp ON sp.user_id = p.id
  LEFT JOIN public.profile_private pr ON pr.user_id = p.id
  WHERE auth.uid() IS NOT NULL AND p.status = 'active' AND p.id <> auth.uid()
    AND ('student' = ANY(p.roles) OR sp.user_id IS NOT NULL)
    AND (trim(COALESCE(p_q, '')) = ''
         OR p.name ILIKE '%' || public.like_escape(trim(p_q)) || '%'
         OR COALESCE(sp.institute, '') ILIKE '%' || public.like_escape(trim(p_q)) || '%'
         OR COALESCE(p.area, '') ILIKE '%' || public.like_escape(trim(p_q)) || '%'
         OR lower(COALESCE(pr.email, '')) = lower(trim(p_q)))
    AND (trim(COALESCE(p_class, '')) = '' OR COALESCE(sp.class_level, '') = trim(p_class))
    AND (trim(COALESCE(p_group, '')) = '' OR COALESCE(sp.group_name, '') = trim(p_group))
    AND (trim(COALESCE(p_area, '')) = '' OR COALESCE(p.area, '') ILIKE '%' || public.like_escape(trim(p_area)) || '%')
  ORDER BY p.created_at DESC LIMIT 40;
$$;

CREATE OR REPLACE FUNCTION public.search_linkable_accounts(p_q text DEFAULT '')
RETURNS TABLE (id uuid, name text, photo_url text, area text, class_level text, institute text, email_hint text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.id, COALESCE(NULLIF(trim(p.name), ''), 'User'), p.photo_url, COALESCE(p.area, ''),
         COALESCE(sp.class_level, ''), COALESCE(sp.institute, ''),
         CASE WHEN pr.email IS NOT NULL THEN left(pr.email, 3) || '***@' || split_part(pr.email, '@', 2) ELSE '' END
  FROM public.profiles p
  LEFT JOIN public.student_profiles sp ON sp.user_id = p.id
  LEFT JOIN public.profile_private pr ON pr.user_id = p.id
  WHERE EXISTS (SELECT 1 FROM public.profiles me WHERE me.id = auth.uid() AND 'teacher' = ANY(me.roles))
    AND p.status = 'active' AND p.id <> auth.uid()
    AND (trim(COALESCE(p_q, '')) = ''
         OR p.name ILIKE '%' || public.like_escape(trim(p_q)) || '%'
         OR COALESCE(sp.institute, '') ILIKE '%' || public.like_escape(trim(p_q)) || '%'
         OR COALESCE(p.area, '') ILIKE '%' || public.like_escape(trim(p_q)) || '%'
         OR lower(COALESCE(pr.email, '')) = lower(trim(p_q)))
  ORDER BY p.created_at DESC LIMIT 15;
$$;

-- A3. One ACTIVE membership per account per batch (skipped with a notice if duplicates already exist)
DO $$ BEGIN
  CREATE UNIQUE INDEX IF NOT EXISTS uq_bm_active_student ON public.batch_members (batch_id, student_id)
    WHERE student_id IS NOT NULL AND status = 'active';
EXCEPTION WHEN unique_violation THEN
  RAISE NOTICE 'Duplicate active members exist - remove duplicates then re-run to add uq_bm_active_student.';
END $$;

-- A4. avatars bucket: images only + owner-only update/delete
UPDATE storage.buckets SET allowed_mime_types = ARRAY['image/jpeg','image/png','image/webp','image/gif'], file_size_limit = 5242880 WHERE id = 'avatars';
DROP POLICY IF EXISTS av_upd ON storage.objects;
CREATE POLICY av_upd ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text)
  WITH CHECK (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);
DROP POLICY IF EXISTS av_del ON storage.objects;
CREATE POLICY av_del ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);

-- ============================ PART B : SCHEDULE ENGINE ============================

-- B1. Keep the next N days generated from every active weekly routine slot (rolling window, BD time)
CREATE OR REPLACE FUNCTION public.ensure_sessions(p_batch uuid, p_days int DEFAULT 30)
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n int; v_today date := (now() AT TIME ZONE 'Asia/Dhaka')::date; v_status text;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_batch_teacher(p_batch) THEN RAISE EXCEPTION 'not allowed'; END IF;
  SELECT status INTO v_status FROM public.batches WHERE id = p_batch;
  IF v_status IS NULL OR v_status = 'archived' THEN RETURN 0; END IF;
  INSERT INTO public.class_sessions(schedule_id, batch_id, teacher_id, subject_id, session_date, start_time, end_time, place)
  SELECT s.id, s.batch_id, s.teacher_id, s.subject_id, d::date, s.start_time, s.end_time, s.place
  FROM public.schedules s
  CROSS JOIN generate_series(v_today::timestamp, (v_today + LEAST(GREATEST(COALESCE(p_days, 30), 1), 90))::timestamp, interval '1 day') d
  WHERE s.batch_id = p_batch AND s.is_active AND extract(dow FROM d)::int = ANY(s.days_of_week)
  ON CONFLICT DO NOTHING;   -- uq_session_day: a postponed/cancelled/held day is never regenerated
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$;

-- B2. Class Off (cancel): no class that day, no makeup. Students notified by t_session_change.
CREATE OR REPLACE FUNCTION public.cancel_session(p_session uuid, p_reason text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s public.class_sessions%rowtype;
BEGIN
  SELECT * INTO s FROM public.class_sessions WHERE id = p_session;
  IF NOT FOUND OR NOT (public.is_batch_teacher(s.batch_id) OR public.is_batch_cr(s.batch_id)) THEN RAISE EXCEPTION 'not allowed'; END IF;
  IF s.status <> 'scheduled' THEN RAISE EXCEPTION 'only upcoming classes can be marked Class Off'; END IF;
  UPDATE public.class_sessions
  SET status = 'cancelled', missed_policy = NULL, reason = NULLIF(trim(COALESCE(p_reason, '')), ''), changed_by = auth.uid()
  WHERE id = p_session;
END $$;

-- B3. Undo a status back to Upcoming (removes a still-pending makeup of a postponed class)
CREATE OR REPLACE FUNCTION public.reopen_session(p_session uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s public.class_sessions%rowtype; t public.class_sessions%rowtype;
BEGIN
  SELECT * INTO s FROM public.class_sessions WHERE id = p_session;
  IF NOT FOUND OR NOT (public.is_batch_teacher(s.batch_id) OR public.is_developer()) THEN RAISE EXCEPTION 'not allowed'; END IF;
  IF s.status = 'scheduled' THEN RETURN; END IF;
  IF s.status = 'rescheduled' AND s.rescheduled_to_session_id IS NOT NULL THEN
    SELECT * INTO t FROM public.class_sessions WHERE id = s.rescheduled_to_session_id;
    IF FOUND THEN
      IF t.status <> 'scheduled' THEN RAISE EXCEPTION 'the makeup class is already %, so this cannot be undone', t.status; END IF;
      IF EXISTS (SELECT 1 FROM public.attendance WHERE session_id = t.id) THEN RAISE EXCEPTION 'attendance already taken on the makeup class'; END IF;
      UPDATE public.class_sessions SET rescheduled_to_session_id = NULL WHERE id = s.id;
      DELETE FROM public.class_sessions WHERE id = t.id;
    END IF;
  END IF;
  UPDATE public.class_sessions
  SET status = 'scheduled', missed_policy = NULL, reason = NULL, rescheduled_to_session_id = NULL, changed_by = auth.uid()
  WHERE id = s.id;
END $$;

-- B4. Remove a routine slot: deactivate it and drop its FUTURE untouched classes (history is kept)
CREATE OR REPLACE FUNCTION public.remove_routine(p_schedule uuid)
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE sc public.schedules%rowtype; n int; v_today date := (now() AT TIME ZONE 'Asia/Dhaka')::date;
BEGIN
  SELECT * INTO sc FROM public.schedules WHERE id = p_schedule;
  IF NOT FOUND OR NOT (public.is_batch_teacher(sc.batch_id) OR public.is_developer()) THEN RAISE EXCEPTION 'not allowed'; END IF;
  UPDATE public.schedules SET is_active = false WHERE id = p_schedule;
  DELETE FROM public.class_sessions cs
  WHERE cs.schedule_id = p_schedule AND cs.status = 'scheduled' AND NOT cs.is_makeup AND cs.session_date >= v_today
    AND NOT EXISTS (SELECT 1 FROM public.attendance a WHERE a.session_id = cs.id);
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$;

-- ============================ PRIVILEGES ============================
DO $$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY[
    'public.accept_chat_invite(uuid,text)', 'public.search_registered_students(text)',
    'public.search_students_directory(text,text,text,text)', 'public.search_linkable_accounts(text)',
    'public.link_offline_member(uuid,uuid)', 'public.leave_batch(uuid,text)',
    'public.delete_batch_permanently(uuid)', 'public.delete_member_permanently(uuid)',
    'public.ensure_sessions(uuid,int)', 'public.cancel_session(uuid,text)',
    'public.reopen_session(uuid)', 'public.remove_routine(uuid)'
  ] LOOP
    IF to_regprocedure(f) IS NOT NULL THEN
      EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon', f);
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f);
    END IF;
  END LOOP;
END $$;
