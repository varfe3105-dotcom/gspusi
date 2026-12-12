// Termine aus den verbundenen Kalendern: reine Berechnungen (testbar)
import { parse, addDays, hm } from './dates.js';

const ms = (t) => (typeof t === 'number' ? t : Date.parse(t));

// Link grob prüfen, bevor er gesendet wird. Verbindlich prüft die Edge Function.
export function cleanLink(raw) {
  const v = String(raw || '').trim().replace(/^webcals?:\/\//i, 'https://');
  let u;
  try { u = new URL(v); } catch { throw new Error('Das ist kein gültiger Link. Bitte den ganzen Kalender-Link einfügen.'); }
  if (u.protocol !== 'https:') throw new Error('Der Link muss mit https:// oder webcal:// beginnen.');
  if (u.hostname === 'calendar.google.com' && !u.pathname.endsWith('.ics')) throw new Error('Das ist nicht der richtige Google-Link. Er muss auf .ics enden („Privatadresse im iCal-Format“).');
  if (u.hostname !== 'calendar.google.com' && !/(^|\.)icloud\.com$/.test(u.hostname) && !/^outlook\.(live|office|office365)\.com$/.test(u.hostname)) throw new Error('Nur Links von Google, Apple (iCloud) oder Outlook sind möglich.');
  return u.href;
}

// Termine eines Tages. Derselbe Termin in beiden Kalendern erscheint einmal, mit beiden Personen.
export function eventsOn(day, busy, calendars) {
  const from = parse(day).getTime(), to = parse(addDays(day, 1)).getTime();
  const live = new Set(calendars.filter((c) => !c.deleted_at).map((c) => c.id));
  const out = new Map();
  for (const r of busy) {
    if (r.deleted_at || (r.calendar_id && !live.has(r.calendar_id))) continue;
    const s = ms(r.starts_at), e = ms(r.ends_at);
    if (s >= to || e <= from) continue;
    const key = `${r.title}|${s}|${e}|${r.title === 'Belegt' ? r.member_id : ''}`;
    const x = out.get(key);
    if (x) { if (!x.members.includes(r.member_id)) x.members.push(r.member_id); continue; }
    out.set(key, { key, title: r.title, members: [r.member_id], start: s, end: e, allDay: !!r.all_day || (s <= from && e >= to), time: timeText(s, e, from, to, r.all_day) });
  }
  return [...out.values()].sort((a, b) => b.allDay - a.allDay || a.start - b.start || a.title.localeCompare(b.title));
}

function timeText(s, e, from, to, allDay) {
  if (allDay || (s <= from && e >= to)) return 'ganztägig';
  if (s < from) return `bis ${hm(e)}`;
  if (e > to) return `ab ${hm(s)}`;
  return e - s <= 60000 ? hm(s) : `${hm(s)}–${e === to ? '24:00' : hm(e)}`;
}

// „vor 5 min“, „vor 3 h“, „vor 2 Tagen“
export function agoText(iso, now = Date.now()) {
  if (!iso) return '';
  const m = Math.max(0, Math.round((now - Date.parse(iso)) / 60000));
  if (m < 1) return 'gerade eben';
  if (m < 60) return `vor ${m} min`;
  if (m < 48 * 60) return `vor ${Math.round(m / 60)} h`;
  return `vor ${Math.round(m / 1440)} Tagen`;
}
