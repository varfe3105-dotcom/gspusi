// Erholung, Tagesempfehlung und Trend: reine Berechnungen (ohne Netzwerk, testbar).
// PC-App und Gspusi nutzen DIESELBE Datei (gspusi/src/lib/recovery.js = diese Datei, nur die letzte Zeile heißt dort „export default Recovery;“).
// Nach Änderungen hier: npm test prüft, ob beide gleich sind.
//
// Das sind Faustregeln aus dem Ausdauersport, keine medizinische Messung.
const Recovery = (() => {
  const DATE = /^\d{4}-\d{2}-\d{2}$/, TIME = /^([01]\d|2[0-3]):[0-5]\d$/, DAY = 864e5;
  const utc = (d) => { const [y, m, x] = d.split('-').map(Number); return Date.UTC(y, m - 1, x); };
  const shift = (d, n) => new Date(utc(d) + n * DAY).toISOString().slice(0, 10);
  const gap = (a, b) => Math.round((utc(a) - utc(b)) / DAY);
  const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
  const mean = (l) => l.reduce((a, b) => a + b, 0) / l.length;
  const mins = (t) => +t.slice(0, 2) * 60 + +t.slice(3, 5);
  const clock = (m) => { const x = ((Math.round(m) % 1440) + 1440) % 1440; return `${Math.floor(x / 60)}:${String(x % 60).padStart(2, '0')}`; };
  const dur = (m) => `${Math.floor(Math.round(m) / 60)} h ${String(Math.round(m) % 60).padStart(2, '0')}`;
  const FEEL = ['', 'Sehr müde', 'Müde', 'Okay', 'Gut', 'Sehr gut'];
  const NEED = 480; // Ziel: 8 Stunden Schlaf

  // ---------- Eingabe ----------

  /** Geschlafene Minuten: im Bett minus Wachzeit */
  function sleepMin(e) {
    if (!e || !e.bed || !e.wake) return null;
    let m = mins(e.wake) - mins(e.bed);
    if (m <= 0) m += 1440;
    m -= e.awake || 0;
    return m > 0 ? m : null;
  }

  /** Formular prüfen. day = Tag des Aufwachens */
  function check(f, today) {
    const num = (v, lo, hi, what) => {
      if (v === '' || v === null || v === undefined) return null;
      const n = Math.round(Number(String(v).replace(',', '.')));
      if (!Number.isFinite(n) || n < lo || n > hi) throw new Error(`${what}: bitte eine Zahl von ${lo} bis ${hi} eintragen.`);
      return n;
    };
    if (!DATE.test(f.day || '') || (today && f.day > today)) throw new Error('Bitte ein gültiges Datum wählen.');
    const time = (t) => (t ? String(t).slice(0, 5) : null);
    const e = {
      day: f.day, bed: time(f.bed), wake: time(f.wake),
      awake: num(f.awake, 0, 600, 'Wach gelegen'), wakes: num(f.wakes, 0, 50, 'Aufgewacht'), score: num(f.score, 0, 100, 'Schlafscore'),
      feel: num(f.feel, 1, 5, 'Gefühl'), rhr: num(f.rhr, 25, 130, 'Ruhepuls'), hrv: num(f.hrv, 5, 300, 'HRV'),
    };
    if ((e.bed && !TIME.test(e.bed)) || (e.wake && !TIME.test(e.wake))) throw new Error('Bitte die Uhrzeiten prüfen.');
    if (!!e.bed !== !!e.wake) throw new Error('Bitte beide Zeiten eintragen: ins Bett und aufgewacht.');
    const m = sleepMin(e);
    if (e.bed && (m === null || m > 16 * 60)) throw new Error('Die Schlafzeit passt nicht. Bitte Uhrzeiten und Wachzeit prüfen.');
    if (m === null && e.score === null && e.feel === null) throw new Error('Bitte mindestens Schlafzeit, Schlafscore oder dein Gefühl eintragen.');
    return e;
  }

  /** Zwei Stände zusammenführen: je Tag gewinnt der zuletzt gespeicherte Eintrag (auch „gelöscht“) */
  function merge(a, b) {
    const out = { ...a };
    for (const [d, e] of Object.entries(b || {})) if (!out[d] || (e.at || 0) > (out[d].at || 0)) out[d] = e;
    return out;
  }
  const live = (log) => Object.values(log || {}).filter((e) => e && !e.gone && DATE.test(e.day || '')).sort((a, b) => a.day.localeCompare(b.day));

  // ---------- Bewertung ----------

  function sleepScore(e) {
    if (e.score !== null && e.score !== undefined) return e.score;
    const m = sleepMin(e);
    if (m === null) return null;
    const length = clamp((m - 240) / 210, 0, 1); // 4 h = 0, ab 7,5 h volle Punkte
    if (e.wakes == null && e.awake == null) return Math.round(length * 100);
    return Math.round(length * 70 + clamp(30 - (e.wakes || 0) * 4 - (e.awake || 0) * 0.4, 0, 30));
  }

  const curve = (x, pts) => {
    if (x <= pts[0][0]) return pts[0][1];
    for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) { const [a, b] = [pts[i - 1], pts[i]]; return b[1] === a[1] ? a[1] : a[1] + ((x - a[0]) / (b[0] - a[0])) * (b[1] - a[1]); }
    return pts[pts.length - 1][1];
  };

  /** Trainingsbelastung an einem Tag aus dem Stand des PCs (days: [Tag, TSS, Fitness, Ermüdung]) */
  function loadOn(snap, day) {
    const days = (snap && snap.days) || [];
    if (!days.length) return null;
    const last = days[days.length - 1];
    const i = days.findIndex((x) => x[0] === day);
    const before = i > 0 ? days[i - 1] : day === shift(last[0], 1) ? last : null;
    if (!before) return null; // Stand ist älter als ein Tag
    const tss = new Map(days.map((x) => [x[0], x[1]]));
    const sum = (n) => Array.from({ length: n }, (_, k) => tss.get(shift(day, -k)) || 0).reduce((a, b) => a + b, 0);
    const chronic = sum(28) / 4;
    return { form: before[2] - before[3], ratio: days.length >= 28 && chronic > 0 ? sum(7) / chronic : null, today: tss.get(day) || 0, yesterday: tss.get(shift(day, -1)) || 0 };
  }

  /** Ruhepuls und HRV gegen den eigenen Schnitt der letzten 30 Tage (ab 5 Werten) */
  function vitals(snap, log, day) {
    const out = [];
    for (const [key, label, unit, sign] of [['rhr', 'Ruhepuls', 'bpm', -300], ['hrv', 'HRV', 'ms', 150]]) {
      const all = new Map(((snap && snap[key]) || []).map(([d, v]) => [d, v]));
      for (const e of live(log)) if (e[key] != null) all.set(e.day, e[key]);
      const now = all.get(day) ?? null;
      const base = [...all].filter(([d]) => d < day && gap(day, d) <= 30).map(([, v]) => v);
      if (now === null || base.length < 5) continue;
      const avg = mean(base), diff = (now - avg) / avg;
      out.push({ key, label, unit, value: Math.round(now), avg: Math.round(avg), points: clamp(70 + diff * sign, 10, 100) });
    }
    return out;
  }

  /** Erholung 0–100 aus Schlaf, Gefühl, Puls/HRV und Training. Fehlt etwas, zählen die übrigen Teile entsprechend mehr. */
  function rate(snap, log, day) {
    const e = live(log).find((x) => x.day === day) || null;
    const load = loadOn(snap, day);
    const vit = vitals(snap, log, day);
    const parts = [];
    const sl = e ? sleepScore(e) : null, m = e ? sleepMin(e) : null;
    if (sl !== null) parts.push({ key: 'sleep', label: 'Schlaf', points: sl, weight: 40, text: [m !== null ? dur(m) : '', e.score != null ? `Score ${e.score}` : '', e.wakes ? `${e.wakes}× wach` : ''].filter(Boolean).join(' · ') });
    if (e && e.feel) parts.push({ key: 'feel', label: 'Gefühl', points: [0, 15, 40, 65, 82, 95][e.feel], weight: 20, text: FEEL[e.feel] });
    if (vit.length) parts.push({ key: 'vitals', label: 'Puls und HRV', points: mean(vit.map((x) => x.points)), weight: 20, text: vit.map((x) => `${x.label} ${x.value} (sonst ${x.avg})`).join(' · ') });
    const body = parts.length > 0;
    if (load) parts.push({ key: 'load', label: 'Training', points: curve(load.form, [[-45, 10], [-30, 35], [-20, 55], [-10, 72], [5, 90]]), weight: 20, text: `Form ${load.form > 0 ? '+' : ''}${Math.round(load.form)}` });
    let score = null;
    if (body) {
      score = parts.reduce((s, p) => s + p.points * p.weight, 0) / parts.reduce((s, p) => s + p.weight, 0);
      if (e && e.feel === 1) score = Math.min(score, 35); // das eigene Gefühl hat das letzte Wort
      if (m !== null && m < 300) score = Math.min(score, 45);
      score = Math.round(score);
    }
    const level = score === null ? null : score >= 67 ? 'good' : score >= 42 ? 'warn' : 'bad';
    return { day, entry: e, sleep: m, score, level, word: { good: 'Gut erholt', warn: 'Teilweise erholt', bad: 'Wenig erholt' }[level] || null, parts: parts.map((p) => ({ ...p, points: Math.round(p.points) })), load };
  }

  // ---------- Empfehlung ----------

  const weekOf = (snap, day) => ((snap && snap.plan) || []).find((w) => day >= w.start && gap(day, w.start) < 7) || null;
  const nextSession = (w) => (w ? w.sessions[w.rides] || null : null);
  const watts = (snap, lo, hi) => (snap && snap.ftp ? `${Math.round(snap.ftp * lo)}–${Math.round(snap.ftp * hi)} W` : 'ganz locker');
  const big = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, '.');

  function today(snap, log, day) {
    const r = rate(snap, log, day);
    const { load, entry: e, score } = r;
    const next = nextSession(weekOf(snap, day));
    const tss = load ? load.today : 0, yest = load ? load.yesterday : 0;
    const why = [];
    let mode = 'go';
    const lower = (to, text) => { const rank = { go: 0, easy: 1, rest: 2 }; if (rank[to] > rank[mode]) mode = to; why.push(text); };
    if (r.sleep !== null && r.sleep < 360) lower('easy', `Du hast nur ${dur(r.sleep)} geschlafen.`);
    if (e && e.feel === 1) lower('rest', 'Du fühlst dich sehr müde.');
    else if (e && e.feel === 2) lower('easy', 'Du fühlst dich müde.');
    for (const p of r.parts) if (p.key === 'vitals' && p.points < 50) lower('easy', `Dein Körper arbeitet noch: ${p.text}.`);
    if (load && load.form < -30) lower('rest', 'Du hast zuletzt deutlich mehr trainiert als gewohnt.');
    else if (load && load.form < -20) lower('easy', 'Die letzten Tage waren anstrengend.');
    if (load && load.ratio !== null && load.ratio > 1.5) lower(score !== null && score >= 67 ? 'easy' : 'rest', 'Deine Belastung ist sehr schnell gestiegen.');
    if (yest >= 100) lower('easy', 'Gestern war eine harte Einheit.');
    if (r.level === 'bad') lower('rest', 'Deine Erholung ist niedrig.');
    else if (r.level === 'warn' && mode === 'go') lower('easy', 'Deine Erholung ist noch nicht ganz da.');
    if (!why.length) why.push(score === null ? (load ? 'Deine Belastung ist im Rahmen.' : 'Trag deinen Schlaf ein, dann wird die Empfehlung genauer.') : 'Schlaf und Belastung passen.');
    const done = tss >= 40;

    const head = done ? (mode === 'go' ? 'Training für heute erledigt.' : 'Training erledigt. Jetzt gut erholen.') : mode === 'rest' ? 'Heute lieber nicht fahren.' : mode === 'easy' ? 'Heute nur locker.' : next && next.hard ? 'Heute passt eine harte Einheit.' : 'Heute kannst du trainieren.';
    // Erledigt, aber der Körper ist noch nicht erholt: kein grünes Häkchen, sondern Hinweis zur Erholung
    const kind = done ? (mode === 'go' ? 'good' : 'warn') : { rest: 'bad', easy: 'warn', go: 'good' }[mode];
    return { ...r, mode, done, kind, head, why: why.slice(0, 2), rides: done ? [] : rides(snap, day, mode, next), tips: tips(snap, log, r, { mode, done, next, tss, yest }), next, trend: trend(snap) };
  }

  /** Höchstens drei Vorschläge, der passendste zuerst */
  function rides(snap, day, mode, next) {
    if (mode === 'rest') return [{ key: 'pause', title: 'Pause', text: 'Ruhetag. Davon wirst du besser, nicht schlechter.' }, { key: 'walk', title: 'Spaziergang', text: '20 bis 30 Minuten, wenn du dich bewegen magst' }];
    const open = ((snap && snap.zwift && snap.zwift.open) || []).filter((b) => b.from <= day && b.until >= day);
    const at17 = (b) => (b.from === day ? ' · ab 17 Uhr' : '');
    const route = open.find((b) => b.kind === 'xmas'), race = open.find((b) => b.kind === 'halo');
    const easyRoute = route && { key: route.key, title: route.title, text: `${route.km ? `${String(route.km).replace('.', ',')} km · ` : ''}locker mit ${watts(snap, 0.56, 0.7)}${at17(route)}`, drops: big(route.drops) };
    const out = [];
    if (mode === 'go' && next) out.push({ key: 'plan', title: next.name, text: [`${next.min} min`, next.main && next.main[0], next.outdoor ? 'draußen' : ''].filter(Boolean).join(' · '), plan: true });
    if (mode === 'go' && race) out.push({ key: race.key, title: race.title, text: next && next.hard ? 'Rennen, zählt als harte Einheit statt der Intervalle' : 'Rennen, harte Einheit', drops: big(race.drops) });
    if (easyRoute) out.push(easyRoute);
    if (mode === 'easy' || !out.length) out.push({ key: 'easy', title: 'Lockere Runde', text: `30 bis 60 min mit ${watts(snap, 0.5, 0.65)}. Du solltest dich dabei unterhalten können.` });
    if (mode === 'easy') out.push({ key: 'pause', title: 'Oder Pause', text: next && next.hard ? `„${next.name}“ auf morgen schieben` : 'Ein Ruhetag schadet nicht.' });
    return out.slice(0, 3);
  }

  /** Essen und Schlaf: allgemeine Empfehlungen für Ausdauersport */
  function tips(snap, log, r, { mode, done, next, tss, yest }) {
    const kg = snap && snap.weight;
    const g = (lo, hi) => (kg ? ` Richtwert: ${Math.round((kg * lo) / 10) * 10} bis ${Math.round((kg * hi) / 10) * 10} g über den Tag.` : '');
    const out = [];
    if (tss >= 80 || yest >= 80) out.push({ key: 'carbs', title: 'Mehr Kohlenhydrate', text: `${tss >= 80 ? 'Heute' : 'Gestern'} hast du viel Energie verbraucht. Nudeln, Reis, Kartoffeln oder Haferflocken füllen die Speicher wieder auf.${g(5, 7)}` });
    else if (mode === 'go' && !done && next && (next.hard || next.min >= 90)) out.push({ key: 'before', title: 'Vor dem Training gut essen', text: `2 bis 3 Stunden vorher etwas mit Kohlenhydraten.${next.min >= 75 ? ' Unterwegs 30 bis 60 g pro Stunde, z. B. Banane oder Riegel.' : ''}` });
    else if (mode === 'rest') out.push({ key: 'protein', title: 'Normal essen, genug Eiweiß', text: 'An Ruhetagen brauchst du weniger Kohlenhydrate. Zu jeder Mahlzeit etwas mit Eiweiß hilft den Muskeln.' });
    if (r.sleep !== null && r.sleep < 390) out.push({ key: 'coffee', title: 'Kaffee nur bis 14 Uhr', text: 'Dann schläfst du heute Abend leichter ein.' });
    const nights = live(log).filter((e) => e.wake && gap(r.day, e.day) >= 0 && gap(r.day, e.day) < 14);
    if (nights.length >= 3) {
      const wake = nights.map((e) => mins(e.wake)).sort((a, b) => a - b)[Math.floor(nights.length / 2)];
      const week = nights.filter((e) => gap(r.day, e.day) < 7).map(sleepMin).filter((x) => x !== null);
      const avg = week.length >= 3 ? mean(week) : null;
      if (avg !== null && avg < 435) out.push({ key: 'bed', title: `Gegen ${clock(wake - NEED - 15)} ins Bett`, text: `Dein Schnitt liegt bei ${dur(avg)}. Mit dieser Zeit kommst du auf etwa 8 Stunden.` });
    }
    return out.slice(0, 3);
  }

  // ---------- Verlauf ----------

  function trend(snap) {
    const days = (snap && snap.days) || [];
    if (days.length < 50) return null;
    const now = days[days.length - 1][2], then = days[days.length - 43][2], d = Math.round(now - then);
    const ef = ((snap && snap.eftp) || []).filter((x) => x[1]);
    const a = ef.length >= 2 ? ef[ef.length - 1][1] - ef[Math.max(0, ef.length - 4)][1] : 0;
    const kind = d >= 3 || a >= 4 ? 'good' : d <= -5 ? 'warn' : 'neutral';
    const parts = [`Fitness ${d > 0 ? '+' : ''}${d} in 6 Wochen`];
    if (Math.abs(a) >= 2) parts.push(`Leistung ${a > 0 ? '+' : ''}${a} W`);
    return { kind, head: { good: 'Läuft gerade gut', neutral: 'Du hältst dein Niveau', warn: 'Fitness geht etwas zurück' }[kind], text: parts.join(', '), now: Math.round(now), change: d };
  }

  /** Die letzten n Nächte für die Balken (auch leere Tage) */
  function nights(log, day, n = 14) {
    const by = new Map(live(log).map((e) => [e.day, e]));
    return Array.from({ length: n }, (_, i) => { const d = shift(day, i - n + 1), e = by.get(d); return { day: d, min: e ? sleepMin(e) : null, score: e ? sleepScore(e) : null, entry: e || null }; });
  }

  return { check, merge, live, sleepMin, sleepScore, rate, today, trend, nights, weekOf, nextSession, loadOn, dur, shift, FEEL, NEED };
})();
export default Recovery;
