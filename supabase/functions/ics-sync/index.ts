// Gspusi – Edge Function „ics-sync“: holt die verbundenen Kalender (ICS-Abos) eines Haushalts
// und schreibt die Termine nach hh_busy.
//
// Sicherheit:
//  * Wer etwas abrufen darf, entscheidet die Datenbank: Die Liste der Kalender wird mit der Anmeldung
//    des Nutzers gelesen (RLS: Mitglied des Haushalts + Zwei-Faktor). Ohne gültige Anmeldung passiert nichts.
//  * Die geheimen Links liest nur diese Funktion. Sie stehen nie in Antworten, Fehlertexten oder Logs.
//  * Abgerufen wird nur von bekannten Kalender-Anbietern, nur https, mit Zeit- und Größenlimit.
//  * Gespeichert werden nur Titel und Zeiten – keine Beschreibung, kein Ort, keine Gäste.
//    Als „privat“ markierte Termine heißen „Belegt“.
//
// Die Datei läuft in Supabase (Deno) und in den Tests (Node) unverändert.
import ICAL from 'npm:ical.js@2.2.1';

const ORIGIN = 'https://varfe3105-dotcom.github.io';
const TZ = 'Europe/Berlin';
const DAY = 86400000;
const PAST = 31 * DAY, FUTURE = 365 * DAY;   // Zeitraum, der gespeichert wird
const MAX_BYTES = 5 * 1024 * 1024, TIMEOUT = 10000, MAX_REDIRECTS = 3;
const MAX_EVENTS = 2500, MAX_STEPS = 20000;  // pro Kalender bzw. pro Serie
const FRESH = 10 * 60000;                    // so lange gilt ein Abruf als aktuell

/** Fehler mit einem Text, den der Nutzer sehen darf */
class UserError extends Error {}

// ───────────── Kalender laden ─────────────

const HOSTS = [/^calendar\.google\.com$/, /^([a-z0-9-]+\.)?icloud\.com$/, /^outlook\.(live|office|office365)\.com$/];

