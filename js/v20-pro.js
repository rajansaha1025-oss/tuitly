import { esc, jsq, today, fmtDate, hmRange, taka, tag, toast, ask, emptyState } from './utils.js';
import { downloadCsv } from './v19-features.js';

/* ---------- 1. Browser-Side Auto Image Compression (Saves 5x Storage & Data) ---------- */
export async function compressImage(file, maxW = 1280, quality = 0.78) {
  if (!file || !/^image\/(jpeg|png|webp)$/i.test(file.type || '')) return file;
  if (file.size < 220 * 1024) return file; // Already small (<220 KB)
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, maxW / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * scale));
    const h = Math.max(1, Math.round(bmp.height * scale));
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    c.getContext('2d').drawImage(bmp, 0, 0, w, h);
    bmp.close?.();
    const blob = await new Promise(res => c.toBlob(res, 'image/jpeg', quality));
    if (!blob || blob.size >= file.size) return file;
    const base = (file.name || 'photo').replace(/\.[^.]+$/, '');
    return new File([blob], base + '.jpg', { type: 'image/jpeg' });
  } catch (_) {
    return file;
  }
}

/* ---------- 2. Smart Schedule Clash Detector ---------- */
const toMin = t => {
  if (!t) return null;
  const [h, m] = String(t).split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
};
const overlaps = (s1, e1, s2, e2) => {
  const a1 = toMin(s1), b1 = toMin(e1) || (a1 + 60);
  const a2 = toMin(s2), b2 = toMin(e2) || (a2 + 60);
  if (a1 === null || a2 === null) return false;
  return a1 < b2 && a2 < b1;
};

export async function checkRoutineClash(sb, teacherId, currentBatchId, daySlots) {
  const { data: existing } = await sb
    .from('schedules')
    .select('days_of_week,start_time,end_time,batch_id,batches(name,status)')
    .eq('teacher_id', teacherId)
    .eq('is_active', true);
  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const conflicts = [];
  for (const slot of daySlots) {
    for (const ex of (existing || [])) {
      if (ex.batch_id === currentBatchId || ex.batches?.status === 'archived') continue;
      if ((ex.days_of_week || []).includes(slot.dow) && overlaps(slot.start, slot.end, ex.start_time, ex.end_time)) {
        conflicts.push(`${DAYS[slot.dow]} ${hmRange(slot.start, slot.end)} clashes with "${ex.batches?.name || 'another batch'}" (${hmRange(ex.start_time, ex.end_time)})`);
      }
    }
  }
  if (!conflicts.length) return true;
  return Boolean(await ask('⚠️ Schedule Clash Detected!', [
    { type: 'note', label: conflicts.slice(0, 3).join('\n') + '\n\nDo you still want to save this overlapping time?' }
  ], 'Save Anyway'));
}

export async function checkDateClash(sb, teacherId, currentBatchId, dateIso, startTime, endTime) {
  const { data: existing } = await sb
    .from('class_sessions')
    .select('start_time,end_time,batch_id,batches(name)')
    .eq('teacher_id', teacherId)
    .eq('session_date', dateIso)
    .eq('status', 'scheduled');
  const hit = (existing || []).find(ex => ex.batch_id !== currentBatchId && overlaps(startTime, endTime, ex.start_time, ex.end_time));
  if (!hit) return true;
  return Boolean(await ask('⚠️ Class Time Clash!', [
    { type: 'note', label: `${fmtDate(dateIso)} (${hmRange(startTime, endTime)}) overlaps with "${hit.batches?.name || 'another batch'}" (${hmRange(hit.start_time, hit.end_time)}). Save anyway?` }
  ], 'Save Anyway'));
}

/* ---------- 3. Broadcast Announcement to ALL Active Batches ---------- */
export async function openBroadcastModal(sb, onDone) {
  const r = await ask('📢 Broadcast Notice to ALL Batches', [
    { type: 'note', label: 'Pins this notice in ALL your active batches and sends an instant notification to every linked student.' },
    { name: 'ty', type: 'select', label: 'Notice Type', value: 'general', options: [['general', 'General Notice'], ['holiday', 'Holiday / Off'], ['time_change', 'Schedule Update'], ['place_change', 'Place Update']] },
    { name: 'ti', label: 'Headline / Title', placeholder: 'e.g., Next week model test starts Sunday' },
    { name: 'bo', label: 'Message Details', placeholder: 'Write full announcement...' }
  ], '📢 Broadcast Now');
  if (!r || !r.ti) return;
  const { data, error } = await sb.rpc('broadcast_all_batches', { p_title: r.ti, p_body: r.bo || '', p_type: r.ty || 'general' });
  if (error) return toast(error.message.includes('function') ? 'Run Tuitly_V20_Ultimate_Patch.sql in Supabase first' : error.message, 'bad');
  toast(`Broadcast sent to ${data || 0} active batch(es)!`, 'ok');
  if (onDone) onDone();
}

