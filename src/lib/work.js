// Arbeitszeiten: reine Berechnungen (ohne Netzwerk, testbar).
// Die PC-App nutzt dieselben Regeln in lifeorganizer/src/renderer/worktime.js – Änderungen bitte in beiden.
//
// Wechselwochen: Woche k von n gilt, wenn weekIndex(Tag) % n === k. Woche 0 beginnt am Montag, 5.1.1970.
const DAY = 86400000;
const utc = (day) => { const [y, m, d] = day.split('-').map(Number); return Date.UTC(y, m - 1, d); };
export const weekIndex = (day) => Math.floor((utc(day) - Date.UTC(1970, 0, 5)) / (7 * DAY));
const isoWeekday = (day) => ((new Date(utc(day)).getUTCDay() + 6) % 7) + 1; // 1 = Mo … 7 = So
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
export const hhmm = (t) => String(t || '').slice(0, 5);
export const validShift = (d) => !!d && TIME.test(d.start) && TIME.test(d.end) && d.start !== d.end;
const live = (rows) => (rows || []).filter((r) => !r.deleted_at);
const short = (t) => hhmm(t).replace(/^0(\d)/, '$1');
export const rangeText = (x) => `${short(x.start)}–${short(x.end)}`;

// Was gilt für eine Person an einem Tag? kind: work | off | away | none
export function workOn(day, memberId, work, exceptions) {
  const ex = live(exceptions).filter((e) => e.member_id === memberId && e.day_from <= day && e.day_to >= day);
  const free = ex.find((e) => e.kind === 'away') || ex.find((e) => e.kind === 'off');
  if (free) return { kind: free.kind, shifts: [], note: free.note || '' };
  const other = ex.filter((e) => e.kind === 'hours' && e.start_time && e.end_time);
  if (other.length) return { kind: 'work', changed: true, note: other[0].note || '', shifts: other.map((e) => ({ start: hhmm(e.start_time), end: hhmm(e.end_time) })) };
  const shifts = live(work)
    .filter((w) => w.member_id === memberId && w.weekday === isoWeekday(day) && (!w.valid_from || w.valid_from <= day) && (!w.valid_to || w.valid_to >= day)
      && weekIndex(day) % (w.cycle_weeks || 1) === (w.cycle_offset || 0))
    .map((w) => ({ start: hhmm(w.start_time), end: hhmm(w.end_time) }))
    .sort((a, b) => a.start.localeCompare(b.start));
  return { kind: shifts.length ? 'work' : 'none', shifts, note: '' };
}

// Zeilen einer Person → Formular: { cycle: 1|2, weeks: [[7 × null|{start,end}], …] }
export function toForm(rows) {
  const list = live(rows);
  const cycle = list.some((r) => (r.cycle_weeks || 1) > 1) ? 2 : 1;
  const weeks = Array.from({ length: cycle }, (_, k) => Array.from({ length: 7 }, (_, i) => {
    const r = list.find((x) => x.weekday === i + 1 && ((x.cycle_weeks || 1) === 1 || x.cycle_offset === k));
    return r ? { start: hhmm(r.start_time), end: hhmm(r.end_time) } : null;
  }));
  return { cycle, weeks };
}

// Formular → gewünschte Zeilen
export function toRows({ cycle, weeks }) {
  const out = [];
  for (let k = 0; k < cycle; k++) {
    weeks[k].forEach((d, i) => {
      if (!d) return;
      if (!validShift(d)) throw new Error('Bitte bei jedem Arbeitstag Beginn und Ende eintragen.');
      out.push({ weekday: i + 1, start_time: d.start, end_time: d.end, cycle_weeks: cycle, cycle_offset: k });
    });
  }
  return out;
}

// Nur das Nötige ändern: passende Zeilen anpassen, fehlende anlegen, übrige entfernen
export function diffRows(existing, wanted) {
  const rest = live(existing).slice();
  const insert = [], patch = [];
  for (const w of wanted) {
    let i = rest.findIndex((r) => r.weekday === w.weekday && (r.cycle_weeks || 1) === w.cycle_weeks && (r.cycle_offset || 0) === w.cycle_offset);
    if (i < 0) { insert.push(w); continue; }
    const [r] = rest.splice(i, 1);
    if (hhmm(r.start_time) !== w.start_time || hhmm(r.end_time) !== w.end_time) patch.push({ id: r.id, patch: { start_time: w.start_time, end_time: w.end_time } });
  }
  return { insert, patch, remove: rest.map((r) => r.id) };
}

export function checkException(e) {
  if (!['off', 'away', 'hours'].includes(e.kind)) throw new Error('Unbekannte Art');
  if (!e.from) throw new Error('Bitte ein Datum wählen.');
  const to = e.to || e.from;
  if (to < e.from) throw new Error('Das Ende liegt vor dem Beginn.');
  if (e.kind === 'hours' && !validShift(e)) throw new Error('Bitte Beginn und Ende der Arbeit eintragen.');
  return { kind: e.kind, day_from: e.from, day_to: to, start_time: e.kind === 'hours' ? e.start : null, end_time: e.kind === 'hours' ? e.end : null, note: String(e.note || '').trim().slice(0, 80) || null };
}
export const EX_LABEL = { off: 'Frei', away: 'Urlaub', hours: 'Andere Zeiten' };
