// Verbundene Kalender (Google, Apple, Outlook): verbinden, aktualisieren, entfernen.
// Der geheime Link geht direkt in hh_calendar_secrets und wird in der App nirgends behalten.
// Abgerufen wird er nur von der Edge Function „ics-sync“.
import { supabase } from './supabase.js';
import { getStore, insert, update, reloadBusy, alive, message } from './store.js';

const STALE = 15 * 60000;

// → { events } oder Fehler mit verständlichem Text
async function sync(id) {
  if (getStore().demo) return { events: 0 };
  const { data, error } = await supabase.functions.invoke('ics-sync', { body: { calendar: id } });
  if (error) {
    const status = error.context?.status;
    const own = await error.context?.json?.().catch(() => null);
    if (status === 404) throw new Error('Der Kalender-Dienst ist noch nicht eingerichtet.');
    throw new Error(own?.error || (status ? 'Der Kalender-Dienst antwortet nicht richtig.' : 'Keine Verbindung – bitte später nochmal'));
  }
  const r = data?.calendars?.find((c) => c.id === id);
  if (r?.error) throw new Error(r.error);
  return r || { events: null };
}

// Beim Öffnen der App: alles, was älter als 15 Minuten ist, still im Hintergrund aktualisieren
let running = false;
export async function syncStale() {
  const s = getStore();
  if (running || s.demo || !s.online || s.status !== 'ready') return;
  const due = alive(s.rows.hh_calendars).filter((c) => Date.now() - Date.parse(c.updated_at || 0) > STALE);
  if (!due.length) return;
  running = true;
  try {
    const r = await Promise.allSettled(due.map((c) => sync(c.id)));
    if (r.some((x) => x.status === 'fulfilled')) await reloadBusy();
  } finally { running = false; }
}

export async function refreshCalendar(id) {
  const r = await sync(id);
  await reloadBusy();
  return r;
}

export async function connectCalendar(memberId, name, url) {
  const cal = await insert('hh_calendars', { member_id: memberId, name });
  try {
    if (!getStore().demo) {
      const { error } = await supabase.from('hh_calendar_secrets').insert({ calendar_id: cal.id, url });
      if (error) throw new Error(message(error));
    }
    return await refreshCalendar(cal.id);
  } catch (e) {
    await removeCalendar(cal.id).catch(() => {}); // nichts Halbes zurücklassen
    throw e;
  }
}

export async function removeCalendar(id) {
  if (!getStore().demo) {
    // zuerst der geheime Link, dann der Kalender, dann die Termine
    const a = await supabase.from('hh_calendar_secrets').delete().eq('calendar_id', id);
    if (a.error) throw new Error(message(a.error));
  }
  const stamp = new Date().toISOString();
  await update('hh_calendars', id, { deleted_at: stamp });
  if (getStore().demo) return;
  const b = await supabase.from('hh_busy').update({ deleted_at: stamp }).eq('calendar_id', id).is('deleted_at', null);
  if (b.error) throw new Error(message(b.error));
  await reloadBusy();
}
