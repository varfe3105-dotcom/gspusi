// Nur für die Entwicklung (?demo&lea): Der Coach plant ab Ende Oktober jeden Tag, eine erfundene Sportlerin führt es aus.
// Kopie aus dem Prototyp (lifeorganizer/docs/gspusi/lea-sport-prototyp/demo.js). Nur Beispielwerte, keine echten Daten.
import Coach from './lib/coach.js';
const Demo = (() => {
  const C = Coach;
  const rng = (seed) => () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

  const GYM = () => [
    { name: 'A · Unterkörper', legs: true, ex: [
      { name: 'Kniebeuge', sets: 3, lo: 6, hi: 8, step: 2.5, startKg: 35 },
      { name: 'Rumänisches Kreuzheben', sets: 3, lo: 8, hi: 10, step: 2.5, startKg: 30 },
      { name: 'Beinpresse', sets: 3, lo: 10, hi: 12, step: 5, startKg: 60 },
      { name: 'Wadenheben', sets: 3, lo: 12, hi: 15, step: 2.5, startKg: 20 }] },
    { name: 'B · Oberkörper', legs: false, ex: [
      { name: 'Kurzhantel-Bankdrücken', sets: 3, lo: 8, hi: 10, step: 1, startKg: 10 },
      { name: 'Latzug', sets: 3, lo: 8, hi: 12, step: 2.5, startKg: 30 },
      { name: 'Kabelrudern', sets: 3, lo: 10, hi: 12, step: 2.5, startKg: 25 },
      { name: 'Schulterdrücken', sets: 3, lo: 8, hi: 10, step: 1, startKg: 7 }] },
    { name: 'C · Ganzkörper', legs: true, ex: [
      { name: 'Hip Thrust', sets: 3, lo: 8, hi: 10, step: 5, startKg: 50 },
      { name: 'Ausfallschritte', sets: 3, lo: 10, hi: 12, step: 1, startKg: 6 },
      { name: 'Einarmiges Rudern', sets: 3, lo: 8, hi: 10, step: 1, startKg: 12 },
      { name: 'Trizepsdrücken am Kabel', sets: 3, lo: 10, hi: 12, step: 2.5, startKg: 15 }] },
  ];

  const SCEN = {
    dez: { today: '2026-12-22', hyrox: null, label: 'Heute (Dezember)' },
    maerz: { today: '2027-03-16', hyrox: null, label: 'Im März (Aufbau)', phaseSet: { ph: 'aufbau', from: '2027-03-01' }, stationsFrom: '2027-03-01' },
    hyrox: { today: '2027-05-04', hyrox: '2027-06-12', label: '6 Wochen vor Hyrox', phaseSet: { ph: 'aufbau', from: '2027-03-01' }, stationsFrom: '2027-03-01' },
  };

  function build(key) {
    const sc = SCEN[key];
    const R = rng(31);
    const st = {
      start: '2026-10-26', today: sc.today, hyrox: sc.hyrox, doubles: true,
      free: [0, 1, 3, 5], gymPlan: GYM(), gymNext: 0,
      test: { day: '2026-10-24', sec: 1180 }, level: { B: 0, C: 0, comp: 0 }, fails: {}, keyNext: 'B',
      easyMin: 30, longMin: 40, checkin: null, body: [],
      phaseSet: sc.phaseSet || null, stationsFrom: sc.stationsFrom || null, custom: [],
      // Kalender: feste Arbeitszeiten (in Gspusi aus hh_work) und Termine (aus hh_busy), Lieblingszeit abends
      cal: { work: [['08:00', '16:30'], ['08:00', '16:30'], ['08:00', '16:30'], ['08:00', '16:30'], ['08:00', '14:00'], null, null], pref: 'arbeit', gap: 0, perWeek: 4, off: [], events: [], at: {}, fixed: {} },
      strength: {},
      track: ['Hip Thrust', 'Kniebeuge', 'Rumänisches Kreuzheben', 'Beinpresse', 'Ausfallschritte'],
      stationLog: [],
    };
    // Bestandsaufnahme am Anfang: pro Übung ein Testsatz mit Reserve, daraus das geschätzte Maximum
    for (const t of st.gymPlan) for (const e of t.ex) if (e.startKg) st.strength[e.name] = { max: Math.round(e.startKg * (1 + (e.lo + 2) / 30) * 10) / 10, day: '2026-10-25' };
    // Termine: jeden Mittwoch abends Kurs, ab und zu Samstag vormittags
    for (let d = '2026-10-26'; d < '2027-07-01'; d = C.add(d, 1)) {
      if (C.wd(d) === 2) st.cal.events.push({ day: d, from: '18:00', to: '20:30', title: 'Termin' });
      if (C.wd(d) === 5 && C.D(d).getDate() % 3 === 0) st.cal.events.push({ day: d, from: '10:00', to: '13:00', title: 'Termin' });
    }
    const log = [];
    let weight = 62.0;
    for (let day = st.start; day < sc.today; day = C.add(day, 1)) {
      const fit = 410 - 0.22 * C.days(st.start, day); // „wahres“ 5-km-Tempo wird langsam besser
      st.today = day; st.checkin = null;
      const t = C.today(st, log);
      const c = t.card;
      if (c && c.kind !== 'rest' && R() > 0.08) {
        if (c.kind === 'gym') {
          const sets = [];
          for (const l of c.lines) {
            const e = st.gymPlan[c.tpl].ex.find((x) => x.name === l.ex);
            const reach = /mehr$/.test(l.why) ? e.lo : R() < 0.72 ? l.reps : Math.max(e.lo, l.reps - 1);
            for (let i = 0; i < l.sets; i++) sets.push({ ex: l.ex, kg: l.kg, reps: i === l.sets - 1 && R() < 0.25 ? Math.max(e.lo - 1, reach - 1) : reach, rir: i === l.sets - 1 ? (R() < 0.6 ? 1 : 2) : null });
          }
          const entry = { day, kind: 'gym', tpl: c.tpl, title: c.title, min: 55 + Math.round(R() * 15), rpe: 6 + Math.round(R() * 2), sets };
          log.push(entry); C.afterGym(st, entry);
        } else {
          const run = c.run;
          let p, rpe, hit = true, min = c.min;
          if (run === 'easy' || run === 'long') { p = fit * (1.25 + R() * 0.05); rpe = R() < 0.8 ? 4 : R() < 0.5 ? 3 : 5; }
          else if (run === 'test') { p = fit / 1.031; min = Math.round((p * 3) / 60 * 10) / 10; rpe = 9; }
          else { p = fit * 1.12; hit = R() < 0.75; rpe = hit ? (c.type === 'B' ? 6 : 7) + Math.round(R()) : 9; }
          const km = run === 'test' ? 3 : Math.round(((min * 60) / p) * 10) / 10;
          const entry = { day, kind: 'run', run, type: c.type, title: run === 'test' ? '3-km-Test' : c.title, min, km, rpe, hit };
          if (run === 'test') entry.min = Math.round(min * 60) / 60;
          log.push(entry);
          if (run === 'test') { C.afterRun(st, { ...entry, min: (p * 3) / 60 }); }
          else C.afterRun(st, entry);
        }
      }
      // ab und zu lockeres Radfahren am Wochenende
      if (C.wd(day) === 6 && R() < 0.3) log.push({ day, kind: 'bike', title: 'Radtour locker', min: 60 + Math.round(R() * 40), rpe: 3, km: 22 + Math.round(R() * 12) });
      // Körperwerte einmal pro Woche (Sonntag), Weg A: abgetippt aus MyFitnessPal
      if (C.wd(day) === 6) {
        const ph = C.phaseOf(day, st);
        weight += (ph === 'grundlage' ? 0.07 : -0.42) + (R() - 0.5) * 0.25;
        st.body.push({ day, kg: Math.round(weight * 10) / 10, kcal: ph === 'grundlage' ? 2150 + Math.round(R() * 120) : 1780 + Math.round(R() * 120), protein: ph === 'grundlage' ? 100 + Math.round(R() * 15) : 118 + Math.round(R() * 12) });
      }
    }
    // Essen pro Tag aus MyFitnessPal: bis Ende November abgetippt (Übertrag), danach per Kurzbefehl aus Apple Health
    const R2 = rng(77);
    st.food = [];
    st.shortcut = { on: true, at: '21:30', since: '2026-12-01' };
    for (let day = st.start; day < sc.today; day = C.add(day, 1)) {
      const src = day < st.shortcut.since ? 'hand' : 'kurz';
      if (R2() < (src === 'hand' ? 0.16 : 0.03)) continue;
      const cut = C.phaseOf(day, st) !== 'grundlage';
      const kcal = Math.round((cut ? 1780 : 2160) + (R2() - 0.5) * 360);
      const p = Math.round((cut ? 112 : 98) + (R2() - 0.4) * 40), f = Math.round(58 + (R2() - 0.5) * 24);
      st.food.push({ day, kcal, p, c: Math.max(80, Math.round((kcal - p * 4 - f * 9) / 4)), f, src });
    }
    for (const b of st.body) { const w = st.food.filter((x) => x.day > C.add(b.day, -7) && x.day <= b.day); if (w.length) { b.kcal = Math.round(C.avg(w.map((x) => x.kcal))); b.protein = Math.round(C.avg(w.map((x) => x.p))); } }
    // Stationszeiten ab März alle zwei Wochen (Doubles-Hälfte), werden langsam besser
    const BASE = { ski: 150, push: 75, pull: 80, bbj: 170, row: 140, farm: 60, lunge: 150, wb: 190 };
    if (sc.stationsFrom) for (let d = sc.stationsFrom, i = 0; d < sc.today; d = C.add(d, 14), i++) for (const [k, b] of Object.entries(BASE)) if (R() < 0.75) st.stationLog.push({ day: d, st: k, sec: Math.round(b * (1 - 0.025 * i) + (R() - 0.5) * 6) });
    st.today = sc.today; st.checkin = null;
    return { st, log };
  }
  return { build, SCEN };
})();
export default Demo;
