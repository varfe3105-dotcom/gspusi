// Etappe 3: Monatsansicht mit fälligen Aufgaben und To-dos. Tag/Woche mit Uhrzeiten kommen mit der
// automatischen Planung (Etappe 4), weil erst dann Aufgaben feste Zeiten bekommen.
import { useState } from 'preact/hooks';
import { Screen, Icon } from '../parts/ui.jsx';
import { personClass, whoText } from './common.jsx';
import { alive, memberById } from '../lib/store.js';
import { today, iso, parse, MONTHS, WD, WD_LONG, wdIndex } from '../lib/dates.js';

export function Kalender({ s, active, openTask, openTodo, newItem }) {
  const t = today();
  const [month, setMonth] = useState(t.slice(0, 7));
  const [sel, setSel] = useState(t);
  const [y, m] = month.split('-').map(Number);
  const first = new Date(y, m - 1, 1);
  const startOff = (first.getDay() + 6) % 7;
  const days = new Date(y, m, 0).getDate();
  const cells = [];
  for (let i = 0; i < startOff; i++) cells.push(null);
  for (let d = 1; d <= days; d++) cells.push(iso(new Date(y, m - 1, d)));
  while (cells.length % 7) cells.push(null);

  // Was an einem Tag ansteht: Aufgaben mit next_due (Überfälliges zählt zu heute), To-dos mit Datum
  const tasks = alive(s.rows.hh_tasks).filter((x) => !x.paused && x.next_due);
  const todos = alive(s.rows.hh_todos).filter((x) => !x.done_at && x.due_date);
  const on = (d) => [
    ...tasks.filter((x) => x.next_due === d || (d === t && x.next_due < t)).map((x) => ({ kind: 'task', x })),
    ...todos.filter((x) => x.due_date === d || (d === t && x.due_date < t)).map((x) => ({ kind: 'todo', x })),
  ];
  const shift = (n) => {
    const d = new Date(y, m - 1 + n, 1);
    setMonth(iso(d).slice(0, 7));
  };
  const list = on(sel);

  return (
    <Screen id="s-kalender" title="Kalender" sub={`${MONTHS[m - 1]} ${y}`} active={active}
      actions={<button class="icon-btn" data-new onClick={() => newItem('once', sel)} aria-label="Neues To-do an diesem Tag"><Icon n="plus" /></button>}>
      <div class="content split">
        <div class="col">
          <div class="mon">
            <div class="mon-top">
              <button class="icon-btn flat" onClick={() => shift(-1)} aria-label="Vormonat"><Icon n="chev" cls="i flip" /></button>
              <b>{MONTHS[m - 1]}</b>
              <button class="icon-btn flat" onClick={() => shift(1)} aria-label="Nächster Monat"><Icon n="chev" /></button>
            </div>
            <div class="mwd">{WD.map((d) => <span key={d}>{d}</span>)}</div>
            <div class="mgrid">
              {cells.map((d, i) => d ? (
                <button key={d} aria-pressed={sel === d} class={d === t ? 'today' : ''} onClick={() => setSel(d)} aria-label={`${parse(d).getDate()}. ${MONTHS[m - 1]}`}>
                  <b>{parse(d).getDate()}</b>
                  <span class="dots">{[...new Set(on(d).map((e) => personClass(e.x.member_id, s)))].slice(0, 3).map((c) => <i key={c} class={c} />)}</span>
                </button>
              ) : <span key={'e' + i} class="out" />)}
            </div>
          </div>
          <button class="btn soft" onClick={() => { setMonth(t.slice(0, 7)); setSel(t); }}>Heute</button>
        </div>
        <div class="col">
          <div>
            <div class="group-h"><span>{WD_LONG[wdIndex(sel)]}, {parse(sel).getDate()}. {MONTHS[parse(sel).getMonth()]}</span><b>{list.length || ''}</b></div>
            <div class="list">
              {!list.length && <div class="row plain"><div class="body"><div class="t">Nichts fällig</div></div></div>}
              {list.map(({ kind, x }) => (
                <div key={x.id} class={`row plain tap ${personClass(x.member_id, s)}`} role="button" tabindex="0" onClick={() => (kind === 'task' ? openTask(x) : openTodo(x))}>
                  <i class="dot" /><div class="body"><div class="t">{x.title}</div>
                    <div class="m">{kind === 'task' ? `${whoText(x, s)} · ${x.duration_min} min` : `To-do · ${memberById(x.member_id, s)?.display_name || 'Egal wer'}`}</div></div>
                  <Icon n="chev" cls="i chev" /></div>
              ))}
            </div>
            <div class="foot">Uhrzeiten, Arbeitszeiten und eure Kalender kommen mit der automatischen Planung.</div>
          </div>
        </div>
      </div>
    </Screen>
  );
}