/* ---------- 4. Printable Monthly Attendance Register (Student x Dates Matrix) ---------- */
export async function openAttendanceRegisterModal(sb, q, b) {
  const ym = today().slice(0, 7);
  const start = ym + '-01';
  const [y, mo] = ym.split('-').map(Number);
  const end = `${ym}-${String(new Date(y, mo, 0).getDate()).padStart(2, '0')}`;

  const [ms, ss] = await Promise.all([
    q(sb.from('batch_members').select('id,display_name').eq('batch_id', b.id).eq('status', 'active').order('joined_at')),
    q(sb.from('class_sessions').select('id,session_date,status').eq('batch_id', b.id).gte('session_date', start).lte('session_date', end).order('session_date'))
  ]);
  const sids = ss.map(s => s.id);
  const att = sids.length ? await q(sb.from('attendance').select('session_id,member_id,status').in('session_id', sids)) : [];
  const attMap = {};
  for (const a of att) attMap[a.member_id + '_' + a.session_id] = a.status;

  const colHdrs = ss.map(s => s.session_date.slice(8, 10));
  const tableHtml = `<div id="attRegArea" style="overflow-x:auto">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
      <b>${esc(b.name)} — Attendance Register (${esc(ym)})</b>
      <span class="muted" style="font-size:11.5px">P=Present · A=Absent · L=Late</span>
    </div>
    ${ss.length && ms.length ? `<table style="width:100%;border-collapse:collapse;font-size:12px">
      <thead><tr style="background:var(--g-soft)">
        <th style="text-align:left;padding:6px 8px;border:1px solid var(--line)">Student</th>
        ${colHdrs.map(d => `<th style="padding:5px;border:1px solid var(--line);text-align:center">${esc(d)}</th>`).join('')}
        <th style="padding:6px;border:1px solid var(--line);text-align:center">%</th>
      </tr></thead>
      <tbody>
        ${ms.map(mem => {
          let pres = 0, tot = 0;
          const cells = ss.map(s => {
            const st = attMap[mem.id + '_' + s.id];
            if (st) { tot++; if (st === 'present' || st === 'late') pres++; }
            const ch = st === 'present' ? 'P' : st === 'absent' ? 'A' : st === 'late' ? 'L' : '–';
            const col = st === 'present' ? '#059669' : st === 'absent' ? '#DC2626' : st === 'late' ? '#D97706' : '#94A3B8';
            return `<td style="padding:5px;border:1px solid var(--line);text-align:center;font-weight:800;color:${col}">${ch}</td>`;
          }).join('');
          const pct = tot ? Math.round((pres / tot) * 100) + '%' : '–';
          return `<tr><td style="padding:6px 8px;border:1px solid var(--line);font-weight:700;white-space:nowrap">${esc(mem.display_name || 'Student')}</td>${cells}<td style="padding:6px;border:1px solid var(--line);text-align:center;font-weight:800">${pct}</td></tr>`;
        }).join('')}
      </tbody>
    </table>` : '<p class="muted">No classes or students recorded for this month yet.</p>'}
  </div>`;

  const m = document.createElement('div');
  m.className = 'modal';
  m.setAttribute('role', 'dialog');
  m.setAttribute('aria-modal', 'true');
  m.innerHTML = `<div class="sheet" style="max-width:740px;width:100%">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
      <h3 style="margin:0">🧾 Monthly Attendance Register</h3>
      <button type="button" class="link" style="padding:0;font-size:18px" data-close>✕</button>
    </div>
    ${tableHtml}
    <div class="row" style="margin-top:12px">
      <button type="button" class="btn sm" id="regPrint">🖨️ Print / Save PDF</button>
      <button type="button" class="btn sm ghost" id="regCsv">📥 Download CSV</button>
      <button type="button" class="btn sm ghost" data-close>Close</button>
    </div>
  </div>`;
  m.onclick = e => { if (e.target === m || e.target.closest('[data-close]')) m.remove(); };
  m.querySelector('#regCsv').onclick = () => {
    const hdr = ['Student', ...ss.map(s => s.session_date), 'Attendance %'];
    const rows = ms.map(mem => {
      let pres = 0, tot = 0;
      const vals = ss.map(s => {
        const st = attMap[mem.id + '_' + s.id] || '';
        if (st) { tot++; if (st === 'present' || st === 'late') pres++; }
        return st ? st[0].toUpperCase() : '-';
      });
      return [mem.display_name || 'Student', ...vals, tot ? Math.round((pres / tot) * 100) + '%' : '-'];
    });
    downloadCsv(`Attendance-${b.name.replace(/\s+/g, '_')}-${ym}.csv`, hdr, rows);
  };
  m.querySelector('#regPrint').onclick = () => {
    const w = window.open('', '_blank', 'width=820,height=640');
    if (!w) return toast('Allow pop-ups to print PDF', 'bad');
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Attendance Register — ${esc(b.name)}</title><style>body{font-family:system-ui,sans-serif;padding:20px;color:#0F172A}table{width:100%;border-collapse:collapse}th,td{border:1px solid #CBD5E1;padding:6px;font-size:12px}</style></head><body>${m.querySelector('#attRegArea').outerHTML}<script>window.onload=()=>{window.print();}</script></body></html>`);
    w.document.close();
  };
  document.body.appendChild(m);
}

/* ---------- 5. Student Side: My Homework (with Submit) & My Exam Results ---------- */
export async function renderStudentHwAndExams(sb, me, bids, mids, showHw, showEx) {
  let html = '';
  if (showHw && bids.length) {
    const { data: hws } = await sb.from('homeworks').select('*,batches(name)').in('batch_id', bids).order('created_at', { ascending: false }).limit(12);
    const hwIds = (hws || []).map(h => h.id);
    const { data: mySubs } = hwIds.length
      ? await sb.from('homework_submissions').select('*').in('homework_id', hwIds).eq('student_id', me.id)
      : { data: [] };
    const subMap = Object.fromEntries((mySubs || []).map(s => [s.homework_id, s]));
    if (hws?.length) {
      html += `<h3>📘 My Homework (${hws.length})</h3><div class="grid2">${hws.map(h => {
        const sub = subMap[h.id];
        return `<div class="card" style="margin:0">
          <div class="badges"><b>${esc(h.title)}</b>${sub ? tag(sub.status, sub.status === 'checked' ? 'ok' : 'warn') : tag('Pending', 'warn')}</div>
          <div class="muted" style="margin-top:3px">${esc(h.batches?.name || '')}${h.due_date ? ' · Due ' + fmtDate(h.due_date) : ''}</div>
          ${h.description ? `<div class="muted" style="margin-top:4px;font-size:12.5px">${esc(h.description)}</div>` : ''}
          <div style="margin-top:8px">
            <button class="btn sm ${sub ? 'ghost' : ''}" onclick="onSubmitHomework('${h.id}',${jsq(h.title)})">${sub ? '✏️ Update Submission' : '📤 Submit Homework'}</button>
          </div>
        </div>`;
      }).join('')}</div>`;
    }
  }
  if (showEx && mids.length) {
    const { data: marks } = await sb.from('exam_marks').select('marks_obtained,exams(title,exam_date,total_marks,pass_marks,batches(name))').in('member_id', mids).limit(15);
    if (marks?.length) {
      html += `<h3>📝 My Exam Results (${marks.length})</h3><div class="grid2">${marks.map(x => {
        const tm = +x.exams?.total_marks || 100, got = +x.marks_obtained || 0;
        const pct = Math.round((got / tm) * 100);
        const pass = got >= (+x.exams?.pass_marks || 0);
        return `<div class="card" style="margin:0">
          <div class="badges"><b>${esc(x.exams?.title || 'Exam')}</b>${tag(`${got}/${tm} (${pct}%)`, pass ? 'ok' : 'bad')}</div>
          <div class="muted" style="margin-top:4px">${esc(x.exams?.batches?.name || '')}${x.exams?.exam_date ? ' · ' + fmtDate(x.exams.exam_date) : ''}</div>
          <div class="prog-bar" style="margin-top:6px"><div class="prog-fill" style="width:${Math.min(100, Math.max(4, pct))}%"></div></div>
        </div>`;
      }).join('')}</div>`;
    }
  }
  return html;
}

export async function submitHomeworkModal(sb, me, hwId, title, onDone) {
  const r = await ask('📤 Submit Homework — ' + title, [
    { name: 'nt', label: 'Your Answer / Note', placeholder: 'e.g., Completed all 10 problems in notebook' }
  ], 'Submit');
  if (!r) return;
  const { error } = await sb.from('homework_submissions').upsert(
    { homework_id: hwId, student_id: me.id, note: r.nt || 'Submitted', status: 'submitted', submitted_at: new Date().toISOString() },
    { onConflict: 'homework_id,student_id' }
  );
  if (error) return toast(error.message, 'bad');
  toast('Homework submitted!', 'ok');
  if (onDone) onDone();
}
