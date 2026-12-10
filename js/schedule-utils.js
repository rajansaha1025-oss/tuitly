// Tuitly schedule helpers — pure functions (no DOM / no Supabase) so they can be unit-tested with node.
// Weeks run Saturday → Friday (Bangladesh convention). All dates are 'YYYY-MM-DD' strings.

export const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const WEEK_ORDER = [6, 0, 1, 2, 3, 4, 5]; // Sat, Sun, Mon, Tue, Wed, Thu, Fri
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// label shown to people, `cls` = existing .tag colour class
export const STATUS_META = {
  scheduled:   { label: 'Upcoming',  icon: '🕒', cls: 'single' },
  held:        { label: 'Held',      icon: '✅', cls: 'held' },
  rescheduled: { label: 'Postponed', icon: '🔁', cls: 'rescheduled' },
  cancelled:   { label: 'Class Off', icon: '🚫', cls: 'cancelled' },
  missed:      { label: 'Missed',    icon: '⚠️', cls: 'missed' }
};

const toDate = s => new Date(s + 'T00:00:00Z');
const toIso = d => d.toISOString().slice(0, 10);

export const addDaysIso = (s, n) => { const d = toDate(s); d.setUTCDate(d.getUTCDate() + n); return toIso(d); };
export const dowOf = s => toDate(s).getUTCDay();

/** Saturday on/before the given date. */
export const weekStartIso = s => addDaysIso(s, -((dowOf(s) + 1) % 7));
export const weekDates = start => Array.from({ length: 7 }, (_, i) => addDaysIso(start, i));

export const monthKey = s => s.slice(0, 7);
export const monthBounds = ym => {
  const [y, m] = ym.split('-').map(Number);
  const first = `${ym}-01`;
  const last = toIso(new Date(Date.UTC(y, m, 0)));
  return [first, last];
};
export const shiftMonth = (ym, n) => {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return toIso(d).slice(0, 7);
};
export const monthLabel = ym => { const [y, m] = ym.split('-').map(Number); return `${MONTHS[m - 1]} ${y}`; };

/** Group active schedule rows into 7 weekday buckets (Sat-first), each sorted by start time. */
export function weeklyRoutine(schedules) {
  return WEEK_ORDER.map(dow => ({
    dow,
    items: schedules
      .filter(s => (s.days_of_week || []).includes(dow))
      .map(s => ({ id: s.id, start: s.start_time, end: s.end_time, subject: s.subjects?.name_en || '', place: s.place || '' }))
      .sort((a, b) => String(a.start).localeCompare(String(b.start)))
  }));
}
export const classesPerWeek = schedules => schedules.reduce((n, s) => n + (s.days_of_week || []).length, 0);

/** A class still marked 'scheduled' although its date has passed = teacher forgot to update it. */
export const isOverdue = (s, todayIso) => s.status === 'scheduled' && s.session_date < todayIso;

/**
 * Accounting summary.
 * `slots` = every class except 'rescheduled' originals (those are represented by their makeup class),
 * so a postponed-then-held class is counted exactly once.
 */
export function summarize(sessions, todayIso) {
  const r = { held: 0, upcoming: 0, overdue: 0, postponed: 0, cancelled: 0, missed: 0, total: sessions.length };
  for (const s of sessions) {
    if (s.status === 'held') r.held++;
    else if (s.status === 'rescheduled') r.postponed++;
    else if (s.status === 'cancelled') r.cancelled++;
    else if (s.status === 'missed') r.missed++;
    else if (isOverdue(s, todayIso)) r.overdue++;
    else r.upcoming++;
  }
  r.slots = r.total - r.postponed;
  r.heldRate = r.slots ? Math.round((r.held / r.slots) * 100) : 0;
  return r;
}

/**
 * One-line human description of what happened to a class.
 * links = { movedTo: {sessionId: targetSession}, movedFrom: {sessionId: originalSession} }
 * fmt   = { fmtDate, hmRange }  (injected so this file stays DOM-free)
 */
export function describeSession(s, links, fmt) {
  const { fmtDate, hmRange } = fmt;
  const parts = [];
  if (s.status === 'rescheduled') {
    const t = links?.movedTo?.[s.id];
    parts.push(t ? `Postponed → ${fmtDate(t.session_date)} · ${hmRange(t.start_time, t.end_time)}` : 'Postponed');
  } else if (s.status === 'cancelled') {
    parts.push('Class off — no class on this day');
  } else if (s.status === 'missed') {
    parts.push('Missed — no makeup planned');
  }
  if (s.is_makeup) {
    const f = links?.movedFrom?.[s.id];
    parts.push(f ? `Makeup for ${fmtDate(f.session_date)}` : 'Extra / makeup class');
  }
  if (s.reason) parts.push(`Reason: ${s.reason}`);
  return parts.join(' · ');
}

/** Plain-text month report (for WhatsApp share). */
export function monthReportText(batchName, ym, sum) {
  return [
    `📚 ${batchName} — ${monthLabel(ym)}`,
    `✅ Held: ${sum.held}`,
    `🔁 Postponed: ${sum.postponed}`,
    `🚫 Class off: ${sum.cancelled}`,
    `⚠️ Missed: ${sum.missed}`,
    `🕒 Upcoming: ${sum.upcoming}${sum.overdue ? ` (+${sum.overdue} not yet updated)` : ''}`,
    `📈 Held rate: ${sum.heldRate}% (${sum.held}/${sum.slots} classes)`,
    '— Tuitly'
  ].join('\n');
}
