-- ============================================================================
-- TUITLY V5 NOTIFICATION PATCH (Run once in Supabase SQL Editor -> New Query)
-- Adds automatic notifications for:
--   1. New Chat Messages (batch group + 1-to-1 direct chat)
--   2. Fee Payment Recorded (notifies the linked student with amount & method)
-- (Time/Place change & Pinned Notice triggers are already active from V3!)
-- ============================================================================

-- 1. Notify all other chat room members on new message
CREATE OR REPLACE FUNCTION public.trg_notify_chat_msg() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_room public.chat_rooms%rowtype;
  v_sender text;
  v_room_name text;
  v_preview text;
BEGIN
  SELECT * INTO v_room FROM public.chat_rooms WHERE id = NEW.room_id;
  SELECT COALESCE(name, 'Someone') INTO v_sender FROM public.profiles WHERE id = NEW.sender_id;
  v_preview := CASE
    WHEN NEW.file_name IS NOT NULL AND NEW.file_name <> '' THEN
      CASE
        WHEN NEW.file_name ~* '^(voice_note_|audio_)' THEN '🎙️ Sent a voice note'
        WHEN NEW.msg_type = 'image' THEN '📷 Sent a photo: ' || NEW.file_name
        ELSE '📎 Sent a file: ' || NEW.file_name
      END
    ELSE LEFT(COALESCE(NEW.body, 'New message'), 90)
  END;

  IF v_room.type = 'batch' AND v_room.batch_id IS NOT NULL THEN
    SELECT COALESCE(name, 'Batch Chat') INTO v_room_name FROM public.batches WHERE id = v_room.batch_id;
    INSERT INTO public.notifications(user_id, title, body, type, ref_id)
    SELECT DISTINCT u, v_room_name, v_sender || ': ' || v_preview, 'chat', NEW.room_id
    FROM (
      SELECT student_id AS u FROM public.batch_members WHERE batch_id = v_room.batch_id AND status = 'active'
      UNION SELECT cr_user_id FROM public.batches WHERE id = v_room.batch_id
      UNION SELECT teacher_id FROM public.batches WHERE id = v_room.batch_id
    ) x
    WHERE u IS NOT NULL AND u <> NEW.sender_id;
  ELSIF v_room.type = 'direct' THEN
    INSERT INTO public.notifications(user_id, title, body, type, ref_id)
    VALUES (
      CASE WHEN v_room.user_a = NEW.sender_id THEN v_room.user_b ELSE v_room.user_a END,
      'Message from ' || v_sender,
      v_preview,
      'chat',
      NEW.room_id
    );
  END IF;

  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS t_notify_chat_msg ON public.messages;
CREATE TRIGGER t_notify_chat_msg
  AFTER INSERT ON public.messages FOR EACH ROW EXECUTE FUNCTION public.trg_notify_chat_msg();

-- 2. Notify linked student when Teacher records a fee payment
CREATE OR REPLACE FUNCTION public.trg_notify_fee_payment() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_fee public.fees%rowtype;
  v_student uuid;
  v_bname text;
BEGIN
  SELECT * INTO v_fee FROM public.fees WHERE id = NEW.fee_id;
  IF v_fee.member_id IS NULL THEN RETURN NEW; END IF;

  SELECT student_id INTO v_student FROM public.batch_members WHERE id = v_fee.member_id;
  IF v_student IS NULL OR v_student = auth.uid() THEN RETURN NEW; END IF;

  SELECT COALESCE(name, 'Tuition') INTO v_bname FROM public.batches WHERE id = v_fee.batch_id;

  INSERT INTO public.notifications(user_id, title, body, type, ref_id)
  VALUES (
    v_student,
    'Payment Received: ৳' || TRIM(to_char(NEW.amount, 'FM999,999,990')),
    v_bname || ' (' || v_fee.billing_period || ') · Method: ' || UPPER(COALESCE(NEW.method, 'cash'))
      || COALESCE(' · Trx: ' || NULLIF(NEW.trx_id, ''), ''),
    'payment',
    v_fee.id
  );

  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS t_notify_fee_payment ON public.fee_payments;
CREATE TRIGGER t_notify_fee_payment
  AFTER INSERT ON public.fee_payments FOR EACH ROW EXECUTE FUNCTION public.trg_notify_fee_payment();
