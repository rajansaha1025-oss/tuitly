// Supabase Edge Function: send-push (V21 Smart Deep-Link & Grouped Push)
// Triggered by pg_net trigger `t_push_webhook` on public.notifications (INSERT)
// Required Secrets (Supabase Dashboard -> Edge Functions -> Secrets):
//   VAPID_PUBLIC_KEY    = <existing>
//   VAPID_PRIVATE_KEY   = <existing>
//   VAPID_SUBJECT       = mailto:mitulroy1111@gmail.com
//   PUSH_WEBHOOK_SECRET = <set matching secret from Tuitly_V15_Push_Webhook_Security.sql>

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.4';
import webpush from 'npm:web-push@3.6.7';

const BASE_URL = 'https://rajansaha1025-oss.github.io/tuitly/';

webpush.setVapidDetails(
  Deno.env.get('VAPID_SUBJECT') || 'mailto:mitulroy1111@gmail.com',
  Deno.env.get('VAPID_PUBLIC_KEY')!,
  Deno.env.get('VAPID_PRIVATE_KEY')!
);

function buildDeepLink(record: any): { url: string; tag: string } {
  const type = String(record?.type || 'system');
  const ref = record?.ref_id ? encodeURIComponent(String(record.ref_id)) : '';
  if (type === 'chat' && ref) return { url: `${BASE_URL}?open=chat&id=${ref}`, tag: `chat-${ref}` };
  if (type === 'fee') return { url: `${BASE_URL}?open=fees`, tag: `fee-${ref || 'gen'}` };
  if (type === 'schedule') return { url: `${BASE_URL}?open=schedule`, tag: `schedule-${ref || 'gen'}` };
  if ((type === 'enroll' || type === 'announcement') && ref) return { url: `${BASE_URL}?open=batch&id=${ref}`, tag: `${type}-${ref}` };
  return { url: BASE_URL, tag: `tuitly-${type}` };
}

Deno.serve(async (req) => {
  try {
    // Shared secret check prevents unauthorized callers from sending fake push notifications
    const expectedSecret = Deno.env.get('PUSH_WEBHOOK_SECRET');
    // Fail CLOSED: if the secret is not configured nobody can call this function.
    const provided = req.headers.get('x-push-secret') || '';
    if (!expectedSecret || provided !== expectedSecret) {
      return new Response('Unauthorized', { status: 401 });
    }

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

    const { url, tag } = buildDeepLink(record);
    const body = JSON.stringify({
      title: record.title || 'Tuitly Update',
      body: record.body || '',
      url,
      tag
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
