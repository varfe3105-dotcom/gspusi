// Schlaf eintragen: so wie ihn die Apple Watch morgens zeigt
import { useEffect, useState } from 'preact/hooks';
import { Sheet, Chips, attempt } from './ui.jsx';
import { saveSleep, removeSleep, useSport } from '../lib/sport.js';
import Recovery from '../lib/recovery.js';
import { today } from '../lib/dates.js';

const form = (day, e = {}) => ({ day, bed: e.bed || '', wake: e.wake || '', awake: e.awake ?? '', wakes: e.wakes ?? '', score: e.score ?? '', feel: e.feel ?? null, rhr: e.rhr ?? '', hrv: e.hrv ?? '' });
const NUM = [['score', 'Schlafscore', '0–100'], ['wakes', 'Wie oft aufgewacht', 'z. B. 2'], ['awake', 'Wach gelegen (min)', 'z. B. 20']];
const VIT = [['rhr', 'Ruhepuls (bpm)', 'z. B. 52'], ['hrv', 'HRV (ms)', 'z. B. 55']];

export function SleepSheet({ day, onClose }) {
  const p = useSport();
  const [f, setF] = useState(form(today()));
  const [busy, setBusy] = useState(false);
  const entry = (d) => (p.log[d] && !p.log[d].gone ? p.log[d] : undefined);
  useEffect(() => { if (day) setF(form(day, entry(day))); }, [day]);
  const up = (k) => (e) => { const v = e.currentTarget.value; setF((o) => ({ ...o, [k]: v })); };
  const prev = Recovery.live(p.log).filter((e) => e.day < f.day && e.bed).pop();
  const min = Recovery.sleepMin({ ...f, awake: +f.awake || 0 });
  const go = async (fn, text) => {
    if (busy) return;
    setBusy(true);
    const ok = await attempt(async () => { await fn(); return true; }, text);
    setBusy(false);
    if (ok) onClose();
  };
  const num = ([k, l, ph]) => (
    <div key={k} class="row plain"><label for={`sl-${k}`}>{l}</label>
      <input id={`sl-${k}`} class="native-sel sl-num" type="text" inputmode="numeric" maxlength="3" placeholder={ph} value={f[k]} onInput={up(k)} /></div>
  );
  return (
    <Sheet open={!!day} title="Schlaf" onClose={onClose} onDone={() => go(() => saveSleep(f), 'Schlaf gespeichert')} doneLabel="Speichern" doneDisabled={busy}>
      <div>
        <div class="list form">
          <div class="row plain"><label for="sl-day">Aufgewacht am</label><input id="sl-day" type="date" class="native-sel" max={today()} value={f.day}
            onInput={(e) => { const d = e.currentTarget.value; if (d && d <= today()) setF(form(d, entry(d))); }} /></div>
          <div class="row plain"><label for="sl-bed">Ins Bett</label><input id="sl-bed" type="time" class="native-sel" value={f.bed} onInput={up('bed')} /></div>
          <div class="row plain"><label for="sl-wake">Aufgewacht um</label><input id="sl-wake" type="time" class="native-sel" value={f.wake} onInput={up('wake')} /></div>
        </div>
        {min ? <div class="foot">Das sind {Recovery.dur(min)} Schlaf.</div>
          : prev && !f.bed && <button type="button" class="link sl-prev" onClick={() => setF((o) => ({ ...o, bed: prev.bed, wake: prev.wake }))}>Zeiten wie zuletzt ({prev.bed} bis {prev.wake})</button>}
      </div>
      <div>
        <div class="group-h"><span>Wie fühlst du dich?</span></div>
        <Chips label="Wie fühlst du dich?" value={f.feel} onChange={(k) => setF((o) => ({ ...o, feel: o.feel === k ? null : k }))} options={Recovery.FEEL.slice(1).map((l, i) => [i + 1, l])} />
      </div>
      <div>
        <div class="group-h"><span>Von der Apple Watch</span></div>
        <div class="list form">{NUM.map(num)}</div>
        <div class="foot">Steht in der Health-App unter „Schlaf“. Alles ist freiwillig. Je mehr du einträgst, desto genauer wird die Erholung.</div>
      </div>
      <details class="sl-more" open={!!(f.rhr || f.hrv)}><summary>Ruhepuls und HRV</summary><div class="list form">{VIT.map(num)}</div></details>
      {entry(f.day) && <div class="list"><button type="button" class="row plain tap danger-text" disabled={busy} onClick={() => go(() => removeSleep(f.day), 'Nacht gelöscht')}>Diese Nacht löschen</button></div>}
    </Sheet>
  );
}
