// Beispieldaten für Screenshots in der Entwicklung (nur mit ?demo im Entwicklungsserver)
import { startDemo } from './lib/store.js';
import { startSportDemo } from './lib/sport.js';
import { today, addDays } from './lib/dates.js';

export function run() {
  const t = today(), H = 'h0000000-0000-4000-8000-000000000001';
  const V = 'm-v', L = 'm-l', uid = 'u-v';
  const ts = new Date().toISOString();
  const base = { household_id: H, created_at: ts, updated_at: ts, deleted_at: null };
  const task = (id, title, area, min, every, member, due, kind = 'rotate') => ({ ...base, id, title, area, duration_min: min, repeat_kind: 'flex', every_days: every, assign_kind: kind, member_id: member, next_due: addDays(t, due), paused: false, auto_plan: true, weekdays: null, every_weeks: 1 });
  startDemo({
    hh_households: [{ ...base, id: H, name: 'Unser Haushalt' }],
    hh_members: [
      { ...base, id: V, user_id: uid, display_name: 'Vincent', color: '#2F6FC4', role: 'owner', joined_at: '2026-12-01T10:00:00Z' },
      { ...base, id: L, user_id: 'u-l', display_name: 'Lea', color: '#A85C17', role: 'member', joined_at: '2026-12-02T10:00:00Z' },
    ],
    hh_tasks: [
      task('t1', 'Boden saugen und wischen', 'Böden', 30, 7, V, 0, 'fixed'),
      task('t2', 'Kühlschrank auswischen, alte Lebensmittel prüfen', 'Küche', 20, 14, L, -2),
      task('t3', 'Arbeitsflächen abwischen, Herd und Spüle', 'Küche', 15, 7, V, 0),
      task('t4', 'Handtücher und Geschirrtücher wechseln', 'Textilien', 5, 7, null, 0, 'any'),
      task('t5', 'Spiegel reinigen', 'Bad', 10, 14, V, 1),
      task('t6', 'Spülmaschine reinigen, Salz nachfüllen', 'Küche', 15, 14, L, 2),
      task('t7', 'Dunstabzugshaube reinigen', 'Küche', 25, 30, null, 5, 'any'),
      task('t8', 'Fenster putzen', 'Wohnung', 60, 75, L, 20),
      task('t9', 'Bett neu beziehen', 'Schlafzimmer', 20, 14, L, 0),
    ],
    hh_todos: [
      { ...base, id: 'd1', title: 'Paket zur Post bringen', due_date: t, member_id: V, duration_min: 15, done_at: null },
      { ...base, id: 'd2', title: 'Glühbirne im Flur tauschen', due_date: addDays(t, 3), member_id: null, duration_min: 5, done_at: null },
    ],
    hh_shopping: [
      ['Bananen', '6', 'Obst & Gemüse'], ['Paprika rot', '2', 'Obst & Gemüse'], ['Vollkornbrot', '', 'Brot & Backwaren'],
      ['Milch', '2 l', 'Kühlregal'], ['Joghurt natur', '4', 'Kühlregal'], ['Nudeln', '500 g', 'Vorrat'], ['Spülmaschinentabs', '', 'Drogerie & Haushalt'],
    ].map(([text, qty, section], i) => ({ ...base, id: 's' + i, text, qty, section, done_at: null })).concat([{ ...base, id: 'sx', text: 'Eier', qty: '10', section: 'Kühlregal', done_at: ts, done_by: L }],
      [['Rotkohl', '1', 'Obst & Gemüse'], ['Kartoffeln', '2 kg', 'Obst & Gemüse'], ['Gans', '4 kg', 'Fleisch & Fisch'], ['Klöße', '2 Packungen', 'Vorrat'], ['Lebkuchen', '', 'Vorrat'], ['Rotwein', '2 Flaschen', 'Getränke']]
        .map(([text, qty, section], i) => ({ ...base, id: 'x' + i, list_id: 'li1', text, qty, section, done_at: i === 4 ? ts : null, done_by: i === 4 ? L : null }))),
    ...(location.search.includes('ohnelisten') ? {} : { hh_lists: location.search.includes('keineliste') ? [] : [{ ...base, id: 'li1', name: 'Weihnachten' }, { ...base, id: 'li2', name: 'Silvester <b>Raclette</b>' }] }),
    hh_completions: [{ ...base, id: 'c1', task_id: 'tx', member_id: L, minutes: 10, done_at: ts }],
    hh_work: [1, 2, 3, 4, 5].map((w) => ({ ...base, id: 'w' + w, member_id: V, weekday: w, start_time: '08:00:00', end_time: w === 5 ? '14:00:00' : '16:30:00', cycle_weeks: 1, cycle_offset: 0 }))
      .concat([1, 2, 3].flatMap((w) => [0, 1].map((k) => ({ ...base, id: `l${w}${k}`, member_id: L, weekday: w + k, start_time: k ? '13:00:00' : '06:00:00', end_time: k ? '21:00:00' : '14:00:00', cycle_weeks: 2, cycle_offset: k })))),
    hh_exceptions: [{ ...base, id: 'e1', member_id: V, kind: 'away', day_from: addDays(t, 11), day_to: addDays(t, 20), note: 'Weihnachten' }],
    hh_calendars: [
      { ...base, id: 'k1', member_id: V, name: 'Google', last_sync_at: ts, last_error: null },
      { ...base, id: 'k2', member_id: L, name: 'Apple', last_sync_at: null, last_error: 'Der Kalender wurde nicht gefunden. Ist der Link noch gültig?' },
    ],
    hh_busy: [
      ['k1', V, 'Zahnarzt', 0, 9, 0, 10], ['k2', L, 'Yoga <b>Kurs</b>', 0, 18, 0, 19.5], ['k1', V, 'Essen bei Mama', 1, 12, 1, 14], ['k2', L, 'Essen bei Mama', 1, 12, 1, 14],
      ['k2', L, 'Weihnachtsmarkt mit den Kolleginnen aus der Praxis', 4, 17, 4, 21], ['k1', V, 'Skifahren', 6, 0, 9, 0, true], ['k1', V, 'Nachtzug', 9, 22, 10, 7],
    ].map(([calendar_id, member_id, title, d1, h1, d2, h2, all_day = false], i) => {
      const at = (d, h) => { const x = new Date(`${addDays(t, d)}T00:00:00`); x.setMinutes(h * 60); return x.toISOString(); };
      return { ...base, id: 'b' + i, calendar_id, member_id, title, starts_at: at(d1, h1), ends_at: at(d2, h2), all_day };
    }),
    hh_invites: [],
  }, uid);
  if (!location.search.includes('lea')) sport(t);
}

