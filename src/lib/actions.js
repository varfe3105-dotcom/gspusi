// Fachliche Aktionen (Abhaken, Einkaufsliste, Aufgaben speichern)
import { insert, update, reloadRow, getStore, me, alive } from './store.js';
import { parseList, addQty, sectionFor, sameItem } from './parse.js';
import { today } from './dates.js';
import { toRows, diffRows } from './work.js';

const now = () => new Date().toISOString();

// Aufgabe erledigen → Eintrag im Erledigt-Protokoll; nächste Fälligkeit rechnet der Server.
export async function completeTask(task) {
  const m = me();
  const c = await insert('hh_completions', { task_id: task.id, member_id: m.id, minutes: task.duration_min });
  await reloadRow('hh_tasks', task.id);
  return async () => {
    await update('hh_completions', c.id, { deleted_at: now() });
    await reloadRow('hh_tasks', task.id);
  };
}

export async function completeTodo(todo) {
  const m = me();
  await update('hh_todos', todo.id, { done_at: now(), done_by: m.id });
  const c = await insert('hh_completions', { todo_id: todo.id, member_id: m.id, minutes: todo.duration_min || 0 });
  return async () => {
    await update('hh_todos', todo.id, { done_at: null, done_by: null });
    await update('hh_completions', c.id, { deleted_at: now() });
  };
}

// Wurde die Aufgabe heute schon erledigt? (für die „erledigt“-Zeilen in Heute)
export function doneToday(s = getStore()) {
  const t = today();
  const res = new Map();
  for (const c of alive(s.rows.hh_completions)) {
    if (!c.task_id) continue;
    const d = new Date(c.done_at || c.created_at);
    const local = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if (local === t) res.set(c.task_id, c);
  }
  return res;
}

// ---- Einkaufsliste ----
// listId leer = normaler Einkauf. Die Spalte list_id wird nur mitgeschickt, wenn es um eine eigene Liste geht.
const inList = (listId) => (x) => (x.list_id || null) === (listId || null);
const target = (listId) => (listId ? { list_id: listId } : {});

export async function addShopping(text, listId) {
  const [it] = parseList(text);
  if (!it) return null;
  const open = alive(getStore().rows.hh_shopping).filter((x) => !x.done_at && inList(listId)(x));
  const ex = open.find((x) => sameItem(x.text, it.text));
  if (ex) {
    if (it.qty) await update('hh_shopping', ex.id, { qty: addQty(ex.qty || '', it.qty) });
    return { merged: true, item: ex };
  }
  return { merged: false, item: await insert('hh_shopping', { text: it.text, qty: it.qty || null, section: it.section, ...target(listId) }) };
}

export async function addShoppingList(items, listId) {
  const s = getStore();
  for (const it of items) {
    const ex = it.existingId && s.rows.hh_shopping.find((x) => x.id === it.existingId);
    if (ex) {
      if (it.qty) await update('hh_shopping', ex.id, { qty: addQty(ex.qty || '', it.qty) });
    } else {
      await insert('hh_shopping', { text: it.text, qty: it.qty || null, section: it.section || sectionFor(it.text), ...target(listId) });
    }
  }
}

export function toggleShopping(item) {
  const m = me();
  return item.done_at ? update('hh_shopping', item.id, { done_at: null, done_by: null }) : update('hh_shopping', item.id, { done_at: now(), done_by: m.id });
}

export async function clearDoneShopping(listId) {
  const done = alive(getStore().rows.hh_shopping).filter((x) => x.done_at && inList(listId)(x));
  const stamp = now();
  await Promise.all(done.map((x) => update('hh_shopping', x.id, { deleted_at: stamp })));
  return async () => Promise.all(done.map((x) => update('hh_shopping', x.id, { deleted_at: null })));
}

export function saveList(name, existing) {
  const row = { name: name.trim().slice(0, 40) };
  return existing ? update('hh_lists', existing.id, row) : insert('hh_lists', row);
}
// Nur die Liste wird ausgeblendet, die Artikel bleiben daran hängen: So geht „Rückgängig“ ohne Verlust.
export async function removeList(list) {
  await update('hh_lists', list.id, { deleted_at: now() });
  return () => update('hh_lists', list.id, { deleted_at: null });
}

// ---- Aufgaben und To-dos speichern (aus dem Sheet) ----
export async function saveTask(form, existing) {
  const row = {
    title: form.title.trim(),
    area: form.area?.trim() || null,
    duration_min: form.duration,
    repeat_kind: form.repeat,
    every_days: form.repeat === 'flex' ? form.everyDays : null,
    weekdays: form.repeat === 'fixed' ? form.weekdays : null,
    every_weeks: form.everyWeeks || 1,
    assign_kind: form.assign === 'rotate' ? 'rotate' : form.assign === 'any' ? 'any' : 'fixed',
    member_id: form.assign === 'any' ? null : form.assign === 'rotate' ? (form.memberId || me().id) : form.assign,
    window_from: form.window?.from || null,
    window_to: form.window?.to || null,
    window_days: form.window?.days || null,
    auto_plan: form.auto,
    next_due: form.nextDue || today(),
    paused: !!form.paused,
  };
  return existing ? update('hh_tasks', existing.id, row) : insert('hh_tasks', row);
}

export async function saveTodo(form, existing) {
  const row = {
    title: form.title.trim(),
    due_date: form.date || null,
    member_id: form.assign === 'any' || form.assign === 'rotate' ? null : form.assign,
    duration_min: form.duration || null,
  };
  return existing ? update('hh_todos', existing.id, row) : insert('hh_todos', row);
}

// ---- Arbeitszeiten ----
export async function saveWork(memberId, form) {
  const mine = getStore().rows.hh_work.filter((r) => r.member_id === memberId);
  const d = diffRows(mine, toRows(form));
  const stamp = now();
  // erst anlegen und ändern, dann entfernen: bricht die Verbindung ab, geht nichts verloren
  await Promise.all([...d.insert.map((r) => insert('hh_work', { member_id: memberId, ...r })), ...d.patch.map((p) => update('hh_work', p.id, p.patch))]);
  await Promise.all(d.remove.map((id) => update('hh_work', id, { deleted_at: stamp })));
}
export const addException = (memberId, row) => insert('hh_exceptions', { member_id: memberId, ...row });

export const softDelete = (t, id) => update(t, id, { deleted_at: now() });
