import { getLang } from './i18n.js';
import { esc, jsq, today, fmtDate, hmRange, taka, tag, wa, toast, ask, emptyState } from './utils.js';

export const DEFAULT_FLAGS = {
  dark_mode: true,
  today_dashboard: true,
  holiday_calendar: true,
  fee_receipt: false,
  exam_marks: false,
  guardian_link: false,
  teacher_nid_verify: false,
  bn_en_toggle: true,
  onboarding_pwa: true,
  quick_fab_refresh: true,
  visiting_card: true,
  homework_tracker: false,
  syllabus_tracker: false,
  quick_attendance: true,
  income_charts: true,
  expense_tracker: false,
  data_export: true,
  auto_reminders: false,
  privacy_controls: true,
  referral_system: true,
  image_compress: true,
  attendance_register: true,
  broadcast_notice: true,
  clash_detector: true,
  featured_teachers: false,
  pro_limits: false,
  chat_heads_quick_reply: true,
  native_haptics: true,
  native_back_nav: true,
  native_local_alarms: true,
  native_share_sheet: true,
  native_biometric_lock: true,
  native_apk_updater: true
};

export const FLAG_META = [
  ['dark_mode', '🌙 Dark Mode Toggle', 'Header-e Light/Dark switch (raate porar jonno)'],
  ['today_dashboard', '📅 Aajker Class Hero', 'Dashboard-er ekdom upore today\'s classes priority card'],
  ['holiday_calendar', '🎉 Holiday Calendar (Bulk Class Off)', 'Eid/Puja/Exam-e 1-click-e shob batch-e Class Off + notify'],
  ['bn_en_toggle', '🇧🇩 Bangla / English Toggle', 'Header-e instant বাংলা / EN switch'],
  ['onboarding_pwa', '🚀 Onboarding + PWA Install Banner', 'First-time welcome slides (PWABuilder APK-te auto-hide)'],
  ['quick_fab_refresh', '⚡ Pull-to-Refresh + Quick (+) FAB', 'Mobile swipe refresh ar Teacher Quick Action button'],
  ['visiting_card', '🪪 Digital Visiting Card (PNG)', 'Teacher 1-click HD Facebook/WhatsApp visiting card download'],
  ['quick_attendance', '✅ 1-Tap All Present + Absent Alert', 'Fast attendance toggle + absent student WhatsApp alert'],
  ['income_charts', '📊 Monthly Income & Due Chart', 'Fee Ledger-e mashik collection vs due visual chart'],
  ['data_export', '📥 CSV Export & Full JSON Backup', 'Fee Ledger CSV ar teacher account full JSON backup'],
  ['privacy_controls', '🔒 Teacher Phone Privacy Control', 'Phone/WhatsApp ke dekhbe (Everyone / Enrolled / Hidden)'],
  ['referral_system', '🎁 Referral Invite Code', 'Bondhuke invite link + joined count tracking'],
  ['fee_receipt', '🧾 Fee Payment Receipts (PDF / WA)', 'Paid/partial fee-te official printable PDF receipt'],
  ['exam_marks', '📝 Exam Marks & Progress Report PDF', 'Batch Exams tab, auto-rank ar 1-page PDF report'],
  ['guardian_link', '👨‍👩‍👧 Guardian Read-Only Portal Link', 'Login chhara guardian attendance, fee & marks dekhte parbe'],
  ['teacher_nid_verify', '🪪 Teacher NID / Certificate Verify', 'Private NID/ID upload + Admin Panel theke ✔ Verify'],
  ['homework_tracker', '📘 Homework / Assignment Tracker', 'Batch-e Homework tab, deadline & submission review'],
  ['syllabus_tracker', '📖 Syllabus / Chapter Progress', 'Chapter checklist + completion % progress bar'],
  ['expense_tracker', '💸 Expense & Net Profit Tracker', 'Transport/sheet expense record + Net Profit hisab'],
  ['auto_reminders', '⏰ Smart Auto-Reminder (Cron)', 'Daily morning class & due fee auto push (free cron-job.org)'],
  ['image_compress', '📷 Auto Image Compression', 'Uploads-e photo 200-300KB compress kore (5x storage save)'],
  ['attendance_register', '🧾 Monthly Attendance Register', 'Batch Classes tab-e printable Student × Dates P/A/L matrix'],
  ['broadcast_notice', '📢 Broadcast Notice to ALL Batches', '1-click-e teacher-er shob active batch-e notice + push'],
  ['clash_detector', '⚠️ Schedule Clash Detector', 'Time overlap hole routine/class save korar age warning'],
  ['featured_teachers', '⭐ Featured Teacher Boost Slot', 'Admin-featured teacher-ra Explore-e top-e ⭐ badge shoho thakbe'],
  ['pro_limits', '💎 Free Batch Limit Enforcement', 'Free teacher-der active batch limit (Admin-e set kora jay)'],
  ['chat_heads_quick_reply', '💬 Chat Heads & Quick Reply', 'Messenger-style floating chat bubble & Instagram-style notification quick reply'],
  ['native_haptics', '📳 Native Haptics & Status Bar', 'Android phone vibration feedback & Dark/Light status bar color sync'],
  ['native_back_nav', '⬅️ Smart Android Back Button', 'Hardware back closes modal/navigates back (double-tap to exit)'],
  ['native_local_alarms', '⏰ Offline 15-Min Class Alarms', 'Local Android reminder 15 min before today\'s class (works offline)'],
  ['native_share_sheet', '📤 Native Android Share Sheet', 'Direct WhatsApp/System share sheet for Profile, Card & Receipts'],
  ['native_biometric_lock', '🔐 Fingerprint / Biometric Lock', 'Optional Fingerprint/Face unlock toggle in Profile for app safety'],
  ['native_apk_updater', '🚀 In-App Native APK Updater', 'Direct APK users get 1-tap update banner when newer APK is released']
];

