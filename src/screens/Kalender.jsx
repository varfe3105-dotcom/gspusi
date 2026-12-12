// Monatsansicht mit Arbeitszeiten, fälligen Aufgaben und To-dos. Tag/Woche mit Uhrzeiten kommen mit der
// automatischen Planung (Etappe 4), weil erst dann Aufgaben feste Zeiten bekommen.
import { useState } from 'preact/hooks';
import { Screen, Icon } from '../parts/ui.jsx';
import { personClass, whoText, EventRow } from './common.jsx';
import { alive, memberById, members, me } from '../lib/store.js';
import { workOn, rangeText, EX_LABEL } from '../lib/work.js';
import { eventsOn } from '../lib/events.js';
import { today, iso, parse, MONTHS, WD, WD_LONG, wdIndex } from '../lib/dates.js';

export function Kalender({ s, active, openTask, openTodo, newItem, openWork, openCalendar }) {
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
  const ev = (d) => eventsOn(d, s.rows.hh_busy, s.rows.hh_calendars);
  const byDay = new Map(cells.filter(Boolean).map((d) => [d, ev(d)]));
  const events = byDay.get(sel) || ev(sel);
  const noCal = !alive(s.rows.hh_calendars).some((c) => c.member_id === me(s)?.id);
  const list = on(sel);
  const people = members(s);
  const workers = (d) => people.map((m) => ({ m, w: workOn(d, m.id, s.rows.hh_work, s.rows.hh_exceptions) })).filter((x) => x.w.kind !== 'none');
  const sched = workers(sel);
  const noWork = !alive(s.rows.hh_work).length;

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
                <button key={d} aria-pressed={sel === d} class={d === t ? 'today' : ''} onClick={() => setSel(d)}
                  aria-label={[`${parse(d).getDate()}. ${MONTHS[m - 1]}`, ...workers(d).map((x) => `${x.m.display_name} ${x.w.kind === 'work' ? 'arbeitet' : 'hat frei'}`), ...(byDay.get(d).length ? [`${byDay.get(d).length} ${byDay.get(d).length === 1 ? 'Termin' : 'Termine'}`] : [])].join(', ')}>
                  <b>{parse(d).getDate()}</b>
                  <span class="wbars">{workers(d).filter((x) => x.w.kind === 'work').map((x) => <i key={x.m.id} class={personClass(x.m.id, s)} />)}</span>
                  <span class="dots">{[...new Set([...byDay.get(d).flatMap((e) => e.members), ...on(d).map((e) => e.x.member_id)].map((id) => personClass(id, s)))].slice(0, 3).map((c) => <i key={c} class={c} />)}</span>
                </button>
              ) : <span key={'e' + i} class="out" />)}
            </div>
          </div>
          <button class="btn soft" onClick={() => { setMonth(t.slice(0, 7)); setSel(t); }}>Heute</button>
        </div>
        <div class="col">
          {(sched.length > 0 || noWork) && <div>
            <div class="group-h"><span>Arbeit</span></div>
            <div class="list">
              {sched.map(({ m: p, w }) => (
                <button key={p.id} class={`row plain tap wide ${personClass(p.id, s)}`} onClick={() => openWork(p.id)}>
                  <i class="dot" /><div class="body"><div class="t">{p.display_name}</div>{(w.note || w.changed) && <div class="m">{w.note || 'Andere Zeiten als sonst'}</div>}</div>
                  <span class="time">{w.kind === 'work' ? w.shifts.map(rangeText).join(', ') : EX_LABEL[w.kind]}</span></button>
              ))}
              {noWork && <button class="row plain tap wide" onClick={() => openWork(me(s)?.id)}><div class="body"><div class="t">Arbeitszeiten eintragen</div><div class="m">Einmal festlegen, gilt dann jede Woche</div></div><Icon n="chev" cls="i chev" /></button>}
            </div>
          </div>}
          {(events.length > 0 || noCal) && <div>
            <div class="group-h"><span>Termine</span><b>{events.length || ''}</b></div>
            <div class="list">
              {events.map((e) => <EventRow key={e.key} e={e} s={s} />)}
              {noCal && <button class="row plain tap wide" onClick={openCalendar}><div class="body"><div class="t">Kalender verbinden</div><div class="m">Deine Termine von Google oder Apple anzeigen</div></div><Icon n="chev" cls="i chev" /></button>}
            </div>
          </div>}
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
            <div class="foot">Striche zeigen, wer arbeitet, Punkte, was ansteht. Termine änderst du in deiner Kalender-App.</div>
          </div>
        </div>
      </div>
    </Screen>
  );
}
