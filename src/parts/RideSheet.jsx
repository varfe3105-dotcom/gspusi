// Zusammenfassung einer Einheit: Zahlen, Minuten je Bereich, Bestwerte, Anstiege. Der PC rechnet, hier wird nur gezeigt.
import { Sheet } from './ui.jsx';
import { longDate } from '../lib/dates.js';

const WATT = ['#98989F', '#3B7FD0', '#3E9B63', '#D9932B', '#D9703A', '#D64A43', '#D0588F'];
const HEART = ['#98989F', '#3B7FD0', '#3E9B63', '#D9932B', '#D64A43'];
const de = (n, d = 1) => Number(n).toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d });
const clock = (s) => (s >= 3600 ? `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}` : String(Math.floor(s / 60))) + `:${String(s % 60).padStart(2, '0')}`;
const mins = (s) => { const m = Math.round(s / 60); return s > 0 && m < 1 ? '< 1 min' : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`; };

export function RideSheet({ ride, zones, onClose }) {
  const m = ride?.more;
  return (
    <Sheet open={!!m} title={ride?.name || 'Einheit'} onClose={onClose}>
      {m && <>
        <p class="rd-day">{ride.kind} · {longDate(ride.day)}</p>
        <div><dl class="rd-nums">{(m.nums || []).map(([l, v]) => <div key={l}><dt>{l}</dt><dd>{v}</dd></div>)}</dl></div>
        {m.w && <Zones title="Zeit in den Wattbereichen" unit=" W" sec={m.w} names={zones?.w} colors={WATT} />}
        {m.h && <Zones title="Zeit in den Pulsbereichen" unit="" sec={m.h} names={zones?.h} colors={HEART} />}
        {m.best?.length > 0 && <Facts title={ride.kind === 'Laufen' ? 'Schnellste Abschnitte' : 'Beste Watt'} rows={m.best} />}
        {m.climbs?.length > 0 && (
          <Facts title="Anstiege" rows={m.climbs.map(([km, up, grade, sec, w]) => [`${de(km)} km · ${up} Hm · ${de(grade)} %`, `${clock(sec)}${w ? ` · ${w} W` : ''}`])} />
        )}
        <p class="note">≈ rechnet dein PC selbst. Kurven und alle Einzelheiten siehst du dort im Life Organizer.</p>
      </>}
    </Sheet>
  );
}

const Facts = ({ title, rows }) => (
  <div><div class="group-h"><span>{title}</span></div>
    <div class="list">{rows.map(([l, v], i) => <div key={i} class="row plain"><div class="body"><div class="t">{l}</div></div><span class="time rd-v">{v}</span></div>)}</div></div>
);

function Zones({ title, unit, sec, names, colors }) {
  const total = sec.reduce((a, b) => a + b, 0) || 1;
  return (
    <div>
      <div class="group-h"><span>{title}</span></div>
      <div class="sp-card rd-zones">
        {sec.map((s, i) => {
          const [name, hi] = names?.[i] || [`Bereich ${i + 1}`, null], lo = i ? names?.[i - 1]?.[1] : null, pct = Math.round((s / total) * 100);
          return (
            <div key={i} class="rd-z">
              <span>{name} <small>{hi === null ? (lo ? `ab ${lo}${unit}` : '') : lo ? `${lo}–${hi}${unit}` : `bis ${hi}${unit}`}</small></span>
              <span>{mins(s)} <b>{pct} %</b></span>
              <i class="sp-bar" aria-hidden="true"><i style={{ width: `${(s / total) * 100}%`, background: colors[i] }} /></i>
            </div>
          );
        })}
      </div>
    </div>
  );
}
