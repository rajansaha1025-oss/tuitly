-- ============================================================================
-- TUITLY V15 — SECURE PUSH WEBHOOK TRIGGER (pg_net + Shared Secret Header)
-- !! NEVER commit the real secret to GitHub. The old secret was exposed -> generate a NEW one
--    (e.g. run `openssl rand -hex 32`, or any 40+ char random string).
-- Step 1: In Supabase Dashboard -> Edge Functions -> Secrets, add:
--         PUSH_WEBHOOK_SECRET = PASTE_YOUR_NEW_SECRET_HERE
-- Step 2: Update 'send-push' Edge Function with supabase_send_push_edge_function.ts
-- Step 3: Run this SQL ONCE in Supabase SQL Editor -> New Query
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pg_net;

CREATE OR REPLACE FUNCTION public.trg_send_push_webhook()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM net.http_post(
    url := 'https://difghtawksyjgukngiez.supabase.co/functions/v1/send-push',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-push-secret', 'PASTE_YOUR_NEW_SECRET_HERE'
    ),
    body := jsonb_build_object('record', row_to_json(NEW))
  );
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  -- Never block notification insert if push webhook fails
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS t_push_webhook ON public.notifications;
CREATE TRIGGER t_push_webhook
  AFTER INSERT ON public.notifications
  FOR EACH ROW EXECUTE FUNCTION public.trg_send_push_webhook();
