// Arbeitszeiten einer Person: Wochenmuster (auch zwei Wochen im Wechsel) und Ausnahmen wie Urlaub
import { useEffect, useState } from 'preact/hooks';
import { Sheet, Seg, Chips, Switch, Icon, attempt } from './ui.jsx';
import { alive, memberById } from '../lib/store.js';
import { saveWork, addException, softDelete } from '../lib/actions.js';
import { toForm, weekIndex, checkException, rangeText, hhmm, EX_LABEL } from '../lib/work.js';
import { WD, WD_LONG, today, shortDate } from '../lib/dates.js';

const newEx = () => ({ kind: 'off', from: today(), to: today(), start: '08:00', end: '12:00', note: '' });

export function WorkSheet({ open, memberId, s, onClose }) {
  const [f, setF] = useState({ cycle: 1, weeks: [Array(7).fill(null)] });
  const [wk, setWk] = useState(0);
  const [ex, setEx] = useState(null);
  const [busy, setBusy] = useState(false);
  const m = memberById(memberId, s);
  const thisWeek = weekIndex(today()) % 2;
  useEffect(() => {
    if (!open) return;
    setF(toForm(s.rows.hh_work.filter((r) => r.member_id === memberId)));
    setWk(0);
    setEx(null);
  }, [open, memberId]);

  const idx = f.cycle === 2 ? (wk === 0 ? thisWeek : 1 - thisWeek) : 0;
  const days = f.weeks[idx];
  const setDay = (i, v) => setF((o) => ({ ...o, weeks: o.weeks.map((w, k) => (k === idx ? w.map((d, j) => (j === i ? v : d)) : w)) }));
  const firstOn = days.findIndex(Boolean);
  const differs = days.some((d) => d && (d.start !== days[firstOn].start || d.end !== days[firstOn].end));
  const setCycle = (n) => {
    if (n === f.cycle) return;
    setF((o) => ({ cycle: n, weeks: n === 2 ? [o.weeks[0], o.weeks[0].slice()] : [o.weeks[thisWeek]] }));
    setWk(0);
  };
  const list = alive(s.rows.hh_exceptions).filter((e) => e.member_id === memberId && e.day_to >= today()).sort((a, b) => a.day_from.localeCompare(b.day_from));

  const save = async () => {
    if (busy) return;
    setBusy(true);
    const ok = await attempt(async () => {
      if (ex) { await addException(memberId, checkException(ex)); setEx(null); } // offene Ausnahme nicht verlieren
      await saveWork(memberId, f);
      return true;
    }, 'Arbeitszeiten gespeichert');
    setBusy(false);
    if (ok) onClose();
  };
  const add = async () => {
    const ok = await attempt(async () => { await addException(memberId, checkException(ex)); return true; }, 'Ausnahme gespeichert');
    if (ok) setEx(null);
  };

  return (
    <Sheet open={open} title={`Arbeitszeiten ${m?.display_name || ''}`} onClose={onClose} onDone={save} doneLabel="Speichern" doneDisabled={busy}>
      <div class="work-top">
        <Seg label="Rhythmus" value={f.cycle} onChange={setCycle} options={[[1, 'Jede Woche'], [2, '2 Wochen im Wechsel']]} />
        {f.cycle === 2 && <Seg label="Welche Woche" value={wk} onChange={setWk} options={[[0, 'Diese Woche'], [1, 'Nächste Woche']]} />}
      </div>
      <div>
        <div class="group-h"><span>Arbeitstage</span></div>
        <div class="list form">
          {days.map((d, i) => (
            <div key={i} class="row plain work-day">
              <span class="work-wd">{WD[i]}</span>
              {d ? (
                <span class="work-times">
                  <input type="time" class="native-sel" value={d.start} aria-label={`${WD_LONG[i]} Beginn`} onInput={(e) => setDay(i, { ...d, start: e.currentTarget.value })} />
                  <span aria-hidden="true">–</span>
                  <input type="time" class="native-sel" value={d.end} aria-label={`${WD_LONG[i]} Ende`} onInput={(e) => setDay(i, { ...d, end: e.currentTarget.value })} />
                </span>
              ) : <span class="work-times">frei</span>}
              <span class="hide" id={`wd-${i}`}>{WD_LONG[i]} Arbeit</span>
              <Switch on={!!d} labelledby={`wd-${i}`} onChange={(v) => setDay(i, v ? { ...(days[firstOn] || { start: '08:00', end: '16:30' }) } : null)} />
            </div>
          ))}
        </div>
        {differs && <button type="button" class="link" onClick={() => setF((o) => ({ ...o, weeks: o.weeks.map((w, k) => (k === idx ? w.map((d) => (d ? { ...w[firstOn] } : null)) : w)) }))}>Alle Arbeitstage wie {WD_LONG[firstOn]}</button>}
      </div>
      <div>
        <div class="group-h"><span>Ausnahmen</span></div>
        <div class="list">
          {list.map((e) => (
            <div key={e.id} class="row plain"><div class="body">
              <div class="t">{EX_LABEL[e.kind]}{e.kind === 'hours' ? ` ${rangeText({ start: hhmm(e.start_time), end: hhmm(e.end_time) })}` : ''}</div>
              <div class="m">{e.day_from === e.day_to ? shortDate(e.day_from) : `${shortDate(e.day_from)} bis ${shortDate(e.day_to)}`}{e.note ? ` · ${e.note}` : ''}</div></div>
              <button type="button" class="icon-btn flat" aria-label={`${EX_LABEL[e.kind]} entfernen`} onClick={() => attempt(() => softDelete('hh_exceptions', e.id), 'Ausnahme entfernt')}><Icon n="trash" /></button></div>
          ))}
          {!list.length && !ex && <div class="row plain"><div class="body"><div class="m">Keine. Hier trägst du Urlaub, freie Tage oder abweichende Zeiten ein.</div></div></div>}
        </div>
        {!ex && <button type="button" class="link" onClick={() => setEx(newEx())}>Ausnahme hinzufügen</button>}
        {ex && (
          <div class="work-ex">
            <div class="list form">
              <div class="row plain"><Chips label="Art" value={ex.kind} onChange={(k) => setEx({ ...ex, kind: k })} options={Object.entries(EX_LABEL)} /></div>
              <div class="row plain"><label for="ex-from">Von</label><input id="ex-from" type="date" class="native-sel" value={ex.from}
                onInput={(e) => { const v = e.currentTarget.value; setEx({ ...ex, from: v, to: ex.to < v ? v : ex.to }); }} /></div>
              <div class="row plain"><label for="ex-to">Bis</label><input id="ex-to" type="date" class="native-sel" value={ex.to} min={ex.from} onInput={(e) => setEx({ ...ex, to: e.currentTarget.value })} /></div>
              {ex.kind === 'hours' && <div class="row plain"><label>Arbeit</label><span class="work-times">
                <input type="time" class="native-sel" value={ex.start} aria-label="Beginn" onInput={(e) => setEx({ ...ex, start: e.currentTarget.value })} /><span aria-hidden="true">–</span>
                <input type="time" class="native-sel" value={ex.end} aria-label="Ende" onInput={(e) => setEx({ ...ex, end: e.currentTarget.value })} /></span></div>}
              <div class="row plain"><label for="ex-note">Notiz</label><input id="ex-note" class="native-sel" value={ex.note} maxlength="80" placeholder="optional" onInput={(e) => setEx({ ...ex, note: e.currentTarget.value })} /></div>
            </div>
            <button type="button" class="btn soft" onClick={add}>Ausnahme speichern</button>
            <button type="button" class="link center" onClick={() => setEx(null)}>Doch nicht</button>
          </div>
        )}
      </div>
    </Sheet>
  );
}
