// Leas Sport-Coach: eigene Daten, auf dem Gerät verschlüsselt, Tabelle hh_private (nur sie sieht ihre Zeilen).
// Zeilen: „coach“ = Einstellungen und Stand des Coachs, „coach:JJJJ-MM“ = Einheiten, Essen, Gewicht, Stationszeiten eines Monats.
// Der Schlüssel entsteht aus einem Code, den Gspusi beim Einrichten einmal zeigt (für ein neues Gerät nötig).
// Arbeitszeiten und Termine kommen aus dem gemeinsamen Kalender (hh_work, hh_exceptions, hh_busy) und werden nicht mitgespeichert.
import { useEffect, useState } from 'preact/hooks';
import { supabase } from './supabase.js';
import { message } from './store.js';
import { keyFrom, seal, open, newCode } from './secret.js';
import { keys } from './sport.js';
import { workOn } from './work.js';
import { iso } from './dates.js';
import C from './coach.js';

const KID = (uid) => 'coach:' + uid; // Eintrag im Schlüsselspeicher
const EMPTY = { status: 'off', uid: null, S: null, LOG: [], error: null, rev: 0 }; // off | loading | new | locked | ready
let P = EMPTY;
let key = null;
let saved = {}; // Name → zuletzt gespeicherter Klartext (JSON), damit nur Geändertes hochgeht
let cal = null; // { work, exceptions, busy, memberId }
const subs = new Set();
const set = (patch) => { P = { ...P, ...patch }; for (const f of subs) f(P); };

export function useCoach() {
  const [p, setP] = useState(P);
  useEffect(() => { subs.add(setP); setP(P); return () => subs.delete(setP); }, []);
  return p;
}
export const getCoach = () => P;

// ---------- Startwerte ----------
export const GYM_TEMPLATE = () => [
  { name: 'A · Unterkörper', legs: true, ex: [
    { name: 'Kniebeuge', sets: 3, lo: 6, hi: 8, step: 2.5, startKg: 0 },
    { name: 'Rumänisches Kreuzheben', sets: 3, lo: 8, hi: 10, step: 2.5, startKg: 0 },
    { name: 'Beinpresse', sets: 3, lo: 10, hi: 12, step: 5, startKg: 0 }] },
  { name: 'B · Oberkörper', legs: false, ex: [
    { name: 'Latzug', sets: 3, lo: 8, hi: 12, step: 2.5, startKg: 0 },
    { name: 'Kabelrudern', sets: 3, lo: 10, hi: 12, step: 2.5, startKg: 0 },
    { name: 'Kurzhantel-Bankdrücken', sets: 3, lo: 8, hi: 10, step: 1, startKg: 0 }] },
  { name: 'C · Po und Beine', legs: true, ex: [
    { name: 'Hip Thrust', sets: 3, lo: 8, hi: 10, step: 5, startKg: 0 },
    { name: 'Ausfallschritte', sets: 3, lo: 10, hi: 12, step: 1, startKg: 0 },
    { name: 'Bulgarian Split Squat', sets: 3, lo: 8, hi: 12, step: 1, startKg: 0 }] },
];
/** Neuer Stand aus dem Einrichten: 5-km-Zeit in Sekunden, Hyrox-Termin (optional), Einheiten pro Woche */
export function fresh({ sec5k, hyrox, perWeek, day }) {
  return {
    v: 1, start: day, hyrox: hyrox || null, doubles: true,
    gymPlan: GYM_TEMPLATE(), gymNext: 0,
    // 3-km-Zeit aus der 5-km-Zeit geschätzt (3 km gehen etwa 3 % schneller pro km); beim ersten Test ersetzt
    test: { day, sec: Math.round((sec5k / 5) * 3 * 0.97) },
    level: { B: 0, C: 0, comp: 0 }, fails: {}, keyNext: 'B', easyMin: 30, longMin: 40,
    phaseSet: null, stationsFrom: null, custom: [], strength: {},
    track: ['Hip Thrust', 'Kniebeuge', 'Rumänisches Kreuzheben', 'Beinpresse', 'Ausfallschritte'],
    cal: { pref: 'arbeit', gap: 0, perWeek: perWeek || 4, off: [], at: {}, fixed: {}, ok: {} },
    shortcut: { on: false, at: '21:30' },
    checkin: null,
  };
}

