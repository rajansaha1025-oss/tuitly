import assert from 'node:assert/strict';
import * as S from '../js/schedule-utils.js';

// week: Sat-start. 2026-12-10 is Thursday -> week starts Sat 2026-12-05
assert.equal(S.dowOf('2026-12-10'), 4);
assert.equal(S.weekStartIso('2026-12-10'), '2026-12-05');
assert.equal(S.weekStartIso('2026-12-05'), '2026-12-05');   // Saturday itself
assert.equal(S.weekStartIso('2026-12-11'), '2026-12-05');   // Friday
assert.equal(S.weekStartIso('2026-12-12'), '2026-12-12');   // next Saturday
assert.deepEqual(S.weekDates('2026-12-05').map(S.dowOf), [6, 0, 1, 2, 3, 4, 5]);
// month helpers (incl. leap + year rollover)
assert.deepEqual(S.monthBounds('2026-12'), ['2026-12-01', '2026-12-31']);
assert.deepEqual(S.monthBounds('2028-02'), ['2028-02-01', '2028-02-29']);
assert.equal(S.shiftMonth('2026-12', 1), '2027-01');
assert.equal(S.shiftMonth('2026-01', -1), '2025-12');
assert.equal(S.monthLabel('2026-12'), 'December 2026');
assert.equal(S.addDaysIso('2026-12-31', 1), '2027-01-01');
// routine grouping
const sc = [
  { id: 'a', days_of_week: [0], start_time: '16:30:00', end_time: '18:00:00', subjects: { name_en: 'Math' } },
  { id: 'b', days_of_week: [0], start_time: '08:00:00', end_time: null },
  { id: 'c', days_of_week: [2], start_time: '19:00:00', end_time: '20:00:00' }
];
const r = S.weeklyRoutine(sc);
assert.equal(r[0].dow, 6); assert.equal(r[0].items.length, 0);       // Sat first
assert.deepEqual(r[1].items.map(i => i.id), ['b', 'a']);               // Sun sorted by time
assert.equal(S.classesPerWeek(sc), 3);
// summary
const T = '2026-12-10';
const sess = [
  { id: '1', status: 'held', session_date: '2026-12-01' },
  { id: '2', status: 'held', session_date: '2026-12-03' },
  { id: '3', status: 'rescheduled', session_date: '2026-12-05' },
  { id: '4', status: 'scheduled', is_makeup: true, session_date: '2026-12-07' },   // makeup of #3, overdue
  { id: '5', status: 'cancelled', session_date: '2026-12-08' },
  { id: '6', status: 'missed', session_date: '2026-12-09' },
  { id: '7', status: 'scheduled', session_date: '2026-12-12' }
];
const m = S.summarize(sess, T);
assert.deepEqual([m.held, m.postponed, m.cancelled, m.missed, m.overdue, m.upcoming], [2, 1, 1, 1, 1, 1]);
assert.equal(m.slots, 6); assert.equal(m.heldRate, 33);
assert.equal(S.summarize([], T).heldRate, 0);
assert.ok(S.isOverdue(sess[3], T)); assert.ok(!S.isOverdue(sess[6], T));
// descriptions
const fmt = { fmtDate: d => 'D:' + d, hmRange: (a, b) => `${a}-${b}` };
const links = { movedTo: { '3': { session_date: '2026-12-07', start_time: '17:00', end_time: '18:00' } }, movedFrom: { '4': { session_date: '2026-12-05' } } };
assert.equal(S.describeSession(sess[2], links, fmt), 'Postponed → D:2026-12-07 · 17:00-18:00');
assert.equal(S.describeSession(sess[3], links, fmt), 'Makeup for D:2026-12-05');
assert.equal(S.describeSession({ ...sess[4], reason: 'Holiday' }, links, fmt), 'Class off — no class on this day · Reason: Holiday');
assert.ok(S.monthReportText('Math', '2026-12', m).includes('Held rate: 33%'));
console.log('schedule-utils: all tests passed');
