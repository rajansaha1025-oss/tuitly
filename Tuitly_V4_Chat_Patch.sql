-- ============================================================================
-- TUITLY V4 CHAT PATCH (Run once in Supabase SQL Editor -> New Query -> RUN)
-- Adds: Reply-to-message, Message Delete, Emoji Reactions, Admin-Only Quiet Mode
-- ============================================================================

ALTER TABLE public.messages
  ADD COLUMN IF NOT EXISTS reply_to_id bigint REFERENCES public.messages(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS reactions jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.chat_rooms
  ADD COLUMN IF NOT EXISTS only_admins_can_send boolean NOT NULL DEFAULT false;

-- Allow sender, batch teacher, or developer to delete messages
DROP POLICY IF EXISTS m_del ON public.messages;
CREATE POLICY m_del ON public.messages FOR DELETE TO authenticated USING (
  sender_id = auth.uid()
  OR public.is_developer()
  OR EXISTS (SELECT 1 FROM public.chat_rooms r WHERE r.id = room_id AND r.batch_id IS NOT NULL AND public.is_batch_teacher(r.batch_id))
);

-- Respect Admin-Only Quiet Mode on batch chat insert
DROP POLICY IF EXISTS m_ins ON public.messages;
CREATE POLICY m_ins ON public.messages FOR INSERT TO authenticated WITH CHECK (
  sender_id = auth.uid()
  AND public.can_access_room(room_id)
  AND NOT EXISTS (
    SELECT 1 FROM public.chat_rooms r
    WHERE r.id = room_id AND r.type = 'batch' AND r.only_admins_can_send = true
      AND NOT (public.is_batch_teacher(r.batch_id) OR public.is_batch_cr(r.batch_id))
  )
);

-- Allow batch teacher / CR to toggle only_admins_can_send
DROP POLICY IF EXISTS cr_upd ON public.chat_rooms;
CREATE POLICY cr_upd ON public.chat_rooms FOR UPDATE TO authenticated USING (
  type = 'batch' AND (public.is_batch_teacher(batch_id) OR public.is_batch_cr(batch_id))
);

-- Safe emoji reaction toggle RPC (any room member can react without full UPDATE permission)
CREATE OR REPLACE FUNCTION public.toggle_reaction(p_msg_id bigint, p_emoji text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_room uuid;
  v_react jsonb;
  v_arr jsonb;
  v_uid text := auth.uid()::text;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'login required'; END IF;
  SELECT room_id, COALESCE(reactions, '{}'::jsonb) INTO v_room, v_react FROM public.messages WHERE id = p_msg_id;
  IF NOT FOUND OR NOT public.can_access_room(v_room) THEN RAISE EXCEPTION 'not allowed'; END IF;

  v_arr := COALESCE(v_react -> p_emoji, '[]'::jsonb);
  IF v_arr ? v_uid THEN
    SELECT COALESCE(jsonb_agg(elem), '[]'::jsonb) INTO v_arr FROM jsonb_array_elements_text(v_arr) elem WHERE elem <> v_uid;
  ELSE
    v_arr := v_arr || to_jsonb(v_uid);
  END IF;

  IF jsonb_array_length(v_arr) = 0 THEN
    v_react := v_react - p_emoji;
  ELSE
    v_react := jsonb_set(v_react, ARRAY[p_emoji], v_arr, true);
  END IF;

  UPDATE public.messages SET reactions = v_react WHERE id = p_msg_id;
  RETURN v_react;
END $$;
