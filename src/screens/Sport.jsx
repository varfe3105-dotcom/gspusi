// Sport: nur für die Person, die es am PC eingeschaltet hat. Kurz und klar: Was geht heute, wie war der Schlaf, wie läuft es?
import { useEffect, useState } from 'preact/hooks';
import { Screen, Seg, Icon } from '../parts/ui.jsx';
import { LineChart } from '../parts/LineChart.jsx';
import { RideSheet } from '../parts/RideSheet.jsx';
import { useSport, loadSport, unlock } from '../lib/sport.js';
import { prettyCode } from '../lib/secret.js';
import Recovery from '../lib/recovery.js';
import { agoText } from '../lib/events.js';
import { today, longDate, shortDate, parse, WD, wdIndex, addDays, MONTHS } from '../lib/dates.js';

const hours = (m) => `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;

export function Sport({ active, openSleep, openSettings }) {
  const p = useSport();
  useEffect(() => {
    if (!active) return undefined;
    loadSport();
    const t = setInterval(() => document.visibilityState === 'visible' && loadSport(), 60000);
    return () => clearInterval(t);
  }, [active]);
  const day = today();
  return (
    <Screen id="s-sport" title="Sport" sub={longDate(day)} active={active}
      actions={<button class="icon-btn" onClick={openSettings} aria-label="Einstellungen"><Icon n="gear" /></button>}>
      {p.status === 'ready' ? <Overview p={p} day={day} openSleep={openSleep} /> : <Unlock p={p} />}
    </Screen>
  );
}

function Unlock({ p }) {
  const [code, setCode] = useState('');
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const go = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try { await unlock(code); } catch (x) { setErr(x.message); }
    setBusy(false);
  };
  return (
    <div class="content">
      <form class="sp-card sp-unlock" onSubmit={go}>
        <h2>Einmal freischalten</h2>
        <p>Deine Sportdaten sind verschlüsselt. Den Code zeigt dir der Life Organizer am PC unter „Sport“ in der Karte „Sport auf dem iPhone“.</p>
        {p.error && !err && <p class="err">{p.error}</p>}
        <input value={code} onInput={(e) => setCode(prettyCode(e.currentTarget.value))} aria-label="Code vom PC" placeholder="XXXX-XXXX-XXXX-…" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck={false} maxlength="40" />
        {err && <p class="err" role="alert">{err}</p>}
        <button class="btn" disabled={busy || code.length < 34}>{busy ? 'Wird geprüft …' : 'Freischalten'}</button>
      </form>
    </div>
  );
}

const Ring = ({ score, level }) => (
  <div class={`sp-ring ${level || ''}`} role="img" aria-label={score === null ? 'Noch keine Erholung berechnet' : `Erholung ${score} von 100`}>
    <svg viewBox="0 0 84 84" aria-hidden="true">
      <circle cx="42" cy="42" r="37" />
      {score !== null && <circle class="on" cx="42" cy="42" r="37" pathLength="100" stroke-dasharray={`${Math.max(2, score)} 100`} transform="rotate(-90 42 42)" />}
    </svg>
    <b>{score === null ? '–' : score}</b>
  </div>
);

const Group = ({ title, right, children }) => (
  <div><div class="group-h"><span>{title}</span>{right && <b>{right}</b>}</div><div class="list">{children}</div></div>
);
function Line({ t, m, right, done, onClick }) {
  const inner = <><div class="body"><div class="t">{t}</div>{m && <div class="m">{m}</div>}</div>{right}</>;
  return onClick ? <button class="row plain tap wide" onClick={onClick}>{inner}<Icon n="chev" cls="i chev" /></button> : <div class={`row plain${done ? ' done' : ''}`}>{inner}</div>;
}

function Overview({ p, day, openSleep }) {
  const [ride, setRide] = useState(null), [all, setAll] = useState(false);
  const snap = p.snap, t = Recovery.today(snap, p.log, day), e = t.entry;
  const age = snap?.at ? (Date.now() - snap.at) / 3600000 : null;
  const ago = snap?.at ? agoText(new Date(snap.at).toISOString()) : '';
  const week = Recovery.weekOf(snap, day);
  return (
    <div class="content split">
      <div class="col">
        <section class="sp-card" aria-label="Empfehlung für heute">
          <div class="sp-hero"><div><h2>{t.head}</h2><p>{t.why.join(' ')}</p></div><Ring score={t.score} level={t.level} /></div>
          {t.score !== null && (
            <details class="sp-why">
              <summary>{t.word}: so setzt es sich zusammen</summary>
              {t.parts.map((x) => (
                <div key={x.key} class="sp-part"><span>{x.label}</span><span>{x.text}</span>
                  <i class="sp-bar" role="img" aria-label={`${x.points} von 100`}><i style={{ width: `${x.points}%` }} /></i></div>
              ))}
              <p>Faustregeln aus dem Ausdauersport, keine medizinische Messung. Wenn du krank bist oder Schmerzen hast, mach Pause.</p>
            </details>
          )}
          {!e && <button class="btn" onClick={() => openSleep(day)}>Schlaf eintragen</button>}
        </section>
        {t.rides.length > 0 && (
          <Group title={t.mode === 'rest' ? 'Stattdessen' : 'Das könntest du fahren'}>
            {t.rides.map((r) => <Line key={r.key} t={r.title} m={r.text} right={r.drops && <span class="pill">{r.drops} Drops</span>} />)}
          </Group>
        )}
        {t.tips.length > 0 && <Group title="Essen und Schlaf">{t.tips.map((x) => <Line key={x.key} t={x.title} m={x.text} />)}</Group>}
      </div>
      <div class="col">
        <Nights p={p} day={day} openSleep={openSleep} entry={e} min={t.sleep} />
        <Progress snap={snap} trend={t.trend} />
        {week && (
          <Group title="Plan diese Woche" right={`${Math.min(week.rides, week.sessions.length)} von ${week.sessions.length}`}>
            {week.sessions.map((x, i) => (
              <Line key={i} done={i < week.rides} t={x.name} m={`${x.min} min${x.main?.length ? ` · ${x.main.join(', ')}` : ''}`}
                right={i < week.rides ? <span class="time">gefahren</span> : i === week.rides ? <span class="pill">als Nächstes</span> : null} />
            ))}
          </Group>
        )}
        {snap?.recent?.length > 0 && (
          <Group title="Zuletzt" right={snap.week && `Diese Woche ${hours(snap.week.min)}`}>
            {snap.recent.slice(0, all ? 12 : 4).map((a, i) => (
              <Line key={i} t={a.name} m={`${a.kind} · ${a.min} min${a.km ? ` · ${String(a.km).replace('.', ',')} km` : ''}`} onClick={a.more && (() => setRide(a))}
                right={<span class="time">{a.day === day ? 'heute' : a.day === addDays(day, -1) ? 'gestern' : shortDate(a.day)}</span>} />
            ))}
            {snap.recent.length > 4 && <button class="row plain tap wide" onClick={() => setAll(!all)}><div class="body"><div class="t rd-more">{all ? 'Weniger anzeigen' : 'Mehr anzeigen'}</div></div></button>}
          </Group>
        )}
        <p class={`note${age > 36 ? ' sp-old' : ''}`}>
          {!snap ? 'Der PC hat noch keine Sportdaten geschickt.'
            : age > 36 ? `Training zuletzt vom PC geholt ${ago}. Starte den Life Organizer am PC, dann ist alles wieder aktuell.`
              : `Training vom PC, aktualisiert ${ago}`}
        </p>
        {p.error && <p class="note sp-old" role="status">{p.error}</p>}
      </div>
      <RideSheet ride={ride} zones={snap?.zones} onClose={() => setRide(null)} />
    </div>
  );
}

const TOP = 600; // 10 Stunden = volle Höhe
function Nights({ p, day, openSleep, entry, min }) {
  const list = Recovery.nights(p.log, day, 14), known = list.filter((n) => n.min);
  const avg = known.length >= 3 ? Math.round(known.reduce((s, n) => s + n.min, 0) / known.length) : null;
  const avgText = avg && `Schnitt ${Recovery.dur(avg)}`;
  const info = entry ? [entry.score != null && `Score ${entry.score}`, entry.wakes != null && `${entry.wakes}× aufgewacht`, avgText].filter(Boolean).join(' · ') : avgText;
  return (
    <section class="sp-card" aria-label="Schlaf">
      <div class="sp-top">
        <div><h2>{min ? `${Recovery.dur(min)} geschlafen` : entry ? 'Schlaf eingetragen' : 'Schlaf'}</h2>
          <p>{info || 'Trag ein paar Nächte ein, dann siehst du hier den Verlauf.'}</p></div>
        {entry && <button class="link" onClick={() => openSleep(day)}>Ändern</button>}
      </div>
      {known.length > 0 && (
        <div class="sp-nights">
          <div class="sp-goal" aria-hidden="true" style={{ bottom: `${(480 / TOP) * 100}%` }}><span>Ziel 8 h</span></div>
          {list.map((n) => {
            const d = parse(n.day), text = n.min ? Recovery.dur(n.min) : 'nicht eingetragen';
            return (
              <button key={n.day} type="button" class={n.min ? '' : 'none'} onClick={() => openSleep(n.day)} title={text} aria-label={`${d.getDate()}. ${MONTHS[d.getMonth()]}: ${text}`}>
                <i style={{ height: n.min ? `${Math.min(100, (n.min / TOP) * 100)}%` : '3px' }} /><small>{WD[wdIndex(n.day)]}</small>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}

function Progress({ snap, trend }) {
  const [view, setView] = useState('fit');
  const fit = (snap?.days || []).slice(-120).map((d) => ({ label: shortDate(d[0]), y: d[2] }));
  const pow = (snap?.eftp || []).map(([m, w]) => ({ label: `${MONTHS[+m.slice(5) - 1].slice(0, 3)} ${m.slice(2, 4)}`, y: w }));
  const hasFit = fit.length >= 14, hasPow = pow.length >= 2;
  if (!hasFit && !hasPow) return null;
  const cur = !hasFit ? 'pow' : !hasPow ? 'fit' : view;
  return (
    <section class="sp-card" aria-label="Leistung">
      <h2 class="sp-trend">
        {trend && trend.kind !== 'neutral' && <svg class={`i ${trend.kind}`} aria-hidden="true"><use href={`#i-${trend.kind === 'good' ? 'up' : 'down'}`} /></svg>}
        {trend ? trend.head : 'Deine Leistung'}
      </h2>
      {trend && <p>{trend.text}</p>}
      {hasFit && hasPow && <div class="sp-seg"><Seg label="Was anzeigen" value={cur} onChange={setView} options={[['fit', 'Fitness'], ['pow', 'Leistung']]} /></div>}
      {cur === 'fit' ? <LineChart key="fit" name="Fitness" points={fit} /> : <LineChart key="pow" name="Geschätzte FTP" unit="W" points={pow} dots />}
      <p class="sp-hint">{cur === 'fit'
        ? 'Fitness ist dein Trainingsschnitt der letzten 6 Wochen. Steigt die Linie, wirst du ausdauernder.'
        : 'Watt, die du etwa eine Stunde halten kannst, geschätzt aus deinen besten Fahrten je Monat.'}</p>
    </section>
  );
}

/** Eine Zeile für „Heute“ */
export function SportRow({ go }) {
  const p = useSport();
  if (p.status !== 'ready') return null;
  const t = Recovery.today(p.snap, p.log, today());
  return (
    <button class="row plain tap wide" onClick={() => go('sport')}><Icon n="sport" />
      <div class="body"><div class="t">{t.head}</div><div class="m">{t.score === null ? 'Schlaf noch nicht eingetragen' : `Erholung ${t.score} von 100`}</div></div>
      <Icon n="chev" cls="i chev" /></button>
  );
}