export const isFlag = (flags, key) => Boolean((flags && key in flags) ? flags[key] : DEFAULT_FLAGS[key]);

/* ---------- 1. Dark Mode Engine ---------- */
export function getThemePref() {
  try { return localStorage.getItem('tuitly_theme') || 'auto'; } catch (_) { return 'auto'; }
}
export function isDarkNow() {
  const pref = getThemePref();
  if (pref === 'dark') return true;
  if (pref === 'light') return false;
  return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
}
export function applyTheme(enabled = true) {
  const dark = enabled && isDarkNow();
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', dark ? '#0B1215' : '#1B4332');
}
export function themeIcon() {
  return isDarkNow() ? '☀️' : '🌙';
}
export function toggleTheme(enabled = true) {
  if (!enabled) return;
  const next = isDarkNow() ? 'light' : 'dark';
  try { localStorage.setItem('tuitly_theme', next); } catch (_) {}
  applyTheme(true);
  toast(next === 'dark' ? 'Dark Mode ON' : 'Light Mode ON', 'ok');
}

/* ---------- 2. Today's Classes Priority Hero ---------- */
export function renderTodayHero(todaySessions, isTeacher) {
  const dLabel = fmtDate(today());
  const bn = getLang() === 'bn';
  if (!todaySessions || !todaySessions.length) {
    return `<div class="hero-today">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
        <div>
          <div class="hero-kicker">${bn ? 'আজকের ক্লাস' : 'Today’s classes'} · ${esc(dLabel)}</div>
          <div style="font-size:15px;font-weight:700;margin-top:2px">${bn ? 'আজ কোনো ক্লাস নেই' : 'No classes scheduled today'}</div>
        </div>
        ${isTeacher ? `<button class="btn sm ghost" onclick="go('schedule')">Full Schedule →</button>` : ''}
      </div>
    </div>`;
  }
  return `<div class="hero-today">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px">
      <div>
        <div class="hero-kicker">${bn ? 'আজকের ক্লাস' : 'Today’s classes'} · ${esc(dLabel)}</div>
        <div style="font-size:16px;font-weight:800;margin-top:2px">${todaySessions.length} class${todaySessions.length === 1 ? '' : 'es'} today</div>
      </div>
      ${isTeacher ? `<button class="btn sm ghost" onclick="go('schedule')">All Schedule →</button>` : ''}
    </div>
    <div class="grid2" style="gap:8px">
      ${todaySessions.map(s => `<div class="today-item">
        <div style="min-width:0">
          <div class="badges"><b style="font-size:14px">${esc(s.batches?.name || 'Class')}</b>${tag(s.status)}</div>
          <div style="font-size:13px;font-weight:700;color:var(--g);margin-top:3px">${hmRange(s.start_time, s.end_time)}</div>
          ${s.subjects?.name_en || s.place ? `<div class="muted" style="font-size:12px">${esc([s.subjects?.name_en, s.place].filter(Boolean).join(' · '))}</div>` : ''}
        </div>
        ${isTeacher && s.status === 'scheduled' ? `<div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:8px">
          <button class="btn sm" onclick="markHeld('${s.id}')">✓ Held</button>
          <button class="btn sm ghost" onclick="cancelClass('${s.id}')">Off</button>
          <button class="btn sm ghost" onclick="go('batch',{id:'${s.batch_id}'})">Open</button>
        </div>` : ''}
      </div>`).join('')}
    </div>
  </div>`;
}