export function checkUrl(raw) {
  let u;
  try { u = new URL(String(raw).trim().replace(/^webcals?:\/\//i, 'https://')); } catch { throw new UserError('Das ist kein gültiger Kalender-Link.'); }
  if (u.protocol !== 'https:' || u.port || u.username || u.password) throw new UserError('Der Kalender-Link muss mit https:// oder webcal:// beginnen.');
  if (!HOSTS.some((h) => h.test(u.hostname))) throw new UserError('Nur Links von Google, Apple (iCloud) oder Outlook sind erlaubt.');
  return u;
}

async function download(raw, fetcher) {
  let url = checkUrl(raw);
  const signal = AbortSignal.timeout(TIMEOUT);
  try {
    for (let i = 0; ; i++) {
      const r = await fetcher(url.href, { redirect: 'manual', signal, headers: { Accept: 'text/calendar' } });
      if (r.status >= 300 && r.status < 400) {
        await r.body?.cancel();
        if (i >= MAX_REDIRECTS || !r.headers.get('location')) throw new UserError('Der Kalender-Link leitet zu oft weiter.');
        url = checkUrl(new URL(r.headers.get('location'), url).href); // jedes Ziel neu prüfen
        continue;
      }
      if (r.status === 401 || r.status === 403 || r.status === 404 || r.status === 410) {
        await r.body?.cancel();
        throw new UserError('Der Kalender wurde nicht gefunden. Ist der Link noch gültig?');
      }
      if (!r.ok) {
        await r.body?.cancel();
        throw new UserError('Der Kalender-Anbieter antwortet gerade nicht.');
      }
      const chunks = [];
      let size = 0;
      for await (const c of r.body) {
        size += c.byteLength;
        if (size > MAX_BYTES) throw new UserError('Der Kalender ist zu groß (mehr als 5 MB).');
        chunks.push(c);
      }
      const all = new Uint8Array(size);
      let at = 0;
      for (const c of chunks) { all.set(c, at); at += c.byteLength; }
      return new TextDecoder().decode(all);
    }
  } catch (e) {
    if (e instanceof UserError) throw e;
    throw new UserError('Der Kalender ist gerade nicht erreichbar.'); // Originalfehler könnte den Link enthalten
  }
}

// ───────────── ICS lesen ─────────────

const fmts = new Map();
function formatter(tz) {
  if (!fmts.has(tz)) {
    let f = null;
    try { f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }); } catch { /* keine bekannte Zeitzone */ }
    fmts.set(tz, f);
  }
  return fmts.get(tz);
}
function offsetAt(f, ms) {
  const p = {};
  for (const x of f.formatToParts(ms)) p[x.type] = +x.value;
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - ms;
}
/** Ortszeit in einer Zeitzone → Zeitpunkt (ms) */
function wallToMs(t, tz) {
  const f = formatter(tz), wall = Date.UTC(t.year, t.month - 1, t.day, t.hour, t.minute, t.second);
  const guess = wall - offsetAt(f, wall);
  return wall - offsetAt(f, guess);
}
function toMs(t, tzid) {
  if (t.isDate) return wallToMs({ year: t.year, month: t.month, day: t.day, hour: 0, minute: 0, second: 0 }, TZ);
  const id = t.zone?.tzid;
  if (id === 'UTC' || id === 'Z') return Date.UTC(t.year, t.month - 1, t.day, t.hour, t.minute, t.second);
  if (id && id !== 'floating') return formatter(id) ? wallToMs(t, id) : t.toUnixTime() * 1000; // z. B. „W. Europe Standard Time“: Regeln stehen in der Datei
  return wallToMs(t, tzid && formatter(tzid) ? tzid : TZ);
}

const stampOf = (line) => { const m = /:(\d{4})(\d{2})(\d{2})/.exec(line || ''); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : null; };
/** Alte, abgeschlossene Termine vor dem eigentlichen Lesen aussortieren – spart bei langen Kalendern fast die ganze Arbeit */
function prune(text, from) {
  const plain = text.replace(/\r?\n[ \t]/g, '');
  return plain.replace(/^BEGIN:VEVENT\r?\n[\s\S]*?^END:VEVENT\r?\n?/gm, (b) => {
    if (/^(RECURRENCE-ID|RDATE)/m.test(b)) return b;
    const rule = /^RRULE.*$/m.exec(b)?.[0];
    let last;
    if (rule) last = stampOf(/UNTIL=(\d{8})/.exec(rule)?.[1]?.replace(/^/, ':'));
    else last = stampOf(/^DTEND.*$/m.exec(b)?.[0]) ?? (/^DURATION/m.test(b) ? null : stampOf(/^DTSTART.*$/m.exec(b)?.[0]));
    return last !== null && last < from - 40 * DAY ? '' : b;
  });
}

const clean = (s) => String(s || '').replace(/[\u0000-\u001f\u007f​-‏‪-‮⁦-⁩]+/g, ' ').replace(/\s+/g, ' ').trim();

/** ICS-Text → [{ uid, title, start, end, allDay }] im Zeitraum from…to (ms) */
export function readEvents(text, from, to) {
  if (!/BEGIN:VCALENDAR/i.test(text.slice(0, 2000))) throw new UserError('Unter dem Link liegt kein Kalender. Bitte den iCal-Link verwenden.');
  let cal;
  try { cal = new ICAL.Component(ICAL.parse(prune(text, from))); } catch { throw new UserError('Der Kalender konnte nicht gelesen werden.'); }

  const out = new Map();
  const add = (item, uid, s, e, tzid) => {
    if (String(item.component.getFirstPropertyValue('status')).toUpperCase() === 'CANCELLED') return;
    const start = toMs(s, tzid);
    let end = toMs(e, tzid);
    if (!(end > start)) end = s.isDate ? start + DAY : start + 60000; // ohne Dauer: 1 Minute, die Datenbank verlangt Ende > Beginn
    if (end <= from || start >= to || out.size >= MAX_EVENTS) return;
    const cls = String(item.component.getFirstPropertyValue('class') || '').toUpperCase();
    const hidden = cls === 'PRIVATE' || cls === 'CONFIDENTIAL';
    out.set(uid, { uid, title: hidden ? 'Belegt' : [...clean(item.summary)].slice(0, 100).join('').slice(0, 120) || 'Termin', start, end, allDay: s.isDate });
  };

  const byUid = new Map();
  for (const c of cal.getAllSubcomponents('vevent')) {
    if (!c.getFirstPropertyValue('dtstart')) continue;
    const uid = String(c.getFirstPropertyValue('uid') || `ohne-${byUid.size}`);
    const g = byUid.get(uid) || { master: null, ex: [] };
    if (c.hasProperty('recurrence-id')) g.ex.push(c); else g.master = c;
    byUid.set(uid, g);
  }

  for (const [uid, { master, ex }] of byUid) {
    try {
      const tzOf = (c) => c.getFirstProperty('dtstart').getParameter('tzid');
      if (!master) { // einzelne Einladung aus einer fremden Serie
        for (const c of ex) { const ev = new ICAL.Event(c); add(ev, `${uid}|${c.getFirstPropertyValue('recurrence-id')}`, ev.startDate, ev.endDate, tzOf(c)); }
        continue;
      }
      const ev = new ICAL.Event(master, { strictExceptions: true });
      const tzid = tzOf(master);
      if (!ev.isRecurring()) { add(ev, uid, ev.startDate, ev.endDate, tzid); continue; }
      for (const c of ex) ev.relateException(c);
      const it = ev.iterator();
      const long = Math.max(0, ev.duration.toSeconds()) * 1000;
      for (let i = 0, t; i < MAX_STEPS && (t = it.next()); i++) {
        const rough = Date.UTC(t.year, t.month - 1, t.day);
        if (rough > to + DAY) break;
        if (!ex.length && rough + long < from - 2 * DAY) continue;
        const d = ev.getOccurrenceDetails(t);
        add(d.item, `${uid}|${d.recurrenceId}`, d.startDate, d.endDate, tzid);
      }
    } catch { /* ein kaputter Termin soll nicht den ganzen Kalender verhindern */ }
  }
  return [...out.values()].sort((a, b) => a.start - b.start);
}

// ───────────── Abgleich ─────────────

/** Feste ID aus Kalender + Termin: gleichzeitige Abrufe erzeugen so nie doppelte Einträge */
export async function rowId(calendarId, uid) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${calendarId}|${uid}`))).slice(0, 16);
  h[6] = (h[6] & 0x0f) | 0x80;
  h[8] = (h[8] & 0x3f) | 0x80;
  const x = [...h].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`;
}

