import { esc, jsq, taka, tag, wa, fmtDate, emptyState } from './utils.js';

/* ---------- 1. Profile Completeness Calculator ---------- */
export function calcProfileCompletion({ prof, contact, tpd, spd, tp, sp }) {
  const checks = [
    { ok: !!prof?.photo_url, label: 'Profile Photo' },
    { ok: !!(prof?.name && prof.name.trim().length >= 2), label: 'Full Name' },
    { ok: !!(prof?.area && prof.area.trim()), label: 'Location / Area' },
    { ok: !!(contact?.phone || contact?.whatsapp), label: 'Phone / WhatsApp' }
  ];
  if (tp && tpd) {
    checks.push(
      { ok: !!(tpd.university && tpd.university.trim()), label: 'University' },
      { ok: Array.isArray(tpd.subject_ids) && tpd.subject_ids.length > 0, label: 'Subjects' },
      { ok: !!(tpd.bio && tpd.bio.trim().length >= 10), label: 'Teaching Bio' },
      { ok: !!(tpd.free_slots && tpd.free_slots.trim()), label: 'Free Time Slots' }
    );
  }
  if (sp && spd) {
    checks.push(
      { ok: !!(spd.class_level && spd.class_level.trim()), label: 'Current Class' },
      { ok: !!(spd.institute && spd.institute.trim()), label: 'School / College' },
      { ok: !!(spd.guardian_phone && spd.guardian_phone.trim()), label: 'Guardian Contact' }
    );
  }
  const done = checks.filter(c => c.ok).length;
  const pct = Math.round((done / Math.max(1, checks.length)) * 100);
  const missing = checks.filter(c => !c.ok).map(c => c.label);
  return { pct, done, total: checks.length, missing };
}

export function renderProfileProgress(stats) {
  const color = stats.pct >= 85 ? 'var(--ok)' : stats.pct >= 50 ? 'var(--gold)' : 'var(--bad)';
  return `<div class="prof-meter">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px">
      <b style="font-size:13px">Profile Strength: <span style="color:${color}">${stats.pct}%</span></b>
      <span class="muted" style="font-size:11.5px">${stats.done}/${stats.total} completed</span>
    </div>
    <div class="meter-track"><div class="meter-fill" style="width:${stats.pct}%;background:${color}"></div></div>
    ${stats.missing.length ? `<div class="muted" style="font-size:11.5px;margin-top:6px">Add to boost trust: <b>${esc(stats.missing.slice(0, 3).join(', '))}</b>${stats.missing.length > 3 ? '…' : ''}</div>` : `<div style="font-size:11.5px;margin-top:6px;color:var(--ok);font-weight:700">✓ Complete &amp; ready to shine!</div>`}
  </div>`;
}

/* ---------- 2. Pro Fee Ledger Filterable List & Progress ---------- */
export function renderFeeProgressBar(totalCol, totalDue) {
  const grand = totalCol + totalDue;
  const pct = grand > 0 ? Math.round((totalCol / grand) * 100) : 100;
  return `<div class="card" style="padding:13px 15px;margin-bottom:14px">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px">
      <b style="font-size:13.5px">📊 Collection Progress</b>
      <span style="font-size:12.5px;font-weight:800;color:var(--ok)">${pct}% Collected</span>
    </div>
    <div class="meter-track"><div class="meter-fill" style="width:${pct}%;background:var(--ok)"></div></div>
    <div style="display:flex;justify-content:space-between;margin-top:6px;font-size:12px" class="muted">
      <span>Collected: <b style="color:var(--ok)">${taka(totalCol)}</b></span>
      <span>Remaining Due: <b style="color:var(--bad)">${taka(totalDue)}</b></span>
    </div>
  </div>`;
}

