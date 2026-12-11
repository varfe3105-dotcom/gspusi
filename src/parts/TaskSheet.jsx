// „Neue Aufgabe“ / Aufgabe bearbeiten. Einmalig = To-do, Wiederkehrend = Haushaltsplan.
import { useEffect, useRef, useState } from 'preact/hooks';
import { Sheet, Seg, Chips, Switch, Stepper, Icon, attempt } from './ui.jsx';
import { members, me, getStore } from '../lib/store.js';
import { saveTask, saveTodo, softDelete } from '../lib/actions.js';
import { today } from '../lib/dates.js';

const WINDOWS = [
  ['egal', 'egal', null],
  ['morgens', 'morgens', { from: '06:00', to: '12:00' }],
  ['nachmittags', 'nachmittags', { from: '12:00', to: '18:00' }],
  ['abends', 'abends', { from: '18:00', to: '22:00' }],
  ['wochenende', 'am Wochenende', { days: [6, 7] }],
];
const windowKey = (x) => {
  if (x?.window_days?.length === 2 && x.window_days.includes(6)) return 'wochenende';
  const w = WINDOWS.find(([, , v]) => v && v.from && x?.window_from?.startsWith(v.from));
  return w ? w[0] : 'egal';
};

function initial(edit, kind, date) {
  const s = getStore();
  if (edit?.type === 'task') {
    const x = edit.row;
    return { kind: x.repeat_kind === 'once' ? 'rec' : 'rec', title: x.title, area: x.area || '', repeat: x.repeat_kind === 'once' ? 'flex' : x.repeat_kind,
      everyDays: x.every_days || 7, weekdays: x.weekdays || [6], everyWeeks: x.every_weeks || 1,
      assign: x.assign_kind === 'any' ? 'any' : x.assign_kind === 'rotate' ? 'rotate' : x.member_id || 'any', memberId: x.member_id,
      duration: x.duration_min, win: windowKey(x), auto: x.auto_plan, nextDue: x.next_due || today(), paused: x.paused };
  }
  if (edit?.type === 'todo') {
    const x = edit.row;
    return { kind: 'once', title: x.title, date: x.due_date || '', assign: x.member_id || 'any', duration: x.duration_min || 15 };
  }
  return { kind: kind || 'rec', title: '', area: '', repeat: 'flex', everyDays: 7, weekdays: [6], everyWeeks: 1,
    assign: kind === 'once' ? me(s)?.id || 'any' : 'rotate', duration: 20, win: 'egal', auto: true, nextDue: today(), date: date || today(), paused: false };
}