// ---------- Kalender aus Gspusi ----------
const hm = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
/** Arbeitszeiten und Termine der angemeldeten Person an den Coach hängen (nur im Speicher) */
export function setCalendar(rows, memberId) {
  cal = { memberId, work: rows.hh_work || [], exceptions: rows.hh_exceptions || [], busy: rows.hh_busy || [] };
  if (P.S) { attach(P.S); set({ rev: P.rev + 1 }); }
}
function attach(S) {
  const c = cal;
  S.cal.workAt = (day) => {
    if (!c) return null;
    const w = workOn(day, c.memberId, c.work, c.exceptions);
    if (w.kind !== 'work' || !w.shifts.length) return null;
    return [w.shifts[0].start, w.shifts[w.shifts.length - 1].end];
  };
  // Termine mit Uhrzeit an einem Tag (ganztägige blockieren nicht)
  S.cal.events = !c ? [] : c.busy.filter((b) => b.member_id === c.memberId && !b.all_day && !b.deleted_at).map((b) => {
    const a = new Date(b.starts_at), e = new Date(b.ends_at);
    return { day: iso(a), from: hm(a), to: iso(e) === iso(a) ? hm(e) : '23:59', title: b.title };
  });
  // Für Anzeigen, die eine Woche zeigen: Arbeitszeit je Wochentag der aktuellen Woche
  const mon = C.monday(S.today);
  S.cal.work = Array.from({ length: 7 }, (_, i) => S.cal.workAt(C.add(mon, i)));
}

// ---------- Laden ----------
function split(S, LOG) {
  // Monatsweise ablegen, damit keine Zeile zu groß wird
  const months = {};
  const put = (k, x) => { const m = 'coach:' + x.day.slice(0, 7); (months[m] ||= { log: [], food: [], body: [], stx: [] })[k].push(x); };
  for (const x of LOG) put('log', x);
  for (const x of S.food || []) put('food', x);
  for (const x of S.body || []) put('body', x);
  for (const x of S.stationLog || []) put('stx', x);
  const base = { ...S, food: undefined, body: undefined, stationLog: undefined, today: undefined, cal: { ...S.cal, work: undefined, workAt: undefined, events: undefined } };
  return { coach: base, ...months };
}
function assemble(rows) {
  const S = { ...rows.coach, food: [], body: [], stationLog: [] };
  const LOG = [];
  for (const [n, v] of Object.entries(rows).sort()) {
    if (n === 'coach') continue;
    LOG.push(...(v.log || [])); S.food.push(...(v.food || [])); S.body.push(...(v.body || [])); S.stationLog.push(...(v.stx || []));
  }
  const by = (a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0);
  LOG.sort(by); S.food.sort(by); S.body.sort(by); S.stationLog.sort(by);
  S.today = iso(new Date());
  if (S.checkin && S.checkin.day !== S.today) S.checkin = null;
  attach(S);
  return { S, LOG };
}

async function read(uid) {
  const { data, error } = await supabase.from('hh_private').select('name,data').eq('user_id', uid).like('name', 'coach%').limit(400);
  if (P.uid !== uid) return;
  if (error) {
    if (error.code === 'PGRST205' || error.code === '42P01') return set({ status: 'off' }); // Tabelle fehlt
    throw error;
  }
  if (!data.length || !data.some((r) => r.name === 'coach')) return set({ status: 'new', S: null, LOG: [] });
  const k = key || await keys.load(KID(uid));
  if (P.uid !== uid) return;
  if (!k) return set({ status: 'locked' });
  const rows = {};
  let bad = 0;
  for (const r of data) {
    try { rows[r.name] = await open(k, uid, r.name, r.data); } catch { bad++; }
  }
  if (P.uid !== uid) return;
  if (!rows.coach) { key = null; await keys.drop(KID(uid)); return set({ status: 'locked', error: 'Der gespeicherte Schlüssel passt nicht mehr. Bitte den Code eingeben.' }); }
  key = k;
  saved = Object.fromEntries(Object.entries(rows).map(([n, v]) => [n, JSON.stringify(v)]));
  const { S, LOG } = assemble(rows);
  set({ status: 'ready', S, LOG, error: bad ? `${bad} Monat(e) ließen sich nicht entschlüsseln.` : null, rev: P.rev + 1 });
}
let run = null;
export function loadCoach(uid = P.uid) {
  if (!uid || P.demo) return null;
  if (uid !== P.uid) { key = null; saved = {}; set({ ...EMPTY, uid, status: 'loading' }); }
  run ||= read(uid).catch((e) => { if (P.uid === uid) set({ status: P.status === 'loading' ? 'off' : P.status, error: message(e) }); }).finally(() => { run = null; });
  return run;
}
export function closeCoach() { key = null; saved = {}; run = null; set(EMPTY); }
export async function forgetCoach() { const uid = P.uid; closeCoach(); if (uid) await keys.drop(KID(uid)); }