// Erfundene Werte: Training und Schlaf
function sport(t) {
  const days = [];
  let ctl = 24, atl = 24;
  for (let i = 150; i >= 0; i--) {
    const tss = i === 0 ? 0 : [0, 62, 0, 78, 35, 0, 95][(150 - i) % 7] * (i < 70 ? 1.15 : 0.85);
    ctl += (tss - ctl) / 42;
    atl += (tss - atl) / 7;
    days.push([addDays(t, -i), Math.round(tss), +ctl.toFixed(1), +atl.toFixed(1)]);
  }
  const monday = addDays(t, -((new Date().getDay() + 6) % 7));
  const month = (i) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - i); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
  const log = {};
  for (let i = 1; i < 14; i++) {
    if (i === 6) continue;
    const day = addDays(t, -i);
    log[day] = { day, at: 1, bed: ['23:10', '22:45', '00:20'][i % 3], wake: ['06:30', '07:10'][i % 2], wakes: i % 4, awake: 5 * (i % 3), score: 68 + ((i * 7) % 25), feel: 3 + (i % 2), rhr: null, hrv: null };
  }
  if (location.search.includes('schlaf')) log[t] = { day: t, at: 1, bed: '01:10', wake: '06:25', wakes: 3, awake: 15, score: 54, feel: 2, rhr: null, hrv: null };
  startSportDemo({
    v: 1, day: t, at: Date.now() - 12 * 60000, ftp: 224, weight: 75, days, eftp: [201, 205, 204, 211, 216, 218, 224].map((w, i) => [month(6 - i), w]), rhr: [], hrv: [],
    plan: [{ start: monday, phase: 'Aufbau 1', rides: 1, sessions: [
      { name: 'Sweet Spot 3×12′', min: 66, hard: true, main: ['3× 12′ 197–208 W'] }, { name: 'VO2max 4×4′', min: 55, hard: true, main: ['4× 4′ 237–258 W'] },
      { name: 'Lange Bergtour 2,5 h', min: 134, hard: false, outdoor: true, main: ['3× 10′ 184–202 W'] }] }],
    zwift: { goal: 1100000, drops: 790000, open: [
      { key: 'x', kind: 'xmas', title: 'Zwiftmas Tag 11: Greater London Flat', km: 11.7, from: addDays(t, -2), until: addDays(t, 9), drops: 15000 },
      { key: 'h', kind: 'halo', title: 'Halo Series Etappe 1', km: null, from: addDays(t, -5), until: addDays(t, 1), drops: 50000 }] },
    recent: [
      { day: addDays(t, -1), name: 'Feierabendrunde <b>mit Sprint</b>', kind: 'Rad', min: 72, km: 34.2, tss: 78 }, { day: addDays(t, -3), name: 'Push Day', kind: 'Gym', min: 55, km: null, tss: 40 },
      { day: addDays(t, -4), name: 'Abendlauf', kind: 'Laufen', min: 42, km: 8.3, tss: 38 }],
    week: { count: 4, min: 265 },
  }, log, location.search.includes('code'));
}
