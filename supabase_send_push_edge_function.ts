// Supabase Edge Function: send-push (V28 — Dual Push: Web/PWA VAPID + Native Android FCM HTTP v1)
// Triggered by pg_net trigger `t_push_webhook` on public.notifications (INSERT)
//
// Required Secrets (Supabase Dashboard -> Edge Functions -> Secrets):
//   VAPID_PUBLIC_KEY      = <your VAPID public key>
//   VAPID_PRIVATE_KEY     = <your VAPID private key>   (NEVER commit this to GitHub)
//   VAPID_SUBJECT         = mailto:you@example.com     (optional)
//   PUSH_WEBHOOK_SECRET   = <same secret used in Tuitly_V15_Push_Webhook_Security.sql>
//   FCM_SERVICE_ACCOUNT   = <entire Firebase service-account JSON, pasted as one value>
//                           (Firebase Console -> Project settings -> Service accounts -> Generate new private key)
//                           Optional: if missing, only Web Push is sent.
//
// Zero-cost: Firebase Cloud Messaging is free. No extra Deno dependency (OAuth2 JWT is signed with WebCrypto).

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.4';
import webpush from 'npm:web-push@3.6.7';

const BASE_URL = 'https://rajansaha1025-oss.github.io/tuitly/';

/* ---------- Web Push (VAPID) ---------- */
const VAPID_PUBLIC = Deno.env.get('VAPID_PUBLIC_KEY') || '';
const VAPID_PRIVATE = Deno.env.get('VAPID_PRIVATE_KEY') || '';
const webPushReady = !!(VAPID_PUBLIC && VAPID_PRIVATE);
if (webPushReady) {
  // Subject must be mailto: or https:. Falls back to the site URL so no personal email is stored in code.
  webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT') || BASE_URL, VAPID_PUBLIC, VAPID_PRIVATE);
}

/* ---------- FCM HTTP v1 (service-account OAuth2, WebCrypto only) ---------- */
type ServiceAccount = { client_email: string; private_key: string; project_id: string };

function loadServiceAccount(): ServiceAccount | null {
  const raw = Deno.env.get('FCM_SERVICE_ACCOUNT') || Deno.env.get('FIREBASE_SERVICE_ACCOUNT_JSON');
  if (!raw) return null;
  try {
    const sa = JSON.parse(raw);
    if (sa?.client_email && sa?.private_key && sa?.project_id) return sa as ServiceAccount;
  } catch (_) { /* fall through */ }
  console.error('FCM_SERVICE_ACCOUNT secret is not valid service-account JSON');
  return null;
}

function b64url(input: string | ArrayBuffer): string {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : new Uint8Array(input);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function pemToDer(pem: string): ArrayBuffer {
  const b64 = pem.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g, '');
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}

let fcmTokenCache: { token: string; exp: number } | null = null;

async function getFcmAccessToken(sa: ServiceAccount): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (fcmTokenCache && fcmTokenCache.exp - 60 > now) return fcmTokenCache.token;

  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = b64url(JSON.stringify({
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600
  }));
  const key = await crypto.subtle.importKey(
    'pkcs8', pemToDer(sa.private_key),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']
  );
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(`${header}.${claim}`));
  const jwt = `${header}.${claim}.${b64url(sig)}`;

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: jwt })
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || !j.access_token) throw new Error('FCM OAuth failed: ' + JSON.stringify(j).slice(0, 300));
  fcmTokenCache = { token: j.access_token, exp: now + Number(j.expires_in || 3600) };
  return j.access_token;
}

// Data-only + HIGH priority so TuitlyFirebaseMessagingService.onMessageReceived() always runs (app closed / locked).
// Returns true if the token is dead and must be deleted.
async function sendFcm(sa: ServiceAccount, accessToken: string, token: string, data: Record<string, string>): Promise<boolean> {
  const res = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: {
        token,
        data,                                   // all values MUST be strings
        android: { priority: 'HIGH', ttl: '3600s' }
      }
    })
  });
  if (res.ok) return false;
  const err = await res.json().catch(() => ({}));
  const status = String(err?.error?.status || '');
  const msg = String(err?.error?.message || '');
  console.error('FCM send failed', res.status, status, msg.slice(0, 200));
  return res.status === 404 || status === 'NOT_FOUND' || status === 'UNREGISTERED' ||
    (status === 'INVALID_ARGUMENT' && /registration token/i.test(msg));
}

/* ---------- Deep links (same for Web + Native) ---------- */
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
    // Shared secret check prevents unauthorized callers from sending fake push notifications.
    // Fail CLOSED: if the secret is not configured nobody can call this function.
    const expectedSecret = Deno.env.get('PUSH_WEBHOOK_SECRET');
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

    const [subsRes, fcmRes] = await Promise.all([
      sb.from('push_subscriptions').select('id, endpoint, keys').eq('user_id', record.user_id),
      sb.from('fcm_tokens').select('id, token').eq('user_id', record.user_id)
    ]);
    const subs = subsRes.data || [];
    const fcmTokens = fcmRes.data || [];   // table may not exist yet -> data is null -> []
    if (subs.length === 0 && fcmTokens.length === 0) return new Response('no subscriptions', { status: 200 });

    const { url, tag } = buildDeepLink(record);
    const title = String(record.title || 'Tuitly Update');
    const text = String(record.body || '');
    let sentWeb = 0, sentFcm = 0;

    // 1) Web / PWA push
    if (webPushReady && subs.length) {
      const body = JSON.stringify({ title, body: text, url, tag });
      for (const s of subs) {
        try {
          await webpush.sendNotification({ endpoint: s.endpoint, keys: s.keys }, body);
          sentWeb++;
        } catch (err: any) {
          if (err?.statusCode === 404 || err?.statusCode === 410) {
            await sb.from('push_subscriptions').delete().eq('id', s.id);
          }
        }
      }
    }

    // 2) Native Android push (FCM HTTP v1, data-only HIGH priority)
    const sa = loadServiceAccount();
    if (sa && fcmTokens.length) {
      try {
        const accessToken = await getFcmAccessToken(sa);
        const data: Record<string, string> = {
          title, body: text, url, tag,
          type: String(record.type || 'system'),
          ref_id: record.ref_id ? String(record.ref_id) : ''
        };
        for (const t of fcmTokens) {
          try {
            const dead = await sendFcm(sa, accessToken, t.token, data);
            if (dead) await sb.from('fcm_tokens').delete().eq('id', t.id);
            else sentFcm++;
          } catch (e) { console.error('FCM send error', e); }
        }
      } catch (e) {
        console.error('FCM auth error', e);
      }
    }

    return new Response(JSON.stringify({ web: sentWeb, fcm: sentFcm }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  } catch (e: any) {
    return new Response(String(e?.message || e), { status: 500 });
  }
});
