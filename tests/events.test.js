import { test } from 'node:test';
import assert from 'node:assert/strict';
import { eventsOn, cleanLink, agoText } from '../src/lib/events.js';

const L = (d, h, m = 0) => new Date(2026, 11, d, h, m).toISOString();
const cals = [{ id: 'k1' }, { id: 'k2' }, { id: 'weg', deleted_at: 'x' }];
const row = (id, title, a, b, o = {}) => ({ id, title, calendar_id: 'k1', member_id: 'v', starts_at: a, ends_at: b, all_day: false, ...o });

test('Termine eines Tages mit Zeiten, mehrtägig und ganztägig', () => {
  const rows = [
    row('1', 'Arzt', L(15, 9), L(15, 10, 30)), row('2', 'Nachtzug', L(14, 22), L(15, 7)), row('3', 'Party', L(15, 20), L(16, 2)),
    row('4', 'Urlaub', L(15, 0), L(17, 0), { all_day: true }), row('5', 'Gestern', L(14, 8), L(15, 0)), row('6', 'Bis Mitternacht', L(15, 23), L(16, 0)), row('7', 'Erinnerung', L(15, 12), L(15, 12, 1)),
    row('8', 'Entfernter Kalender', L(15, 9), L(15, 10), { calendar_id: 'weg' }), row('9', 'Gelöscht', L(15, 9), L(15, 10), { deleted_at: 'x' }),
  ];
  assert.deepEqual(eventsOn('2026-12-15', rows, cals).map((e) => [e.title, e.time]), [
    ['Urlaub', 'ganztägig'], ['Nachtzug', 'bis 7:00'], ['Arzt', '9:00–10:30'], ['Erinnerung', '12:00'], ['Party', 'ab 20:00'], ['Bis Mitternacht', '23:00–24:00']]);
  assert.equal(eventsOn('2026-12-17', rows, cals).length, 0);
});

test('Gemeinsamer Termin erscheint einmal, „Belegt“ bleibt getrennt', () => {
  const two = (t) => [row('1', t, L(15, 9), L(15, 10)), row('2', t, L(15, 9), L(15, 10), { calendar_id: 'k2', member_id: 'l' })];
  assert.deepEqual(eventsOn('2026-12-15', two('Essen'), cals).map((e) => e.members), [['v', 'l']]);
  assert.equal(eventsOn('2026-12-15', two('Belegt'), cals).length, 2);
});

test('Kalender-Link', () => {
  assert.equal(cleanLink(' webcal://p1-caldav.icloud.com/published/2/x '), 'https://p1-caldav.icloud.com/published/2/x');
  assert.throws(() => cleanLink('https://calendar.google.com/calendar/u/0/r'), /iCal-Format/);
  for (const u of ['', 'http://calendar.google.com/a.ics', 'https://example.com/a.ics']) assert.throws(() => cleanLink(u));
  assert.equal(agoText('2026-12-12T10:00:00Z', Date.parse('2026-12-12T13:00:00Z')), 'vor 3 h');
});