/* ---------- 3. Holiday Calendar (Bulk Class Off) ---------- */
export async function openHolidayModal(sb, q, batches, onDone) {
  const opts = [['ALL', 'All Active Batches (' + batches.length + ')'], ...batches.map(b => [b.id, b.name])];
  const r = await ask('🎉 Holiday / Bulk Class Off', [
    { type: 'note', label: 'Marks all scheduled classes in this date range as Class Off and notifies linked students automatically.' },
    { name: 'ti', label: 'Holiday / Reason', placeholder: 'e.g., Eid-ul-Fitr, Durga Puja, Exam Break' },
    { name: 'sd', type: 'date', label: 'Start Date', value: today() },
    { name: 'ed', type: 'date', label: 'End Date', value: today() },
    { name: 'bi', type: 'select', label: 'Apply To', value: 'ALL', options: opts }
  ], 'Apply Class Off');
  if (!r || !r.ti || !r.sd) return;
  const endD = r.ed || r.sd;
  const bIds = r.bi && r.bi !== 'ALL' ? [r.bi] : null;
  const { data, error } = await sb.rpc('apply_bulk_holiday', {
    p_title: r.ti, p_start: r.sd, p_end: endD, p_batch_ids: bIds
  });
  if (error) return toast(error.message.includes('function') ? 'Run Tuitly_V18_FeatureFlags_and_ProSuite.sql in Supabase first' : error.message, 'bad');
  toast(`Holiday applied! ${data || 0} class(es) marked Class Off & students notified.`, 'ok');
  if (onDone) onDone();
}

