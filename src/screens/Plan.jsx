import { useState } from 'preact/hooks';
import { Screen, Seg, Icon, attempt } from '../parts/ui.jsx';
import { CheckRow, personClass, whoText, Sep } from './common.jsx';
import { alive, memberById } from '../lib/store.js';
import { completeTodo } from '../lib/actions.js';
import { today, dueText, diffDays, weekStart, addDays, shortDate } from '../lib/dates.js';

function repeatText(x) {
  if (x.repeat_kind === 'flex') return `Ca. alle ${x.every_days} Tage`;
  if (x.repeat_kind === 'fixed') {
    const d = (x.weekdays || []).map((n) => ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'][n - 1]).join(', ');
    return x.every_weeks > 1 ? `Alle ${x.every_weeks} Wochen ${d}` : `Jeden ${d}`;
  }
  return 'Einmalig';
}

export function Plan({ s, active, openTask, openTodo, newItem }) {
  const [view, setView] = useState('plan');
  const [order, setOrder] = useState('due');
  const t = today();
  const tasks = alive(s.rows.hh_tasks);
  const total = tasks.filter((x) => !x.paused);
  const ws = weekStart(t), we = addDays(ws, 6), nws = addDays(ws, 7), nwe = addDays(ws, 13);

  let groups;
  if (order === 'due') {
    const g = [['Überfällig', []], ['Heute', []], ['Diese Woche', []], ['Nächste Woche', []], ['Später', []], ['Pausiert', []]];
    for (const x of tasks.slice().sort((a, b) => (a.next_due || '9').localeCompare(b.next_due || '9'))) {
      const d = x.next_due;
      const i = x.paused ? 5 : !d ? 4 : d < t ? 0 : d === t ? 1 : d <= we ? 2 : d >= nws && d <= nwe ? 3 : 4;
      g[i][1].push(x);
    }
    groups = g.filter(([, l]) => l.length);
  } else {
    const m = new Map();
    for (const x of tasks.slice().sort((a, b) => a.title.localeCompare(b.title))) {
      const k = x.area || 'Ohne Bereich';
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(x);
    }
    groups = [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }

  // Wochenlast pro Person (Minuten, was diese Woche fällig ist)
  const load = new Map();
  for (const x of total) if (x.next_due && x.next_due <= we && x.member_id) load.set(x.member_id, (load.get(x.member_id) || 0) + x.duration_min);
  const loadText = [...load.entries()].map(([id, n]) => `${memberById(id, s)?.display_name} ${n} min`).join(', ');

  const todos = alive(s.rows.hh_todos);
  const openTodos = todos.filter((x) => !x.done_at).sort((a, b) => (a.due_date || '9').localeCompare(b.due_date || '9'));
  const doneTodos = todos.filter((x) => x.done_at).sort((a, b) => b.done_at.localeCompare(a.done_at)).slice(0, 10);

  return (
    <Screen id="s-plan" title={view === 'plan' ? 'Haushaltsplan' : 'To-dos'} active={active}
      sub={view === 'plan' ? `${total.length} Aufgaben${loadText ? ' · diese Woche: ' + loadText : ''}` : `${openTodos.length} offen`}
      actions={<button class="icon-btn" data-new onClick={() => newItem(view === 'plan' ? 'rec' : 'once')} aria-label="Neu"><Icon n="plus" /></button>}>
      <div class="content">
        <Seg label="Ansicht" value={view} onChange={setView} options={[['plan', 'Haushaltsplan'], ['todos', 'To-dos']]} />
        {view === 'plan' && (
          <>
            {tasks.length > 0 && <Seg label="Sortierung" value={order} onChange={setOrder} options={[['due', 'Nach Fälligkeit'], ['area', 'Nach Bereich']]} />}
            {!tasks.length && (
              <div class="list"><div class="row plain"><div class="body"><div class="t">Noch keine Aufgaben</div>
                <div class="m">Der Kühlschrank-Plan kommt automatisch vom PC, sobald dort Gspusi verbunden ist. Oder lege mit + selbst Aufgaben an.</div></div></div></div>
            )}
            {groups.map(([name, list]) => (
              <div key={name}>
                <div class="group-h"><span>{name}</span><b>{list.length}</b></div>
                <div class="list plan-list">
                  {list.map((x) => {
                    const late = x.next_due && x.next_due < t;
                    const soon = x.next_due && !late && diffDays(x.next_due, t) <= 1;
                    return (
                      <div key={x.id} class={`row tap ${personClass(x.member_id, s)}`} role="button" tabindex="0" onClick={() => openTask(x)} onKeyDown={(e) => e.key === 'Enter' && openTask(x)}>
                        <i class="dot" style={{ margin: '0 4px 0 2px' }} />
                        <div class="body"><div class="t">{x.title}</div>
                          <div class="m"><span>{whoText(x, s)}</span><Sep /><span>{repeatText(x)}</span><Sep /><span>{x.duration_min} min</span></div></div>
                        {x.paused ? <span class="time">pausiert</span> : late ? <span class={`pill ${diffDays(t, x.next_due) > 2 ? 'bad' : 'warn'}`}>{dueText(x.next_due, t)}</span>
                          : soon ? <span class="pill">{dueText(x.next_due, t)}</span> : <span class="time">{dueText(x.next_due, t)}</span>}
                        <Icon n="chev" cls="i chev" />
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </>
        )}
        {view === 'todos' && (
          <>
            <div>
              <div class="group-h"><span>Offen</span><b>{openTodos.length}</b></div>
              <div class="list">
                {!openTodos.length && <div class="row plain"><div class="body"><div class="t">Keine offenen To-dos</div><div class="m">Mit + legst du eins an.</div></div></div>}
                {openTodos.map((x) => (
                  <CheckRow key={x.id} pClass={personClass(x.member_id, s)} title={x.title} onOpen={() => openTodo(x)}
                    onToggle={() => attempt(() => completeTodo(x), `Erledigt: ${x.title}`)}
                    meta={<><span class="who"><i class="dot" />{memberById(x.member_id, s)?.display_name || 'Egal wer'}</span>{x.duration_min && <><Sep /><span>{x.duration_min} min</span></>}</>}
                    right={x.due_date ? <span class={x.due_date < t ? 'pill warn' : 'time'}>{x.due_date < t ? dueText(x.due_date, t) : shortDate(x.due_date)}</span> : null} />
                ))}
              </div>
            </div>
            {doneTodos.length > 0 && (
              <div>
                <div class="group-h"><span>Zuletzt erledigt</span></div>
                <div class="list">{doneTodos.map((x) => (
                  <div key={x.id} class={`row plain done ${personClass(x.member_id, s)}`}><i class="dot" /><div class="body"><div class="t">{x.title}</div></div><span class="time">{shortDate(x.done_at.slice(0, 10))}</span></div>
                ))}</div>
              </div>
            )}
          </>
        )}
      </div>
    </Screen>
  );
}
