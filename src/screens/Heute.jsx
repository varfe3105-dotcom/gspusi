import { useState } from 'preact/hooks';
import { Screen, Seg, Icon, attempt } from '../parts/ui.jsx';
import { eventsOn } from '../lib/events.js';
import { splitShopping } from '../lib/lists.js';
import { SportRow } from './Sport.jsx';
import { CheckRow, EventRow, personClass, whoText, Sep } from './common.jsx';
import { alive, me, members, update, reloadRow } from '../lib/store.js';
import { completeTask, completeTodo, doneToday } from '../lib/actions.js';
import { today, longDate, dueText, addDays, diffDays } from '../lib/dates.js';

export function Heute({ s, active, go, openTask, openTodo, newItem, openSettings }) {
  const [who, setWho] = useState('me');
  const t = today();
  const my = me(s);
  const others = members(s).filter((m) => m.id !== my?.id);
  const other = others[0];
  const fits = (row) => who === 'all' || (who === 'me' ? !row.member_id || row.member_id === my?.id : !row.member_id || row.member_id === other?.id);
  const tasks = alive(s.rows.hh_tasks).filter((x) => !x.paused && x.next_due && x.next_due <= t && fits(x)).sort((a, b) => a.next_due.localeCompare(b.next_due));
  const todos = alive(s.rows.hh_todos).filter((x) => !x.done_at && x.due_date && x.due_date <= t && fits(x));
  const events = eventsOn(t, s.rows.hh_busy, s.rows.hh_calendars).filter((e) => who === 'all' || e.members.includes(who === 'me' ? my?.id : other?.id));
  const doneMap = doneToday(s);
  const doneTasks = alive(s.rows.hh_tasks).filter((x) => doneMap.has(x.id) && fits(x));
  const doneTodos = alive(s.rows.hh_todos).filter((x) => x.done_at && x.done_at.startsWith(t) && fits(x));
  const mins = tasks.reduce((n, x) => n + x.duration_min, 0) + todos.reduce((n, x) => n + (x.duration_min || 0), 0);
  const open = tasks.length + todos.length;
  const tomorrow = alive(s.rows.hh_tasks).filter((x) => !x.paused && x.next_due === addDays(t, 1) && fits(x)).length;
  const { normal, lists } = splitShopping(s.rows.hh_shopping, s.rows.hh_lists);
  const shopOpen = normal.filter((x) => !x.done_at).length;
  const extra = lists.filter((l) => l.open).map((l) => `${l.list.name}: ${l.open}`);
  const week = alive(s.rows.hh_tasks).filter((x) => !x.paused && x.next_due && x.next_due > t && diffDays(x.next_due, t) <= 6 && fits(x)).sort((a, b) => a.next_due.localeCompare(b.next_due));

  const taskRow = (x, done) => (
    <CheckRow key={x.id} done={done} pClass={personClass(x.member_id, s)} title={x.title}
      onToggle={() => (done ? attempt(() => undoTask(x, doneMap)) : attempt(() => completeTask(x), `Erledigt: ${x.title}`))}
      onOpen={() => openTask(x)}
      meta={<><span class="who"><i class="dot" />{whoText(x, s)}</span><Sep /><span>{x.duration_min} min</span>{x.area && <><Sep /><span>{x.area}</span></>}</>}
      right={done ? <span class="time">erledigt</span> : x.next_due < t ? <span class={`pill ${diffDays(t, x.next_due) > 2 ? 'bad' : 'warn'}`}>{dueText(x.next_due, t)}</span> : null} />
  );
  const todoRow = (x, done) => (
    <CheckRow key={x.id} done={done} pClass={personClass(x.member_id, s)} title={x.title}
      onToggle={() => attempt(() => (done ? undoTodo(x) : completeTodo(x)), done ? null : `Erledigt: ${x.title}`)}
      onOpen={() => openTodo(x)}
      meta={<><span class="who"><i class="dot" />{x.member_id ? (s.rows.hh_members.find((m) => m.id === x.member_id)?.display_name || '') : 'Egal wer'}</span><Sep /><span>To-do</span>{x.duration_min && <><Sep /><span>{x.duration_min} min</span></>}</>}
      right={x.due_date < t && !done ? <span class="pill warn">{dueText(x.due_date, t)}</span> : done ? <span class="time">erledigt</span> : null} />
  );

  return (
    <Screen id="s-heute" title="Heute" sub={longDate(t)} active={active}
      actions={<>
        <button class="icon-btn" onClick={openSettings} aria-label="Einstellungen"><Icon n="gear" /></button>
        <button class="icon-btn" data-new onClick={newItem} aria-label="Neue Aufgabe"><Icon n="plus" /></button>
      </>}>
      <div class="content split">
        <div class="col">
          <Seg label="Wessen Aufgaben" value={who} onChange={setWho}
            options={[['me', 'Ich'], ['other', other?.display_name || 'Partner'], ['all', 'Alle']]} />
          {events.length > 0 && <div>
            <div class="group-h"><span>Termine</span><b>{events.length}</b></div>
            <div class="list">{events.map((e) => <EventRow key={e.key} e={e} s={s} />)}</div>
          </div>}
          <div>
            <div class="group-h"><span>Aufgaben</span><b>{open ? `${open} offen · ${mins} min` : ''}</b></div>
            <div class="list">
              {!open && !doneTasks.length && !doneTodos.length && (
                <div class="row plain"><div class="body"><div class="t">Für heute ist nichts fällig.</div>
                  <div class="m">{tomorrow ? `Morgen ${tomorrow === 1 ? 'ist 1 Aufgabe' : `sind ${tomorrow} Aufgaben`} dran.` : 'Genieß den Tag.'}</div></div></div>
              )}
              {tasks.map((x) => taskRow(x, false))}
              {todos.map((x) => todoRow(x, false))}
              {doneTasks.map((x) => taskRow(x, true))}
              {doneTodos.map((x) => todoRow(x, true))}
            </div>
            {(open > 0) && <div class="foot">Tippen auf den Kreis oder nach links wischen zum Abhaken.</div>}
          </div>
        </div>
        <div class="col">
          <div class="list">
            <SportRow go={go} />
            <div class="row plain tap" role="button" tabindex="0" onClick={() => go('einkauf')} onKeyDown={(e) => e.key === 'Enter' && go('einkauf')}>
              <Icon n="cart" /><div class="body"><div class="t">Einkaufsliste</div><div class="m">{[shopOpen ? `${shopOpen} offen` : 'Alles eingekauft', ...extra].join(' · ')}</div></div>
              <Icon n="chev" cls="i chev" /></div>
          </div>
          {week.length > 0 && (
            <div>
              <div class="group-h"><span>Die nächsten Tage</span><b>{week.length}</b></div>
              <div class="list">
                {week.slice(0, 6).map((x) => (
                  <div key={x.id} class={`row plain tap ${personClass(x.member_id, s)}`} role="button" tabindex="0" onClick={() => openTask(x)}>
                    <i class="dot" /><div class="body"><div class="t">{x.title}</div><div class="m">{whoText(x, s)} · {x.duration_min} min</div></div>
                    <span class="time">{dueText(x.next_due, t)}</span></div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </Screen>
  );
}

async function undoTask(task, doneMap) {
  const c = doneMap.get(task.id);
  if (!c) return;
  await update('hh_completions', c.id, { deleted_at: new Date().toISOString() });
  await reloadRow('hh_tasks', task.id);
}
async function undoTodo(todo) {
  await update('hh_todos', todo.id, { done_at: null, done_by: null });
}