/* ---------- 4. Fee Payment Receipt (PDF Print + WhatsApp Share) ---------- */
export function openFeeReceipt({ fee, batchName, teacherName, studentName, studentPhone }) {
  const net = Math.max(0, (+fee.amount_due || 0) - (+fee.discount || 0));
  const paid = +fee.amount_paid || 0;
  const due = Math.max(0, net - paid);
  const rcNo = 'TLY-' + String(fee.id || '').slice(0, 8).toUpperCase();
  const dateStr = fmtDate(today());
  const waText = `Assalamu Alaikum! Tuitly Fee Receipt\nReceipt: ${rcNo}\nStudent: ${studentName}\nBatch: ${batchName}\nPeriod: ${fee.billing_period}\nTotal Fee: ${taka(net)}\nPaid: ${taka(paid)}\nDue: ${taka(due)}\nStatus: ${String(fee.status || '').toUpperCase()}\n- ${teacherName}`;
  const waUrl = studentPhone ? wa(studentPhone, waText) : `https://wa.me/?text=${encodeURIComponent(waText)}`;

  const m = document.createElement('div');
  m.className = 'modal';
  m.setAttribute('role', 'dialog');
  m.setAttribute('aria-modal', 'true');
  m.innerHTML = `<div class="sheet" style="max-width:460px;width:100%">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
      <h3 style="margin:0">🧾 Fee Payment Receipt</h3>
      <button type="button" class="link" style="padding:0;font-size:18px" data-close>✕</button>
    </div>
    <div id="receiptPrintArea" class="receipt-card">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:1.5px dashed var(--line);padding-bottom:10px;margin-bottom:10px">
        <div>
          <div style="font-weight:900;font-size:18px;color:var(--g);letter-spacing:.3px">TUITLY</div>
          <div class="muted" style="font-size:11.5px">Official Tuition Fee Receipt</div>
        </div>
        <div style="text-align:right">
          <div style="font-weight:800;font-size:12.5px">${esc(rcNo)}</div>
          <div class="muted" style="font-size:11px">${esc(dateStr)}</div>
        </div>
      </div>
      <div class="rc-row"><span>Teacher</span><b>${esc(teacherName)}</b></div>
      <div class="rc-row"><span>Batch / Tuition</span><b>${esc(batchName)}</b></div>
      <div class="rc-row"><span>Student</span><b>${esc(studentName)}</b></div>
      <div class="rc-row"><span>Billing Period</span><b>${esc(fee.billing_period)}</b></div>
      <div style="border-top:1px solid var(--line);margin:8px 0;padding-top:8px">
        <div class="rc-row"><span>Total Fee</span><span>${taka(fee.amount_due)}</span></div>
        ${+fee.discount > 0 ? `<div class="rc-row"><span>Discount</span><span>− ${taka(fee.discount)}</span></div>` : ''}
        <div class="rc-row" style="font-size:15px"><b>Amount Paid</b><b style="color:var(--ok)">${taka(paid)}</b></div>
        <div class="rc-row"><span>Balance Due</span><b style="color:${due > 0 ? 'var(--bad)' : 'var(--ok)'}">${taka(due)}</b></div>
      </div>
      <div style="text-align:center;margin-top:10px">${tag(fee.status === 'paid' ? '✓ PAID IN FULL' : 'PARTIAL PAYMENT', fee.status === 'paid' ? 'ok' : 'warn')}</div>
    </div>
    <div class="row" style="margin-top:12px">
      <button type="button" class="btn sm" id="rcPrintBtn">🖨️ Print / Save PDF</button>
      <a class="btn sm wa" target="_blank" rel="noopener" href="${esc(waUrl)}" style="text-align:center">WhatsApp Share</a>
    </div>
    <button type="button" class="btn ghost full" style="margin-top:8px" data-close>Close</button>
  </div>`;
  m.onclick = e => { if (e.target === m || e.target.closest('[data-close]')) m.remove(); };
  m.querySelector('#rcPrintBtn').onclick = () => {
    const w = window.open('', '_blank', 'width=520,height=680');
    if (!w) return toast('Pop-up blocked — allow pop-ups to print PDF', 'bad');
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Receipt ${esc(rcNo)}</title>
      <style>body{font-family:system-ui,-apple-system,sans-serif;padding:24px;color:#0F172A}.receipt-card{max-width:420px;margin:0 auto;border:2px solid #1B4332;border-radius:14px;padding:18px}.rc-row{display:flex;justify-content:space-between;padding:4px 0;font-size:13.5px}.muted{color:#64748B}.tag{display:inline-block;padding:4px 12px;border-radius:999px;font-weight:800;font-size:12px;background:#D1FAE5;color:#065F46}</style>
      </head><body>${m.querySelector('#receiptPrintArea').outerHTML}<script>window.onload=()=>{window.print();}</script></body></html>`);
    w.document.close();
  };
  document.body.appendChild(m);
}

/* ---------- 5. Exam Marks Tracker & Printable Monthly Progress Report ---------- */
export async function examsTabView(sb, q, b, allSubs) {
  const [exams, members] = await Promise.all([
    sb.from('exams').select('*,subjects(name_en)').eq('batch_id', b.id).order('exam_date', { ascending: false }).limit(30),
    q(sb.from('batch_members').select('id,display_name,student_id').eq('batch_id', b.id).eq('status', 'active').order('joined_at'))
  ]);
  if (exams.error) {
    return emptyState('📝', 'Exam Tables Not Installed Yet', 'Run Tuitly_V18_FeatureFlags_and_ProSuite.sql in Supabase SQL Editor to activate Exams & Progress Reports.');
  }
  const exList = exams.data || [];
  const exIds = exList.map(x => x.id);
  const marks = exIds.length
    ? (await sb.from('exam_marks').select('*').in('exam_id', exIds)).data || []
    : [];

  return `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:12px">
    <div class="muted">${exList.length} exam(s) recorded · ${members.length} active student(s)</div>
    <button class="btn sm" onclick="createExamModal('${b.id}')">+ New Exam / Class Test</button>
  </div>
  ${exList.length ? `<div class="grid2">${exList.map(ex => {
    const em = marks.filter(m => m.exam_id === ex.id).sort((a, c) => (+c.marks_obtained || 0) - (+a.marks_obtained || 0));
    const avg = em.length ? (em.reduce((s, x) => s + (+x.marks_obtained || 0), 0) / em.length).toFixed(1) : null;
    return `<div class="card" style="margin:0">
      <div class="badges"><b>${esc(ex.title)}</b>${ex.subjects?.name_en ? tag(ex.subjects.name_en) : ''}${tag('Total ' + ex.total_marks)}</div>
      <div class="muted" style="margin-top:4px">${fmtDate(ex.exam_date)} · Pass: ${ex.pass_marks}${avg !== null ? ` · Class Avg: <b>${avg}/${ex.total_marks}</b>` : ''}</div>
      ${em.length ? `<div style="margin-top:8px;border-top:1px solid var(--line);padding-top:6px">${em.slice(0, 5).map((x, idx) => {
        const mem = members.find(mm => mm.id === x.member_id);
        const pct = Math.round(((+x.marks_obtained || 0) / (+ex.total_marks || 1)) * 100);
        const pass = (+x.marks_obtained || 0) >= (+ex.pass_marks || 0);
        return `<div style="display:flex;justify-content:space-between;font-size:12.5px;padding:2px 0">
          <span><b>#${idx + 1}</b> ${esc(mem?.display_name || 'Student')}</span>
          <span style="font-weight:700;color:${pass ? 'var(--ok)' : 'var(--bad)'}">${x.marks_obtained}/${ex.total_marks} (${pct}%)</span>
        </div>`;
      }).join('')}${em.length > 5 ? `<div class="muted" style="font-size:11.5px">+${em.length - 5} more...</div>` : ''}</div>` : '<div class="muted" style="margin-top:6px;font-size:12px">No marks entered yet.</div>'}
      <div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn sm" onclick="enterMarksModal('${ex.id}','${b.id}',${jsq(ex.title)},${+ex.total_marks || 100})">✏️ Enter Marks</button>
        <button class="link" style="color:var(--bad)" onclick="deleteExam('${ex.id}')">Delete</button>
      </div>
    </div>`;
  }).join('')}</div>` : emptyState('📝', 'No exams or class tests yet', 'Create your first weekly class test or model test to track marks, rank & progress reports.', `<button class="btn sm" onclick="createExamModal('${b.id}')">+ New Exam / Class Test</button>`)}
  ${members.length ? `<h3 style="margin-top:18px">📄 Student Progress Reports (1-Page PDF)</h3>
  <div class="grid2">${members.map(m => `<div class="card" style="margin:0;display:flex;justify-content:space-between;align-items:center;gap:8px">
    <b>${esc(m.display_name || 'Student')}</b>
    <button class="btn sm ghost" onclick="openProgressReport('${m.id}','${b.id}')">📄 View / Print PDF</button>
  </div>`).join('')}</div>` : ''}`;
}

export async function createExamModal(sb, me, allSubs, bid, onDone) {
  const subOpts = [['', 'General / All Subjects'], ...(allSubs || []).filter(s => s.is_active).map(s => [s.id, `[${s.level.toUpperCase()}] ${s.name_en}`])];
  const r = await ask('New Exam / Class Test', [
    { name: 'ti', label: 'Exam Title', placeholder: 'e.g., Physics Ch-3 Weekly Test' },
    { name: 'sj', type: 'select', label: 'Subject (optional)', value: '', options: subOpts },
    { name: 'dt', type: 'date', label: 'Exam Date', value: today() },
    { name: 'tm', type: 'number', label: 'Total Marks', value: 50 },
    { name: 'pm', type: 'number', label: 'Pass Marks', value: 17 }
  ], 'Create Exam');
  if (!r || !r.ti) return;
  const { error } = await sb.from('exams').insert({
    batch_id: bid, teacher_id: me.id, title: r.ti,
    subject_id: r.sj || null, exam_date: r.dt || today(),
    total_marks: +r.tm || 50, pass_marks: +r.pm || 0
  });
  if (error) return toast(error.message, 'bad');
  toast('Exam created! Now enter student marks.', 'ok');
  if (onDone) onDone();
}

export async function enterMarksModal(sb, q, examId, bid, title, totalMarks, onDone) {
  const [ms, existing] = await Promise.all([
    q(sb.from('batch_members').select('id,display_name').eq('batch_id', bid).eq('status', 'active').order('joined_at')),
    q(sb.from('exam_marks').select('member_id,marks_obtained').eq('exam_id', examId))
  ]);
  if (!ms.length) return toast('Add students to this batch first', 'bad');
  const map = Object.fromEntries((existing || []).map(x => [x.member_id, x.marks_obtained]));
  const r = await ask(`Enter Marks — ${title} (Out of ${totalMarks})`, ms.map(m => ({
    name: m.id, type: 'number', label: m.display_name || 'Student',
    value: map[m.id] ?? '', placeholder: `0 - ${totalMarks}`
  })), 'Save Marks');
  if (!r) return;
  const rows = ms.filter(m => r[m.id] !== '' && !isNaN(+r[m.id])).map(m => ({
    exam_id: examId, member_id: m.id, marks_obtained: Math.min(+totalMarks, Math.max(0, +r[m.id]))
  }));
  if (!rows.length) return toast('No marks entered', 'bad');
  const { error } = await sb.from('exam_marks').upsert(rows, { onConflict: 'exam_id,member_id' });
  if (error) return toast(error.message, 'bad');
  toast('Marks saved for ' + rows.length + ' student(s)!', 'ok');
  if (onDone) onDone();
}

export async function openProgressReport(sb, q, prof, memberId, batchId) {
  const [m, b, att, fees, marks] = await Promise.all([
    q(sb.from('batch_members').select('*').eq('id', memberId).single()),
    q(sb.from('batches').select('*').eq('id', batchId).single()),
    q(sb.from('attendance').select('status,class_sessions(session_date)').eq('member_id', memberId).limit(40)),
    q(sb.from('fees').select('*').eq('member_id', memberId).order('created_at', { ascending: false }).limit(6)),
    sb.from('exam_marks').select('marks_obtained,exams(title,exam_date,total_marks,pass_marks)').eq('member_id', memberId).limit(15).then(r => r.data || [])
  ]);
  const totalAtt = att.length;
  const pres = att.filter(a => a.status === 'present' || a.status === 'late').length;
  const attPct = totalAtt ? Math.round((pres / totalAtt) * 100) : 0;
  const totalDue = fees.reduce((s, f) => s + Math.max(0, (+f.amount_due || 0) - (+f.discount || 0) - (+f.amount_paid || 0)), 0);

  const reportHtml = `<div id="progReportArea" style="background:#fff;color:#0F172A;border:2px solid #1B4332;border-radius:14px;padding:18px">
    <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #E2E8F0;padding-bottom:10px;margin-bottom:12px">
      <div><div style="font-weight:900;font-size:19px;color:#1B4332">TUITLY · Progress Report</div><div style="font-size:12px;color:#64748B">Generated ${esc(fmtDate(today()))}</div></div>
      <div style="text-align:right;font-size:12.5px"><b>${esc(b.name)}</b><div style="color:#64748B">Teacher: ${esc(prof?.name || 'Teacher')}</div></div>
    </div>
    <div style="margin-bottom:12px;font-size:14px"><b>Student:</b> ${esc(m.display_name || 'Student')}</div>
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:14px">
      <div style="border:1px solid #E2E8F0;border-radius:10px;padding:10px;text-align:center"><div style="font-size:11px;color:#64748B">Attendance</div><div style="font-size:20px;font-weight:800;color:#059669">${attPct}%</div><div style="font-size:11px;color:#64748B">${pres}/${totalAtt} classes</div></div>
      <div style="border:1px solid #E2E8F0;border-radius:10px;padding:10px;text-align:center"><div style="font-size:11px;color:#64748B">Exams Taken</div><div style="font-size:20px;font-weight:800;color:#1B4332">${marks.length}</div></div>
      <div style="border:1px solid #E2E8F0;border-radius:10px;padding:10px;text-align:center"><div style="font-size:11px;color:#64748B">Fee Due</div><div style="font-size:20px;font-weight:800;color:${totalDue > 0 ? '#DC2626' : '#059669'}">${taka(totalDue)}</div></div>
    </div>
    <div style="font-weight:800;font-size:13px;margin-bottom:6px">Exam Performance</div>
    ${marks.length ? `<table style="width:100%;border-collapse:collapse;font-size:12.5px;margin-bottom:12px">
      <tr style="background:#F1F5F9;text-align:left"><th style="padding:6px">Exam</th><th style="padding:6px">Date</th><th style="padding:6px">Marks</th></tr>
      ${marks.map(x => `<tr style="border-bottom:1px solid #E2E8F0"><td style="padding:6px">${esc(x.exams?.title || 'Test')}</td><td style="padding:6px">${x.exams?.exam_date ? esc(fmtDate(x.exams.exam_date)) : ''}</td><td style="padding:6px;font-weight:700">${x.marks_obtained}/${x.exams?.total_marks || 100}</td></tr>`).join('')}
    </table>` : '<div style="font-size:12.5px;color:#64748B;margin-bottom:12px">No exam marks recorded yet.</div>'}
    <div style="font-weight:800;font-size:13px;margin-bottom:6px">Recent Fees</div>
    ${fees.length ? fees.map(f => `<div style="display:flex;justify-content:space-between;font-size:12.5px;padding:3px 0;border-bottom:1px solid #F1F5F9"><span>${esc(f.billing_period)}</span><span>Paid ${taka(f.amount_paid)} / ${taka((+f.amount_due || 0) - (+f.discount || 0))} (${esc(f.status)})</span></div>`).join('') : '<div style="font-size:12.5px;color:#64748B">No fee records yet.</div>'}
  </div>`;

  const modal = document.createElement('div');
  modal.className = 'modal';
  modal.innerHTML = `<div class="sheet" style="max-width:560px;width:100%">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
      <h3 style="margin:0">📄 Student Progress Report</h3>
      <button type="button" class="link" style="padding:0;font-size:18px" data-close>✕</button>
    </div>
    ${reportHtml}
    <div class="row" style="margin-top:12px">
      <button type="button" class="btn sm" id="prPrintBtn">🖨️ Print / Save PDF</button>
      <button type="button" class="btn sm ghost" data-close>Close</button>
    </div>
  </div>`;
  modal.onclick = e => { if (e.target === modal || e.target.closest('[data-close]')) modal.remove(); };
  modal.querySelector('#prPrintBtn').onclick = () => {
    const w = window.open('', '_blank', 'width=680,height=840');
    if (!w) return toast('Allow pop-ups to print PDF', 'bad');
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Progress Report — ${esc(m.display_name)}</title><style>body{font-family:system-ui,-apple-system,sans-serif;padding:24px}</style></head><body>${modal.querySelector('#progReportArea').outerHTML}<script>window.onload=()=>{window.print();}</script></body></html>`);
    w.document.close();
  };
  document.body.appendChild(modal);
}