// ---------- Einrichten und Freischalten ----------
/** Erstes Einrichten: neuen Code erzeugen, Startstand verschlüsselt speichern. Gibt den Code zurück (einmal anzeigen). */
export async function setupCoach(form) {
  const uid = P.uid, code = await newCode(), k = await keyFrom(code, uid);
  const S = fresh({ ...form, day: iso(new Date()) });
  const name = 'coach';
  const { error } = await supabase.from('hh_private').upsert({ user_id: uid, name, data: await seal(k, uid, name, split(S, []).coach) }, { onConflict: 'user_id,name' });
  if (error) {
    if (error.code === '23514') throw new Error('In der Datenbank fehlt noch die Freigabe für den Coach (Migration 04). Bitte Vincent fragen.');
    throw new Error(message(error));
  }
  key = k;
  await keys.keep(KID(uid), k);
  await loadCoach(uid);
  return code;
}
export async function unlockCoach(code) {
  const uid = P.uid, k = await keyFrom(code, uid);
  const { data, error } = await supabase.from('hh_private').select('name,data').eq('user_id', uid).eq('name', 'coach').maybeSingle();
  if (error) throw new Error(message(error));
  if (!data) throw new Error('Es gibt noch keinen Coach zum Freischalten.');
  try { await open(k, uid, 'coach', data.data); } catch { throw new Error('Der Code passt nicht. Bitte noch einmal vergleichen.'); }
  key = k;
  await keys.keep(KID(uid), k);
  set({ error: null });
  await loadCoach(uid);
}
/** Neu anfangen, wenn der Code verloren ist: alte Coach-Daten löschen */
export async function resetCoach() {
  const uid = P.uid;
  const { error } = await supabase.from('hh_private').delete().eq('user_id', uid).like('name', 'coach%');
  if (error) throw new Error(message(error));
  key = null; saved = {};
  await keys.drop(KID(uid));
  set({ status: 'new', S: null, LOG: [], error: null });
}

// ---------- Speichern ----------
let timer = null, pending = null;
/** Nach jeder Änderung aufrufen: neu zeichnen, kurz warten, dann nur geänderte Zeilen verschlüsselt hochladen */
export function commit() {
  set({ rev: P.rev + 1 });
  clearTimeout(timer);
  timer = setTimeout(flush, 800);
}
export async function flush() {
  clearTimeout(timer);
  if (!key || !P.S || P.demo) return;
  if (pending) { await pending; }
  const uid = P.uid, parts = split(P.S, P.LOG);
  const rows = [];
  for (const [name, v] of Object.entries(parts)) {
    const j = JSON.stringify(v);
    if (saved[name] === j) continue;
    rows.push({ name, j, v });
  }
  if (!rows.length) return;
  pending = (async () => {
    try {
      const up = await Promise.all(rows.map(async (r) => ({ user_id: uid, name: r.name, data: await seal(key, uid, r.name, r.v) })));
      const { error } = await supabase.from('hh_private').upsert(up, { onConflict: 'user_id,name' });
      if (error) throw error;
      for (const r of rows) saved[r.name] = r.j;
      if (P.error) set({ error: null });
    } catch (e) {
      set({ error: 'Nicht gespeichert: ' + message(e) + ' Gspusi versucht es beim nächsten Mal wieder.' });
    } finally { pending = null; }
  })();
  return pending;
}
// Nur für die Entwicklung
export function startCoachDemo(S, LOG) {
  if (!import.meta.env.DEV) return;
  S.food ||= []; S.body ||= []; S.stationLog ||= []; S.cal = { ...S.cal, ok: {} };
  delete S.cal.work; attach(S);
  set({ demo: true, uid: 'u-l', status: 'ready', S, LOG, error: null, rev: P.rev + 1 });
}
addEventListener('pagehide', () => { flush(); });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') flush();
  else if (P.status === 'ready' && P.S && P.S.today !== iso(new Date())) loadCoach(); // neuer Tag
});