/** Nur Unterschiede schreiben: upsert = neu oder geändert, remove = IDs, die es im Kalender nicht mehr gibt */
export async function diff(cal, events, existing) {
  const old = new Map(existing.map((r) => [r.id, r]));
  const upsert = [];
  for (const e of events) {
    const id = await rowId(cal.id, e.uid);
    const r = old.get(id);
    old.delete(id);
    if (r && r.title === e.title && r.all_day === e.allDay && Date.parse(r.starts_at) === e.start && Date.parse(r.ends_at) === e.end) continue;
    upsert.push({ id, household_id: cal.household_id, member_id: cal.member_id, calendar_id: cal.id, source: 'ics', ext_uid: e.uid.slice(0, 300), title: e.title, starts_at: new Date(e.start).toISOString(), ends_at: new Date(e.end).toISOString(), all_day: e.allDay, deleted_at: null });
  }
  return { upsert, remove: [...old.keys()] };
}

const chunk = (list, n) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));

function client(base, headers, fetcher) {
  return async (path, { method = 'GET', body, prefer } = {}) => {
    const r = await fetcher(`${base}/rest/v1/${path}`, { method, headers: { ...headers, 'Content-Type': 'application/json', ...(prefer ? { Prefer: prefer } : {}) }, body: body ? JSON.stringify(body) : undefined });
    if (!r.ok) { const e = new Error(`Datenbank ${method} ${path.split('?')[0]}: ${r.status}`); e.status = r.status; await r.body?.cancel(); throw e; }
    const t = await r.text();
    return t ? JSON.parse(t) : null;
  };
}