export function renderFeeLedgerList({ fs, prof, tab = 'open', batchId = 'all', qStr = '', receiptEnabled = false }) {
  const rem = f => Math.max(0, +f.amount_due - +f.discount - +f.amount_paid);
  const qLow = qStr.trim().toLowerCase();

  const list = fs.filter(f => {
    if (tab === 'open' && f.status === 'paid') return false;
    if (tab === 'paid' && f.status !== 'paid') return false;
    if (batchId !== 'all' && String(f.batch_id) !== String(batchId)) return false;
    if (qLow) {
      const hay = `${f.batch_members?.display_name || 'Whole Batch'} ${f.batches?.name || ''} ${f.billing_period || ''}`.toLowerCase();
      if (!hay.includes(qLow)) return false;
    }
    return true;
  });

  if (!list.length) {
    return emptyState(
      tab === 'open' ? '🎉' : '💳',
      tab === 'open' ? 'No unpaid fees matching filter!' : 'No fee records found',
      tab === 'open' ? 'Every matching student is caught up.' : 'Try switching filter tab or clearing search.'
    );
  }

  return `<div class="grid2">${list.map(f => {
    const r = rem(f);
    const name = f.batch_members?.display_name || 'Whole Batch';
    const bname = f.batches?.name || 'Tuition';
    const isPaid = f.status === 'paid' || r <= 0;
    const link = !isPaid ? wa(f.batch_members?.phone, `Assalamu Alaikum, ${name}-er ${f.billing_period} tuition fee ${taka(r)} baki ache.${localStorage.getItem('tuitly_pay_no') ? ' bKash/Nagad: ' + localStorage.getItem('tuitly_pay_no') : ''} - ${prof?.name || 'Teacher'}`) : '';
    const dueTotal = Math.max(0, +f.amount_due - +f.discount);
    const pct = dueTotal > 0 ? Math.min(100, Math.round((+f.amount_paid / dueTotal) * 100)) : 100;

    return `<div class="card fee-pro-card ${isPaid ? 'is-paid' : ''}" style="margin:0">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
        <div style="min-width:0">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
            <b style="font-size:14.5px">${esc(name)}</b>
            ${tag(f.status)}
          </div>
          <div class="muted" style="font-size:12px;margin-top:2px">${esc(bname)} · ${esc(f.billing_period)}</div>
        </div>
        <div style="text-align:right;flex:0 0 auto">
          <div style="font-size:15px;font-weight:800;color:${isPaid ? 'var(--ok)' : 'var(--bad)'}">${isPaid ? taka(f.amount_paid) : taka(r)}</div>
          <div class="muted" style="font-size:11px">${isPaid ? 'Paid' : 'Due'}</div>
        </div>
      </div>
      <div class="meter-track" style="height:5px;margin:8px 0 6px"><div class="meter-fill" style="width:${pct}%;background:${isPaid ? 'var(--ok)' : 'var(--gold)'}"></div></div>
      <div class="muted" style="font-size:11.5px;display:flex;justify-content:space-between">
        <span>Paid: ${taka(f.amount_paid)} / ${taka(dueTotal)}</span>
        ${f.paid_at ? `<span>${fmtDate(f.paid_at)}</span>` : ''}
      </div>
      <div style="margin-top:9px;display:flex;gap:6px;flex-wrap:wrap">
        ${!isPaid ? `<button class="btn sm" onclick="receive('${f.id}',${r})">💳 Record Payment</button>` : ''}
        ${!isPaid && f.batch_members?.student_id ? `<button class="btn sm ghost" onclick="sendFeeReminder('${f.id}')">🔔 Remind</button>` : ''}
        ${!isPaid && link ? `<a class="btn sm wa" target="_blank" rel="noopener" href="${esc(link)}">💬 WhatsApp</a>` : ''}
        ${receiptEnabled && (+f.amount_paid > 0) ? `<button class="btn sm ghost" onclick="onOpenReceipt('${f.id}')">🧾 Receipt</button>` : ''}
        <button class="btn sm ghost" onclick="manageFeeModal('${f.id}')">✏️ Edit / Payments</button>
      </div>
    </div>`;
  }).join('')}</div>`;
}

export function buildDueSummaryText(fs, teacherName) {
  const rem = f => Math.max(0, +f.amount_due - +f.discount - +f.amount_paid);
  const open = fs.filter(f => f.status !== 'paid' && rem(f) > 0);
  if (!open.length) return '';
  const total = open.reduce((a, f) => a + rem(f), 0);
  const lines = open.map((f, i) => `${i + 1}. ${f.batch_members?.display_name || 'Whole Batch'} (${f.batches?.name || 'Batch'} · ${f.billing_period}): ${taka(rem(f))}`);
  return `Tuitly Due Fee Summary — ${teacherName || 'Teacher'}\nTotal Due: ${taka(total)} (${open.length} unpaid)\n\n${lines.join('\n')}`;
}

/* ---------- 3. Greeting Banner & Grouped Pro Schedule ---------- */
export function greetingLine(name) {
  const h = new Date().getHours();
  const greet = h < 12 ? 'Good Morning' : h < 17 ? 'Good Afternoon' : h < 21 ? 'Good Evening' : 'Good Night';
  const first = (name || 'there').trim().split(' ')[0];
  const d = new Date().toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  return { greet: `${greet}, ${first} 👋`, dateStr: d };
}

export function renderScheduleGrouped({ ss, todayIso, tomorrowIso, weekEndIso, filter = 'all', cardFn }) {
  const filtered = ss.filter(s => {
    if (filter === 'today') return s.session_date === todayIso;
    if (filter === 'tomorrow') return s.session_date === tomorrowIso;
    if (filter === 'week') return s.session_date <= weekEndIso;
    return true;
  });
  if (!filtered.length) {
    return emptyState('📅', 'No classes in this range', filter === 'all' ? 'Add a weekly routine inside any batch → Classes tab to auto-generate upcoming sessions.' : 'Switch to "All 14 Days" to see your full upcoming schedule.');
  }
  const byDay = new Map();
  for (const s of filtered) {
    if (!byDay.has(s.session_date)) byDay.set(s.session_date, []);
    byDay.get(s.session_date).push(s);
  }
  return [...byDay.entries()].map(([dayIso, items]) => {
    const badge = dayIso === todayIso ? ' · TODAY' : dayIso === tomorrowIso ? ' · TOMORROW' : '';
    const isToday = dayIso === todayIso;
    return `<div class="sched-day-grp ${isToday ? 'is-today' : ''}">
      <div class="sched-day-hdr">
        <b>${esc(fmtDate(dayIso))}${badge ? `<span class="tag ${isToday ? 'ok' : 'warn'}" style="margin-left:6px;font-size:10.5px">${badge.replace(' · ', '')}</span>` : ''}</b>
        <span class="muted" style="font-size:12px">${items.length} class${items.length === 1 ? '' : 'es'}</span>
      </div>
      <div class="grid2">${items.map(cardFn).join('')}</div>
    </div>`;
  }).join('');
}
