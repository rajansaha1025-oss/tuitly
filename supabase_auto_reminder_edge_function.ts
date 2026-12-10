// Supabase Edge Function: auto-reminder (V19 — ৳0/month Free Cron Engine)
// Call daily via cron-job.org (e.g., 7:30 AM Asia/Dhaka) with header:
//   x-cron-secret: <CRON_REMINDER_SECRET>
// Checks platform_settings.feature_flags->>'auto_reminders' before sending!

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.4';

Deno.serve(async (req) => {
  try {
    const secret = Deno.env.get('CRON_REMINDER_SECRET');
    if (!secret || req.headers.get('x-cron-secret') !== secret) {
      return new Response('Unauthorized', { status: 401 });
    }

    const sb = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );

    // Respect Admin Panel feature switch!
    const { data: ps } = await sb.from('platform_settings').select('feature_flags').eq('id', 1).single();
    if (!ps?.feature_flags?.auto_reminders) {
      return new Response(JSON.stringify({ skipped: 'auto_reminders flag is OFF' }), { status: 200 });
    }

    // Today's date in Asia/Dhaka (UTC+6)
    const dhaka = new Date(Date.now() + 6 * 3600 * 1000).toISOString().slice(0, 10);

    // 1. Today's scheduled classes -> notify teachers & linked students
    const { data: sessions } = await sb
      .from('class_sessions')
      .select('id, batch_id, teacher_id, start_time, batches(name)')
      .eq('session_date', dhaka)
      .eq('status', 'scheduled');

    const notifs: any[] = [];
    for (const s of (sessions || [])) {
      const bname = (s as any).batches?.name || 'Class';
      const tm = String(s.start_time || '').slice(0, 5);
      notifs.push({
        user_id: s.teacher_id,
        title: `⏰ Class Today: ${bname}`,
        body: `Scheduled at ${tm} today.`,
        type: 'schedule',
        ref_id: s.batch_id
      });
      const { data: members } = await sb
        .from('batch_members')
        .select('student_id')
        .eq('batch_id', s.batch_id)
        .eq('status', 'active')
        .not('student_id', 'is', null);
      for (const m of (members || [])) {
        if (m.student_id !== s.teacher_id) {
          notifs.push({
            user_id: m.student_id,
            title: `⏰ Class Today: ${bname}`,
            body: `Your class starts at ${tm} today.`,
            type: 'schedule',
            ref_id: s.batch_id
          });
        }
      }
    }

    // 2. Unpaid fees on the 5th of the month -> gentle reminder to linked students
    const dayOfMonth = Number(dhaka.slice(8, 10));
    if (dayOfMonth === 5 || dayOfMonth === 15) {
      const { data: dues } = await sb
        .from('fees')
        .select('billing_period, amount_due, discount, amount_paid, batches(name), batch_members(student_id)')
        .neq('status', 'paid')
        .not('member_id', 'is', null)
        .limit(200);
      for (const f of (dues || [])) {
        const sid = (f as any).batch_members?.student_id;
        const rem = Math.max(0, (+f.amount_due || 0) - (+f.discount || 0) - (+f.amount_paid || 0));
        if (sid && rem > 0) {
          notifs.push({
            user_id: sid,
            title: `💳 Tuition Fee Reminder`,
            body: `৳${rem} due for ${(f as any).batches?.name || 'Tuition'} (${f.billing_period}).`,
            type: 'fee'
          });
        }
      }
    }

    if (notifs.length) await sb.from('notifications').insert(notifs);
    return new Response(JSON.stringify({ ok: true, date: dhaka, sent: notifs.length }), {
      headers: { 'Content-Type': 'application/json' },
      status: 200
    });
  } catch (e: any) {
    return new Response(String(e?.message || e), { status: 500 });
  }
});
