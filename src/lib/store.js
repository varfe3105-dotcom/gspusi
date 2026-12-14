// Haushaltsdaten: einmal laden, dann live über Supabase Realtime abgleichen.
// Änderungen werden sofort lokal angezeigt (optimistisch) und an den Server geschickt.
import { useEffect, useState } from 'preact/hooks';
import { supabase } from './supabase.js';
import { addDays, today } from './dates.js';

const TABLES = ['hh_households', 'hh_members', 'hh_tasks', 'hh_todos', 'hh_shopping', 'hh_lists', 'hh_completions', 'hh_work', 'hh_exceptions', 'hh_calendars', 'hh_invites'];
// Einladungen sieht nur der owner (RLS); sie laufen nicht über Realtime
const live = () => TABLES.filter((t) => t !== 'hh_invites' && (t !== 'hh_lists' || S.hasLists));
// Termine (hh_busy) können viele sein: eigenes Laden in Teilen, nicht zeilenweise über Realtime.
// Nach jedem Abruf ändert sich die Zeile in hh_calendars, daran merken die Geräte, dass es Neues gibt.
const empty = () => Object.fromEntries([...TABLES, 'hh_busy'].map((t) => [t, []]));

let S = { status: 'idle', uid: null, hid: null, rows: empty(), hasLists: false, error: null, online: navigator.onLine };
const subs = new Set();
let channel = null;

function set(patch) {
  S = { ...S, ...patch };
  for (const f of subs) f(S);
}
export function useStore() {
  const [s, setS] = useState(S);
  useEffect(() => {
    subs.add(setS);
    setS(S);
    return () => subs.delete(setS);
  }, []);
  return s;
}
export const getStore = () => S;

// ---- Hilfen für Ansichten ----
export const alive = (rows) => rows.filter((r) => !r.deleted_at);
export function members(s = S) {
  return alive(s.rows.hh_members).sort((a, b) => a.joined_at.localeCompare(b.joined_at));
}
export function me(s = S) {
  return s.rows.hh_members.find((m) => m.user_id === s.uid) || null;
}
export function memberById(id, s = S) {
  return s.rows.hh_members.find((m) => m.id === id) || null;
}

// ---- Laden ----
async function fetchTable(t, hid) {
  let q = supabase.from(t).select('*');
  q = t === 'hh_households' ? q.eq('id', hid) : q.eq('household_id', hid);
  if (t === 'hh_completions') q = q.gte('done_at', addDays(today(), -120));
  const { data, error } = await q.limit(5000);
  // Eigene Listen gibt es erst nach Migration 03: bis dahin läuft die App ohne sie
  if (error && t === 'hh_lists' && (error.code === 'PGRST205' || error.code === '42P01')) return null;
  if (error) throw error;
  return data;
}

async function fetchBusy(hid) {
  const out = [];
  for (let at = 0; ; at += 1000) { // Supabase liefert höchstens 1000 Zeilen auf einmal
    const { data, error } = await supabase.from('hh_busy').select('id,member_id,calendar_id,title,starts_at,ends_at,all_day')
      .eq('household_id', hid).is('deleted_at', null).gte('ends_at', addDays(today(), -62)).order('id').range(at, at + 999);
    if (error) throw error;
    out.push(...data);
    if (data.length < 1000) return out;
  }
}
async function fetchAll(hid) {
  const [busy, ...lists] = await Promise.all([fetchBusy(hid), ...TABLES.map((t) => fetchTable(t, hid))]);
  return { hasLists: !!lists[TABLES.indexOf('hh_lists')], rows: { ...Object.fromEntries(TABLES.map((t, i) => [t, lists[i] || []])), hh_busy: busy } };
}
export async function reloadBusy() {
  if (!S.hid || S.demo) return;
  const hid = S.hid;
  try {
    const rows = await fetchBusy(hid);
    if (S.hid === hid) set({ rows: { ...S.rows, hh_busy: rows } });
  } catch { /* beim nächsten Öffnen */ }
}
let busyTimer;
const reloadBusySoon = () => { clearTimeout(busyTimer); busyTimer = setTimeout(reloadBusy, 800); };

export async function loadHousehold(uid) {
  set({ status: 'loading', uid, error: null });
  try {
    const { data: mine, error } = await supabase.from('hh_members').select('*').eq('user_id', uid).is('deleted_at', null).maybeSingle();
    if (error) throw error;
    if (!mine) {
      set({ status: 'nohousehold', hid: null, rows: empty() });
      return null;
    }
    const hid = mine.household_id;
    set({ status: 'ready', hid, ...await fetchAll(hid) });
    listen(hid);
    return hid;
  } catch (e) {
    set({ status: 'error', error: message(e) });
    return null;
  }
}