/* ---------- 6. Guardian Read-Only Portal ---------- */
export async function openGuardianLinkModal(sb, memberId, studentName, phone, batchName) {
  const { data: tok, error } = await sb.rpc('get_or_create_guardian_token', { p_member_id: memberId, p_rotate: false });
  if (error) return toast(error.message.includes('function') ? 'Run Tuitly_V18_FeatureFlags_and_ProSuite.sql in Supabase first' : error.message, 'bad');
  const buildUrl = t => location.origin + location.pathname + '?guardian=' + t;
  const url = buildUrl(tok);
  const waMsg = `Assalamu Alaikum! ${studentName}-er "${batchName}" tuition-er live attendance, class schedule, fee o exam marks dekhar jonno ei Guardian Link-e click korun (login lagbe na): ${url}`;
  const waUrl = phone ? wa(phone, waMsg) : `https://wa.me/?text=${encodeURIComponent(waMsg)}`;

  const m = document.createElement('div');
  m.className = 'modal';
  m.innerHTML = `<div class="sheet" style="max-width:480px;width:100%">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
      <h3 style="margin:0">👨‍👩‍👧 Guardian Read-Only Link</h3>
      <button type="button" class="link" style="padding:0;font-size:18px" data-close>✕</button>
    </div>
    <p class="muted" style="margin:0 0 10px;font-size:12.5px">Parents can open this private link without logging in to view <b>${esc(studentName)}</b>'s live attendance, upcoming classes, fees &amp; exam marks.</p>
    <input id="gLinkInp" readonly value="${esc(url)}" style="font-size:12px">
    <div class="row" style="margin-top:8px">
      <button type="button" class="btn sm" id="gCopyBtn">📋 Copy Link</button>
      <a class="btn sm wa" target="_blank" rel="noopener" href="${esc(waUrl)}" style="text-align:center">WhatsApp Guardian</a>
    </div>
    <div style="display:flex;justify-content:space-between;align-items:center;margin-top:12px">
      <button type="button" class="link" style="color:var(--bad)" id="gRotBtn">↻ Revoke &amp; Generate New Link</button>
      <button type="button" class="btn sm ghost" data-close>Done</button>
    </div>
  </div>`;
  m.onclick = e => { if (e.target === m || e.target.closest('[data-close]')) m.remove(); };
  m.querySelector('#gCopyBtn').onclick = () => {
    const v = m.querySelector('#gLinkInp').value;
    navigator.clipboard?.writeText(v).then(() => toast('Guardian link copied!', 'ok'));
  };
  m.querySelector('#gRotBtn').onclick = async () => {
    const { data: nt, error: er } = await sb.rpc('get_or_create_guardian_token', { p_member_id: memberId, p_rotate: true });
    if (er) return toast(er.message, 'bad');
    m.querySelector('#gLinkInp').value = buildUrl(nt);
    toast('Old link revoked & new link created!', 'ok');
  };
  document.body.appendChild(m);
}

