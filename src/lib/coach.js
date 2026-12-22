// Coach für Leas Sportbereich. Reine Regeln und Rechnungen, keine Oberfläche, keine KI, kein Netzwerk.
// Herkunft: Prototyp lifeorganizer/docs/gspusi/lea-sport-prototyp/coach.js (dort ausprobiert, hier die echte Fassung).
// Quellen der Regeln stehen in SOURCES und im Konzept lifeorganizer/docs/gspusi/lea-sport-konzept.md.
// Kalender: s.cal.workAt(day) liefert die Arbeitszeit an genau diesem Tag (aus hh_work), sonst gilt s.cal.work[Wochentag].

const Coach = (() => {
  // ---------- Datum ----------
  const D = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const add = (s, n) => { const d = D(s); d.setDate(d.getDate() + n); return ymd(d); };
  const wd = (s) => (D(s).getDay() + 6) % 7; // 0 = Montag
  const monday = (s) => add(s, -wd(s));
  const days = (a, b) => Math.round((D(b) - D(a)) / 864e5);
  const WD = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
  const WDL = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];

  const workOf = (c, day) => (c.workAt ? c.workAt(day) : (c.work || [])[wd(day)]) || null;
  // ---------- Zahlen ----------
  const pace = (s) => { if (!s || !isFinite(s)) return '–'; const r = Math.round(s); return `${Math.floor(r / 60)}:${String(r % 60).padStart(2, '0')}`; };
  const n1 = (x) => (Math.round(x * 10) / 10).toLocaleString('de-DE');
  const sum = (a, f = (x) => x) => a.reduce((t, x) => t + f(x), 0);
  const avg = (a) => (a.length ? sum(a) / a.length : null);

  // ---------- Regeln mit Richtwerten (in den Einstellungen änderbar) ----------
  const RULES = {
    easyShare: 0.75,      // Anteil lockerer Laufzeit (pyramidal/polarisiert), Warnung unter 0,70
    spike: 0.10,          // kein Lauf länger als längster der letzten 30 Tage + 10 % (Frandsen 2025)
    acwrHi: 1.3,          // 7-Tage-Last gegen 4-Wochen-Schnitt
    deloadEvery: 4,       // jede 4. Woche leichter (3 : 1)
    retestWeeks: 7,       // Lauftest alle 6–8 Wochen
    gainPerMonth: [0.25, 0.5],  // % Körpergewicht pro Monat im Aufbau
    lossPerWeek: [0.5, 1.0],    // % pro Woche im Defizit
    protein: [1.6, 2.2],        // g pro kg
    strengthDrop: 0.10,         // Kraftverlust in 2 Wochen, ab dem das Defizit zu groß ist
  };
  const SOURCES = {
    hyrox: ['Brandt et al. 2025: Hyrox-Zeit hängt vor allem an der Ausdauer', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC11994925/'],
    concurrent: ['Schumann et al. 2022: Ausdauer bremst Muskelaufbau und Maximalkraft nicht', 'https://link.springer.com/article/10.1007/s40279-021-01587-7'],
    spike: ['Frandsen et al. 2025: einzelne zu lange Läufe erhöhen das Verletzungsrisiko', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12421110'],
    tid: ['Oliveira et al. 2024: viel locker, wenig hart', 'https://link.springer.com/content/pdf/10.1007/s40279-024-02034-z.pdf'],
    srpe: ['Session-RPE nach Foster: Gefühl × Minuten als Belastung', 'https://pubmed.ncbi.nlm.nih.gov/11708692/'],
    load: ['Schoenfeld et al. 2017: Muskeln wachsen mit leichten wie schweren Gewichten, Kraft eher mit schweren', 'https://pubmed.ncbi.nlm.nih.gov/28834797/'],
    volume: ['Schoenfeld et al. 2017: mehr Sätze pro Woche, mehr Muskelaufbau (mindestens 10)', 'https://doi.org/10.1080/02640414.2016.1210197'],
    protein: ['Morton et al. 2018: rund 1,6 g Eiweiß pro kg reichen für den Muskelaufbau, mehr bringt wenig', 'https://pubmed.ncbi.nlm.nih.gov/28698222/'],
    cut: ['Helms et al. 2014: im Defizit eher 1,8–2,2 g Eiweiß pro kg und langsam abnehmen (0,5–1 % pro Woche)', 'https://pubmed.ncbi.nlm.nih.gov/24092765/'],
    carbs: ['Thomas et al. 2016 (ACSM): Kohlenhydrate nach Trainingsumfang, etwa 3–5 g pro kg', 'https://pubmed.ncbi.nlm.nih.gov/26891166/'],
    failure: ['Refalo et al. 2023: nah ans Versagen reicht, ganz bis zum Versagen bringt kaum mehr', 'https://pubmed.ncbi.nlm.nih.gov/36334240/'],
  };

  // ---------- Übungskatalog (Bausteine). test = gut für den Krafttest geeignet ----------
  const GROUPS = ['Beine', 'Po', 'Rücken', 'Brust', 'Schultern', 'Arme', 'Rumpf', 'Hyrox'];
  const X = (name, group, equip, step, test = false, lo = 8, hi = 12) => ({ name, group, equip, step, test, lo, hi });
  const CATALOG = [
    X('Kniebeuge', 'Beine', 'Langhantel', 2.5, true, 6, 8), X('Goblet Squat', 'Beine', 'Kurzhantel', 2, false, 8, 12), X('Beinpresse', 'Beine', 'Maschine', 5, true, 10, 12),
    X('Bulgarian Split Squat', 'Beine', 'Kurzhantel', 1, false, 8, 12), X('Ausfallschritte', 'Beine', 'Kurzhantel', 1, false, 10, 12), X('Beinstrecker', 'Beine', 'Maschine', 2.5, false, 10, 15),
    X('Beinbeuger', 'Beine', 'Maschine', 2.5, false, 10, 15), X('Wadenheben', 'Beine', 'Maschine', 2.5, false, 12, 15),
    X('Hip Thrust', 'Po', 'Langhantel', 5, true, 8, 10), X('Rumänisches Kreuzheben', 'Po', 'Langhantel', 2.5, true, 8, 10), X('Kreuzheben', 'Po', 'Langhantel', 2.5, true, 5, 8),
    X('Glute Bridge einbeinig', 'Po', 'Körpergewicht', 0, false, 10, 15), X('Abduktoren', 'Po', 'Maschine', 2.5, false, 12, 15), X('Kabel-Kickback', 'Po', 'Kabel', 1, false, 10, 15),
    X('Latzug', 'Rücken', 'Kabel', 2.5, true, 8, 12), X('Klimmzug mit Band', 'Rücken', 'Körpergewicht', 0, false, 5, 8), X('Kabelrudern', 'Rücken', 'Kabel', 2.5, false, 10, 12),
    X('Einarmiges Rudern', 'Rücken', 'Kurzhantel', 1, false, 8, 10), X('Langhantelrudern', 'Rücken', 'Langhantel', 2.5, true, 8, 10), X('Face Pulls', 'Rücken', 'Kabel', 1, false, 12, 15),
    X('Bankdrücken', 'Brust', 'Langhantel', 2.5, true, 6, 8), X('Kurzhantel-Bankdrücken', 'Brust', 'Kurzhantel', 1, true, 8, 10), X('Schrägbankdrücken', 'Brust', 'Kurzhantel', 1, false, 8, 12),
    X('Liegestütz', 'Brust', 'Körpergewicht', 0, false, 8, 15), X('Butterfly', 'Brust', 'Maschine', 2.5, false, 10, 15),
    X('Schulterdrücken', 'Schultern', 'Kurzhantel', 1, true, 8, 10), X('Seitheben', 'Schultern', 'Kurzhantel', 0.5, false, 12, 15), X('Reverse Flys', 'Schultern', 'Kurzhantel', 0.5, false, 12, 15),
    X('Bizepscurls', 'Arme', 'Kurzhantel', 1, false, 10, 12), X('Hammercurls', 'Arme', 'Kurzhantel', 1, false, 10, 12), X('Trizepsdrücken am Kabel', 'Arme', 'Kabel', 2.5, false, 10, 12),
    X('French Press', 'Arme', 'Kurzhantel', 1, false, 10, 12),
    X('Plank (Sekunden)', 'Rumpf', 'Körpergewicht', 0, false, 30, 60), X('Dead Bug', 'Rumpf', 'Körpergewicht', 0, false, 8, 12), X('Pallof Press', 'Rumpf', 'Kabel', 1, false, 10, 12),
    X('Knieheben hängend', 'Rumpf', 'Körpergewicht', 0, false, 8, 12),
    X('SkiErg (Meter)', 'Hyrox', 'Hyrox', 0, false, 250, 500), X('Rudern (Meter)', 'Hyrox', 'Hyrox', 0, false, 250, 500), X('Schlitten schieben', 'Hyrox', 'Hyrox', 5, false, 2, 4),
    X('Schlitten ziehen', 'Hyrox', 'Hyrox', 5, false, 2, 4), X('Burpee-Weitsprünge', 'Hyrox', 'Körpergewicht', 0, false, 8, 12), X('Farmer\'s Carry', 'Hyrox', 'Kurzhantel', 2, false, 2, 4),
    X('Sandsack-Ausfallschritte', 'Hyrox', 'Sandsack', 0, false, 10, 20), X('Wall Balls', 'Hyrox', 'Ball', 0, false, 15, 25),
  ];
  const info = (name, s) => (s && s.custom || []).concat(CATALOG).find((x) => x.name === name) || { name, group: 'Eigene', step: 1 };
  /** Harte Sätze pro Muskelgruppe und Woche, wenn jeder Trainingstag so oft dran ist, wie Gym-Einheiten pro Woche geplant sind */
  function weeklySets(s, gymPerWeek) {
    const per = gymPerWeek / Math.max(1, s.gymPlan.length), out = {};
    for (const t of s.gymPlan) for (const e of t.ex) { const g = info(e.name, s).group; out[g] = (out[g] || 0) + e.sets * per; }
    return out;
  }
  /** Krafttest: geschätztes Maximum aus Gewicht, Wiederholungen und Reserve (Epley mit Reserve) */
  const testMax = (kg, reps, rir) => kg * (1 + (reps + rir) / 30);
  /** Startgewicht: das untere Ende des Bereichs mit 2 Wiederholungen Reserve, abgerundet auf den Steigerungsschritt */
  function startFrom(max, e) {
    const kg = max / (1 + (e.lo + 2) / 30), st = e.step || 1;
    return Math.max(0, Math.floor(kg / st) * st);
  }

  // ---------- Lauftempos aus dem 3-km-Test ----------
  /** Aus der 3-km-Zeit die 5-km-Tempo-Schätzung (Riegel) und die drei Tempos */
  function zones(test) {
    const p3 = test.sec / 3;
    const p5 = p3 * Math.pow(5 / 3, 0.06);
    return {
      p5,
      easy: [p5 * 1.22, p5 * 1.30],   // locker: unterhalten möglich, Gefühl 3–4
      B: [p5 * 1.045, p5 * 1.075],    // zügig, „komfortabel hart“, Gefühl 6–7
      C: [p5 * 0.965, p5 * 0.995],    // hart, Gefühl 8
      hyrox: p5 * 1.10,               // grobe Lauf-Zielzeit pro km im Hyrox
    };
  }
  const zoneText = (z, k) => `${pace(z[k][0])}–${pace(z[k][1])} min/km`;

  // ---------- Leitern für Schlüsseleinheiten ----------
  const LADDER = {
    B: [['3 × 1 km', 3, 1], ['4 × 1 km', 4, 1], ['5 × 1 km', 5, 1], ['3 × 1,6 km', 3, 1.6], ['4 × 1,6 km', 4, 1.6], ['3 × 2 km', 3, 2], ['2 × 3 km', 2, 3]],
    C: [['5 × 2 min', 5, 2], ['6 × 2 min', 6, 2], ['5 × 3 min', 5, 3], ['6 × 3 min', 6, 3], ['5 × 4 min', 5, 4]],
    comp: [['4 × (1 km + Station)', 4], ['5 × (1 km + Station)', 5], ['6 × (1 km + Station)', 6], ['8 × (1 km + halbe Station)', 8]],
  };
  const STATIONS = ['SkiErg 250 m', 'Schlitten schieben 2 × 12,5 m', 'Schlitten ziehen 2 × 12,5 m', 'Burpee-Weitsprünge 10', 'Rudern 250 m', 'Farmer\'s Carry 50 m', 'Ausfallschritte mit Sandsack 25 m', 'Wall Balls 25'];

  // ---------- Phasen ----------
  /** Phase an einem Tag: mit Hyrox-Termin vom Termin aus gerechnet, sonst nach Jahreszeit */
  function phaseOf(day, s) {
    if (s.hyrox) {
      const w = days(day, s.hyrox) / 7;
      if (w < 0) return 'nach';
      if (w <= 1.5) return 'taper';
      if (w <= 9) return 'wettkampf';
    }
    if (s.phaseSet && day >= s.phaseSet.from) return s.phaseSet.ph;
    const m = D(day).getMonth();
    return m >= 2 && m <= 9 ? 'aufbau' : 'grundlage';
  }
  const PHASE = {
    grundlage: { name: 'Grundlage', short: 'Ausdauer-Basis neben dem Muskelaufbau', runs: 1 },
    aufbau: { name: 'Aufbau', short: 'Mehr Laufen, Intervalle, Defizit beginnt', runs: 2 },
    wettkampf: { name: 'Wettkampf', short: 'Hyrox-spezifisch: Laufen nach Stationen', runs: 2 },
    taper: { name: 'Tapering', short: 'Weniger Umfang, frisch an den Start', runs: 2 },
    nach: { name: 'Erholung', short: 'Nach dem Wettkampf locker', runs: 1 },
  };

  /** Ist die Woche eine leichtere Woche? Jede 4. Woche seit Phasenbeginn (nicht im Tapering) */
  function isDeload(day, s) {
    const ph = phaseOf(day, s);
    if (ph === 'taper' || ph === 'nach') return false;
    let w = 0, d = monday(day);
    while (w < 30 && phaseOf(add(d, -7), s) === ph && add(d, -7) >= s.start) { d = add(d, -7); w++; }
    return w % RULES.deloadEvery === RULES.deloadEvery - 1;
  }

  // ---------- Wochenplan ----------
  /** Was in eine Woche gehört, nach Wichtigkeit. Insgesamt so viele Einheiten, wie sie Tage frei hat (3–4). */
  function needs(ph) {
    return {
      grundlage: ['gym', 'easy', 'gym', 'gym'],
      aufbau: ['gym', 'key', 'long', 'gym'],
      wettkampf: ['comp', 'key', 'gym', 'long'],
      taper: ['key', 'comp', 'gym', 'easy'],
      nach: ['easy', 'gym', 'gym', 'easy'],
    }[ph];
  }
  const HARD = (k) => k === 'key' || k === 'comp' || k === 'test';

  // ---------- Kalender: Arbeitszeiten und Termine, Lieblingszeit ----------
  const mins = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
  const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  // Lieblingszeit. „arbeit“ = direkt nach Feierabend (Weg einstellbar, 0 wenn sie im Studio bei der Arbeit trainiert)
  const PREF = { arbeit: null, abends: [19 * 60, 21 * 60 + 45], morgens: [6 * 60, 9 * 60 + 30], egal: [7 * 60, 21 * 60 + 45] };
  /** Zeit für ein Training an einem Tag. Reihenfolge: einmal geändert (at) > fester Wochentag (fixed) > Lieblingszeit im freien Kalender */
  function slot(day, s) {
    if (!s.cal) return { start: null };
    const w = wd(day), c = s.cal, gap = c.gap ?? 30;
    if (c.at && c.at[day]) return { start: c.at[day], how: 'geändert' };
    if (c.fixed && c.fixed[w]) return { start: c.fixed[w], how: 'fest' };
    const busy = [];
    const work = workOf(c, day);
    if (work) busy.push([mins(work[0]) - gap, mins(work[1]) + gap]);
    for (const e of c.events.filter((x) => x.day === day)) busy.push([mins(e.from) - 30, mins(e.to) + 30]);
    busy.sort((p, q) => p[0] - q[0]);
    let wins;
    if (c.pref === 'arbeit') wins = work ? [[mins(work[1]) + gap, mins(work[1]) + gap + 120], PREF.abends] : [[9 * 60 + 30, 13 * 60], PREF.abends];
    else if (w >= 5 && c.pref === 'abends') wins = [[9 * 60 + 30, 13 * 60], PREF.abends];
    else wins = [PREF[c.pref] || PREF.egal];
    for (const [a, b] of wins) {
      let t = a;
      for (const [x, y] of busy) if (t < y && t + 75 > x) t = Math.max(t, y);
      t = Math.ceil(t / 15) * 15;
      if (t + 75 <= b) return { start: hhmm(t), how: 'kalender' };
    }
    return null;
  }
  /** Vorschläge zum Umstellen: nach Feierabend, 18, 19, 20 Uhr – nur was nicht mit Arbeit oder Terminen kollidiert */
  function slotOptions(day, s) {
    const c = s.cal, w = wd(day), work = workOf(c, day), gap = c.gap ?? 30;
    const busy = (work ? [[mins(work[0]), mins(work[1])]] : []).concat(c.events.filter((x) => x.day === day).map((e) => [mins(e.from), mins(e.to)]));
    const cand = [];
    if (work) cand.push(mins(work[1]) + gap); else cand.push(10 * 60);
    for (const h of [17, 18, 19, 20]) cand.push(h * 60);
    return [...new Set(cand)].sort((a, b) => a - b).filter((t) => !busy.some(([x, y]) => t < y && t + 60 > x)).map(hhmm);
  }
  /** Trainingstage der Woche aus dem Kalender: so viele wie gewünscht, möglichst gleichmäßig verteilt */
  function pickDays(mon, s) {
    if (!s.cal) return s.free;
    const cands = [0, 1, 2, 3, 4, 5, 6].filter((d) => slot(add(mon, d), s) && !(s.cal.off || []).includes(d));
    const n = Math.min(s.cal.perWeek, cands.length);
    let best = cands.slice(0, n), bestScore = -1;
    const comb = (start, pick) => {
      if (pick.length === n) {
        const g = pick.map((d, i) => (i ? d - pick[i - 1] : d + 7 - pick[pick.length - 1]));
        const score = Math.min(...g) * 10 - pick.filter((d) => d >= 5).length * 0 + (pick.includes(5) || pick.includes(6) ? 1 : 0);
        if (score > bestScore) { bestScore = score; best = pick.slice(); }
        return;
      }
      for (let i = start; i < cands.length; i++) comb(i + 1, [...pick, cands[i]]);
    };
    comb(0, []);
    return best;
  }

  /** Plan einer Woche: Tag → Baustein. Harte Läufe nie am Tag vor dem Beintag, nie zwei harte Tage hintereinander. */
  function weekPlan(mon, s) {
    const ph = phaseOf(mon, s);
    const free = [...pickDays(mon, s)].sort((a, b) => a - b);
    const want = needs(ph).slice(0, free.length);
    const slots = new Array(7).fill(null);
    // Reihenfolge der Tage: harte Sachen möglichst früh in der Woche, lang am Wochenende
    const order = [...free];
    const put = (k, prefer) => {
      const cands = order.filter((d) => !slots[d]);
      const ok = (d) => {
        if (!HARD(k)) return true;
        const next = slots[d + 1], prev = slots[d - 1];
        if (next === 'gymLeg' || (next && HARD(next)) || (prev && HARD(prev))) return false;
        return true;
      };
      const pick = (prefer === 'late' ? cands.slice().reverse() : cands).find(ok) || cands[0];
      if (pick !== undefined) slots[pick] = k;
    };
    // Gym zuerst verteilen (feste Rotation aus ihrem Plan), dann Läufe drum herum
    const gyms = want.filter((k) => k === 'gym').length;
    const runs = want.filter((k) => k !== 'gym');
    // Gym-Tage: gleichmäßig über die freien Tage
    const gymDays = [];
    if (gyms) {
      // Gym-Tage so weit wie möglich auseinander (Erholung der Muskeln, ca. 48 h)
      let best = null, bs = -1;
      const rec = (i, pick) => {
        if (pick.length === gyms) { const g = pick.map((d, j) => (j ? d - pick[j - 1] : d + 7 - pick[pick.length - 1])); const sc = Math.min(...g) * 10 + (gyms === 1 ? 0 : 0); if (sc > bs) { bs = sc; best = pick.slice(); } return; }
        for (let k = i; k < free.length; k++) rec(k + 1, [...pick, free[k]]);
      };
      rec(0, []);
      gymDays.push(...best);
    }
    let rot = s.gymNext;
    for (const d of gymDays) { if (!slots[d]) { const t = s.gymPlan[rot % s.gymPlan.length]; slots[d] = t.legs ? 'gymLeg' : 'gym'; rot++; } }
    for (const k of runs) put(k, k === 'long' ? 'late' : 'early');
    // Ergebnis mit Inhalt
    const out = [];
    let r2 = s.gymNext;
    for (let d = 0; d < 7; d++) {
      const k = slots[d];
      if (!k) continue;
      const sl = slot(add(mon, d), s);
      const time = sl && sl.start;
      if (k === 'gym' || k === 'gymLeg') { out.push({ day: add(mon, d), kind: 'gym', tpl: r2 % s.gymPlan.length, time }); r2++; }
      else out.push({ day: add(mon, d), kind: 'run', run: k, time });
    }
    return { ph, deload: isDeload(mon, s), items: out };
  }

  // ---------- Ernährung: Ziele aus Phase, Gewicht und Trainingsplan ----------
  /** Erhaltungsbedarf aus dem, was sie isst, und wie sich das Gewicht ändert (7700 kcal ≈ 1 kg) */
  function maintenance(st, day) {
    const f = (st.food || []).filter((x) => x.day > add(day, -28) && x.day <= day);
    const b = (st.body || []).filter((x) => x.day > add(day, -35) && x.day <= day);
    if (f.length < 10 || b.length < 3) return null;
    const perDay = (b[b.length - 1].kg - b[0].kg) / Math.max(1, days(b[0].day, b[b.length - 1].day));
    return Math.round((avg(f.map((x) => x.kcal)) - perDay * 7700) / 10) * 10;
  }
  const FOODMODE = { auf: ['Leichter Überschuss', 'für Muskelaufbau'], ab: ['Leichtes Defizit', 'langsam abnehmen, Kraft halten'], halten: ['Halten', 'vor dem Rennen voll auftanken'] };
  function foodTargets(st, day) {
    const ph = phaseOf(day, st);
    const b = (st.body || []).filter((x) => x.day <= day);
    const kg = b.length ? b[b.length - 1].kg : 62;
    const est = maintenance(st, day);
    const m = est || Math.round((kg * 33) / 10) * 10;
    const mode = ph === 'grundlage' ? 'auf' : ph === 'taper' ? 'halten' : 'ab';
    const kcal = mode === 'auf' ? m + 150 : mode === 'ab' ? m - Math.round((kg * 0.005 * 7700) / 7 / 10) * 10 : m;
    const it = weekPlan(monday(day), st).items.find((x) => x.day === day);
    const hard = it && it.kind === 'run' && ['key', 'long', 'comp', 'test'].includes(it.run);
    const gym = it && it.kind === 'gym';
    // Wochenschnitt bleibt gleich: an harten Tagen etwas mehr, an Ruhetagen etwas weniger, der Unterschied steckt in den Kohlenhydraten
    const kd = kcal + (hard ? 200 : it ? 0 : -150);
    const protein = Math.round(kg * (mode === 'ab' ? 1.8 : 1.6)), fat = Math.max(Math.round(kg * 0.8), Math.round((kd * 0.25) / 9));
    return {
      mode, kcal: kd, kcalAvg: kcal, maint: m, est: !!est, kg, item: it,
      protein, proteinHi: Math.round(kg * 2.2), fat, carbs: Math.max(0, Math.round((kd - protein * 4 - fat * 9) / 4)),
      dayType: hard ? (it.run === 'long' ? 'Langer Lauf' : it.run === 'test' ? 'Testtag' : 'Intervalltag') : gym ? 'Gym-Tag' : it ? 'Lockerer Lauf' : 'Ruhetag',
      carbWhy: hard ? 'Harter Tag: 200 kcal mehr, vor allem Kohlenhydrate' : it ? 'Normaler Trainingstag' : 'Kein Training: 150 kcal weniger',
    };
  }
  /** Rückblick auf 7 Tage: wie oft Eiweiß gereicht hat, Kalorien im Schnitt, Gewichtstempo */
  function foodReport(st, log, day) {
    const t = foodTargets(st, day);
    const end = (st.food || []).some((x) => x.day === day) ? day : add(day, -1); // heute zählt erst, wenn Werte da sind
    const f = (st.food || []).filter((x) => x.day > add(end, -7) && x.day <= end);
    const out = { t, n: f.length, hits: f.filter((x) => x.p >= t.protein).length, kcal: f.length ? Math.round(avg(f.map((x) => x.kcal))) : null, tips: [] };
    const b = (st.body || []).filter((x) => x.day <= day);
    const rate = b.length >= 3 ? ((b[b.length - 1].kg - b[b.length - 3].kg) / b[b.length - 3].kg) * 100 / Math.max(1, days(b[b.length - 3].day, b[b.length - 1].day) / 7) : null;
    if (f.length && out.hits < Math.ceil(f.length * 0.6)) out.tips.push({ kind: 'warn', title: 'Eiweiß reicht oft nicht', text: `Nur an ${out.hits} von ${f.length} Tagen ${t.protein} g geschafft. Eine Portion Skyr, Hüttenkäse, Eier oder Linsen pro Tag dazu hilft am meisten.`, src: t.mode === 'ab' ? 'cut' : 'protein' });
    else if (f.length) out.tips.push({ kind: 'good', title: 'Eiweiß passt', text: `An ${out.hits} von ${f.length} Tagen mindestens ${t.protein} g. Mehr als ${t.proteinHi} g braucht es nicht.`, src: 'protein' });
    if (rate !== null && t.mode === 'ab' && rate < -1) out.tips.push({ kind: 'warn', title: 'Gewicht fällt zu schnell', text: `Etwa ${n1(Math.abs(rate))} % pro Woche. Mehr als 1 % kostet Kraft. Etwas mehr essen, vor allem an Trainingstagen.`, src: 'cut' });
    if (rate !== null && t.mode === 'auf' && rate > 0.5) out.tips.push({ kind: 'info', title: 'Gewicht steigt recht schnell', text: `Etwa ${n1(rate)} % pro Woche. Für Muskelaufbau reichen 0,25–0,5 %. Etwas weniger essen.`, src: 'protein' });
    const tm = foodTargets(st, add(day, 1));
    if (tm.item && /Intervall|Lang|Test/.test(tm.dayType)) out.tips.push({ kind: 'info', title: `Morgen: ${tm.dayType}`, text: 'Heute Abend ruhig eine gute Portion Nudeln, Reis oder Kartoffeln. Dann ist der Speicher voll.', src: 'carbs' });
    return out;
  }

  // ---------- Belastung, Fitness, Form (Session-RPE) ----------
  const load = (x) => (x.min * x.rpe) / 6; // 60 min bei Gefühl 6 = 60 Punkte
  function pmc(log, from, to) {
    const by = {};
    for (const x of log) by[x.day] = (by[x.day] || 0) + load(x);
    const out = [];
    let ctl = 22, atl = 22;
    for (let d = from; d <= to; d = add(d, 1)) {
      const l = by[d] || 0;
      ctl += (l - ctl) / 42; atl += (l - atl) / 7;
      out.push({ day: d, load: l, ctl, atl, tsb: ctl - atl });
    }
    return out;
  }
  function formWord(tsb) {
    if (tsb < -25) return ['Sehr müde', 'bad'];
    if (tsb < -8) return ['Produktiv', 'good'];
    if (tsb <= 5) return ['Ausgeglichen', 'neutral'];
    if (tsb <= 18) return ['Frisch', 'good'];
    return ['Lange Pause', 'warn'];
  }
  const FORM_BANDS = [
    { from: -45, to: -25, label: 'Zu viel', cls: 'bad' },
    { from: -25, to: -8, label: 'Produktiv', cls: 'good' },
    { from: -8, to: 5, label: 'Ausgeglichen', cls: 'neutral' },
    { from: 5, to: 18, label: 'Frisch', cls: 'fresh' },
    { from: 18, to: 30, label: 'Lange Pause', cls: 'warn' },
  ];

  // ---------- Gym: Steigern nach „doppelter Progression“ ----------
  function lastSets(log, ex) {
    for (let i = log.length - 1; i >= 0; i--) { const x = log[i]; if (x.sets) { const s = x.sets.filter((y) => y.ex === ex); if (s.length) return { day: x.day, sets: s }; } }
    return null;
  }
  /** Vorschlag für die nächste Einheit: alle Sätze am oberen Ende → Gewicht hoch, sonst eine Wiederholung mehr */
  function suggest(log, e, s) {
    const l = lastSets(log, e.name);
    if (!l) {
      const m = s && s.strength && s.strength[e.name];
      if (m) return { kg: startFrom(m.max, e), reps: e.lo, why: 'Aus deinem Krafttest' };
      return { kg: e.startKg || 0, reps: e.lo, why: 'Startgewicht: lieber leicht anfangen' };
    }
    const kg = Math.max(...l.sets.map((x) => x.kg));
    const top = l.sets.length >= Math.min(2, e.sets) && l.sets.every((x) => x.reps >= e.hi);
    const rir = l.sets.find((x) => x.rir != null);
    if (top && !e.step) return { kg, reps: e.hi, why: `Alle Sätze mit ${e.hi} geschafft. Nimm eine schwerere Variante oder mehr Zeit/Strecke` };
    if (top && rir && rir.rir >= 3) return { kg: +(kg + 2 * e.step).toFixed(2), reps: e.lo, why: `Alle Sätze mit ${e.hi} und noch ${rir.rir} in Reserve, jetzt ${n1(2 * e.step)} kg mehr` };
    if (top) return { kg: +(kg + e.step).toFixed(2), reps: e.lo, why: `Letztes Mal alle Sätze mit ${e.hi} geschafft, jetzt ${n1(e.step)} kg mehr` };
    const minR = Math.min(...l.sets.map((x) => x.reps));
    return { kg, reps: Math.min(e.hi, minR + 1), why: `Gleiches Gewicht, Ziel ${Math.min(e.hi, minR + 1)} Wiederholungen` };
  }
  /** Geschätztes Maximum (Epley), um Kraft über Wiederholungsbereiche vergleichbar zu machen */
  const e1rm = (kg, reps, rir = 1) => kg * (1 + (reps + (rir ?? 1)) / 30); // Epley mit Reserve (Standard: 1 in Reserve)
  function strengthSeries(log, ex) {
    return log.filter((x) => x.sets && x.sets.some((y) => y.ex === ex)).map((x) => ({ day: x.day, v: Math.max(...x.sets.filter((y) => y.ex === ex).map((y) => e1rm(y.kg, y.reps, y.rir))) }));
  }
  function stalled(log, ex) {
    if (!lastSets(log, ex) || lastSets(log, ex).sets.every((x) => !x.kg)) return false;
    const s = strengthSeries(log, ex).slice(-4);
    if (s.length < 4) return false;
    return s.slice(1).every((x) => x.v <= s[0].v * 1.005);
  }

  // ---------- Laufen ----------
  const runs = (log) => log.filter((x) => x.kind === 'run');
  function longest30(log, day) {
    const r = runs(log).filter((x) => x.day < day && x.day >= add(day, -30));
    return r.length ? Math.max(...r.map((x) => x.km || 0)) : 0;
  }
  /** Lockeres Tempo über die Zeit (nur lockere Läufe mit Gefühl ≤ 4, 3er-Schnitt) */
  function easyPaceSeries(log) {
    const r = runs(log).filter((x) => (x.run === 'easy' || x.run === 'long') && x.rpe <= 4 && x.km);
    return r.map((x, i) => ({ day: x.day, v: avg(r.slice(Math.max(0, i - 2), i + 1).map((y) => (y.min * 60) / y.km)) }));
  }
  function easyShare(log, day, n = 14) {
    const r = runs(log).filter((x) => x.day > add(day, -n) && x.day <= day && x.run !== 'test');
    const tot = sum(r, (x) => x.min);
    if (!tot) return null;
    // lockere Läufe zählen ganz, Intervall-Läufe zur Hälfte (Ein- und Auslaufen ist locker)
    const easy = sum(r, (x) => (x.run === 'easy' || x.run === 'long' ? x.min : x.min * 0.45));
    return easy / tot;
  }

  // ---------- Heute: der Vorschlag, angepasst an Form und Befinden ----------
  /** Inhalt einer geplanten Einheit */
  function content(item, s, log, opts = {}) {
    const z = zones(s.test);
    const deload = opts.deload;
    if (item.kind === 'gym') {
      const t = s.gymPlan[item.tpl];
      return {
        title: `Gym: ${t.name}`, kind: 'gym', tpl: item.tpl, hard: false,
        lines: t.ex.map((e) => { const g = suggest(log, e, s); return { ex: e.name, sets: deload ? Math.max(2, e.sets - 1) : e.sets, kg: g.kg, reps: g.reps, why: g.why, range: `${e.lo}–${e.hi}` }; }),
        note: deload ? 'Leichtere Woche: je Übung einen Satz weniger, Gewichte bleiben.'
          : opts.day && s.stationsFrom && opts.day >= s.stationsFrom && phaseOf(opts.day, s) === 'aufbau' ? 'Dein Plan. Danach 10 min Hyrox-Stationen üben: 2 Runden Wall Balls 15 und Schlitten schieben 2 × 12,5 m.'
            : 'Dein eigener Plan. Die Gewichte sind Vorschläge aus dem letzten Mal. Jeder Satz endet mit 1–2 Wiederholungen in Reserve.',
        min: 60,
      };
    }
    const r = item.run;
    if (r === 'easy' || r === 'long') {
      const base = r === 'long' ? s.longMin : s.easyMin;
      let min = deload ? Math.round(base * 0.7 / 5) * 5 : base;
      const cap = longest30(log, opts.day || '9999') * (1 + RULES.spike);
      const kmEst = (min * 60) / z.easy[0];
      let capped = false;
      if (cap && kmEst > cap) { min = Math.max(20, Math.floor((cap * z.easy[0]) / 60 / 5) * 5); capped = true; }
      return {
        title: r === 'long' ? `Langer lockerer Lauf, ${min} min` : `Lockerer Lauf, ${min} min`, kind: 'run', run: r, hard: false, min,
        steps: [[`${min} min locker`, zoneText(z, 'easy'), 'Du kannst dich dabei unterhalten. Gefühl 3–4.'], r === 'easy' && !deload ? ['Danach 4 × 20 s Steigerung', 'zügig, nicht maximal', 'Je 1 min gehen dazwischen. Hält die Beine schnell.'] : null].filter(Boolean),
        note: capped ? `Gekürzt: Dein längster Lauf der letzten 30 Tage war ${n1(longest30(log, opts.day))} km. Mehr als 10 % darüber erhöht das Verletzungsrisiko.` : deload ? 'Leichtere Woche: 30 % kürzer.' : r === 'long' ? 'Der lange Lauf baut die Ausdauer, die im Hyrox am meisten zählt.' : 'Locker ist der wichtigste Teil des Lauftrainings.',
      };
    }
    if (r === 'key') {
      const type = s.keyNext;
      const lv = Math.max(0, Math.min(LADDER[type].length - 1, s.level[type] - (deload ? 1 : 0) - (opts.lighter ? 1 : 0)));
      const [label, reps, len] = LADDER[type][lv];
      const main = type === 'B'
        ? [`${label} zügig`, zoneText(z, 'B'), `Gefühl 6–7, die Wiederholungen gleich schnell. 2 min traben dazwischen.`]
        : [`${label} hart`, zoneText(z, 'C'), `Gefühl 8. Gleich lange Trabpause dazwischen.`];
      const min = Math.round(20 + (type === 'B' ? reps * len * (z.B[0] / 60) + reps * 2 : reps * len * 2));
      return {
        title: `Intervalle: ${label}`, kind: 'run', run: 'key', type, level: lv, hard: true, min,
        steps: [['10 min einlaufen', zoneText(z, 'easy'), 'Mit 3 kurzen Steigerungen am Ende.'], main, ['10 min auslaufen', zoneText(z, 'easy'), '']],
        note: type === 'B' ? 'Zügige Intervalle heben das Tempo, das du im Hyrox lange halten musst.' : 'Harte Intervalle heben die maximale Ausdauer (VO2max), den stärksten Faktor für die Hyrox-Zeit.',
      };
    }
    if (r === 'comp') {
      const lv = Math.max(0, s.level.comp - (deload ? 1 : 0) - (opts.lighter ? 1 : 0));
      const [label, reps] = LADDER.comp[Math.min(lv, LADDER.comp.length - 1)];
      return {
        title: `Hyrox-Kombi: ${label}`, kind: 'run', run: 'comp', level: lv, hard: true, min: 25 + reps * 8,
        steps: [['10 min einlaufen', zoneText(z, 'easy'), ''], [`${label}`, `Lauf in ${pace(z.hyrox)} min/km`, `Stationen der Reihe nach: ${STATIONS.slice(0, reps).join(', ')}. Ihr seid zu zweit: Stationen teilt ihr euch, die Läufe lauft ihr beide ganz.`], ['5 min auslaufen', '', '']],
        note: 'Laufen mit müden Beinen nach einer Station ist das, was den Hyrox ausmacht.',
      };
    }
    if (r === 'test') {
      return {
        title: '3-km-Test', kind: 'run', run: 'test', hard: true, min: 40,
        steps: [['15 min einlaufen', zoneText(z, 'easy'), 'Mit 4 Steigerungen.'], ['3 km so schnell wie gleichmäßig möglich', `letztes Mal ${pace(s.test.sec / 3)} min/km`, 'Nicht zu schnell starten. Zeit stoppen.'], ['10 min auslaufen', '', '']],
        note: 'Aus der Zeit rechnet die App deine Tempos neu aus.',
      };
    }
    return { title: 'Ruhetag', kind: 'rest', hard: false, steps: [], min: 0 };
  }

  /** Bereitschaft aus dem kurzen Check-in (je 1–5) */
  function readiness(ci) {
    if (!ci) return null;
    const v = avg([ci.sleep, ci.legs, ci.energy]);
    return { v, low: v <= 2 || ci.legs === 1, mid: v < 3 };
  }

  /** Der Vorschlag für heute mit Begründung */
  function today(st, log) {
    const day = st.today;
    const plan = weekPlan(monday(day), st);
    const done = log.filter((x) => x.day === day);
    let item = plan.items.find((x) => x.day === day);
    const series = pmc(log, st.start, day);
    const f = series[series.length - 1];
    const [fw] = formWord(f.tsb);
    const r = readiness(st.checkin);
    const why = [];
    let changed = null;
    // Test fällig? Ersetzt die nächste Intervall-Einheit, wenn die Form passt.
    const testDue = days(st.test.day, day) >= RULES.retestWeeks * 7;
    const canTest = item && item.kind === 'run' && (item.run === 'key' || (item.run === 'easy' && plan.ph === 'grundlage'));
    if (canTest && testDue && !(r && r.mid) && f.tsb > -20) { const was = item.run; item = { ...item, run: 'test' }; why.push(`Dein letzter Lauftest ist ${Math.floor(days(st.test.day, day) / 7)} Wochen her. Statt ${was === 'key' ? 'der Intervalle' : 'des lockeren Laufs'} heute der Test, damit deine Tempos stimmen.`); }
    if (done.length) return { day, plan, done, form: f, formWord: fw, card: null, why, testDue };
    if (!item) {
      const nx = plan.items.find((x) => x.day > day);
      return { day, plan, done, form: f, formWord: fw, rest: true, next: nx, card: content({ kind: 'rest' }, st, log), why: [f.tsb < -20 ? 'Ruhetag. Gut so, du bist gerade müde.' : 'Ruhetag. Erholung ist Teil des Trainings.'], testDue };
    }
    let opts = { day, deload: plan.deload };
    let c = content(item, st, log, opts);
    // ---- Anpassen an Befinden und Form ----
    if (c.hard) {
      if ((r && r.low) || f.tsb < -30) {
        const easy = content({ kind: 'run', run: 'easy' }, st, log, { day });
        changed = 'swap';
        why.push(r && r.low ? 'Du hast heute wenig Energie oder schwere Beine.' : `Deine Form ist ${f.tsb.toFixed(0)}, also sehr müde.`);
        why.push('Harte Einheiten bringen nur etwas, wenn du sie gut machen kannst. Heute deshalb locker. Die Intervalle holst du nicht nach, nächste Woche geht es normal weiter.');
        c = { ...easy, title: `Lockerer Lauf, ${Math.min(30, easy.min)} min`, min: Math.min(30, easy.min), steps: [[`${Math.min(30, easy.min)} min locker`, easy.steps[0][1], 'Gefühl 3. Ohne Steigerungen.']] };
      } else if ((r && r.mid) || f.tsb < -20) {
        changed = 'lighter';
        c = content(item, st, log, { ...opts, lighter: true });
        why.push(r && r.mid ? 'Du bist heute nicht ganz frisch.' : 'Du bist gerade recht müde.');
        why.push('Darum eine Stufe leichter als geplant. Lieber gut gemacht als halb geschafft.');
      } else {
        why.push(r ? 'Du fühlst dich gut und die Form passt. Heute darf es hart werden.' : `Form ${fw.toLowerCase()}. ${st.checkin ? '' : 'Sag kurz, wie es dir geht, dann passe ich den Vorschlag an.'}`.trim());
      }
    } else if (c.kind === 'gym') {
      const t = st.gymPlan[c.tpl];
      if (r && t.legs && st.checkin.legs <= 2) {
        const alt = st.gymPlan.findIndex((x) => !x.legs);
        if (alt >= 0) { changed = 'swapGym'; c = content({ kind: 'gym', tpl: alt }, st, log, opts); why.push('Deine Beine sind noch schwer. Heute deshalb Oberkörper, der Beintag kommt beim nächsten Mal.'); }
      } else if (r && r.low) {
        changed = 'lighter'; c.note = 'Wenig Energie: gleiche Übungen, aber nur 2 Sätze und kein Satz bis zum Versagen.'; why.push('Du bist heute nicht fit. Kurz und sauber trainieren hält den Fortschritt, ohne dich weiter zu ermüden.');
      } else why.push(plan.deload ? 'Leichtere Woche: Der Körper passt sich in der Pause an.' : 'Dein Gym-Plan, Gewichte aus dem letzten Mal.');
    } else {
      if (r && r.low) { changed = 'short'; c = { ...c, title: 'Spaziergang oder 20 min ganz locker', min: 20, steps: [['20 min ganz locker oder spazieren', '', 'Oder ganz frei. Morgen ist auch ein Tag.']] }; why.push('Du bist heute ziemlich platt. Bewegung ja, Training nein.'); }
      else why.push(plan.deload ? 'Leichtere Woche: kürzer als sonst.' : 'Locker heißt wirklich locker. Das baut die Ausdauer, ohne dich müde zu machen.');
    }
    // Ausgefallene harte Einheit diese Woche? Nicht nachholen, nur erwähnen.
    const missed = plan.items.filter((x) => x.day < day && x.kind === 'run' && (x.run === 'key' || x.run === 'comp') && !log.some((y) => y.day === x.day && y.kind === 'run'));
    if (missed.length) why.push(`Die harte Einheit am ${WDL[wd(missed[0].day)]} ist ausgefallen. Nicht nachholen, sonst wird die Woche zu dicht.`);
    return { day, plan, done, form: f, formWord: fw, card: c, item, changed, why, testDue };
  }

  // ---------- Nach dem Training: Rückmeldung und nächste Stufe ----------
  function afterRun(st, entry) {
    const msg = [];
    if (entry.run === 'key') {
      const t = entry.type;
      if (entry.hit && entry.rpe <= (t === 'B' ? 7 : 8)) { st.level[t] = Math.min(LADDER[t].length - 1, st.level[t] + 1); st.fails[t] = 0; msg.push(`Stark. Tempo geschafft mit Gefühl ${entry.rpe}. Nächstes Mal: ${LADDER[t][st.level[t]][0]}.`); }
      else if (!entry.hit || entry.rpe >= 9) { st.fails[t] = (st.fails[t] || 0) + 1; if (st.fails[t] >= 2) { st.level[t] = Math.max(0, st.level[t] - 1); st.fails[t] = 0; msg.push(`Zweimal sehr schwer. Eine Stufe zurück: ${LADDER[t][st.level[t]][0]}.`); } else msg.push('Sehr schwer heute. Nächstes Mal dieselbe Stufe noch einmal.'); }
      else msg.push('Gut gemacht. Nächstes Mal dieselbe Stufe, bis sie sich leichter anfühlt.');
      st.keyNext = t === 'B' ? 'C' : 'B';
    } else if (entry.run === 'comp') {
      if (entry.rpe <= 8) { st.level.comp = Math.min(LADDER.comp.length - 1, st.level.comp + 1); msg.push(`Nächstes Mal ${LADDER.comp[st.level.comp][0]}.`); } else msg.push('Hart. Nächstes Mal dieselbe Stufe.');
    } else if (entry.run === 'test') {
      const old = zones(st.test);
      st.test = { day: entry.day, sec: entry.min * 60 };
      const nz = zones(st.test);
      msg.push(`Neue Tempos: locker ${zoneText(nz, 'easy')}, zügig ${zoneText(nz, 'B')}. ${nz.p5 < old.p5 ? `Das sind ${Math.round(old.p5 - nz.p5)} s pro km schneller als beim letzten Test.` : 'Gleich wie beim letzten Test, das ist im Aufbau normal.'}`);
    } else {
      if (entry.km && entry.rpe >= 5) msg.push('Gefühl 5 oder mehr bei einem lockeren Lauf: Nächstes Mal etwas langsamer. Locker soll sich locker anfühlen.');
      else msg.push('Sauber locker gelaufen. Genau so wächst die Ausdauer.');
      if (entry.run === 'long') st.longMin = Math.min(90, st.longMin + 5);
      if (entry.run === 'easy') st.easyMin = Math.min(50, st.easyMin + (entry.rpe <= 4 ? 5 : 0));
    }
    return msg;
  }
  function afterGym(st, entry) {
    const t = st.gymPlan[entry.tpl];
    st.gymNext = (entry.tpl + 1) % st.gymPlan.length;
    const msg = [];
    for (const e of t.ex) {
      const sets = entry.sets.filter((x) => x.ex === e.name);
      if (sets.length >= Math.min(2, e.sets) && sets.every((x) => x.reps >= e.hi)) {
        const r = sets.find((x) => x.rir != null), jump = r && r.rir >= 3 ? 2 : 1;
        msg.push(!e.step ? `${e.name}: alle Sätze geschafft. Nächstes Mal eine schwerere Variante.` : `${e.name}: alle Sätze mit ${e.hi} geschafft${jump > 1 ? ' und noch viel Reserve' : ''}. Nächstes Mal ${n1(Math.max(...sets.map((x) => x.kg)) + jump * e.step)} kg.`);
      } else if (sets.some((x) => x.rir === 0) && sets.some((x) => x.reps < e.lo)) msg.push(`${e.name}: unter ${e.lo} Wiederholungen ohne Reserve. Nächstes Mal etwas leichter, damit du im Bereich bleibst.`);
    }
    if (!msg.length) msg.push('Gespeichert. Nächstes Mal versuchst du je Übung eine Wiederholung mehr.');
    return msg;
  }

  // ---------- Hinweise (alle Regeln auf einmal ausgewertet) ----------
  function hints(st, log) {
    const day = st.today, out = [];
    const series = pmc(log, st.start, day);
    const f = series[series.length - 1];
    const share = easyShare(log, day);
    if (share !== null && share < 0.7) out.push({ kind: 'warn', title: 'Mehr locker laufen', text: `In 2 Wochen waren nur ${Math.round(share * 100)} % deiner Laufzeit locker. Gut sind etwa ${Math.round(RULES.easyShare * 100)} %.`, src: 'tid' });
    const a7 = sum(series.slice(-7), (x) => x.load), a28 = sum(series.slice(-28), (x) => x.load) / 4;
    if (a28 > 0 && a7 / a28 > RULES.acwrHi) out.push({ kind: 'warn', title: 'Belastungssprung', text: `Die letzten 7 Tage waren ${Math.round((a7 / a28 - 1) * 100)} % mehr als dein Schnitt. Nächste Woche ruhiger.`, src: 'srpe' });
    const gpw = needs(phaseOf(day, st)).filter((k) => k === 'gym').length;
    const ws = weeklySets(st, gpw), low = phaseOf(day, st) !== 'grundlage' ? [] : ['Beine', 'Po', 'Rücken', 'Brust', 'Schultern'].filter((g) => (ws[g] || 0) < 6);
    if (low.length) out.push({ kind: 'info', title: `Wenig Sätze: ${low.join(', ')}`, text: `Mit ${gpw} Gym-Einheiten pro Woche kommen ${low.map((g) => `${g} ${Math.round(ws[g] || 0)}`).join(', ')} Sätze pro Woche zusammen. Für Muskelaufbau sind etwa 10 pro Muskelgruppe gut. Im Plan eine Übung oder einen Satz ergänzen.`, src: 'volume' });
    const last = runs(log).slice(-1)[0];
    if (last && last.km) { const l30 = longest30(log, last.day); if (l30 && last.km > l30 * (1 + RULES.spike)) out.push({ kind: 'warn', title: 'Langer Lauf zu weit gesteigert', text: `${n1(last.km)} km, dein längster der 30 Tage davor war ${n1(l30)} km. Mehr als 10 % darüber erhöht das Verletzungsrisiko.`, src: 'spike' }); }
    const wk = Math.floor(days(st.test.day, day) / 7);
    if (wk >= RULES.retestWeeks - 1) out.push({ kind: 'info', title: wk >= RULES.retestWeeks ? 'Lauftest fällig' : 'Lauftest bald', text: `Letzter 3-km-Test vor ${wk} Wochen. Der Test ersetzt die nächsten Intervalle, wenn du frisch bist.`, src: null });
    if (isDeload(add(monday(day), 7), st)) out.push({ kind: 'info', title: 'Nächste Woche ist leichter', text: 'Nach 3 Wochen Steigerung kommt eine Woche mit weniger Umfang. In der Pause passt sich der Körper an.', src: null });
    const ep = easyPaceSeries(log);
    if (ep.length >= 6) { const now = ep[ep.length - 1], then = ep.find((x) => x.day >= add(day, -42)) || ep[0]; const d = then.v - now.v; if (d > 4) out.push({ kind: 'good', title: 'Lockeres Tempo wird schneller', text: `Bei gleichem Gefühl ${Math.round(d)} s pro km schneller als vor 6 Wochen (${pace(then.v)} → ${pace(now.v)}). Deine Ausdauer wächst.`, src: null }); }
    const up = [];
    for (const t of st.gymPlan) for (const e of t.ex) {
      const g = suggest(log, e, st);
      if (/mehr$/.test(g.why)) up.push(`${e.name} ${n1(g.kg)} kg`);
      else if (stalled(log, e.name)) out.push({ kind: 'warn', title: `${e.name} steht`, text: '4 Einheiten ohne Fortschritt. Ein Mal 10 % leichter wieder aufbauen oder die Übung in deinem Plan tauschen.', src: null });
    }
    if (up.length) out.push({ kind: 'good', title: up.length === 1 ? 'Eine Übung bereit zum Steigern' : `${up.length} Übungen bereit zum Steigern`, text: `Alle Sätze am oberen Ende geschafft. Nächstes Mal: ${up.join(', ')}.`, src: null });
    const body = st.body.filter((x) => x.day <= day);
    if (body.length >= 4) {
      const w = body.slice(-1)[0].kg, w4 = (body.find((x) => x.day >= add(day, -28)) || body[0]).kg;
      const ph = phaseOf(day, st);
      const perWeek = ((w - w4) / w4) * 100 / 4;
      if (ph === 'grundlage') {
        const perMonth = perWeek * 4.33;
        if (perMonth > RULES.gainPerMonth[1] * 1.6) out.push({ kind: 'warn', title: 'Gewicht steigt schnell', text: `${n1(perMonth)} % im Monat. Für Muskelaufbau reichen ${RULES.gainPerMonth[0]}–${RULES.gainPerMonth[1]} %. Etwas weniger Überschuss genügt.`, src: null });
        else if (perMonth < 0) out.push({ kind: 'info', title: 'Gewicht sinkt im Aufbau', text: 'Für Muskelaufbau eher etwas mehr essen, sonst fehlt das Baumaterial.', src: null });
      } else if (ph !== 'nach') {
        if (-perWeek > RULES.lossPerWeek[1]) out.push({ kind: 'warn', title: 'Zu schnell abgenommen', text: `${n1(-perWeek)} % pro Woche. Mehr als ${RULES.lossPerWeek[1]} % kostet Muskeln und Leistung. Etwas mehr essen.`, src: null });
        else if (-perWeek >= RULES.lossPerWeek[0]) out.push({ kind: 'good', title: 'Abnehmtempo passt', text: `${n1(-perWeek)} % pro Woche, im guten Bereich von ${RULES.lossPerWeek[0]}–${RULES.lossPerWeek[1]} %.`, src: null });
      }
      const pr = body.slice(-1)[0].protein;
      if (pr) { const g = pr / w; if (g < RULES.protein[0]) out.push({ kind: 'info', title: 'Etwas mehr Eiweiß', text: `${n1(g)} g pro kg. Gut sind ${RULES.protein[0]}–${RULES.protein[1]} g, im Defizit eher das obere Ende.`, src: null }); }
    }
    if (f.tsb < -25) out.unshift({ kind: 'bad', title: 'Sehr müde', text: `Form ${Math.round(f.tsb)}. Ein, zwei lockere Tage einbauen, bevor es wieder hart wird.`, src: 'srpe' });
    return out;
  }

  // ---------- Wochenbericht in 2–3 Sätzen ----------
  function report(st, log) {
    const day = st.today, from = add(day, -6);
    const wk = log.filter((x) => x.day >= from && x.day <= day);
    const r = wk.filter((x) => x.kind === 'run');
    const km = sum(r, (x) => x.km || 0);
    const share = easyShare(log, day, 7);
    const series = pmc(log, st.start, day);
    const f = series[series.length - 1], f6 = series[Math.max(0, series.length - 43)];
    const [fw] = formWord(f.tsb);
    const ep = easyPaceSeries(log);
    const parts = [];
    parts.push(`${wk.length ? `${wk.length} Einheit${wk.length > 1 ? 'en' : ''} in 7 Tagen` : 'Keine Einheit in 7 Tagen'}${km ? `, ${n1(km)} km gelaufen` : ''}${share !== null ? `, ${Math.round(share * 100)} % davon locker` : ''}.`);
    parts.push(`Fitness ${Math.round(f.ctl)} (vor 6 Wochen ${Math.round(f6.ctl)}), Form: ${fw.toLowerCase()}.`);
    if (ep.length >= 6) { const then = ep.find((x) => x.day >= add(day, -42)) || ep[0], now = ep[ep.length - 1]; if (then.v - now.v > 4) parts.push(`Dein lockeres Tempo ist ${Math.round(then.v - now.v)} s pro km schneller geworden.`); }
    const h = hints(st, log).find((x) => x.kind === 'warn' || x.kind === 'bad') || hints(st, log).find((x) => x.kind === 'info');
    const tip = h ? `${h.title}: ${h.text}` : 'Weiter so: regelmäßig, meist locker, einmal pro Woche hart.';
    const head = f.tsb < -25 ? 'Viel geschafft, jetzt Erholung' : f.ctl > f6.ctl + 2 ? 'Du wirst fitter' : f.ctl < f6.ctl - 3 ? 'Etwas weniger als zuletzt' : 'Du hältst dein Niveau';
    return { head, text: parts.join(' '), tip };
  }

  /** Text aus MyFitnessPal oder vom Kurzbefehl nach Zahlen durchsuchen. Nur lesen, nie als HTML einsetzen. */
  function parseFood(txt) {
    const t = String(txt || '').slice(0, 4000).toLowerCase().replace(/(\d)\.(\d{3})(?!\d)/g, '$1$2');
    const get = (re) => { const m = t.match(re); return m ? Math.round(parseFloat(m[1].replace(',', '.'))) : null; };
    const d = t.match(/(20\d\d-\d\d-\d\d)/);
    return {
      day: d ? d[1] : null,
      kcal: get(/(?:kalorien|kcal|energie|calories|nahrungsenergie)[^\d]{0,20}(\d+(?:[.,]\d+)?)/) ?? get(/(\d{3,4})\s*kcal/),
      p: get(/(?:eiweiß|eiweiss|protein)[^\d]{0,20}(\d+(?:[.,]\d+)?)/),
      c: get(/(?:kohlenhydrate|carbs|carbohydrates)[^\d]{0,20}(\d+(?:[.,]\d+)?)/),
      f: get(/(?:fett|fat)[^\d]{0,20}(\d+(?:[.,]\d+)?)/),
    };
  }

  return { parseFood, maintenance, foodTargets, foodReport, FOODMODE, slotOptions, needs, CATALOG, GROUPS, info, weeklySets, testMax, startFrom, slot, pickDays, mins, hhmm, PREF, D, ymd, add, wd, monday, days, WD, WDL, pace, n1, sum, avg, RULES, SOURCES, zones, zoneText, LADDER, STATIONS, phaseOf, PHASE, isDeload, weekPlan, pmc, formWord, FORM_BANDS, suggest, e1rm, strengthSeries, longest30, easyPaceSeries, easyShare, content, readiness, today, afterRun, afterGym, hints, report, load };
})();

export default Coach;
