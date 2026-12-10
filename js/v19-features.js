import { esc, jsq, today, fmtDate, taka, tag, wa, toast, ask, emptyState } from './utils.js';

/* ---------- 1. Branded Teacher Digital Visiting Card (HD PNG Canvas) ---------- */
export async function openVisitingCardModal(prof, tp, subsText, tid) {
  const link = location.origin + location.pathname + '?teacher=' + tid;
  const m = document.createElement('div');
  m.className = 'modal';
  m.setAttribute('role', 'dialog');
  m.setAttribute('aria-modal', 'true');
  m.innerHTML = `<div class="sheet" style="max-width:540px;width:100%">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
      <h3 style="margin:0">🪪 Teacher Digital Visiting Card</h3>
      <button type="button" class="link" style="padding:0;font-size:18px" data-close>✕</button>
    </div>
    <p class="muted" style="margin:0 0 10px;font-size:12.5px">Share this HD visiting card on Facebook, WhatsApp or Messenger so students can find your batches on Tuitly.</p>
    <canvas id="vcCanvas" width="1080" height="600" style="width:100%;height:auto;border-radius:12px;border:1px solid var(--line);display:block"></canvas>
    <div class="row" style="margin-top:12px">
      <button type="button" class="btn sm" id="vcDown">⬇️ Download PNG</button>
      <button type="button" class="btn sm ghost" id="vcCopy">🔗 Copy Profile Link</button>
    </div>
  </div>`;
  document.body.appendChild(m);
  m.onclick = e => { if (e.target === m || e.target.closest('[data-close]')) m.remove(); };

  const canvas = m.querySelector('#vcCanvas');
  const ctx = canvas.getContext('2d');
  // Rich Emerald gradient background
  const grad = ctx.createLinearGradient(0, 0, 1080, 600);
  grad.addColorStop(0, '#0F2E22');
  grad.addColorStop(1, '#1B4332');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1080, 600);
  // Gold accent bar & decorative circle
  ctx.fillStyle = '#D9A026';
  ctx.fillRect(0, 0, 1080, 14);
  ctx.fillStyle = 'rgba(217,160,38,0.12)';
  ctx.beginPath(); ctx.arc(960, 120, 220, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(100, 560, 160, 0, Math.PI * 2); ctx.fill();

  // Brand header
  ctx.fillStyle = '#D9A026';
  ctx.font = '800 28px system-ui, sans-serif';
  ctx.fillText('TUITLY · VERIFIED EDUCATOR CARD', 64, 82);

  // Avatar circle
  ctx.fillStyle = '#2D6A4F';
  ctx.beginPath(); ctx.arc(134, 215, 70, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#D9A026'; ctx.lineWidth = 5; ctx.stroke();
  const ini = (prof?.name || 'T').split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 46px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(ini, 134, 232);
  ctx.textAlign = 'left';

  // Teacher name + badge
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 46px system-ui, sans-serif';
  ctx.fillText((prof?.name || 'Teacher').slice(0, 28) + (tp?.is_verified ? ' ✔' : ''), 235, 195);

  const edu = [tp?.department, tp?.university].filter(Boolean).join(' · ') || tp?.qualification || 'Private Tutor & Batch Educator';
  ctx.fillStyle = '#D1FAE5';
  ctx.font = '600 26px system-ui, sans-serif';
  ctx.fillText(edu.slice(0, 52), 235, 240);

  const loc = prof?.area || 'Bangladesh';
  ctx.fillStyle = '#FDE68A';
  ctx.font = '600 24px system-ui, sans-serif';
  ctx.fillText('📍 ' + loc.slice(0, 50), 235, 282);

  // Divider
  ctx.strokeStyle = 'rgba(255,255,255,0.2)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(64, 330); ctx.lineTo(1016, 330); ctx.stroke();

  // Subjects & Rating
  ctx.fillStyle = '#94A3B8';
  ctx.font = '700 20px system-ui, sans-serif';
  ctx.fillText('SUBJECTS & SPECIALTY', 64, 376);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '600 27px system-ui, sans-serif';
  ctx.fillText((subsText || 'Academic & Board Exam Preparation').slice(0, 58), 64, 418);

  if (tp?.rating_count > 0) {
    ctx.fillStyle = '#FBBF24';
    ctx.font = '700 24px system-ui, sans-serif';
    ctx.fillText(`★ ${tp.rating_avg} Rating (${tp.rating_count} reviews) · ${tp.follower_count || 0} followers`, 64, 468);
  }

  // Footer link pill
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(64, 505, 952, 58);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '600 22px system-ui, sans-serif';
  ctx.fillText('Join my batches on Tuitly:  ' + link.replace(/^https?:\/\//, '').slice(0, 58), 84, 542);

  m.querySelector('#vcDown').onclick = () => {
    const a = document.createElement('a');
    a.download = 'Tuitly-Card-' + (prof?.name || 'Teacher').replace(/\s+/g, '_') + '.png';
    a.href = canvas.toDataURL('image/png');
    a.click();
    toast('Visiting card PNG downloaded!', 'ok');
  };
  m.querySelector('#vcCopy').onclick = () => {
    navigator.clipboard?.writeText(link).then(() => toast('Profile link copied!', 'ok'));
  };
}

/* ---------- 2. Homework / Assignment Tracker ---------- */
export async function homeworkTabView(sb, q, b) {
  const { data: hws, error } = await sb.from('homeworks').select('*').eq('batch_id', b.id).order('created_at', { ascending: false }).limit(30);
  if (error) return emptyState('📘', 'Homework Table Not Installed', 'Run Tuitly_V19_MegaPro_Patch.sql in Supabase SQL Editor first.');
  const hwIds = (hws || []).map(h => h.id);
  const subs = hwIds.length ? (await sb.from('homework_submissions').select('*,profiles(name)').in('homework_id', hwIds)).data || [] : [];

  return `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:12px">
    <div class="muted">${(hws || []).length} homework assignment(s)</div>
    <button class="btn sm" onclick="onAddHomework('${b.id}')">+ Assign Homework</button>
  </div>
  ${(hws || []).length ? `<div class="grid2">${hws.map(h => {
    const hs = subs.filter(s => s.homework_id === h.id);
    return `<div class="card" style="margin:0">
      <div class="badges"><b>${esc(h.title)}</b>${h.due_date ? tag('Due ' + fmtDate(h.due_date), 'warn') : ''}</div>
      ${h.description ? `<div class="muted" style="margin-top:4px;white-space:pre-wrap">${esc(h.description)}</div>` : ''}
      <div class="muted" style="margin-top:8px;font-size:12px"><b>${hs.length} submission(s)</b>${hs.length ? ': ' + hs.map(x => `${esc(x.profiles?.name || 'Student')} (${x.status})`).join(', ') : ''}</div>
      <div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap">
        ${hs.length ? `<button class="btn sm ghost" onclick="onReviewHomework('${h.id}',${jsq(h.title)})">Review Submissions (${hs.length})</button>` : ''}
        <button class="link" style="color:var(--bad)" onclick="onDeleteHomework('${h.id}')">Delete</button>
      </div>
    </div>`;
  }).join('')}</div>` : emptyState('📘', 'No homework assigned yet', 'Assign chapter questions or practice sheets with deadlines and track student submissions.', `<button class="btn sm" onclick="onAddHomework('${b.id}')">+ Assign Homework</button>`)}`;
}

export async function addHomeworkModal(sb, me, bid, onDone) {
  const r = await ask('📘 Assign Homework', [
    { name: 'ti', label: 'Homework Title', placeholder: 'e.g., Math Ex-3.2 (Q1 to Q10)' },
    { name: 'ds', label: 'Instructions / Details', placeholder: 'Solve in notebook & submit photo before class' },
    { name: 'dd', type: 'date', label: 'Due Date', value: today() }
  ], 'Post & Notify');
  if (!r || !r.ti) return;
  const { error } = await sb.from('homeworks').insert({ batch_id: bid, teacher_id: me.id, title: r.ti, description: r.ds || null, due_date: r.dd || null });
  if (error) return toast(error.message, 'bad');
  // Notify linked students
  const { data: ms } = await sb.from('batch_members').select('student_id').eq('batch_id', bid).eq('status', 'active').not('student_id', 'is', null);
  if (ms?.length) {
    await sb.from('notifications').insert(ms.filter(x => x.student_id !== me.id).map(x => ({
      user_id: x.student_id, title: '📘 New Homework: ' + r.ti, body: (r.dd ? 'Due: ' + fmtDate(r.dd) + ' · ' : '') + (r.ds || 'Check your batch.'), type: 'announcement', ref_id: bid
    })));
  }
  toast('Homework assigned & students notified!', 'ok');
  if (onDone) onDone();
}

export async function reviewHomeworkModal(sb, hwId, title, onDone) {
  const { data: subs } = await sb.from('homework_submissions').select('*,profiles(name)').eq('homework_id', hwId).order('submitted_at', { ascending: false });
  const m = document.createElement('div');
  m.className = 'modal';
  m.innerHTML = `<div class="sheet" style="max-width:520px;width:100%">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px"><h3 style="margin:0">📘 Submissions: ${esc(title)}</h3><button class="link" style="padding:0;font-size:18px" data-close>✕</button></div>
    ${(subs || []).map(s => `<div style="padding:9px 0;border-bottom:1px solid var(--line);display:flex;justify-content:space-between;align-items:center;gap:8px">
      <div><b>${esc(s.profiles?.name || 'Student')}</b> ${tag(s.status, s.status === 'checked' ? 'ok' : 'warn')}<div class="muted" style="font-size:12px">${esc(s.note || 'Submitted')}</div></div>
      <div style="display:flex;gap:6px">
        <button class="btn sm" data-chk="${s.id}">✓ Checked</button>
        <button class="btn sm ghost" data-redo="${s.id}">Redo</button>
      </div>
    </div>`).join('') || '<p class="muted">No submissions yet.</p>'}
    <button class="btn ghost full" style="margin-top:12px" data-close>Close</button>
  </div>`;
  m.onclick = async e => {
    if (e.target === m || e.target.closest('[data-close]')) { m.remove(); return; }
    const chk = e.target.closest('[data-chk]'), redo = e.target.closest('[data-redo]');
    if (chk || redo) {
      const id = chk ? chk.dataset.chk : redo.dataset.redo;
      await sb.from('homework_submissions').update({ status: chk ? 'checked' : 'redo' }).eq('id', id);
      toast(chk ? 'Marked Checked!' : 'Marked Redo', 'ok');
      m.remove();
      if (onDone) onDone();
    }
  };
  document.body.appendChild(m);
}

/* ---------- 3. Syllabus / Chapter Progress Tracker ---------- */
export async function syllabusTabView(sb, b) {
  const { data: chs, error } = await sb.from('syllabus_chapters').select('*').eq('batch_id', b.id).order('sort_order').order('updated_at');
  if (error) return emptyState('📖', 'Syllabus Table Not Installed', 'Run Tuitly_V19_MegaPro_Patch.sql in Supabase SQL Editor first.');
  const list = chs || [];
  const done = list.filter(c => c.status === 'completed').length;
  const pct = list.length ? Math.round((done / list.length) * 100) : 0;

  return `<div class="card" style="background:var(--g-soft);margin-bottom:12px">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
      <div><b>Syllabus Progress: ${pct}%</b><div class="muted">${done} of ${list.length} chapter(s) completed</div></div>
      <button class="btn sm" onclick="onAddChapter('${b.id}')">+ Add Chapter</button>
    </div>
    <div class="prog-bar" style="margin-top:8px"><div class="prog-fill" style="width:${Math.max(pct, list.length ? 4 : 0)}%"></div></div>
  </div>
  ${list.length ? `<div class="grid2">${list.map(c => {
    const cls = c.status === 'completed' ? 'ok' : c.status === 'in_progress' ? 'warn' : '';
    const lbl = c.status === 'completed' ? '✓ Completed' : c.status === 'in_progress' ? '🔄 In Progress' : '⏳ Pending';
    const nextSt = c.status === 'pending' ? 'in_progress' : c.status === 'in_progress' ? 'completed' : 'pending';
    return `<div class="card" style="margin:0;display:flex;justify-content:space-between;align-items:center;gap:10px">
      <div style="min-width:0">
        <div class="badges"><b>${esc(c.chapter_title)}</b>${tag(lbl, cls)}</div>
        ${c.subject_name ? `<div class="muted" style="font-size:12px;margin-top:2px">${esc(c.subject_name)}</div>` : ''}
      </div>
      <div style="display:flex;gap:6px;flex:0 0 auto">
        <button class="btn sm ghost" onclick="onCycleChapter('${c.id}','${nextSt}')">Next Stage</button>
        <button class="link" style="color:var(--bad)" onclick="onDeleteChapter('${c.id}')">✕</button>
      </div>
    </div>`;
  }).join('')}</div>` : emptyState('📖', 'No syllabus chapters added yet', 'Add chapters (e.g., Ch-1 Vector, Ch-2 Dynamics) to track completion % cleanly.', `<button class="btn sm" onclick="onAddChapter('${b.id}')">+ Add Chapter</button>`)}`;
}

/* ---------- 4. 1-Tap "All Present" Attendance + Absent WhatsApp Alert ---------- */
export async function openQuickAttendanceModal(sb, q, prof, sid, bid) {
  const [ms, att] = await Promise.all([
    q(sb.from('batch_members').select('id,display_name,phone').eq('batch_id', bid).eq('status', 'active').order('joined_at')),
    q(sb.from('attendance').select('member_id,status').eq('session_id', sid))
  ]);
  if (!ms.length) return toast('No active students in this batch', 'bad');
  const state = Object.fromEntries(ms.map(m => [m.id, (att.find(a => a.member_id === m.id)?.status) || 'present']));

  const m = document.createElement('div');
  m.className = 'modal';
  m.setAttribute('role', 'dialog');
  m.setAttribute('aria-modal', 'true');
  const renderRows = () => ms.map(st => {
    const v = state[st.id];
    return `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid var(--line)">
      <b style="font-size:13.5px">${esc(st.display_name || 'Student')}</b>
      <div style="display:flex;gap:4px">
        ${[['present', 'P', 'ok'], ['late', 'L', 'warn'], ['absent', 'A', 'bad']].map(([code, lbl, cls]) =>
          `<button type="button" class="btn sm ${v === code ? '' : 'ghost'}" data-st="${st.id}" data-val="${code}" style="${v === code && cls === 'bad' ? 'background:var(--bad);color:#fff;border-color:var(--bad)' : v === code && cls === 'warn' ? 'background:#D97706;color:#fff;border-color:#D97706' : ''};padding:5px 11px">${lbl}</button>`
        ).join('')}
      </div>
    </div>`;
  }).join('');

  m.innerHTML = `<div class="sheet" style="max-width:480px;width:100%">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
      <h3 style="margin:0">⚡ Quick Attendance</h3>
      <button type="button" class="btn sm ghost" id="allPresBtn">✓ All Present</button>
    </div>
    <div id="qaList" style="max-height:320px;overflow-y:auto">${renderRows()}</div>
    <div id="qaAbsBar" style="margin-top:10px"></div>
    <div class="row" style="margin-top:12px">
      <button type="button" class="btn ghost" data-close>Close</button>
      <button type="button" class="btn" id="qaSave">Save Attendance</button>
    </div>
  </div>`;

  const listEl = m.querySelector('#qaList');
  m.querySelector('#allPresBtn').onclick = () => {
    ms.forEach(st => { state[st.id] = 'present'; });
    listEl.innerHTML = renderRows();
  };
  m.onclick = e => {
    if (e.target === m || e.target.closest('[data-close]')) { m.remove(); return; }
    const b = e.target.closest('[data-st]');
    if (b) { state[b.dataset.st] = b.dataset.val; listEl.innerHTML = renderRows(); }
  };
  m.querySelector('#qaSave').onclick = async () => {
    await q(sb.from('attendance').upsert(ms.map(st => ({ session_id: sid, member_id: st.id, status: state[st.id] })), { onConflict: 'session_id,member_id' }));
    toast('Attendance saved!', 'ok');
    const absWithPhone = ms.filter(st => state[st.id] === 'absent' && st.phone);
    if (absWithPhone.length) {
      m.querySelector('#qaAbsBar').innerHTML = `<div style="background:var(--bad-soft);border-radius:10px;padding:10px">
        <div style="font-weight:700;font-size:12.5px;margin-bottom:6px">📲 Absent WhatsApp Alerts (${absWithPhone.length}):</div>
        <div class="badges">${absWithPhone.map(st => {
          const url = wa(st.phone, `Assalamu Alaikum! ${st.display_name} aajker (${fmtDate(today())}) tuition class-e absent chilo. - ${prof?.name || 'Teacher'}`);
          return `<a class="btn sm wa" target="_blank" rel="noopener" href="${esc(url)}">Alert ${esc(st.display_name.split(' ')[0])}</a>`;
        }).join('')}</div>
      </div>`;
    } else {
      m.remove();
    }
  };
  document.body.appendChild(m);
}

/* ---------- 5. Income SVG Chart + Expense/Profit Tracker + CSV/Backup Export ---------- */
export function renderIncomeChart(fees) {
  const byMonth = {};
  for (const f of (fees || [])) {
    const key = String(f.billing_period || '').slice(0, 7) || 'Other';
    if (!byMonth[key]) byMonth[key] = { paid: 0, due: 0 };
    byMonth[key].paid += +f.amount_paid || 0;
    byMonth[key].due += Math.max(0, (+f.amount_due || 0) - (+f.discount || 0) - (+f.amount_paid || 0));
  }
  const entries = Object.entries(byMonth).sort((a, b) => a[0].localeCompare(b[0])).slice(-6);
  if (!entries.length) return '';
  const maxVal = Math.max(100, ...entries.map(([, v]) => v.paid + v.due));
  return `<div class="card" style="margin-bottom:14px">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
      <h3 style="margin:0">📊 Monthly Collection vs Due</h3>
      <span class="muted" style="font-size:11.5px">🟢 Paid · 🟠 Due</span>
    </div>
    <div style="display:flex;align-items:flex-end;gap:10px;height:130px;padding-top:10px">
      ${entries.map(([lbl, v]) => {
        const pH = Math.round((v.paid / maxVal) * 95);
        const dH = Math.round((v.due / maxVal) * 95);
        return `<div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:4px;min-width:0">
          <div style="font-size:10.5px;font-weight:700;color:var(--ok)">${v.paid ? taka(v.paid) : ''}</div>
          <div style="width:100%;max-width:44px;display:flex;flex-direction:column;justify-content:flex-end;height:96px;background:var(--bg);border-radius:8px;overflow:hidden">
            ${dH ? `<div style="height:${dH}px;background:#F59E0B" title="Due ${taka(v.due)}"></div>` : ''}
            ${pH ? `<div style="height:${pH}px;background:var(--ok)" title="Paid ${taka(v.paid)}"></div>` : ''}
          </div>
          <div class="muted" style="font-size:10.5px;white-space:nowrap">${esc(lbl)}</div>
        </div>`;
      }).join('')}
    </div>
  </div>`;
}

export function downloadCsv(filename, headers, rows) {
  const escCell = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  const csv = [headers.map(escCell).join(','), ...rows.map(r => r.map(escCell).join(','))].join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  toast('Downloaded ' + filename, 'ok');
}

export async function exportFullBackup(sb, me) {
  toast('Preparing full backup JSON...');
  const [batches, members, fees, sessions] = await Promise.all([
    sb.from('batches').select('*').eq('teacher_id', me.id).then(r => r.data || []),
    sb.from('batch_members').select('*').then(r => r.data || []),
    sb.from('fees').select('*').eq('teacher_id', me.id).then(r => r.data || []),
    sb.from('class_sessions').select('*').eq('teacher_id', me.id).limit(500).then(r => r.data || [])
  ]);
  const payload = { exported_at: new Date().toISOString(), app: 'Tuitly', batches, members, fees, sessions };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'Tuitly-Backup-' + today() + '.json';
  a.click();
  toast('Full account backup downloaded!', 'ok');
}

/* ---------- 6. Referral Card in Profile ---------- */
export function renderReferralCard(prof, refCount) {
  const code = prof?.referral_code || '';
  if (!code) return '';
  const link = location.origin + location.pathname + '?ref=' + code;
  const waUrl = `https://wa.me/?text=${encodeURIComponent(`Assalamu Alaikum! Tuition batch, routine, attendance o fee hisab rakhar jonno Tuitly free app use koro: ${link}`)}`;
  return `<div class="card" style="background:var(--gold-soft);border-color:#FDE68A">
    <div class="badges"><h3 style="margin:0">🎁 Invite Friends (Referral)</h3>${tag(refCount + ' Joined', 'ok')}</div>
    <p class="muted" style="margin:6px 0 8px">Share your invite link with fellow teachers or students — track how many join through you!</p>
    <div class="row" style="align-items:center">
      <input readonly value="${esc(link)}" style="margin:0;font-size:12px">
      <button type="button" class="btn sm" style="flex:0 0 auto" onclick="copyCode(${jsq(link)})">📋 Copy</button>
      <a class="btn sm wa" style="flex:0 0 auto" target="_blank" rel="noopener" href="${esc(waUrl)}">WhatsApp</a>
    </div>
  </div>`;
}