export async function renderGuardianPortal($app, sb, token) {
  $app.innerHTML = `<div style="max-width:760px;margin:24px auto;padding:0 16px"><div class="card">Loading Guardian Report...</div></div>`;
  const { data, error } = await sb.rpc('get_guardian_report', { p_token: token });
  if (error || !data) {
    $app.innerHTML = `<div style="max-width:520px;margin:40px auto;padding:0 16px">${emptyState('🔒', 'Guardian Link Unavailable', error?.message || 'This guardian link is invalid or disabled.')}</div>`;
    return;
  }
  const att = data.attendance || [];
  const pres = att.filter(a => a.att_status === 'present' || a.att_status === 'late').length;
  const pct = att.length ? Math.round((pres / att.length) * 100) : 0;
  const fees = data.fees || [];
  const due = fees.reduce((s, f) => s + Math.max(0, (+f.amount_due || 0) - (+f.discount || 0) - (+f.amount_paid || 0)), 0);
  const up = data.upcoming_classes || [];
  const ex = data.exams || [];

  $app.innerHTML = `<div style="max-width:780px;margin:0 auto;padding:20px 16px 48px">
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:14px">
      <div style="display:flex;align-items:center;gap:10px"><img src="icon-192.png" width="38" height="38" alt="Tuitly" style="border-radius:10px"><div><b style="font-size:17px;color:var(--g)">TUITLY</b><div class="muted" style="font-size:12px">Guardian Live Progress Portal</div></div></div>
      <span class="tag ok">Read-Only</span>
    </div>
    <div class="card">
      <h2 style="margin-bottom:4px">${esc(data.student_name)}</h2>
      <div class="muted">${esc(data.batch_name)} · Teacher: <b>${esc(data.teacher_name)}</b> ${data.location ? '· 📍 ' + esc(data.location) : ''}</div>
    </div>
    <div class="stats" style="grid-template-columns:repeat(3,1fr)">
      <div class="stat"><div class="lbl">Attendance</div><div class="val ok">${pct}%</div><div class="sub">${pres}/${att.length} recorded</div></div>
      <div class="stat"><div class="lbl">Fee Due</div><div class="val ${due > 0 ? 'bad' : 'ok'}">${taka(due)}</div><div class="sub">Monthly: ${taka(data.fee_amount)}</div></div>
      <div class="stat"><div class="lbl">Exams</div><div class="val">${ex.length}</div><div class="sub">Recent results</div></div>
    </div>
    <h3>📅 Upcoming Classes</h3>
    <div class="grid2">${up.map(c => `<div class="card" style="margin:0"><div class="badges"><b>${fmtDate(c.session_date)}</b>${tag(c.status)}</div><div style="font-weight:700;color:var(--g);margin-top:4px">${hmRange(c.start_time, c.end_time)}</div>${c.reason ? `<div class="muted">${esc(c.reason)}</div>` : ''}</div>`).join('') || '<div class="card muted">No upcoming classes scheduled.</div>'}</div>
    <h3>💳 Fee History</h3>
    <div class="grid2">${fees.map(f => `<div class="card" style="margin:0"><div class="badges"><b>${esc(f.billing_period)}</b>${tag(f.status)}</div><div class="muted" style="margin-top:4px">Paid <b>${taka(f.amount_paid)}</b> of <b>${taka((+f.amount_due || 0) - (+f.discount || 0))}</b></div></div>`).join('') || '<div class="card muted">No fee records yet.</div>'}</div>
    ${ex.length ? `<h3>📝 Exam Marks</h3><div class="grid2">${ex.map(e => `<div class="card" style="margin:0"><div class="badges"><b>${esc(e.title)}</b>${tag(e.marks_obtained + '/' + e.total_marks, (+e.marks_obtained >= +e.pass_marks) ? 'ok' : 'bad')}</div><div class="muted" style="margin-top:4px">${fmtDate(e.exam_date)}</div></div>`).join('')}</div>` : ''}
  </div>`;
}

