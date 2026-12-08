// Supabase Edge Function: send-push
// Triggered by Database Webhook on public.notifications (INSERT)
// Required Secrets (Supabase Dashboard -> Edge Functions -> Secrets):
//   VAPID_PUBLIC_KEY  = <from PUSH_DEPLOY_GUIDE.txt>
//   VAPID_PRIVATE_KEY = <from PUSH_DEPLOY_GUIDE.txt>
//   VAPID_SUBJECT     = mailto:mitulroy1111@gmail.com

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.4';
import webpush from 'npm:web-push@3.6.7';

webpush.setVapidDetails(
  Deno.env.get('VAPID_SUBJECT') || 'mailto:mitulroy1111@gmail.com',
  Deno.env.get('VAPID_PUBLIC_KEY')!,
  Deno.env.get('VAPID_PRIVATE_KEY')!
);

Deno.serve(async (req) => {
  try {
    const payload = await req.json();
    const record = payload.record || payload;
    if (!record?.user_id) return new Response('no user_id', { status: 200 });

    const sb = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );

    const { data: subs } = await sb
      .from('push_subscriptions')
      .select('id, endpoint, keys')
      .eq('user_id', record.user_id);

    if (!subs || subs.length === 0) return new Response('no subscriptions', { status: 200 });

    const body = JSON.stringify({
      title: record.title || 'Tuitly Update',
      body: record.body || '',
      url: 'https://rajansaha1025-oss.github.io/tuitly/'
    });

    for (const s of subs) {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: s.keys }, body);
      } catch (err: any) {
        if (err?.statusCode === 404 || err?.statusCode === 410) {
          await sb.from('push_subscriptions').delete().eq('id', s.id);
        }
      }
    }
    return new Response('sent', { status: 200 });
  } catch (e: any) {
    return new Response(String(e?.message || e), { status: 500 });
  }
});