export function TaskSheet({ open, edit, kind, date, onClose }) {
  const [f, setF] = useState(() => initial(edit, kind, date));
  const titleRef = useRef();
  useEffect(() => {
    if (!open) return;
    setF(initial(edit, kind, date));
    if (!edit) setTimeout(() => titleRef.current?.focus({ preventScroll: true }), 380);
  }, [open, edit, kind, date]);
  const set = (p) => setF((o) => ({ ...o, ...p }));
  const ms = members();
  const isEdit = !!edit;
  const once = f.kind === 'once';
  const people = ms.map((m) => [m.id, m.display_name]);

  const save = async () => {
    if (!f.title.trim()) return;
    const win = WINDOWS.find(([k]) => k === f.win)?.[2] || null;
    const r = once
      ? await attempt(() => saveTodo(f, edit?.type === 'todo' ? edit.row : null), isEdit ? null : `To-do angelegt: ${f.title.trim()}`)
      : await attempt(() => saveTask({ ...f, window: win }, edit?.type === 'task' ? edit.row : null), isEdit ? null : `Aufgabe angelegt: ${f.title.trim()}`);
    if (r) onClose();
  };
  const remove = async () => {
    const t = edit.type === 'task' ? 'hh_tasks' : 'hh_todos';
    if (await attempt(() => softDelete(t, edit.row.id), `Gelöscht: ${edit.row.title}`)) onClose();
  };
  const whoSentence = f.assign === 'rotate' ? 'die zuständige Person' : f.assign === 'any' ? 'jemand von euch' : ms.find((m) => m.id === f.assign)?.display_name || 'die Person';

  return (
    <Sheet open={open} title={isEdit ? (once ? 'To-do' : 'Aufgabe') : 'Neue Aufgabe'} onClose={onClose} onDone={save}
      doneLabel={isEdit ? 'Fertig' : 'Hinzufügen'} doneDisabled={!f.title.trim()}>
      <div class="field"><input ref={titleRef} value={f.title} onInput={(e) => set({ title: e.currentTarget.value })}
        onKeyDown={(e) => e.key === 'Enter' && save()} placeholder="Was ist zu tun?" aria-label="Titel" maxlength="120" autocomplete="off" enterkeyhint="done" /></div>
      {!isEdit && <Seg label="Art" value={f.kind} onChange={(k) => set({ kind: k })} options={[['once', 'Einmalig'], ['rec', 'Wiederkehrend']]} />}
      <div>
        <div class="group-h"><span>Wer</span></div>
        <div class="list form"><div class="row plain">
          <Chips label="Zuständig" value={f.assign} onChange={(k) => set({ assign: k })}
            options={[...people, ...(once ? [] : [['rotate', 'Abwechselnd']]), ['any', 'Egal']]} />
        </div></div>
      </div>
      <div>
        <div class="group-h"><span>Wann</span></div>
        <div class="list form">
          {once ? (
            <div class="row plain"><label for="ts-date">Datum</label>
              <input id="ts-date" type="date" class="native-sel" value={f.date} onInput={(e) => set({ date: e.currentTarget.value })} /></div>
          ) : (
            <>
              <div class="row plain"><label>Wiederholung</label>
                <Seg label="Wiederholung" style={{ width: '180px' }} value={f.repeat} onChange={(k) => set({ repeat: k })} options={[['fixed', 'Fest'], ['flex', 'Flexibel']]} /></div>
              {f.repeat === 'flex' ? (
                <div class="row plain"><label>Ca. alle</label>
                  <Stepper label="Tage" value={f.everyDays} unit="Tage" step={f.everyDays >= 28 ? 7 : 1} min={1} max={365} onChange={(v) => set({ everyDays: v })} /></div>
              ) : (
                <>
                  <div class="row plain"><label>Jeden</label>
                    <Chips multi label="Wochentage" value={f.weekdays} onChange={(v) => set({ weekdays: v.length ? v : f.weekdays })}
                      options={['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map((d, i) => [i + 1, d])} /></div>
                  <div class="row plain"><label>Alle</label>
                    <Stepper label="Wochen" value={f.everyWeeks} unit={f.everyWeeks === 1 ? 'Woche' : 'Wochen'} step={1} min={1} max={12} onChange={(v) => set({ everyWeeks: v })} /></div>
                </>
              )}
              <div class="row plain"><label for="ts-next">{isEdit ? 'Nächstes Mal' : 'Zum ersten Mal'}</label>
                <input id="ts-next" type="date" class="native-sel" value={f.nextDue} onInput={(e) => set({ nextDue: e.currentTarget.value })} /></div>
              <div class="row plain"><label for="ts-win">Zeitfenster</label>
                <select id="ts-win" class="native-sel" value={f.win} onChange={(e) => set({ win: e.currentTarget.value })}>
                  {WINDOWS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </select></div>
            </>
          )}
          <div class="row plain"><label>Dauer</label>
            <Stepper label="Minuten" value={f.duration} unit="min" step={5} min={5} max={600} onChange={(v) => set({ duration: v })} /></div>
          {!once && <div class="row plain"><label id="ts-auto">Automatisch einplanen</label><Switch on={f.auto} labelledby="ts-auto" onChange={(v) => set({ auto: v })} /></div>}
          {!once && isEdit && <div class="row plain"><label id="ts-pause">Pausieren</label><Switch on={f.paused} labelledby="ts-pause" onChange={(v) => set({ paused: v })} /></div>}
        </div>
        {!once && <div class="foot">{f.auto ? `Gspusi plant die Aufgabe ein, wenn ${whoSentence} Zeit hat (sobald die automatische Planung fertig ist).` : 'Erscheint am Fälligkeitstag, ohne feste Uhrzeit.'}</div>}
      </div>
      {!once && (
        <div class="list form"><div class="row plain"><label for="ts-area">Bereich</label>
          <input id="ts-area" class="native-sel" value={f.area} maxlength="40" placeholder="z. B. Küche" onInput={(e) => set({ area: e.currentTarget.value })} /></div></div>
      )}
      {isEdit && <button type="button" class="btn danger" onClick={remove}><Icon n="trash" />Löschen</button>}
    </Sheet>
  );
}