/* ---------- 7. Teacher NID / Certificate Verification ---------- */
export function renderTeacherVerifyCard(tpd) {
  const st = tpd?.verification_status || 'none';
  const badge = st === 'approved' || tpd?.is_verified ? tag('✓ Verified Teacher', 'ok')
    : st === 'pending' ? tag('⏳ Under Admin Review', 'warn')
    : st === 'rejected' ? tag('Rejected — Re-upload', 'bad')
    : tag('Not Submitted');
  return `<div class="card" style="background:var(--g-soft);border-color:var(--line)">
    <div class="badges"><h3 style="margin:0">🪪 Teacher Identity Verification</h3>${badge}</div>
    <p class="muted" style="margin:6px 0 10px">Upload your NID, Student ID (Varsity), or Certificate (JPG/PNG/PDF, max 5MB) to receive the official <b>✔ Verified</b> badge. Only Developer Admin can view your document.</p>
    ${tpd?.verification_note && st === 'rejected' ? `<div style="color:var(--bad);font-size:12.5px;margin-bottom:8px">Note: ${esc(tpd.verification_note)}</div>` : ''}
    ${st !== 'approved' && !tpd?.is_verified ? `<input type="file" id="nidFile" accept="image/jpeg,image/png,image/webp,application/pdf" hidden onchange="uploadTeacherVerifyDoc(this)">
      <button type="button" class="btn sm" onclick="document.getElementById('nidFile').click()">📤 ${st === 'pending' ? 'Replace Uploaded Document' : 'Upload NID / Varsity ID'}</button>` : ''}
  </div>`;
}