export async function refresh() {
  if (!S.hid) return;
  try {
    const had = S.hasLists;
    set({ ...await fetchAll(S.hid), error: null });
    if (S.hasLists !== had) listen(S.hid);
  } catch (e) {
    set({ error: message(e) });
  }
}

function put(t, row) {
  const list = S.rows[t];
  const i = list.findIndex((r) => r.id === row.id);
  if (i >= 0 && list[i].updated_at && row.updated_at && list[i].updated_at > row.updated_at) return; // ältere Meldung ignorieren
  const next = i >= 0 ? list.map((r, j) => (j === i ? { ...r, ...row } : r)) : [...list, row];
  set({ rows: { ...S.rows, [t]: next } });
}
function drop(t, id) {
  set({ rows: { ...S.rows, [t]: S.rows[t].filter((r) => r.id !== id) } });
}

function listen(hid) {
  if (channel) supabase.removeChannel(channel);
  channel = supabase.channel('hh-' + hid);
  for (const t of live()) {
    const filter = t === 'hh_households' ? `id=eq.${hid}` : `household_id=eq.${hid}`;
    channel.on('postgres_changes', { event: '*', schema: 'public', table: t, filter }, (p) => {
      if (p.eventType === 'DELETE') drop(t, p.old.id);
      else put(t, p.new);
      if (t === 'hh_calendars') reloadBusySoon();
    });
  }
  channel.subscribe((status) => {
    if (status === 'SUBSCRIBED') refresh(); // nach (Wieder-)Verbindung alles nachladen, falls etwas verpasst wurde
  });
}

export function stop() {
  if (channel) supabase.removeChannel(channel);
  channel = null;
  set({ status: 'idle', uid: null, hid: null, rows: empty() });
}

addEventListener('online', () => { set({ online: true }); refresh(); });
addEventListener('offline', () => set({ online: false }));
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refresh(); });

// ---- Schreiben ----
export async function insert(t, row) {
  const full = { id: crypto.randomUUID(), household_id: S.hid, ...row };
  put(t, { ...full, updated_at: '', created_at: new Date().toISOString() });
  if (S.demo) return demoWrite(t, full);
  const { data, error } = await supabase.from(t).insert(full).select().single();
  if (error) {
    drop(t, full.id);
    throw new Error(message(error));
  }
  put(t, data);
  return data;
}

export async function update(t, id, patch) {
  const before = S.rows[t].find((r) => r.id === id);
  if (before) put(t, { ...before, ...patch, updated_at: before.updated_at });
  if (S.demo) return demoWrite(t, { ...before, ...patch });
  const { data, error } = await supabase.from(t).update(patch).eq('id', id).select().maybeSingle();
  if (error || !data) {
    if (before) set({ rows: { ...S.rows, [t]: S.rows[t].map((r) => (r.id === id ? before : r)) } });
    throw new Error(error ? message(error) : 'Keine Berechtigung');
  }
  put(t, data);
  return data;
}

export async function reloadRow(t, id) {
  if (S.demo) return;
  const { data } = await supabase.from(t).select('*').eq('id', id).maybeSingle();
  if (data) put(t, data);
}

export function message(e) {
  const m = (e && (e.message || e.error_description)) || String(e);
  if (/Failed to fetch|NetworkError|network/i.test(m)) return 'Keine Verbindung – bitte später nochmal';
  if (/JWT expired|invalid JWT|refresh token/i.test(m)) return 'Anmeldung abgelaufen – bitte neu anmelden';
  if (/Keine gültige Einladung/i.test(m)) return 'Für diese E-Mail gibt es keine gültige Einladung. Vincent muss sie in Gspusi unter Zahnrad → Jemanden einladen eintragen.';
  if (/permission denied|row-level security/i.test(m)) return 'Das ist nicht erlaubt (fehlende Berechtigung)';
  if (/Zwei-Faktor|aal2/i.test(m)) return 'Bitte mit dem 6-stelligen Code anmelden';
  return m;
}

// ---- Nur für die Entwicklung: Beispieldaten ohne Server (wird in der veröffentlichten App nie aktiviert) ----
export function startDemo(rows, uid) {
  if (!import.meta.env.DEV) return;
  set({ status: 'ready', demo: true, uid, hasLists: !!rows.hh_lists, hid: rows.hh_households[0].id, rows: { ...empty(), ...rows } });
}
function demoWrite(t, row) {
  const r = { ...row, updated_at: new Date().toISOString() };
  put(t, r);
  if (t === 'hh_completions' && r.task_id) {
    const task = S.rows.hh_tasks.find((x) => x.id === r.task_id);
    if (task && !r.deleted_at) put('hh_tasks', { ...task, last_done_at: r.done_at || r.updated_at, next_due: addDays(today(), task.every_days || 7), updated_at: r.updated_at });
  }
  return r;
}
