import test from 'node:test';
import assert from 'node:assert/strict';
import C from '../src/lib/coach.js';

// Startstand wie beim Einrichten (ohne Preact/Supabase nachgebaut)
const fresh = (day) => ({
  v: 1, start: day, today: day, hyrox: null, doubles: true, gymNext: 0,
  gymPlan: [{ name: 'A', legs: true, ex: [{ name: 'Kniebeuge', sets: 3, lo: 6, hi: 8, step: 2.5, startKg: 0 }] }, { name: 'B', legs: false, ex: [{ name: 'Latzug', sets: 3, lo: 8, hi: 12, step: 2.5, startKg: 0 }] }],
  test: { day, sec: 1100 }, level: { B: 0, C: 0, comp: 0 }, fails: {}, keyNext: 'B', easyMin: 30, longMin: 40,
  phaseSet: null, stationsFrom: null, custom: [], strength: {}, track: ['Kniebeuge'], food: [], body: [], stationLog: [],
  cal: { pref: 'arbeit', gap: 0, perWeek: 4, off: [], at: {}, fixed: {}, ok: {}, events: [], workAt: (d) => (C.wd(d) < 5 ? ['08:00', '16:30'] : null) },
  shortcut: { on: false, at: '21:30' }, checkin: null,
});

test('neuer Coach ohne Einheiten: Vorschlag, Wochenplan und Bericht gehen', () => {
  const S = fresh('2026-12-22'), LOG = [];
  const t = C.today(S, LOG);
  assert.ok(t.card && t.card.title);
  const wp = C.weekPlan(C.monday(S.today), S);
  assert.ok(wp.items.length >= 3);
  for (const it of wp.items) if (C.wd(it.day) < 5) assert.equal(it.time, '16:30'); // direkt nach der Arbeit (Studio bei der Arbeit)
  assert.ok(C.report(S, LOG).head);
  assert.ok(Array.isArray(C.hints(S, LOG)));
});

test('Arbeitszeit pro Tag aus dem Kalender: freier Tag bekommt keine Feierabendzeit', () => {
  const S = fresh('2026-12-22');
  S.cal.workAt = (d) => (d === '2026-12-22' ? null : ['08:00', '16:30']);
  assert.notEqual(C.slot('2026-12-22', S).start, '16:30');
  assert.equal(C.slot('2026-12-23', S).start, '16:30');
});

test('Essensziele: Eiweiß pro kg, Kalorien passen zu den Nährstoffen', () => {
  const S = fresh('2026-12-22');
  S.body = [{ day: '2026-12-20', kg: 60 }];
  const t = C.foodTargets(S, '2026-12-22');
  assert.equal(t.protein, 96); // 1,6 g pro kg im Aufbau
  const kcal = t.protein * 4 + t.carbs * 4 + t.fat * 9;
  assert.ok(Math.abs(kcal - t.kcal) < 15);
});

test('Text aus MyFitnessPal und vom Kurzbefehl wird gelesen', () => {
  assert.deepEqual(C.parseFood('Kalorien 1.912\nKohlenhydrate 221 g\nFett 63 g\nEiweiß 104 g\nNatrium 2.100 mg'), { day: null, kcal: 1912, p: 104, c: 221, f: 63 });
  const k = C.parseFood('Gspusi Essen 2026-12-21 Kalorien 1843,6 Eiweiß 98,2 Kohlenhydrate 210 Fett 61,9');
  assert.equal(k.day, '2026-12-21'); assert.equal(k.kcal, 1844); assert.equal(k.p, 98); assert.equal(k.f, 62);
  assert.equal(C.parseFood('<script>alert(1)</script>').kcal, null);
});

test('Gym: ohne Verlauf und ohne Test erst leicht, nach Test aus dem Maximum', () => {
  const S = fresh('2026-12-22'), e = S.gymPlan[0].ex[0];
  assert.equal(C.suggest([], e, S).kg, 0);
  S.strength.Kniebeuge = { max: 60, day: '2026-12-22' };
  assert.ok(C.suggest([], e, S).kg > 30 && C.suggest([], e, S).kg < 60);
});
