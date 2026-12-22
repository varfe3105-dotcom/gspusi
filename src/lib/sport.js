// Sport & Schlaf: private, verschlüsselte Daten nur für die angemeldete Person (Tabelle hh_private).
// Der PC legt die Zusammenfassung ab, Schlaf-Einträge kommen von beiden Geräten. Entschlüsselt wird nur hier auf dem Gerät.
// Wer keine Zeilen hat (z. B. Lea), bekommt den Bereich gar nicht zu sehen.
import { useEffect, useState } from 'preact/hooks';
import { supabase } from './supabase.js';
import { message } from './store.js';
import { keyFrom, seal, open } from './secret.js';
import { today } from './dates.js';
import Recovery from './recovery.js';

const EMPTY = { status: 'none', uid: null, log: {}, snap: null, error: null, checked: false }; // none | locked | ready; checked = schon nachgesehen
const DAYS = 130;
const MINE = 'name.eq.sport,name.like."sleep:*"'; // nur Zeilen vom PC und Schlaf, nicht Leas Coach (coach…)

let P = EMPTY;
let key = null;
let run = null;
const subs = new Set();
const set = (patch) => { P = { ...P, ...patch }; for (const f of subs) f(P); };

export function useSport() {
  const [p, setP] = useState(P);
  useEffect(() => { subs.add(setP); setP(P); return () => subs.delete(setP); }, []);
  return p;
}

// ---------- Schlüssel: nicht auslesbar in IndexedDB ----------
function db(mode, fn) {
  return new Promise((resolve) => {
    let req;
    try { req = indexedDB.open('gspusi-privat', 1); } catch { return resolve(null); }
    req.onupgradeneeded = () => req.result.createObjectStore('keys');
    req.onerror = () => resolve(null);
    req.onsuccess = () => {
      const d = req.result;
      try {
        const t = d.transaction('keys', mode), r = fn(t.objectStore('keys'));
        t.oncomplete = () => { d.close(); resolve(r.result ?? null); };
        t.onabort = t.onerror = () => { d.close(); resolve(null); };
      } catch { d.close(); resolve(null); }
    };
  });
}
const loadKey = (uid) => db('readonly', (s) => s.get(uid));
const keepKey = (uid, k) => db('readwrite', (s) => s.put(k, uid));
const dropKey = (uid) => db('readwrite', (s) => s.delete(uid));
/** Für Leas Coach: eigener Eintrag im selben Schlüsselspeicher */
export const keys = { load: loadKey, keep: keepKey, drop: dropKey };

// ---------- Laden ----------
async function read(uid) {
  const { data: head, error } = await supabase.from('hh_private').select('name').eq('user_id', uid).or(MINE).order('name', { ascending: false }).limit(1);
  if (P.uid !== uid) return;
  if (error) {
    // Tabelle gibt es noch nicht: Bereich bleibt einfach unsichtbar
    if (error.code === 'PGRST205' || error.code === '42P01') return set({ ...EMPTY, uid });
    throw error;
  }
  if (!head.length) return set({ ...EMPTY, uid });
  const k = key || await loadKey(uid);
  if (P.uid !== uid) return;
  if (!k) return set({ status: 'locked', log: {}, snap: null });
  const { data, error: e2 } = await supabase.from('hh_private').select('name,data').eq('user_id', uid)
    .or(`name.eq.sport,name.gte."sleep:${Recovery.shift(today(), -DAYS)}"`).order('name', { ascending: false }).limit(1000);
  if (e2) throw e2;
  let snap = null, bad = 0, good = 0;
  const log = {};
  for (const r of data) {
    try {
      const v = await open(k, uid, r.name, r.data);
      good++;
      if (r.name === 'sport') snap = v && v.v === 1 ? v : null;
      else if (v && v.day === r.name.slice(6)) log[v.day] = v;
    } catch { bad++; }
  }
  if (P.uid !== uid) return;
  if (bad && !good) { // am PC neu eingeschaltet: der alte Code gilt nicht mehr
    key = null;
    await dropKey(uid);
    return set({ status: 'locked', log: {}, snap: null, error: 'Am PC gibt es einen neuen Code. Bitte gib ihn hier ein.' });
  }
  key = k;
  set({ status: 'ready', snap, log: Recovery.merge(log, P.log), error: null });
}

export async function loadSport(uid = P.uid) {
  if (!uid || P.demo) return;
  if (uid !== P.uid) { key = null; run = null; set({ ...EMPTY, uid }); }
  run ||= read(uid).catch((e) => { if (P.uid === uid) set({ error: message(e) }); }).finally(() => { run = null; if (P.uid === uid && !P.checked) set({ checked: true }); });
  return run;
}

/** Code vom PC eingeben. Gespeichert wird nur, wenn er wirklich passt. */
export async function unlock(code) {
  if (P.demo) return set({ status: 'ready' });
  const uid = P.uid, k = await keyFrom(code, uid);
  const { data, error } = await supabase.from('hh_private').select('name,data').eq('user_id', uid).or(MINE).order('name', { ascending: false }).limit(1);
  if (error) throw new Error(message(error));
  if (!data.length) throw new Error('Am PC ist Sport gerade nicht eingeschaltet.');
  try { await open(k, uid, data[0].name, data[0].data); } catch { throw new Error('Dieser Code gehört nicht zu deinem Konto oder ist veraltet. Schau am PC unter Sport nach.'); }
  await run;
  if (P.uid !== uid) return;
  key = k;
  await keepKey(uid, k);
  set({ error: null });
  await loadSport(uid);
}

/** Abmelden: Schlüssel und Daten von diesem Gerät entfernen */
export async function forgetSport() {
  const uid = P.uid;
  closeSport();
  if (uid) await dropKey(uid);
}
/** Sitzung zu Ende (z. B. abgelaufen): nur aus dem Speicher nehmen */
export function closeSport() { key = null; run = null; set(EMPTY); }

// ---------- Schreiben ----------
async function write(e) {
  const before = P.log[e.day];
  set({ log: { ...P.log, [e.day]: e } });
  if (P.demo) return;
  const uid = P.uid, name = 'sleep:' + e.day;
  try {
    if (!key) throw new Error('Bitte zuerst den Code vom PC eingeben.');
    const { error } = await supabase.from('hh_private').upsert({ user_id: uid, name, data: await seal(key, uid, name, e) }, { onConflict: 'user_id,name' });
    if (error) throw new Error(message(error));
  } catch (err) {
    const log = { ...P.log };
    if (before) log[e.day] = before; else delete log[e.day];
    set({ log });
    throw new Error(message(err));
  }
}
export const saveSleep = (form) => write({ ...Recovery.check(form, today()), at: Date.now() });
export const removeSleep = (day) => write({ day, at: Date.now(), gone: true });

document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') loadSport(); });

// Nur für die Entwicklung
export function sportNoneDemo() { if (import.meta.env.DEV) set({ demo: true, uid: 'u-l', status: 'none', checked: true }); }
export function startSportDemo(snap, log, locked) {
  if (!import.meta.env.DEV) return;
  set({ demo: true, uid: 'u-v', status: locked ? 'locked' : 'ready', snap, log, error: null });
}