export async function uploadTeacherVerifyDoc(sb, me, inputEl, onDone) {
  const f = inputEl.files?.[0];
  if (!f) return;
  if (f.size > 5 * 1024 * 1024) return toast('File must be under 5 MB', 'bad');
  const ext = (f.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
  const path = `${me.id}/verify_${Date.now()}.${ext}`;
  toast('Uploading verification document...');
  const { error: upErr } = await sb.storage.from('verification-docs').upload(path, f, { upsert: true });
  if (upErr) return toast('Upload failed (run V18 SQL first): ' + upErr.message, 'bad');
  const { error: dbErr } = await sb.from('teacher_profiles').update({
    verification_doc_url: path, verification_status: 'pending', verification_note: null
  }).eq('user_id', me.id);
  if (dbErr) return toast(dbErr.message, 'bad');
  toast('Document submitted! Admin will review & verify soon.', 'ok');
  if (onDone) onDone();
}

export async function openVerifyDoc(sb, path) {
  const { data, error } = await sb.storage.from('verification-docs').createSignedUrl(path, 300);
  if (error || !data?.signedUrl) return toast('Could not open document', 'bad');
  window.open(data.signedUrl, '_blank', 'noopener');
}

/* ---------- 8. Admin Feature Flags Control Panel ---------- */
export function renderAdminFeatureFlags(flags) {
  return `<div class="card" style="margin-bottom:14px;border-left:4px solid var(--g)">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px">
      <div><h3 style="margin:0">🎛️ App Feature Switches (ON / OFF Control)</h3><div class="muted">Turn any feature ON or OFF globally for all users — built &amp; ready anytime!</div></div>
      <button class="btn sm" onclick="saveFeatureFlags()">Save Feature Switches</button>
    </div>
    <div class="grid2" style="gap:8px">
      ${FLAG_META.map(([key, title, desc]) => {
        const on = isFlag(flags, key);
        return `<label class="flag-row">
          <div style="min-width:0"><b style="font-size:13.5px;display:block">${esc(title)}</b><span class="muted" style="font-size:11.5px;font-weight:400">${esc(desc)}</span></div>
          <input type="checkbox" class="flag-chk" data-flag="${esc(key)}" ${on ? 'checked' : ''} style="width:20px;height:20px;margin:0;flex:0 0 auto;accent-color:var(--g)">
        </label>`;
      }).join('')}
    </div>
  </div>`;
}
