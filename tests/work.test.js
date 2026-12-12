import test from 'node:test';
import assert from 'node:assert/strict';
import { weekIndex, workOn, toForm, toRows, diffRows, checkException, rangeText } from '../src/lib/work.js';

const V = 'v';
const row = (weekday, s, e, n = 1, k = 0, id = `${weekday}-${n}-${k}`) => ({ id, member_id: V, weekday, start_time: s + ':00', end_time: e + ':00', cycle_weeks: n, cycle_offset: k, deleted_at: null });

test('feste Woche: Montag Arbeit, Sonntag nichts', () => {
  const w = [row(1, '08:00', '16:30')];
  assert.deepEqual(workOn('2026-12-14', V, w, []).shifts, [{ start: '08:00', end: '16:30' }]);
  assert.equal(workOn('2026-12-13', V, w, []).kind, 'none');
  assert.equal(workOn('2026-12-14', 'lea', w, []).kind, 'none');
  assert.equal(workOn('2026-12-14', V, [{ ...w[0], deleted_at: 'x' }], []).kind, 'none');
});

test('Wechselwochen laufen über Jahres- und Zeitumstellung weiter', () => {
  const k = weekIndex('2026-12-14') % 2;
  const w = [row(1, '06:00', '14:00', 2, k), row(1, '14:00', '22:00', 2, 1 - k)];
  const starts = ['2026-12-14', '2026-12-21', '2026-12-28', '2027-01-04', '2027-03-22', '2027-03-29'].map((d) => workOn(d, V, w, []).shifts[0].start);
  assert.deepEqual(starts, ['06:00', '14:00', '06:00', '14:00', '06:00', '14:00']);
  assert.equal(weekIndex('2026-12-13') + 1, weekIndex('2026-12-14'));
});

test('Ausnahmen gehen vor, Urlaub vor anderen Zeiten', () => {
  const w = [row(1, '08:00', '16:30')];
  const hours = { member_id: V, kind: 'hours', day_from: '2026-12-14', day_to: '2026-12-14', start_time: '10:00:00', end_time: '12:00:00' };
  const away = { member_id: V, kind: 'away', day_from: '2026-12-10', day_to: '2026-12-20', note: 'Skifahren' };
  assert.equal(workOn('2026-12-14', V, w, [hours]).shifts[0].start, '10:00');
  assert.deepEqual(workOn('2026-12-14', V, w, [hours, away]), { kind: 'away', shifts: [], note: 'Skifahren' });
  assert.equal(workOn('2026-12-21', V, w, [away]).kind, 'work');
});

test('Formular hin und zurück, nur Unterschiede speichern', () => {
  const rows = [row(1, '08:00', '16:30'), row(2, '08:00', '16:30')];
  const f = toForm(rows);
  assert.deepEqual(diffRows(rows, toRows(f)), { insert: [], patch: [], remove: [] });
  f.weeks[0][0] = { start: '09:00', end: '17:00' };
  f.weeks[0][1] = null;
  f.weeks[0][4] = { start: '08:00', end: '12:00' };
  const d = diffRows(rows, toRows(f));
  assert.deepEqual(d.patch, [{ id: '1-1-0', patch: { start_time: '09:00', end_time: '17:00' } }]);
  assert.deepEqual(d.remove, ['2-1-0']);
  assert.equal(d.insert[0].weekday, 5);
  assert.throws(() => toRows({ cycle: 1, weeks: [[{ start: '08:00', end: '' }]] }), /Beginn und Ende/);
});

test('Ausnahme prüfen', () => {
  assert.equal(checkException({ kind: 'off', from: '2026-12-24' }).day_to, '2026-12-24');
  assert.throws(() => checkException({ kind: 'away', from: '2026-12-24', to: '2026-12-01' }), /Ende/);
  assert.throws(() => checkException({ kind: 'hours', from: '2026-12-24', start: '08:00', end: '08:00' }), /Beginn/);
  assert.equal(rangeText({ start: '08:00', end: '16:30' }), '8:00–16:30');
});