async function syncOne(cal, url, db, fetcher, now) {
  const from = now - PAST, to = now + FUTURE;
  const events = readEvents(await download(url, fetcher), from, to);
  const existing = [];
  for (let at = 0; ; at += 1000) { // Supabase liefert höchstens 1000 Zeilen auf einmal
    const part = await db(`hh_busy?calendar_id=eq.${cal.id}&deleted_at=is.null&ends_at=gt.${new Date(from).toISOString()}&select=id,title,starts_at,ends_at,all_day&order=id&limit=1000&offset=${at}`);
    existing.push(...part);
    if (part.length < 1000) break;
  }
  const d = await diff(cal, events, existing);
  for (const c of chunk(d.upsert, 500)) await db('hh_busy', { method: 'POST', body: c, prefer: 'resolution=merge-duplicates,return=minimal' });
  for (const c of chunk(d.remove, 100)) await db(`hh_busy?id=in.(${c.join(',')})`, { method: 'PATCH', body: { deleted_at: new Date(now).toISOString() }, prefer: 'return=minimal' });
  return events.length;
}

// ───────────── Anfrage ─────────────

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** env: { url, secret }. fetcher und now sind für die Tests austauschbar. */
export async function handle(req, env, fetcher = fetch, now = Date.now()) {
  const cors = { 'Access-Control-Allow-Origin': ORIGIN, 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Access-Control-Allow-Methods': 'POST', Vary: 'Origin' };
  const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply(405, { error: 'Nur POST' });

  const auth = req.headers.get('authorization') || '', apikey = req.headers.get('apikey') || '';
  if (!/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(auth) || !apikey) return reply(401, { error: 'Bitte anmelden' });
  let only = null;
  try {
    const raw = await req.text();
    if (raw.length > 1000) throw 0;
    only = (raw ? JSON.parse(raw) : {})?.calendar ?? null;
    if (only !== null && !UUID.test(only)) throw 0;
  } catch { return reply(400, { error: 'Ungültige Anfrage' }); }

  let cals;
  try {
    const asUser = client(env.url, { apikey, Authorization: auth }, fetcher);
    cals = await asUser(`hh_calendars?deleted_at=is.null${only ? `&id=eq.${only}` : ''}&select=id,household_id,member_id,last_sync_at,last_error,updated_at&limit=20`);
  } catch (e) {
    return e.status === 401 || e.status === 403 ? reply(401, { error: 'Bitte neu anmelden' }) : reply(502, { error: 'Datenbank nicht erreichbar' });
  }
  // Frisch abgerufene Kalender überspringen; updated_at zählt auch Fehlversuche, damit nichts im Sekundentakt läuft
  const due = cals.filter((c) => (!c.last_sync_at && !c.last_error) || now - Date.parse(c.updated_at) > (only ? 20000 : FRESH));
  if (!due.length) return reply(200, { calendars: [] });

  const admin = client(env.url, env.secret.startsWith('sb_') ? { apikey: env.secret } : { apikey: env.secret, Authorization: `Bearer ${env.secret}` }, fetcher);
  const calendars = [];
  try {
    const secrets = new Map((await admin(`hh_calendar_secrets?calendar_id=in.(${due.map((c) => c.id).join(',')})&select=calendar_id,url`)).map((r) => [r.calendar_id, r.url]));
    for (const c of due) {
      let res, patch;
      try {
        if (!secrets.has(c.id)) throw new UserError('Für diesen Kalender fehlt der Link. Bitte neu verbinden.');
        res = { id: c.id, events: await syncOne(c, secrets.get(c.id), admin, fetcher, now) };
        patch = { last_sync_at: new Date(now).toISOString(), last_error: null };
      } catch (e) {
        if (!(e instanceof UserError)) console.error('ics-sync', e.message); // enthält nur Tabelle und Status
        res = { id: c.id, error: e instanceof UserError ? e.message : 'Termine konnten nicht gespeichert werden.' };
        patch = { last_error: res.error };
      }
      await admin(`hh_calendars?id=eq.${c.id}`, { method: 'PATCH', body: patch, prefer: 'return=minimal' });
      calendars.push(res);
    }
  } catch (e) {
    console.error('ics-sync', e.message);
    return reply(500, { error: 'Der Kalender-Dienst ist nicht richtig eingerichtet.' });
  }
  return reply(200, { calendars });
}

if (globalThis.Deno?.serve) {
  const get = (k) => globalThis.Deno.env.get(k);
  let secret = get('SUPABASE_SERVICE_ROLE_KEY') || '';
  try { secret = JSON.parse(get('SUPABASE_SECRET_KEYS')).default || secret; } catch { /* Projekt mit altem Schlüssel */ }
  globalThis.Deno.serve((req) => handle(req, { url: get('SUPABASE_URL'), secret }));
}
