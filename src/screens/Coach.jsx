// Leas Sportbereich: Coach für Laufen, Gym und Hyrox (Doubles), Tagebuch, Fortschritt, Essen und Plan.
// Nur für die Person ohne eigene PC-Sportdaten. Alle Daten verschlüsselt (lib/coachdata.js), Regeln in lib/coach.js.
// Eigene Eingaben werden nur als Text angezeigt, nie als HTML.
import { useEffect, useRef, useState } from 'preact/hooks';
import { Screen, Seg, Icon, Sheet, Switch, toast } from '../parts/ui.jsx';
import C from '../lib/coach.js';
import { useCoach, commit, setupCoach, unlockCoach, resetCoach } from '../lib/coachdata.js';
import { prettyCode } from '../lib/secret.js';
import { longDate } from '../lib/dates.js';
import '../coach.css';

const TABS = [['heute', 'Training'], ['buch', 'Tagebuch'], ['fort', 'Fortschritt'], ['essen', 'Essen'], ['plan', 'Plan']];
// Hyrox-Stationen, jeweils die halbe Rennstrecke (Doubles: ihr teilt euch die Stationen)
const STX = [['ski', 'SkiErg', '500 m'], ['push', 'Schlitten schieben', '25 m'], ['pull', 'Schlitten ziehen', '25 m'], ['bbj', 'Burpee-Weitsprünge', '40 m'], ['row', 'Rudern', '500 m'], ['farm', "Farmer's Carry", '100 m'], ['lunge', 'Sandsack-Ausfallschritte', '50 m'], ['wb', 'Wall Balls', '50 Stück']];
const PREFL = { arbeit: 'Nach der Arbeit', abends: 'Ab 19 Uhr', morgens: 'Morgens', egal: 'Egal' };
const RPE_T = ['', 'ganz leicht', 'sehr leicht', 'leicht, unterhalten geht', 'locker, noch gut reden', 'etwas anstrengend', 'anstrengend, kurze Sätze', 'hart, nur ein paar Worte', 'sehr hart', 'fast maximal', 'maximal'];
const SRC = { hand: 'übertragen', kurz: 'Kurzbefehl' };
const LETTER = { gym: 'G', easy: 'L', long: 'L', key: 'I', comp: 'H', test: 'T', bike: 'R' };
const KIND = (x) => (x.kind === 'gym' ? 'gym' : x.kind === 'bike' ? 'bike' : x.run || 'easy');
const mmss = (sec) => `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, '0')}`;
const dm = (d) => `${C.D(d).getDate()}.${C.D(d).getMonth() + 1}.`;
const fmtT = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
const avg2 = (a) => (a[0] + a[1]) / 2;
const num = (v) => { const n = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : null; };
const val = (id) => document.getElementById(id)?.value ?? '';
const Src = ({ k }) => (k && C.SOURCES[k] ? <a class="cc-src" href={C.SOURCES[k][1]} target="_blank" rel="noopener noreferrer">Quelle: {C.SOURCES[k][0]}</a> : null);

// ---------- Diagramme ----------
function Chart({ vals, bands = [], invert = false, fmt = (v) => Math.round(v), labels = ['', ''], bars = false, hi = null, extra = null, refLine = null, H = 150, min, max }) {
  const W = 340, L = 30, R = 6, T = 8, B = 18;
  const v = vals.filter((x) => x !== null && isFinite(x));
  if (v.length < 2) return <p class="cc-empty">Noch zu wenig Daten.</p>;
  const ex = (extra || []).filter(isFinite);
  let lo = min !== undefined ? min : Math.min(...v, ...ex), top = max !== undefined ? max : Math.max(...v, ...ex);
  if (bars) lo = 0;
  const pad = (top - lo) * 0.08 || 1; if (min === undefined && !bars) lo -= pad; if (max === undefined) top += pad;
  const y = (q) => { const f = (q - lo) / (top - lo); return T + (invert ? f : 1 - f) * (H - T - B); };
  const x = (i) => L + (i / (vals.length - 1 || 1)) * (W - L - R);
  const ticks = [0, 1, 2, 3].map((i) => lo + ((top - lo) * i) / 3);
  const pts = vals.map((q, i) => (q === null ? null : `${x(i).toFixed(1)},${y(q).toFixed(1)}`)).filter(Boolean);
  const last = pts.length ? pts[pts.length - 1].split(',') : null;
  const w = (W - L - R) / vals.length;
  return (
    <svg class="cc-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Verlauf">
      {bands.map((b, i) => {
        const a = Math.max(lo, Math.min(top, b.from)), c = Math.max(lo, Math.min(top, b.to));
        if (c <= a) return null;
        const y1 = Math.min(y(a), y(c)), y2 = Math.max(y(a), y(c));
        return <g key={i}><rect class={`band ${b.cls}`} x={L} width={W - L - R} y={y1} height={y2 - y1} />{y2 - y1 > 11 && <text class="bl" x={L + 4} y={y1 + 10}>{b.label}</text>}</g>;
      })}
      {ticks.map((t, i) => <g key={'t' + i}><line class="grid" x1={L} x2={W - R} y1={y(t)} y2={y(t)} /><text x={L - 4} y={y(t) + 3} text-anchor="end">{fmt(t)}</text></g>)}
      {refLine && <g><line class="ln b" x1={L} x2={W - R} y1={y(refLine.v)} y2={y(refLine.v)} /><text class="bl" x={W - R - 2} y={y(refLine.v) - 4} text-anchor="end">{refLine.label}</text></g>}
      {bars ? vals.map((q, i) => (q ? <rect key={'b' + i} class={`bar${i === (hi ?? vals.length - 1) ? ' hi' : ''}`} x={L + i * w + 2} width={w - 4} y={y(q)} height={H - B - y(q)} rx="3" /> : null))
        : <><polygon class="ar" points={`${x(0)},${H - B} ${pts.join(' ')} ${x(vals.length - 1)},${H - B}`} /><polyline class="ln" points={pts.join(' ')} />{last && <circle class="dot2" cx={last[0]} cy={last[1]} r="3.5" />}</>}
      <text x={L} y={H - 4}>{labels[0]}</text><text x={W - R} y={H - 4} text-anchor="end">{labels[1]}</text>
    </svg>
  );
}
function Spark({ vals, bars = false, invert = false, smooth = 0 }) {
  let v = vals.filter((x) => x !== null && isFinite(x));
  if (smooth) v = v.map((_, i) => { const s = v.slice(Math.max(0, i - smooth), i + 1); return s.reduce((a, b) => a + b, 0) / s.length; });
  if (v.length < 2) return null;
  const lo = bars ? 0 : Math.min(...v), top = Math.max(...v), sp = top - lo || 1;
  const Y = (x) => { const f = (x - lo) / sp; return 32 - (invert ? 1 - f : f) * 26; };
  if (bars) {
    const w = 100 / vals.length;
    return <svg viewBox="0 0 100 34" preserveAspectRatio="none" aria-hidden="true">{vals.map((x, i) => (x ? <rect key={i} x={i * w + 1.2} width={w - 2.4} y={Y(x)} height={Math.max(1, 32 - Y(x))} rx="1.5" class={i === vals.length - 1 ? 'on' : ''} /> : null))}</svg>;
  }
  const P = v.map((x, i) => [(i / (v.length - 1)) * 100, Y(x)]);
  const pts = P.map((q) => `${q[0].toFixed(1)},${q[1].toFixed(1)}`).join(' ');
  return <><svg viewBox="0 0 100 34" preserveAspectRatio="none" aria-hidden="true"><polygon class="a" points={`0,34 ${pts} 100,34`} /><polyline points={pts} vector-effect="non-scaling-stroke" /></svg><i class="end" style={{ top: `${((P[P.length - 1][1] / 34) * 100).toFixed(0)}%` }} /></>;
}

// ---------- Rahmen ----------
export function Coach({ active, openSettings }) {
  const p = useCoach();
  return (
    <Screen id="s-coach" title="Sport" sub={longDate(C.ymd(new Date()))} active={active}
      actions={<button class="icon-btn" onClick={openSettings} aria-label="Einstellungen"><Icon n="gear" /></button>}>
      {p.status === 'ready' && p.S ? <Main p={p} />
        : p.status === 'new' ? <Setup p={p} />
          : p.status === 'locked' ? <Unlock p={p} />
            : <div class="content"><p class="note">{p.error || 'Wird geladen …'}</p></div>}
    </Screen>
  );
}

// ---------- Einrichten ----------
function Setup({ p }) {
  const [code, setCode] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const [per, setPer] = useState(4);
  if (code) return <CodeShow code={code} />;
  const go = async (e) => {
    e.preventDefault();
    const m = num(val('cc-5m')), s = num(val('cc-5s')) || 0;
    if (!m || m < 15 || m > 60) return setErr('Bitte die 5-km-Zeit in Minuten eintragen, z. B. 34.');
    setBusy(true); setErr(null);
    try { setCode(await setupCoach({ sec5k: m * 60 + s, hyrox: val('cc-hy') || null, perWeek: per })); } catch (x) { setErr(x.message); }
    setBusy(false);
  };
  return (
    <form class="content" onSubmit={go}>
      <section class="sp-card cc-card">
        <h2>Dein Sport-Coach</h2>
        <p>Der Coach plant Laufen und Hyrox nach sportwissenschaftlichen Regeln und passt sich an, wie es dir geht. Dein Gym-Plan bleibt deiner. Alles, was du hier einträgst, wird auf dem Handy verschlüsselt. Nur du kannst es lesen, Vincent nicht.</p>
      </section>
      <section class="sp-card cc-card">
        <h3>Wie schnell schaffst du 5 km gerade?</h3>
        <p>Grob reicht. Nach dem ersten 3-km-Test rechnet der Coach genauer.</p>
        <div class="cc-num"><label>Minuten<input id="cc-5m" inputmode="numeric" placeholder="34" /></label><label>Sekunden<input id="cc-5s" inputmode="numeric" placeholder="0" /></label></div>
        <h3 class="cc-sub">Einheiten pro Woche</h3>
        <Seg value={per} options={[[3, '3'], [4, '4']]} onChange={setPer} label="Einheiten pro Woche" />
        <h3 class="cc-sub">Hyrox-Termin (Doubles)</h3>
        <p>Noch keiner? Einfach leer lassen, das geht später im Plan.</p>
        <input id="cc-hy" class="cc-input" type="date" aria-label="Hyrox-Termin" />
      </section>
      <p class="note">Danach: im Plan deine Gym-Übungen anpassen (eine Vorlage mit drei Tagen ist schon da) und deine Lieblingszeit wählen. Arbeitszeiten und Termine kennt der Coach aus dem gemeinsamen Kalender.</p>
      {err && <p class="err" role="alert">{err}</p>}
      <button class="btn" disabled={busy}>{busy ? 'Wird eingerichtet …' : 'Coach einrichten'}</button>
    </form>
  );
}
function CodeShow({ code }) {
  const [ok, setOk] = useState(false);
  if (ok) return null;
  return (
    <div class="content">
      <section class="sp-card cc-card">
        <h2>Dein Code</h2>
        <p>Mit diesem Code entschlüsselst du deine Sportdaten auf einem neuen Gerät oder nach dem Abmelden. Ohne ihn sind die Daten verloren. Am besten in den Passwörtern auf dem iPhone speichern.</p>
        <p class="cc-code" aria-label="Code">{code}</p>
        <button class="btn soft" onClick={() => navigator.clipboard?.writeText(code).then(() => toast('Code kopiert'), () => toast('Kopieren ging nicht. Bitte abschreiben.'))}>Code kopieren</button>
      </section>
      <button class="btn" onClick={() => setOk(true)}>Ich habe ihn gespeichert</button>
    </div>
  );
}
function Unlock({ p }) {
  const [code, setCode] = useState('');
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const [lost, setLost] = useState(false);
  const go = async (e) => {
    e.preventDefault(); setBusy(true); setErr(null);
    try { await unlockCoach(code); } catch (x) { setErr(x.message); }
    setBusy(false);
  };
  return (
    <div class="content">
      <form class="sp-card cc-card" onSubmit={go}>
        <h2>Einmal freischalten</h2>
        <p>Deine Sportdaten sind verschlüsselt. Gib den Code ein, den Gspusi dir beim Einrichten gezeigt hat.</p>
        {p.error && !err && <p class="err">{p.error}</p>}
        <input class="cc-input" value={code} onInput={(e) => setCode(prettyCode(e.currentTarget.value))} aria-label="Code" placeholder="XXXX-XXXX-XXXX-…" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck={false} maxlength="40" />
        {err && <p class="err" role="alert">{err}</p>}
        <button class="btn" disabled={busy || code.length < 34}>{busy ? 'Wird geprüft …' : 'Freischalten'}</button>
      </form>
      {!lost ? <button class="link center" onClick={() => setLost(true)}>Code verloren?</button> : (
        <section class="sp-card cc-card">
          <h3>Neu anfangen</h3>
          <p>Ohne Code lassen sich die alten Daten nicht mehr lesen, auch nicht von Vincent oder Supabase. Neu anfangen löscht sie endgültig.</p>
          <button class="btn cc-danger" onClick={async () => { if (confirm('Alle Sportdaten endgültig löschen und neu einrichten?')) { try { await resetCoach(); } catch (x) { setErr(x.message); } } }}>Alte Daten löschen und neu einrichten</button>
        </section>
      )}
    </div>
  );
}

// ---------- Hauptbereich ----------
function Main({ p }) {
  const S = p.S, LOG = p.LOG;
  const [tab, setTab] = useState(() => sessionStorage.getItem('coach:tab') || 'heute');
  const [ui, setUi] = useState({ stage: 'form', lift: 'Hip Thrust', stx: 'ski', trackEdit: false, edit: false });
  const [sheet, setSheetRaw] = useState(null);
  const [, setN] = useState(0);
  const re = () => setN((n) => n + 1);
  const go = (k) => { setTab(k); sessionStorage.setItem('coach:tab', k); };
  const U = (patch) => setUi({ ...ui, ...patch });
  const open = (sh) => setSheetRaw(sh);
  const close = () => { if (sheet?.tick) clearInterval(sheet.tick); setSheetRaw(null); };
  const fb = (msg, title = 'Gespeichert') => setSheetRaw({ type: 'fb', msg, title });
  const ctx = { S, LOG, ui, U, open, close, fb, re, sheet, go };
  return (
    <div class="content cc">
      <div class="cc-tabs"><Seg value={tab} options={TABS} onChange={go} label="Sportbereich" /></div>
      {p.error && <p class="note cc-warn" role="status">{p.error}</p>}
      {tab === 'heute' && <Today {...ctx} />}
      {tab === 'buch' && <Diary {...ctx} />}
      {tab === 'fort' && <Progress {...ctx} />}
      {tab === 'essen' && <Food {...ctx} />}
      {tab === 'plan' && <PlanView {...ctx} />}
      <Sheets {...ctx} />
    </div>
  );
}

// ---------- Training (heute) ----------
function Today({ S, LOG, open, fb }) {
  const t = C.today(S, LOG);
  const ph = C.PHASE[t.plan.ph];
  const ci = S.checkin || {};
  const setCi = (k, n) => { S.checkin = { sleep: 3, legs: 3, energy: 3, ...(S.checkin || {}), day: S.today, [k]: n }; commit(); };
  const Chip = ({ k, lab, lo, hi }) => (
    <><div class="cc-ci-row"><span>{lab}</span><div class="cc-ci">{[1, 2, 3, 4, 5].map((n) => <button key={n} aria-pressed={ci[k] === n} onClick={() => setCi(k, n)}>{n}</button>)}</div></div><div class="cc-ci-ends"><span>{lo}</span><span>{hi}</span></div></>
  );
  const mon = C.monday(S.today);
  const rep = C.report(S, LOG);
  const ok = S.cal.ok && S.cal.ok[S.today];
  const start = () => open({ type: 'run', card: t.card, step: 'go', sec: 0, run: false, sets: t.card.kind === 'gym' ? t.card.lines.map((l) => Array.from({ length: l.sets }, () => ({ kg: l.kg, reps: l.reps, ok: false }))) : null, rir: t.card.kind === 'gym' ? t.card.lines.map(() => null) : null });
  const skip = () => { LOG.push({ day: S.today, kind: 'rest', title: 'Heute nicht', min: 0, rpe: 0 }); commit(); fb(['Kein Problem. Der Coach holt das nicht nach, die Woche geht normal weiter.']); };
  return (
    <>
      <p class="cc-lead">{ph.name}{t.plan.deload ? ', leichtere Woche' : ''}</p>
      {!t.done.length && (
        <section class="sp-card cc-card" aria-label="Wie geht es dir">
          <h3>Wie geht's dir heute?</h3>
          <Chip k="sleep" lab="Schlaf" lo="schlecht" hi="super" /><Chip k="legs" lab="Beine" lo="schwer" hi="frisch" /><Chip k="energy" lab="Energie" lo="leer" hi="voll" />
        </section>
      )}
      {t.done.length ? (
        <section class="cc-hero done"><div class="eb">Heute erledigt</div><h2>{t.done[0].title}</h2><p>{Math.round(t.done[0].min)} min · Gefühl {t.done[0].rpe}{t.done[0].km ? ` · ${C.n1(t.done[0].km)} km` : ''}</p></section>
      ) : (
        <section class="cc-hero" aria-label="Vorschlag für heute">
          <div class="eb">{t.rest ? 'Heute' : 'Vorschlag für heute'}{!t.rest && t.item?.time ? ` · ab ${t.item.time}` : ''}{t.changed && <span class="tag">angepasst</span>}</div>
          <h2>{t.card.title}</h2>
          {t.card.steps?.length > 0 && <ul class="cc-steps">{t.card.steps.map((s, i) => <li key={i}><b>{s[0]}</b>{s[1] && <span class="pace">{s[1]}</span>}{s[2] && <small>{s[2]}</small>}</li>)}</ul>}
          {t.card.kind === 'gym' && <ul class="cc-steps">{t.card.lines.map((l, i) => <li key={i}><b>{l.ex}</b><span class="pace">{l.sets} × {l.reps}{l.kg ? ` mit ${C.n1(l.kg)} kg` : ', Gewicht selbst wählen'}</span></li>)}</ul>}
          {t.why.map((w, i) => <p key={i} class="why">{w}</p>)}
          {t.card.note && !t.rest && <p class="note2">{t.card.note}</p>}
          {!t.rest && t.item?.time && (ok
            ? <p class="when">Heute um {t.item.time}. <button class="lk" onClick={() => open({ type: 'time', day: S.today, pick: null })}>ändern</button></p>
            : <div class="when ask"><span>Passt dir {t.item.time} Uhr?</span><button onClick={() => { (S.cal.ok ||= {})[S.today] = true; commit(); }}>Ja</button><button onClick={() => open({ type: 'time', day: S.today, pick: null })}>Andere Zeit</button></div>)}
          {t.rest ? <>{t.next && <p class="note2">Als Nächstes: {C.content(t.next, S, LOG, { day: t.next.day }).title} am {C.WDL[C.wd(t.next.day)]}.</p>}<div class="btns"><button class="btn ghost" onClick={() => open({ type: 'bike' })}>Rad oder anderes eintragen</button></div></>
            : <div class="btns"><button class="btn" onClick={start}>Starten</button><button class="btn ghost" onClick={skip}>Heute nicht</button></div>}
        </section>
      )}
      <section class="sp-card cc-card">
        <div class="cc-week">{C.WD.map((n, i) => {
          const d = C.add(mon, i), pl = t.plan.items.find((x) => x.day === d), done = LOG.find((x) => x.day === d && x.kind !== 'rest');
          const k = done ? KIND(done) : pl ? (pl.kind === 'gym' ? 'gym' : pl.run) : null;
          return <div key={d} class={`cc-d${d === S.today ? ' cc-now' : ''}`}><span>{n}</span><i class={done ? 'k-' + k : pl ? 'p' : ''} title={done ? done.title : pl ? 'geplant' : 'frei'}>{k ? LETTER[k] : ''}</i></div>;
        })}</div>
        <div class="cc-legend"><span><i class="dot k-gym" />G Gym</span><span><i class="dot k-easy" />L locker</span><span><i class="dot k-key" />I/H/T hart</span><span><i class="dot k-bike" />R Rad</span></div>
      </section>
      <section class="sp-card cc-card"><h3>{rep.head}</h3><p>{rep.text}</p><p class="cc-tip">{rep.tip}</p></section>
    </>
  );
}

// ---------- Tagebuch ----------
function Diary({ S, LOG, open }) {
  const weeks = {};
  for (const x of LOG) if (x.kind !== 'rest') (weeks[C.monday(x.day)] ||= []).push(x);
  const keys = Object.keys(weeks).sort().reverse();
  const del = (x) => {
    const i = LOG.indexOf(x); if (i < 0) return;
    LOG.splice(i, 1); commit();
    toast('Eintrag gelöscht', () => { LOG.splice(i, 0, x); commit(); });
  };
  return (
    <>
      <p class="cc-lead">{LOG.filter((x) => x.kind !== 'rest').length} Einheiten seit {dm(S.start)}</p>
      <button class="btn soft" onClick={() => open({ type: 'body' })}>Gewicht der Woche eintragen</button>
      <button class="btn ghost" onClick={() => open({ type: 'bike' })}>Rad oder andere Einheit eintragen</button>
      {!keys.length && <p class="note">Noch keine Einheiten. Unter „Training“ steht dein Vorschlag für heute.</p>}
      {keys.map((k) => {
        const w = weeks[k], km = C.sum(w, (x) => (x.kind === 'run' ? x.km || 0 : 0)), ld = Math.round(C.sum(w, C.load));
        return (
          <div key={k}>
            <div class="group-h"><span>Woche ab {dm(k)}</span><b>{w.length} {w.length === 1 ? 'Einheit' : 'Einheiten'}{km ? ` · ${C.n1(km)} km` : ''} · {ld} Punkte</b></div>
            <div class="list">{w.slice().reverse().map((x, i) => {
              const pc = x.km && x.kind === 'run' ? ` · ${C.pace((x.min * 60) / x.km)} min/km` : '';
              return (
                <details key={x.day + x.title + i} class="row cc-entry">
                  <summary><i class={`dot k-${KIND(x)}`} /><div class="body"><div class="t">{x.title}</div><div class="m">{x.run === 'test' ? `3 km in ${C.pace(x.min * 60)}` : `${Math.round(x.min)} min`}{x.km && x.run !== 'test' ? ` · ${C.n1(x.km)} km` : ''}{pc} · Gefühl {x.rpe}</div></div><span class="r">{C.WD[C.wd(x.day)]} {dm(x.day)}</span><Icon n="chev" cls="i chev" /></summary>
                  <EntryDetail S={S} x={x} />
                  <button class="link cc-del" onClick={() => del(x)}>Eintrag löschen</button>
                </details>
              );
            })}</div>
          </div>
        );
      })}
    </>
  );
}
function EntryDetail({ S, x }) {
  const rows = [];
  if (x.kind === 'gym') {
    const by = {};
    for (const s of x.sets) (by[s.ex] ||= []).push(s);
    for (const [ex, ss] of Object.entries(by)) {
      const same = ss.every((s) => s.kg === ss[0].kg && s.reps === ss[0].reps);
      const txt = same ? `${ss.length} × ${ss[0].reps} mit ${C.n1(ss[0].kg)} kg` : ss.map((s) => `${s.reps} × ${C.n1(s.kg)}`).join(', ') + ' kg';
      const r = ss.find((s) => s.rir != null);
      rows.push([ex, txt + (r ? ` · ${r.rir} in Reserve` : ''), `geschätztes Max. ${C.n1(Math.max(...ss.map((s) => C.e1rm(s.kg, s.reps, s.rir))))} kg`]);
    }
  } else if (x.kind === 'run') {
    const z = C.zones(S.test);
    if (x.run === 'test') rows.push(['3-km-Test', `${C.pace(x.min * 60)} gesamt, ${C.pace((x.min * 60) / 3)} min/km`, 'Daraus hat der Coach neue Tempos gerechnet']);
    else {
      rows.push(['Art', { easy: 'Lockerer Lauf', long: 'Langer lockerer Lauf', key: `Intervalle${x.type ? ` (Tempo ${x.type})` : ''}`, comp: 'Hyrox-Kombi' }[x.run] || 'Lauf', x.run === 'key' || x.run === 'comp' ? (x.hit ? 'Tempo geschafft' : 'Tempo nicht ganz geschafft') : '']);
      if (x.km) rows.push(['Schnitt', `${C.pace((x.min * 60) / x.km)} min/km`, x.run === 'easy' || x.run === 'long' ? `Dein lockerer Bereich: ${C.zoneText(z, 'easy')}` : '']);
    }
  } else if (x.kind === 'bike') rows.push(['Rad', `${Math.round(x.min)} min${x.km ? `, ${C.n1(x.km)} km` : ''}`, 'Zählt zur Ausdauer']);
  rows.push(['Gefühl', `${x.rpe} von 10 · ${RPE_T[x.rpe] || ''}`, `${Math.round(C.load(x))} Belastungspunkte`]);
  return <div class="cc-det">{rows.map((r, i) => <div key={i}><span>{r[0]}</span><b>{r[1]}</b>{r[2] && <small>{r[2]}</small>}</div>)}</div>;
}

// ---------- Fortschritt ----------
function stages(S, LOG, ui) {
  const day = S.today;
  const series = C.pmc(LOG, S.start, day);
  const f = series[series.length - 1], f6 = series[Math.max(0, series.length - 43)];
  const [fw, fk] = C.formWord(f.tsb);
  const z = C.zones(S.test);
  const ep = C.easyPaceSeries(LOG);
  const lifts = S.track.filter((n) => S.gymPlan.some((t) => t.ex.some((e) => e.name === n)));
  const lift = lifts.includes(ui.lift) ? ui.lift : lifts[0] || ui.lift;
  const pct = lifts.map((n) => { const q = C.strengthSeries(LOG, n); return q.length > 1 ? q[q.length - 1].v / q[0].v - 1 : null; }).filter((x) => x !== null);
  const avgPct = pct.length ? Math.round((C.sum(pct) / pct.length) * 100) : null;
  const stl = (S.stationLog || []).filter((x) => x.st === ui.stx && x.day <= day);
  const stName = STX.find((x) => x[0] === ui.stx);
  const ls = C.strengthSeries(LOG, lift);
  const body = S.body.filter((x) => x.day <= day);
  const wks = Array.from({ length: 10 }, (_, i) => { const m = C.add(C.monday(day), -7 * (10 - i)); return C.sum(LOG.filter((x) => x.kind === 'run' && x.day >= m && x.day < C.add(m, 7)), (x) => x.km || 0); });
  const ph = C.phaseOf(day, S);
  const longest = C.longest30(LOG, C.add(day, 1));
  const comps = LOG.filter((x) => x.run === 'comp').length;
  const km7 = C.sum(LOG.filter((x) => x.kind === 'run' && x.day > C.add(day, -7)), (x) => x.km || 0);
  const toRace = S.hyrox ? Math.ceil(C.days(day, S.hyrox) / 7) : null;
  const tm = S.strength[lift];
  return { lift, lifts, list: [
    {
      key: 'form', label: 'Form', num: `${f.tsb > 0.5 ? '+' : f.tsb < -0.5 ? '−' : ''}${Math.abs(Math.round(f.tsb))}`, unit: 'Frische', word: fw,
      say: `Fitness ${Math.round(f.ctl)} (vor 6 Wochen ${Math.round(f6.ctl)}), Müdigkeit ${Math.round(f.atl)}. ${fk === 'good' && f.tsb < 0 ? 'Etwas müde, genau so wirst du besser.' : f.tsb > 18 ? 'Lange wenig trainiert, die Fitness sinkt.' : f.tsb < -25 ? 'Zu viel auf einmal. Ein paar lockere Tage einbauen.' : 'Belastung und Erholung halten sich die Waage.'}`,
      chart: <Chart vals={series.slice(-90).map((q) => q.tsb)} bands={C.FORM_BANDS} min={-40} max={28} labels={[series.length > 90 ? 'vor 3 Monaten' : dm(S.start), 'heute']} H={190} />,
      mini: <Spark vals={series.slice(-42).map((q) => q.tsb)} smooth={4} />, mu: '',
      foot: 'Gerechnet aus Gefühl × Minuten jeder Einheit (Session-RPE), ohne Uhr.',
    },
    {
      key: 'lauf', label: 'Laufen', num: C.pace(ep.length ? ep[ep.length - 1].v : avg2(z.easy)), unit: 'min/km locker', word: ep.length >= 6 && ep[0].v - ep[ep.length - 1].v > 4 ? 'Wird schneller' : 'Hält sich', mu: 'min/km',
      say: ep.length ? `Bei lockerem Gefühl läufst du jetzt ${C.pace(ep[ep.length - 1].v)} min/km${ep.length > 1 ? `, am Anfang waren es ${C.pace(ep[0].v)}` : ''}. Letzter 3-km-Test am ${dm(S.test.day)}: ${C.pace(S.test.sec / 3)} min/km.` : `Noch keine lockeren Läufe. Dein lockerer Bereich: ${C.zoneText(z, 'easy')}.`,
      chart: <Chart vals={ep.map((q) => q.v)} invert fmt={C.pace} labels={[ep.length ? dm(ep[0].day) : '', 'heute']} bands={[{ from: z.easy[0], to: z.easy[1], label: 'Dein lockerer Bereich', cls: 'good' }]} extra={z.easy} />,
      chips: [`locker ${C.zoneText(z, 'easy')}`, `zügig ${C.zoneText(z, 'B')}`, `hart ${C.zoneText(z, 'C')}`].map((x) => <span key={x}>{x}</span>),
      mini: <Spark vals={ep.map((q) => q.v)} invert smooth={1} />,
      foot: 'Höher heißt schneller. Nur lockere Läufe mit Gefühl bis 4 zählen, damit der Vergleich fair ist.',
    },
    {
      key: 'kraft', short: 'Beine & Po', label: `Kraft · ${lift}`, num: ls.length ? C.n1(ls[ls.length - 1].v) : '–', unit: 'kg geschätztes Maximum', word: avgPct !== null ? `Deine Auswahl ${avgPct >= 0 ? '+' : '−'}${Math.abs(avgPct)} %` : 'Noch kein Verlauf',
      mnum: avgPct !== null ? `${avgPct >= 0 ? '+' : '−'}${Math.abs(avgPct)}` : '–', mu2: avgPct !== null ? '%' : '', mword: `Schnitt aus ${lifts.length} Übungen`,
      say: ls.length ? `Geschätztes Maximum für eine Wiederholung, gerechnet aus deinen Sätzen. ${tm ? `Beim Krafttest ${C.n1(tm.max)} kg` : `Am Anfang ${C.n1(ls[0].v)} kg`}, jetzt ${C.n1(ls[ls.length - 1].v)} kg.` : 'Noch keine Einheiten mit dieser Übung.',
      chart: <Chart vals={ls.map((q) => q.v)} labels={[ls.length ? dm(ls[0].day) : '', 'heute']} extra={tm ? [tm.max] : null} refLine={tm ? { v: tm.max, label: 'Krafttest' } : null} />,
      track: true, mini: <Spark vals={C.strengthSeries(LOG, lifts[0] || lift).map((q) => q.v)} />,
      foot: 'Gestrichelt: Wert aus deinem Krafttest. Im Kärtchen: Schnitt aller Übungen, die du verfolgst.',
    },
    {
      key: 'koerper', label: 'Körper', num: body.length ? C.n1(body[body.length - 1].kg) : '–', unit: 'kg', word: C.FOODMODE[ph === 'grundlage' ? 'auf' : ph === 'taper' ? 'halten' : 'ab'][0], mu: 'kg',
      say: body.length >= 2 && body[body.length - 1].protein ? `${ph === 'grundlage' ? 'Im Aufbau ist ein langsamer Anstieg gewollt.' : 'Im Defizit sind 0,5–1 % pro Woche gut.'} Ø ${body[body.length - 1].kcal} kcal und ${body[body.length - 1].protein} g Eiweiß pro Tag (${C.n1(body[body.length - 1].protein / body[body.length - 1].kg)} g pro kg).` : 'Trag einmal pro Woche dein Gewicht ein (Tagebuch). Essen kommt aus dem Bereich Essen.',
      chart: <Chart vals={body.map((x) => x.kg)} fmt={(v) => C.n1(v)} labels={[body.length ? dm(body[0].day) : '', 'heute']} />,
      mini: <Spark vals={body.map((x) => x.kg)} />,
      foot: 'Gewicht von der Waage, einmal pro Woche. Kalorien und Eiweiß kommen aus dem Bereich Essen.',
    },
    {
      key: 'hyrox', label: 'Hyrox', num: toRace !== null ? (toRace > 0 ? String(toRace) : 'Ziel') : 'offen', unit: toRace !== null ? 'Wochen bis zum Rennen' : 'Termin, im Plan eintragen', word: `${C.PHASE[ph].name}, zu zweit`,
      mnum: C.n1(wks[wks.length - 1]), mu2: 'km/Woche', mword: toRace !== null ? (toRace > 0 ? `${toRace} Wochen bis zum Rennen` : 'Renntag') : 'Termin noch offen',
      say: 'Bei Hyrox entscheidet vor allem die Ausdauer. Darum liegt der Schwerpunkt aufs Laufen, die Stationen kommen in den letzten 8–10 Wochen dazu. Zu zweit lauft ihr alle 8 km gemeinsam und teilt euch die Stationen.',
      rows: [['Längster Lauf (30 Tage)', Math.min(1, longest / 10), `${C.n1(longest)} von 10 km`], ['Laufen letzte 7 Tage', Math.min(1, km7 / 20), `${C.n1(km7)} von 20 km`], ['Hyrox-Kombis geübt', Math.min(1, comps / 8), `${comps} von 8`], ['Hyrox-Lauftempo', Math.min(1, 380 / z.hyrox), `${C.pace(z.hyrox)} min/km`]],
      chart: <Chart vals={wks} bars labels={['vor 10 Wochen', 'letzte Woche']} />,
      mini: <Spark vals={wks} bars />, src: 'hyrox',
      foot: 'Balken: Laufkilometer pro Woche. Die Zielwerte sind Richtwerte für ein erstes Hyrox-Rennen.',
    },
    {
      key: 'stx', short: 'Stationen', label: `Station · ${stName[1]} ${stName[2]}`, num: stl.length ? mmss(Math.min(...stl.map((x) => x.sec))) : '–', unit: 'Bestzeit (min:s)',
      word: stl.length > 1 ? `${stl[stl.length - 1].sec <= stl[0].sec ? '−' : '+'}${Math.abs(Math.round(stl[0].sec - stl[stl.length - 1].sec))} s seit ${dm(stl[0].day)}` : stl.length ? 'erste Zeit' : 'noch keine Zeit',
      mword: (S.stationLog || []).length ? undefined : '8 Stationen', mempty: S.stationsFrom ? 'erste Zeit eintragen' : 'wenn die Geräte da sind',
      say: stl.length ? `Jeweils die Hälfte der Rennstrecke, weil ihr euch die Stationen teilt. ${stl.length} Mal gemessen, zuletzt ${mmss(stl[stl.length - 1].sec)} am ${dm(stl[stl.length - 1].day)}.` : S.stationsFrom ? 'Nach einer Hyrox-Einheit die Zeit einer Station eintragen, dann siehst du hier den Verlauf.' : 'Sobald die Geräte im Studio sind (Plan → Hyrox-Geräte), kannst du hier Zeiten pro Station verfolgen.',
      stx: true, chart: stl.length > 1 ? <Chart vals={stl.map((x) => x.sec)} invert fmt={mmss} labels={[dm(stl[0].day), dm(stl[stl.length - 1].day)]} /> : null,
      mini: <Spark vals={(S.stationLog || []).filter((x) => x.st === 'ski').map((x) => x.sec)} invert />,
      foot: 'Höher heißt schneller.',
    },
  ] };
}
function Progress({ S, LOG, ui, U, open }) {
  const { list, lift, lifts } = stages(S, LOG, ui);
  const x = list.find((y) => y.key === ui.stage) || list[0];
  const hs = C.hints(S, LOG);
  const rep = C.report(S, LOG);
  const planEx = [...new Set(S.gymPlan.flatMap((t) => t.ex.map((e) => e.name)))];
  const toggle = (n) => { S.track = S.track.includes(n) ? S.track.filter((y) => y !== n) : [...S.track, n]; commit(); };
  return (
    <>
      <p class="cc-lead">{C.PHASE[C.phaseOf(S.today, S)].name} · {C.PHASE[C.phaseOf(S.today, S)].short}</p>
      <section class="sp-card cc-stage" aria-live="polite">
        <div class="lab">{x.label}</div>
        <div class="fig"><b>{x.num}</b><span>{x.unit}</span></div>
        <span class="word">{x.word}</span>
        <p>{x.say}</p>
        {x.chips && <div class="cc-chips">{x.chips}</div>}
        {x.track && <div class="cc-chips">{ui.trackEdit
          ? <>{planEx.map((l) => <button key={l} aria-pressed={S.track.includes(l)} onClick={() => toggle(l)}>{S.track.includes(l) ? '✓ ' : ''}{l}</button>)}<button class="done" onClick={() => U({ trackEdit: false })}>Fertig</button></>
          : <>{lifts.map((l) => <button key={l} aria-pressed={lift === l} onClick={() => U({ lift: l })}>{l}</button>)}<button class="more" onClick={() => U({ trackEdit: true })}>Auswahl ändern</button></>}</div>}
        {x.stx && <div class="cc-chips">{STX.map((s) => <button key={s[0]} aria-pressed={ui.stx === s[0]} onClick={() => U({ stx: s[0] })}>{s[1]}</button>)}<button class="more" onClick={() => open({ type: 'stadd', st: ui.stx })}>Zeit eintragen</button></div>}
        {x.rows && <div class="cc-rows">{x.rows.map((r) => <div key={r[0]} class="rw"><span>{r[0]}</span><span>{r[2]}</span><i><u style={{ width: `${Math.round(r[1] * 100)}%` }} /></i></div>)}</div>}
        {x.chart}
        <p class="cc-foot">{x.foot}</p>
        {x.src && <Src k={x.src} />}
      </section>
      <div class="cc-minis" role="tablist" aria-label="Wert wählen">{list.map((y) => (
        <button key={y.key} class="sp-card cc-mini" role="tab" aria-selected={y === x} aria-pressed={y === x} onClick={() => U({ stage: y.key })}>
          <span class="ml">{y.short || y.label}</span>
          <span class="mn">{y.mnum ?? y.num}{(y.mu2 ?? y.mu) ? <small>{y.mu2 ?? y.mu}</small> : null}</span>
          <span class="sp">{y.mini || <em>{y.mempty || ''}</em>}</span>
          <span class="mw">{y.mword || y.word}</span>
        </button>
      ))}</div>
      <section class="sp-card cc-card"><h3>Coach: {rep.head}</h3><p>{rep.text}</p></section>
      <Hints title="Hinweise" hs={hs} />
    </>
  );
}
const Hints = ({ title, hs }) => (
  <div><div class="group-h"><span>{title}</span><b>{hs.length}</b></div><div class="list">{hs.length ? hs.map((h, i) => (
    <div key={i} class={`row cc-hint ${h.kind}`}><i class="dot" /><div><b>{h.title}</b><span>{h.text}</span><Src k={h.src} /></div></div>
  )) : <div class="row"><div class="body"><div class="t">Alles im grünen Bereich.</div></div></div>}</div></div>
);

// ---------- Essen ----------
function saveFood(S, x) {
  S.food = (S.food || []).filter((y) => y.day !== x.day).concat(x).sort((a, b) => (a.day < b.day ? -1 : 1));
  // Wochenschnitt am letzten Gewichtseintrag aktuell halten
  const b = S.body.filter((y) => y.day <= x.day).pop();
  if (b) { const w = S.food.filter((y) => y.day > C.add(b.day, -7) && y.day <= b.day); if (w.length) { b.kcal = Math.round(C.avg(w.map((y) => y.kcal))); b.protein = Math.round(C.avg(w.map((y) => y.p))); } }
  commit();
}
function foodMsg(S, day) {
  const x = S.food.find((y) => y.day === day), t = C.foodTargets(S, day), out = [`${day === S.today ? 'Heute' : dm(day)}: ${x.kcal} kcal, ${x.p} g Eiweiß, ${x.c} g Kohlenhydrate, ${x.f} g Fett.`];
  out.push(x.p >= t.protein ? `Eiweiß geschafft (Ziel ${t.protein} g).` : `Beim Eiweiß fehlen ${t.protein - x.p} g. Morgen z. B. Skyr oder Eier zum Frühstück.`);
  const d = x.kcal - t.kcal; out.push(Math.abs(d) <= 150 ? 'Kalorien genau im Ziel.' : d > 0 ? `${d} kcal über dem Ziel. Ein Tag ist egal, es zählt der Wochenschnitt.` : `${-d} kcal unter dem Ziel.${t.mode === 'ab' ? ' Nicht zu wenig essen, sonst leidet das Training.' : ''}`);
  return out;
}
/** „Einfügen“: Text vom Kurzbefehl aus der Zwischenablage holen */
async function pasteFood(S, open, fb) {
  let txt = '';
  try { txt = await navigator.clipboard.readText(); } catch { return open({ type: 'food', day: S.today, v: {}, miss: 'Einfügen wurde nicht erlaubt. Bitte unten in das Feld tippen und „Einfügen“ wählen.' }); }
  const r = C.parseFood(txt), day = r.day && r.day <= S.today && r.day >= C.add(S.today, -7) ? r.day : S.today;
  if (r.kcal && r.p != null && r.c != null && r.f != null) { saveFood(S, { day, kcal: r.kcal, p: r.p, c: r.c, f: r.f, src: /gspusi/i.test(txt) ? 'kurz' : 'hand' }); return fb(foodMsg(S, day)); }
  open({ type: 'food', day, v: Object.fromEntries(Object.entries(r).filter(([k, v]) => v != null && k !== 'day')), miss: r.kcal ? 'Nicht alle Zahlen gefunden. Bitte ergänzen.' : 'In der Zwischenablage waren keine Essenswerte. Bitte von Hand eintragen.' });
}
const FBar = ({ lab, v, goal, note }) => {
  const f = v == null ? 0 : Math.min(1.15, v / goal);
  return <div class="cc-fbar"><div class="fl"><span>{lab}</span><b>{v == null ? '–' : Math.round(v)}<small> / {goal} g</small></b></div><i><u class={f > 1.08 ? 'over' : ''} style={{ width: `${Math.min(100, f * 100).toFixed(0)}%` }} /></i>{note && <small>{note}</small>}</div>;
};
function Food({ S, LOG, open, fb }) {
  const day = S.today;
  const t = C.foodTargets(S, day);
  const fr = C.foodReport(S, LOG, day);
  const td = (S.food || []).find((x) => x.day === day);
  const md = C.FOODMODE[t.mode];
  const sc = S.shortcut || {};
  const days7 = Array.from({ length: 7 }, (_, i) => C.add(day, i - 6));
  const mx = Math.max(...days7.map((d) => ((S.food || []).find((x) => x.day === d) || {}).kcal || 0), t.kcalAvg) * 1.1;
  const recent = (S.food || []).filter((x) => x.day <= day).slice(-14).reverse();
  const missing = 7 - fr.n;
  return (
    <>
      <p class="cc-lead">{md[0]}, {md[1]}</p>
      <section class="sp-card cc-card">
        <div class="cc-eb"><span>Heute · {t.dayType}</span>{td && <span class="pill">{SRC[td.src]}</span>}</div>
        <div class="cc-fig"><b>{td ? td.kcal : t.kcal}</b><span>{td ? `von ${t.kcal} kcal` : 'kcal Ziel'}</span></div>
        <p class="cc-small">{t.carbWhy}. Erhaltung etwa {t.maint} kcal{t.est ? ', geschätzt aus Essen und Gewicht' : ', grob geschätzt, wird mit der Zeit genauer'}.</p>
        <FBar lab="Eiweiß" v={td?.p} goal={t.protein} note={`${C.n1(t.protein / t.kg)} g pro kg, mehr als ${t.proteinHi} g bringt nichts`} />
        <FBar lab="Kohlenhydrate" v={td?.c} goal={t.carbs} />
        <FBar lab="Fett" v={td?.f} goal={t.fat} />
        {!td && <p class="when">{sc.on ? `Um ${sc.at} kopiert der Kurzbefehl die Werte. Dann hier auf „Einfügen“ tippen.` : 'Heute noch nichts eingetragen.'}</p>}
        <div class="btns"><button class="btn" onClick={() => pasteFood(S, open, fb)}><Icon n="paste" />Einfügen</button><button class="btn ghost" onClick={() => open({ type: 'food', day, v: td ? { ...td } : {} })}>Abtippen</button></div>
      </section>
      <section class="sp-card cc-card"><div class="cc-eb"><span>Letzte 7 Tage</span><span>Ø {fr.kcal ?? '–'} kcal</span></div>
        <div class="cc-kbars">{days7.map((d) => {
          const x = (S.food || []).find((y) => y.day === d), tt = C.foodTargets(S, d);
          return <div key={d} class={`kb${d === day ? ' cc-now' : ''}`}><div class="kcol">{x ? <u style={{ height: `${((x.kcal / mx) * 100).toFixed(0)}%` }} /> : <em>–</em>}<s style={{ top: `${((1 - tt.kcal / mx) * 100).toFixed(0)}%` }} /></div><i class={x && x.p >= tt.protein ? 'ok' : ''} title={`Eiweiß ${x ? x.p + ' g' : 'fehlt'}`} /><span>{C.WD[C.wd(d)]}</span></div>;
        })}</div>
        <div class="cc-legend"><span><i class="ln2" />Ziel des Tages</span><span><i class="dot ok2" />Eiweiß erreicht</span></div>
        <p>{fr.n ? `Eiweiß an ${fr.hits} von ${fr.n} Tagen geschafft` : 'Noch keine Tage eingetragen'}{fr.n && missing > 0 ? `, ${missing} ${missing === 1 ? 'Tag fehlt' : 'Tage fehlen'}` : ''}.</p></section>
      {fr.tips.length > 0 && <Hints title="Coach" hs={fr.tips} />}
      <div><div class="group-h"><span>So kommen die Werte rein</span></div><div class="list">
        <button class="row plain tap wide" onClick={() => open({ type: 'kurz' })}><div class="body"><div class="t">Kurzbefehl</div><div class="m">{sc.on ? `Kopiert jeden Abend um ${sc.at} die Summe aus Apple Health` : 'Einmal einrichten, dann nur noch „Einfügen“ tippen'}</div></div><span class="time">{sc.on ? 'an' : 'aus'}</span><Icon n="chev" cls="i chev" /></button>
        <button class="row plain tap wide" onClick={() => open({ type: 'food', day, v: td ? { ...td } : {} })}><div class="body"><div class="t">Übertragen</div><div class="m">Tagessumme aus MyFitnessPal abtippen oder Text einfügen</div></div><Icon n="chev" cls="i chev" /></button>
      </div></div>
      {recent.length > 0 && <div><div class="group-h"><span>Tage</span><b>{(S.food || []).length} eingetragen</b></div><div class="list">{recent.map((x) => (
        <button key={x.day} class="row plain tap wide" onClick={() => open({ type: 'food', day: x.day, v: { ...x } })}><div class="body"><div class="t">{x.kcal} kcal</div><div class="m">Eiweiß {x.p} g · KH {x.c} g · Fett {x.f} g · {SRC[x.src] || ''}</div></div><span class="time">{C.WD[C.wd(x.day)]} {dm(x.day)}</span></button>
      ))}</div></div>}
    </>
  );
}

// ---------- Plan ----------
function PlanView({ S, LOG, ui, U, open }) {
  const ph = C.phaseOf(S.today, S);
  const wp = C.weekPlan(C.monday(S.today), S);
  const z = C.zones(S.test);
  const order = ['grundlage', 'aufbau', 'wettkampf', 'taper'];
  const gpw = C.needs(ph).filter((k) => k === 'gym').length;
  const ws = C.weeklySets(S, gpw);
  const strengthRows = Object.entries(S.strength).filter(([n]) => S.track.includes(n) && S.gymPlan.some((t) => t.ex.some((e) => e.name === n)));
  const exOf = (n) => S.gymPlan.flatMap((t) => t.ex).find((e) => e.name === n);
  const ch = (fn) => () => { fn(); commit(); };
  const RANGES = [[6, 8], [8, 10], [8, 12], [10, 12], [12, 15]];
  return (
    <>
      <p class="cc-lead">Laufen plant der Coach, Gym ist dein Plan</p>
      <section class="sp-card cc-card"><h3>Phase: {C.PHASE[ph].name}</h3><p>{C.PHASE[ph].short}</p>
        <div class="cc-phases">{order.map((k) => <button key={k} class={k === ph ? 'on' : ''} disabled={!!S.hyrox} onClick={ch(() => { S.phaseSet = { ph: k, from: S.today }; })}>{C.PHASE[k].name}</button>)}</div>
        <p class="cc-small">{S.hyrox ? `Hyrox am ${dm(S.hyrox)}: noch ${Math.max(0, Math.ceil(C.days(S.today, S.hyrox) / 7))} Wochen. Die Phasen laufen ab jetzt automatisch: 9 Wochen vorher Wettkampf, die letzten 10 Tage Tapering.`
          : !S.phaseSet ? 'Automatisch: Grundlage bis Februar, ab März Aufbau. Tipp auf eine Phase, um selbst umzuschalten.'
            : <>Von dir umgeschaltet am {dm(S.phaseSet.from)}. <button class="lk" onClick={ch(() => { S.phaseSet = null; })}>Wieder automatisch</button></>}</p>
        <label class="cc-field"><span>Hyrox-Termin (Doubles)</span><input type="date" value={S.hyrox || ''} onChange={(e) => { S.hyrox = e.currentTarget.value || null; commit(); }} /></label>
        <div class="cc-tog"><span id="cc-stx-l"><b>Hyrox-Geräte im Studio</b><small>SkiErg, Rudergerät, Schlitten, Wall Balls. Dann übt der Coach Stationen mit.</small></span><Switch on={!!S.stationsFrom} labelledby="cc-stx-l" onChange={(v) => { S.stationsFrom = v ? S.today : null; commit(); }} /></div>
      </section>
      <div><div class="group-h"><span>Diese Woche</span><b>{wp.deload ? 'leichtere Woche' : `${wp.items.length} Einheiten`}</b></div><div class="list">{wp.items.map((it) => {
        const c = C.content(it, S, LOG, { day: it.day, deload: wp.deload }); const done = LOG.find((x) => x.day === it.day && x.kind !== 'rest');
        return <div key={it.day} class="row plain"><i class={`dot k-${done ? KIND(done) : it.kind === 'gym' ? 'gym' : it.run}`} /><div class="body"><div class="t">{done ? done.title : c.title}</div><div class="m">{C.WDL[C.wd(it.day)]}{it.day === S.today ? ' · heute' : ''}{c.hard ? ' · hart' : ''}</div></div>{done ? <span class="pill">erledigt</span> : <button class="cc-tbtn" onClick={() => open({ type: 'time', day: it.day, pick: null })} aria-label="Uhrzeit ändern">{it.time || 'Zeit'}</button>}</div>;
      })}</div>
        <p class="note">Uhrzeit antippen zum Ändern. Gym-Tage möglichst weit auseinander, harte Läufe nie am Tag vor dem Beintag und nie zwei harte Tage hintereinander. Jede 4. Woche leichter.</p></div>
      <section class="sp-card cc-card"><h3>Wann trainierst du?</h3><p>Der Coach kennt deine Arbeitszeiten und Termine aus dem gemeinsamen Kalender und schlägt eine Uhrzeit vor. Passt sie nicht, wählst du einfach eine andere.</p>
        <div class="cc-sub">Am liebsten</div><Seg value={S.cal.pref} options={Object.entries(PREFL)} onChange={(v) => { S.cal.pref = v; commit(); }} label="Lieblingszeit" />
        <div class="cc-sub">Weg von der Arbeit zum Training</div><Seg value={S.cal.gap ?? 30} options={[[0, 'Studio bei der Arbeit'], [15, '15 min'], [30, '30 min']]} onChange={(v) => { S.cal.gap = v; commit(); }} label="Weg zum Training" />
        {Object.keys(S.cal.fixed || {}).length > 0 && <><div class="cc-sub">Feste Zeiten</div><div class="cc-chips">{Object.entries(S.cal.fixed).map(([w, tt]) => <button key={w} onClick={ch(() => { delete S.cal.fixed[w]; })}>{C.WD[w]} {tt} ×</button>)}</div></>}
        <div class="cc-sub">Einheiten pro Woche</div><Seg value={S.cal.perWeek} options={[[3, '3'], [4, '4']]} onChange={(v) => { S.cal.perWeek = v; commit(); }} label="Einheiten pro Woche" />
        <div class="cc-sub">Diese Woche</div>
        <div class="cc-cal">{C.WD.map((d, i) => {
          const day = C.add(C.monday(S.today), i), w = S.cal.workAt ? S.cal.workAt(day) : S.cal.work[i], ev = S.cal.events.filter((e) => e.day === day), it = wp.items.find((x) => x.day === day), off = S.cal.off.includes(i);
          return <button key={d} class={off ? 'off' : ''} aria-pressed={!off} onClick={ch(() => { S.cal.off = off ? S.cal.off.filter((x) => x !== i) : [...S.cal.off, i]; })}><b>{d}</b><span>{w ? `${w[0]}–${w[1]}` : 'frei'}</span>{ev.slice(0, 2).map((e, j) => <span key={j} class="cc-ev">{e.from} Termin</span>)}{it ? <span class="cc-tr">{it.time || ''} {it.kind === 'gym' ? 'Gym' : 'Lauf'}</span> : off ? <span>kein Sport</span> : null}</button>;
        })}</div>
        <p class="cc-small">Tag antippen: an diesem Tag kein Sport.</p></section>
      <section class="sp-card cc-card"><h3>Deine Lauftempos</h3><p>Aus dem 3-km-Test am {dm(S.test.day)} ({C.pace(S.test.sec / 3)} min/km). Nächster Test in {Math.max(0, C.RULES.retestWeeks - Math.floor(C.days(S.test.day, S.today) / 7))} Wochen.</p>
        <div class="cc-zones"><div><span>Locker</span><b>{C.zoneText(z, 'easy')}</b></div><div><span>Zügig (Tempo B)</span><b>{C.zoneText(z, 'B')}</b></div><div><span>Hart (Tempo C)</span><b>{C.zoneText(z, 'C')}</b></div><div><span>Hyrox-Lauf</span><b>{C.pace(z.hyrox)} min/km</b></div></div></section>
      <section class="sp-card cc-card"><h3>Kraft: Bestandsaufnahme</h3><p>Für die Übungen, die du verfolgst (unter Fortschritt → Beine & Po wählbar). Pro Übung ein schwerer Satz, bei dem noch 1–3 Wiederholungen gingen. Daraus rechnet der Coach dein Maximum und die Gewichte für den Aufbau.</p>
        {strengthRows.length > 0 && <><div class="cc-str">{strengthRows.map(([n, v]) => { const e = exOf(n); return <div key={n}><span>{n}</span><b>{C.n1(v.max)} kg</b><small>Aufbau: {e.sets} × {e.lo}–{e.hi} mit {C.n1(C.startFrom(v.max, { ...C.info(n, S), ...e }))} kg</small></div>; })}</div><p class="cc-small">Getestet am {dm(strengthRows[0][1].day)} · Maximum = geschätzt für eine Wiederholung.</p></>}
        <button class="btn soft" onClick={() => { const names = S.track.filter((n) => S.gymPlan.some((t) => t.ex.some((e) => e.name === n))); open({ type: 'test', rows: names.map((n) => { const e = exOf(n), m = S.strength[n]; return { name: n, kg: m ? C.startFrom(m.max, { ...C.info(n, S), lo: 5 }) : e.startKg || 10, reps: 5, rir: 2 }; }) }); }}>{strengthRows.length ? 'Neu testen' : 'Krafttest starten'}</button></section>
      <div class="group-h"><span>Dein Gym-Plan</span><button class="link" onClick={() => U({ edit: !ui.edit })}>{ui.edit ? 'Fertig' : 'Bearbeiten'}</button></div>
      {S.gymPlan.map((t, ti) => (
        <div key={ti}>
          <div class="group-h"><span>{t.name}{t.legs ? ' · Beintag' : ''}</span>{ui.edit ? <button class="link" onClick={ch(() => { t.legs = !t.legs; })}>{t.legs ? 'kein Beintag' : 'ist Beintag'}</button> : S.gymNext % S.gymPlan.length === ti ? <b>als Nächstes</b> : null}</div>
          <div class="list">
            {t.ex.map((e, ei) => (
              <div key={e.name} class="row plain cc-ex"><div class="body"><div class="t">{e.name}</div><div class="m">{e.sets} × {e.lo}–{e.hi} · {C.info(e.name, S).group}{e.step ? ` · +${C.n1(e.step)} kg wenn alle Sätze voll` : ''}</div></div>
                {ui.edit && <div class="tools">
                  <button aria-label="nach oben" onClick={ch(() => { if (ei > 0) [t.ex[ei - 1], t.ex[ei]] = [t.ex[ei], t.ex[ei - 1]]; })}>↑</button>
                  <button aria-label="Sätze ändern" onClick={ch(() => { e.sets = e.sets >= 5 ? 2 : e.sets + 1; })}>{e.sets}</button>
                  <button aria-label="Wiederholungen ändern" onClick={ch(() => { const i = RANGES.findIndex((r) => r[0] === e.lo && r[1] === e.hi); [e.lo, e.hi] = RANGES[(i + 1) % RANGES.length]; })}>±</button>
                  <button aria-label="entfernen" onClick={ch(() => { t.ex.splice(ei, 1); })}>×</button>
                </div>}
              </div>
            ))}
            {ui.edit && <button class="row plain tap wide" onClick={() => open({ type: 'cat', t: ti, q: '', g: '' })}><div class="body"><div class="t cc-acc">Übung aus dem Katalog</div></div></button>}
            {ui.edit && S.gymPlan.length > 1 && <button class="row plain tap wide" onClick={ch(() => { S.gymPlan.splice(ti, 1); S.gymNext = 0; })}><div class="body"><div class="t cc-bad">Trainingstag entfernen</div></div></button>}
          </div>
        </div>
      ))}
      {ui.edit && <button class="btn soft" onClick={ch(() => { const L = 'ABCDEF'[S.gymPlan.length] || 'X'; S.gymPlan.push({ name: `${L} · Neuer Tag`, legs: false, ex: [] }); })}>Trainingstag hinzufügen</button>}
      <section class="sp-card cc-card"><h3>Sätze pro Woche</h3><p>Mit {gpw} Gym-Einheiten pro Woche in der Phase {C.PHASE[ph].name}. Für Muskelaufbau sind etwa 10 harte Sätze pro Muskelgruppe gut, zum Halten reicht ein Drittel davon.</p>
        <div class="cc-rows2">{['Beine', 'Po', 'Rücken', 'Brust', 'Schultern', 'Arme', 'Rumpf'].map((g) => { const n = Math.round(ws[g] || 0); return <div key={g} class="rw2"><span>{g}</span><i><u class={n >= 10 ? 'ok' : ''} style={{ width: `${Math.min(100, n * 5)}%` }} /><em /></i><b>{n}</b></div>; })}</div><Src k="volume" /></section>
      <section class="sp-card cc-card"><h3>Nach welchen Regeln der Coach arbeitet</h3>
        <div class="cc-rules">
          <div><b>Ausdauer zuerst.</b> Die Hyrox-Zeit hängt vor allem an der Ausdauer. <Src k="hyrox" /></div>
          <div><b>Kraft und Laufen vertragen sich.</b> Ausdauer bremst Muskelaufbau nicht, nur harte Läufe nicht direkt vor dem Beintag. <Src k="concurrent" /></div>
          <div><b>Muskeln wachsen bei 6–15 Wiederholungen,</b> wenn der Satz nah ans Limit geht (1–2 in Reserve). Ganz bis zum Versagen bringt kaum mehr. <Src k="failure" /></div>
          <div><b>Doppelte Steigerung.</b> Erst Wiederholungen bis zum oberen Ende, dann Gewicht rauf. Noch 3 in Reserve: doppelter Schritt.</div>
          <div><b>Etwa {Math.round(C.RULES.easyShare * 100)} % locker.</b> Viel locker, wenig hart wirkt besser als immer mittel. <Src k="tid" /></div>
          <div><b>Kein Lauf mehr als 10 % länger</b> als der längste der letzten 30 Tage. <Src k="spike" /></div>
          <div><b>Stufen statt fester Plan.</b> Intervalle werden eine Stufe schwerer, wenn du das Tempo mit Gefühl bis 7 (zügig) bzw. 8 (hart) schaffst. Zweimal zu schwer: eine Stufe zurück.</div>
          <div><b>Befinden zählt.</b> Schlecht geschlafen oder schwere Beine: Aus hart wird locker oder kürzer. Ausgefallenes wird nicht nachgeholt.</div>
          <div><b>3 : 1.</b> Drei Wochen steigern, eine leichter. Test alle {C.RULES.retestWeeks} Wochen, die Tempos passen sich an.</div>
          <div><b>Essen.</b> Eiweiß 1,6 g pro kg, im Defizit 1,8 g. Langsam abnehmen, höchstens 1 % pro Woche. <Src k="protein" /> <Src k="cut" /></div>
        </div></section>
    </>
  );
}

// ---------- Blätter ----------
function RpePick({ sh, re }) {
  return (
    <>
      <h3 class="cc-sub">Wie anstrengend war es insgesamt?</h3>
      <div class="cc-rpe">{[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => <button key={n} aria-pressed={sh.rpe === n} onClick={() => { sh.rpe = n; re(); }}>{n}</button>)}</div>
      <div class="cc-rpe-t">{sh.rpe ? RPE_T[sh.rpe] : 'Antippen'}</div>
    </>
  );
}
function Step({ label, value, onMinus, onPlus }) {
  return <div class="cc-step"><button aria-label={`weniger ${label}`} onClick={onMinus}>−</button><b>{value}</b><button aria-label={`mehr ${label}`} onClick={onPlus}>+</button></div>;
}
function Sheets({ S, LOG, sheet: sh, close, open, fb, re, U }) {
  const tick = useRef(null);
  useEffect(() => () => clearInterval(tick.current), []);
  if (!sh) return null;
  const T = (title, body, done, doneLabel) => <Sheet open title={title} onClose={close} onDone={done} doneLabel={doneLabel}><div class="cc-sheet">{body}</div></Sheet>;

  if (sh.type === 'fb') return T(sh.title, <><section class="sp-card cc-card cc-fb">{sh.msg.map((m, i) => <p key={i}>{m}</p>)}</section><button class="btn" onClick={close}>Fertig</button></>);

  if (sh.type === 'body') {
    const b = S.body[S.body.length - 1] || {};
    const save = () => {
      const kg = num(val('cc-bkg')); if (!kg || kg < 30 || kg > 200) return toast('Bitte das Gewicht in kg eintragen.');
      const wf = (S.food || []).filter((x) => x.day > C.add(S.today, -7));
      const kcal = wf.length ? Math.round(C.avg(wf.map((x) => x.kcal))) : null, protein = wf.length ? Math.round(C.avg(wf.map((x) => x.p))) : null;
      S.body = S.body.filter((x) => x.day !== S.today); S.body.push({ day: S.today, kg, kcal, protein }); commit();
      fb([`Gespeichert: ${C.n1(kg)} kg.${wf.length ? ` Aus dem Bereich Essen: Ø ${kcal} kcal und ${protein} g Eiweiß pro Tag (${C.n1(protein / kg)} g pro kg).` : ''}`]);
    };
    return T('Gewicht', <><section class="sp-card cc-card"><p>Gewicht von der Waage, am besten morgens. Kalorien und Eiweiß holt die App aus dem Bereich Essen.</p>
      <div class="cc-num"><label>Gewicht (kg)<input id="cc-bkg" inputmode="decimal" defaultValue={b.kg ? String(b.kg).replace('.', ',') : ''} /></label></div></section>
      <button class="btn" onClick={save}>Speichern</button></>, save, 'Speichern');
  }

  if (sh.type === 'food') {
    const v = sh.v || {};
    const read = () => Object.fromEntries([['kcal', 'cc-fk'], ['p', 'cc-fp'], ['c', 'cc-fc'], ['f', 'cc-ff']].map(([k, id]) => { const n = parseInt(String(val(id)).replace(/\D/g, ''), 10); return [k, Number.isFinite(n) ? Math.min(n, k === 'kcal' ? 9000 : 900) : null]; }));
    const parse = () => {
      const r = C.parseFood(val('cc-fpaste'));
      const miss = [['kcal', 'Kalorien'], ['p', 'Eiweiß'], ['c', 'Kohlenhydrate'], ['f', 'Fett']].filter(([k]) => r[k] == null).map((x) => x[1]);
      const cur = read();
      sh.v = { ...Object.fromEntries(Object.entries(cur).filter(([, x]) => x != null)), ...Object.fromEntries(Object.entries(r).filter(([k, x]) => x != null && k !== 'day')) };
      sh.miss = miss.length === 4 ? 'Im Text keine Zahlen gefunden. Bitte von Hand eintragen.' : miss.length ? `Nicht gefunden: ${miss.join(', ')}. Bitte ergänzen.` : null;
      sh.k = (sh.k || 0) + 1; re();
    };
    const save = () => {
      const x = read(); if (!x.kcal) { sh.miss = 'Bitte mindestens die Kalorien eintragen.'; return re(); }
      saveFood(S, { day: sh.day, kcal: x.kcal, p: x.p || 0, c: x.c || 0, f: x.f || 0, src: 'hand' });
      fb(foodMsg(S, sh.day));
    };
    const pickDay = (d) => { const x = (S.food || []).find((y) => y.day === d); sh.day = d; sh.v = x ? { ...x } : {}; sh.miss = null; sh.k = (sh.k || 0) + 1; re(); };
    const dd = [[S.today, 'Heute'], [C.add(S.today, -1), 'Gestern']];
    return T('Übertragen', <><section class="sp-card cc-card">
      <h3>Welcher Tag?</h3>
      {dd.some(([d]) => d === sh.day) ? <Seg value={sh.day} options={dd} onChange={pickDay} label="Tag" /> : <p>{C.WDL[C.wd(sh.day)]}, {dm(sh.day)}</p>}
      <p>In MyFitnessPal unter Tagebuch → Nährwerte die Summe ablesen. Oder den Text dort kopieren und hier einfügen, dann füllt die App die Felder.</p>
      <textarea id="cc-fpaste" class="cc-input cc-paste" rows="3" placeholder="Text aus MyFitnessPal einfügen" />
      <button class="btn soft" onClick={parse}>Zahlen aus dem Text holen</button>
      {sh.miss && <p class="err">{sh.miss}</p>}
      <div class="cc-num" key={'a' + (sh.k || 0)}><label>Kalorien<input id="cc-fk" inputmode="numeric" defaultValue={v.kcal ?? ''} /></label><label>Eiweiß (g)<input id="cc-fp" inputmode="numeric" defaultValue={v.p ?? ''} /></label></div>
      <div class="cc-num" key={'b' + (sh.k || 0)}><label>Kohlenhydrate (g)<input id="cc-fc" inputmode="numeric" defaultValue={v.c ?? ''} /></label><label>Fett (g)<input id="cc-ff" inputmode="numeric" defaultValue={v.f ?? ''} /></label></div></section>
      <button class="btn" onClick={save}>Speichern</button></>, save, 'Speichern');
  }

  if (sh.type === 'kurz') {
    const sc = (S.shortcut ||= { on: false, at: '21:30' });
    return T('Kurzbefehl', <>
      <section class="sp-card cc-card"><h3>So funktioniert's</h3><p>MyFitnessPal schreibt jede Mahlzeit in Apple Health. Ein Kurzbefehl liest abends die Tagessumme dort aus und kopiert vier Zahlen: Kalorien, Eiweiß, Kohlenhydrate, Fett. Du öffnest Gspusi und tippst unter Essen auf „Einfügen“. Die Werte bleiben verschlüsselt, kein Server sieht sie.</p></section>
      <section class="sp-card cc-card"><h3>1. MyFitnessPal mit Health verbinden</h3><p>In MyFitnessPal: Mehr → Apps &amp; Geräte → Health. Bei „Ernährung“ Schreiben erlauben.</p></section>
      <section class="sp-card cc-card"><h3>2. Kurzbefehl bauen (etwa 5 Minuten)</h3><p>In der App Kurzbefehle auf + tippen, Name „Gspusi Essen“. Diese Aktionen nacheinander hinzufügen:</p>
        <ol class="cc-howto">
          <li>„Health-Samples suchen“: Typ <b>Nahrungsenergie</b>, Startdatum „ist heute“. Danach „Statistik berechnen“ mit <b>Summe</b>.</li>
          <li>Dasselbe noch dreimal für <b>Protein</b>, <b>Kohlenhydrate</b> und <b>Fett gesamt</b>.</li>
          <li>„Text“ mit diesem Inhalt, die Platzhalter durch die vier Summen ersetzen: <span class="cc-mono">Gspusi Essen Kalorien [1] Eiweiß [2] Kohlenhydrate [3] Fett [4]</span></li>
          <li>„In Zwischenablage kopieren“ und „Mitteilung anzeigen“ mit „Essen kopiert, in Gspusi Einfügen tippen“.</li>
        </ol></section>
      <section class="sp-card cc-card"><h3>3. Jeden Abend automatisch</h3><p>Kurzbefehle → Automation → + → Tageszeit, z. B. 21:30, täglich → „Sofort ausführen“ → Kurzbefehl „Gspusi Essen“.</p>
        <div class="cc-tog"><span id="cc-kz-l"><b>Kurzbefehl ist eingerichtet</b><small>Dann erinnert Gspusi an das Einfügen</small></span><Switch on={!!sc.on} labelledby="cc-kz-l" onChange={(on) => { sc.on = on; commit(); }} /></div>
        <label class="cc-field"><span>Uhrzeit der Automation</span><select value={sc.at} onChange={(e) => { sc.at = e.currentTarget.value; commit(); }}>{['20:00', '21:00', '21:30', '22:00', '23:00'].map((x) => <option key={x}>{x}</option>)}</select></label>
        <p class="cc-small">Isst du nach der Automation noch etwas: Kurzbefehl am nächsten Morgen mit „gestern“ laufen lassen oder den Tag unter Essen → Tage antippen und korrigieren.</p></section>
    </>);
  }

  if (sh.type === 'stadd') {
    const save = () => {
      const sec = (num(val('cc-smin')) || 0) * 60 + (num(val('cc-ssec')) || 0); if (!sec || sec > 3600) return toast('Bitte eine Zeit eintragen.');
      const prev = (S.stationLog || []).filter((x) => x.st === sh.st), best = prev.length ? Math.min(...prev.map((x) => x.sec)) : null, nm = STX.find((x) => x[0] === sh.st);
      (S.stationLog ||= []).push({ day: S.today, st: sh.st, sec }); commit(); U({ stx: sh.st, stage: 'stx' });
      fb([best === null ? `${nm[1]}: erste Zeit ${mmss(sec)}. Ab jetzt siehst du den Verlauf.` : sec < best ? `${nm[1]}: neue Bestzeit, ${Math.round(best - sec)} s schneller als bisher.` : `${nm[1]}: ${mmss(sec)}, Bestzeit bleibt ${mmss(best)}. Mit müden Beinen nach dem Laufen ist das normal.`]);
    };
    return T('Stationszeit', <><section class="sp-card cc-card"><h3>Welche Station?</h3><p>Halbe Rennstrecke, so wie bei Doubles.</p>
      <div class="cc-times">{STX.map((x) => <button key={x[0]} aria-pressed={sh.st === x[0]} onClick={() => { sh.st = x[0]; re(); }}>{x[1]}<small>{x[2]}</small></button>)}</div>
      <div class="cc-num"><label>Minuten<input id="cc-smin" inputmode="numeric" defaultValue="2" /></label><label>Sekunden<input id="cc-ssec" inputmode="numeric" defaultValue="30" /></label></div></section>
      <button class="btn" onClick={save}>Speichern</button></>, save, 'Speichern');
  }

  if (sh.type === 'time') {
    const opts = C.slotOptions(sh.day, S), cur = (C.slot(sh.day, S) || {}).start, w = C.wd(sh.day), work = S.cal.workAt ? S.cal.workAt(sh.day) : S.cal.work[w];
    const save = () => {
      const t = val('cc-tcustom') || sh.pick; if (!t) return;
      const fix = !!sh.fix;
      if (fix) { (S.cal.fixed ||= {})[w] = t; if (S.cal.at) delete S.cal.at[sh.day]; } else { if (S.cal.fixed) delete S.cal.fixed[w]; (S.cal.at ||= {})[sh.day] = t; }
      (S.cal.ok ||= {})[sh.day] = true; commit();
      fb([fix ? `Jeden ${C.WDL[w]} um ${t}. Der Coach plant ab jetzt so.` : `${C.WDL[w]} um ${t}. Gilt nur für diesen Tag.`]);
    };
    if (sh.fix === undefined) sh.fix = !!(S.cal.fixed && S.cal.fixed[w]);
    return T('Uhrzeit', <><section class="sp-card cc-card"><h3>{C.WDL[w]}, {dm(sh.day)}</h3><p>{work ? `Arbeit ${work[0]}–${work[1]}` : 'Kein Arbeitstag'}{S.cal.events.filter((e) => e.day === sh.day).map((e) => `, Termin ${e.from}–${e.to}`).join('')}. Vorschlag des Coachs: {cur || '–'}.</p>
      <div class="cc-times">{opts.map((t) => <button key={t} aria-pressed={sh.pick === t} onClick={() => { sh.pick = t; sh.k = (sh.k || 0) + 1; re(); }}>{t}{work && C.mins(t) === C.mins(work[1]) + (S.cal.gap ?? 30) && <small>nach der Arbeit</small>}</button>)}</div>
      <label class="cc-field" key={'t' + (sh.k || 0)}><span>Eigene Uhrzeit</span><input id="cc-tcustom" type="time" defaultValue={sh.pick || cur || '19:00'} /></label>
      <div class="cc-tog"><span id="cc-fix-l"><b>Jeden {C.WDL[w]} so</b><small>Sonst gilt die Zeit nur für diesen Tag.</small></span><Switch on={sh.fix} labelledby="cc-fix-l" onChange={(v) => { sh.fix = v; re(); }} /></div></section>
      <button class="btn" onClick={save}>Übernehmen</button>
      {((S.cal.at && S.cal.at[sh.day]) || (S.cal.fixed && S.cal.fixed[w])) && <button class="btn ghost" onClick={() => { if (S.cal.at) delete S.cal.at[sh.day]; if (S.cal.fixed) delete S.cal.fixed[w]; commit(); close(); }}>Wieder Vorschlag des Coachs</button>}</>, save, 'Übernehmen');
  }

  if (sh.type === 'cat') {
    const t = S.gymPlan[sh.t], q = (sh.q || '').toLowerCase();
    const all = (S.custom || []).concat(C.CATALOG).filter((x) => (!sh.g || x.group === sh.g) && (!q || x.name.toLowerCase().includes(q)));
    const add = (name) => { const x = C.info(name, S); if (!t.ex.some((e) => e.name === x.name)) t.ex.push({ name: x.name, sets: 3, lo: x.lo, hi: x.hi, step: x.step, startKg: 0 }); if (x.group === 'Beine' || x.group === 'Po') t.legs = true; commit(); };
    const custom = () => {
      const name = val('cc-cn').trim().slice(0, 40); if (!name) return toast('Bitte einen Namen eintragen.');
      const group = val('cc-cgp'), step = num(val('cc-cst')) || 0;
      S.custom = (S.custom || []).filter((x) => x.name !== name).concat({ name, group, equip: 'eigene', step, test: false, lo: 8, hi: 12 });
      if (!t.ex.some((e) => e.name === name)) t.ex.push({ name, sets: 3, lo: 8, hi: 12, step, startKg: 0 });
      sh.q = ''; commit();
    };
    return T('Übungskatalog', <>
      <input class="cc-input" placeholder="Suchen" value={sh.q || ''} aria-label="Übung suchen" onInput={(e) => { sh.q = e.currentTarget.value; re(); }} />
      <div class="cc-gchips"><button aria-pressed={!sh.g} onClick={() => { sh.g = ''; re(); }}>Alle</button>{C.GROUPS.map((g) => <button key={g} aria-pressed={sh.g === g} onClick={() => { sh.g = g; re(); }}>{g}</button>)}</div>
      <div><div class="group-h"><span>Für {t.name}</span><b>{all.length}</b></div><div class="list">{all.length ? all.map((x) => { const inPlan = t.ex.some((e) => e.name === x.name); return <button key={x.name} class="row plain tap wide" disabled={inPlan} onClick={() => add(x.name)}><div class="body"><div class="t">{x.name}</div><div class="m">{x.group} · {x.equip || 'eigene'} · {x.lo}–{x.hi}</div></div>{inPlan ? <span class="pill">im Plan</span> : <span class="cc-plus">+</span>}</button>; }) : <div class="row plain"><div class="body"><div class="t">Nichts gefunden</div></div></div>}</div></div>
      <section class="sp-card cc-card"><h3>Eigene Übung</h3><p>Für alles, was nicht im Katalog steht.</p>
        <div class="cc-num"><label>Name<input id="cc-cn" maxlength="40" defaultValue={sh.q || ''} /></label></div>
        <div class="cc-num"><label>Muskelgruppe<select id="cc-cgp">{C.GROUPS.map((g) => <option key={g}>{g}</option>)}</select></label><label>Steigerung (kg)<input id="cc-cst" inputmode="decimal" defaultValue="2,5" /></label></div>
        <button class="btn soft" onClick={custom}>Hinzufügen</button></section>
    </>);
  }

  if (sh.type === 'test') {
    const save = () => {
      const msg = [];
      for (const r of sh.rows) {
        const max = Math.round(C.testMax(r.kg, r.reps, r.rir) * 10) / 10, old = S.strength[r.name], e = S.gymPlan.flatMap((t) => t.ex).find((x) => x.name === r.name);
        S.strength[r.name] = { max, day: S.today };
        const kg = C.startFrom(max, { ...C.info(r.name, S), ...e });
        msg.push(`${r.name}: Maximum etwa ${C.n1(max)} kg${old ? ` (vorher ${C.n1(old.max)})` : ''}. Für Muskelaufbau ${e.sets} × ${e.lo}–${e.hi} mit ${C.n1(kg)} kg, das sind ${Math.round((kg / max) * 100)} % davon.`);
      }
      msg.push('Jeder Satz endet mit 1–2 Wiederholungen in Reserve. Schaffst du alle Sätze mit der oberen Zahl, geht das Gewicht hoch.');
      commit(); fb(msg, 'Krafttest');
    };
    return T('Krafttest', <>
      <section class="sp-card cc-card"><p>Nach dem Aufwärmen pro Übung einen schweren Satz mit 3–8 Wiederholungen. Aufhören, wenn noch 1–3 gehen würden, und eintragen, wie viele noch drin waren.</p></section>
      {!sh.rows.length && <p class="note">Erst unter Fortschritt → Beine & Po Übungen zum Verfolgen auswählen.</p>}
      {sh.rows.map((r, i) => (
        <section key={r.name} class="sp-card cc-card"><h3>{r.name}</h3>
          <div class="cc-set two"><Step label="Gewicht" value={`${C.n1(r.kg)} kg`} onMinus={() => { r.kg = Math.max(0, +(r.kg - (C.info(r.name, S).step || 1)).toFixed(2)); re(); }} onPlus={() => { r.kg = +(r.kg + (C.info(r.name, S).step || 1)).toFixed(2); re(); }} />
            <Step label="Wiederholungen" value={`${r.reps} ×`} onMinus={() => { r.reps = Math.max(1, r.reps - 1); re(); }} onPlus={() => { r.reps = Math.min(15, r.reps + 1); re(); }} /></div>
          <div class="cc-sub">Wie viele wären noch gegangen?</div>
          <Seg value={r.rir} options={[0, 1, 2, 3, 4].map((n) => [n, n === 4 ? '4+' : String(n)])} onChange={(v) => { r.rir = v; re(); }} label="Reserve" />
          <p class="cc-small">Geschätztes Maximum: <b>{C.n1(C.testMax(r.kg, r.reps, r.rir))} kg</b></p></section>
      ))}
      {sh.rows.length > 0 && <button class="btn" onClick={save}>Auswerten</button>}
    </>, sh.rows.length ? save : undefined, 'Auswerten');
  }

  if (sh.type === 'bike') {
    const save = () => {
      if (!sh.rpe) return toast('Bitte noch antippen, wie anstrengend es war.');
      const min = num(val('cc-bmin')) || 60, km = num(val('cc-bkm'));
      LOG.push({ day: S.today, kind: 'bike', title: val('cc-btitle').trim().slice(0, 40) || 'Rad', min, km, rpe: sh.rpe }); commit();
      fb(['Gespeichert. Lockeres Radfahren zählt zur Ausdauer und schont die Gelenke.']);
    };
    return T('Eintragen', <><section class="sp-card cc-card"><h3>Rad oder andere Einheit</h3>
      <div class="cc-num"><label>Was?<input id="cc-btitle" maxlength="40" defaultValue="Rad" /></label></div>
      <div class="cc-num"><label>Minuten<input id="cc-bmin" inputmode="numeric" defaultValue="60" /></label><label>Kilometer<input id="cc-bkm" inputmode="decimal" placeholder="optional" /></label></div><RpePick sh={sh} re={re} /></section>
      <button class="btn" onClick={save} disabled={!sh.rpe}>Speichern</button></>, save, 'Speichern');
  }

  // Training läuft / Abschluss
  const c = sh.card;
  const fin = () => { clearInterval(tick.current); sh.run = false; sh.step = 'end'; re(); };
  if (sh.step === 'go') {
    if (c.kind === 'gym') {
      return T(c.title, <>{c.lines.map((l, li) => (
        <section key={li} class="sp-card cc-card"><h3>{l.ex}</h3><p class="cc-small">{l.why} · Bereich {l.range}</p>
          {sh.sets[li].map((s, si) => {
            const step = (S.gymPlan[c.tpl]?.ex.find((x) => x.name === l.ex) || {}).step || 1;
            return <div key={si} class="cc-set"><span class="n">{si + 1}</span>
              <Step label="Gewicht" value={`${C.n1(s.kg)} kg`} onMinus={() => { s.kg = Math.max(0, +(s.kg - step).toFixed(2)); re(); }} onPlus={() => { s.kg = +(s.kg + step).toFixed(2); re(); }} />
              <Step label="Wiederholungen" value={`${s.reps} ×`} onMinus={() => { s.reps = Math.max(0, s.reps - 1); re(); }} onPlus={() => { s.reps += 1; re(); }} />
              <button class="cc-tick" aria-pressed={s.ok} aria-label="Satz erledigt" onClick={() => { s.ok = !s.ok; re(); }}><Icon n="check" /></button></div>;
          })}
          <div class="cc-sub">Letzter Satz: wie viele wären noch gegangen?</div>
          <Seg value={sh.rir[li]} options={[0, 1, 2, 3].map((n) => [n, n === 3 ? '3+' : String(n)])} onChange={(v) => { sh.rir[li] = v; re(); }} label="Reserve" />
        </section>
      ))}<button class="btn" onClick={fin}>Training beenden</button></>, fin, 'Training beenden');
    }
    const timer = () => {
      sh.run = !sh.run; clearInterval(tick.current);
      if (sh.run) tick.current = setInterval(() => { sh.sec += 1; const e = document.getElementById('cc-tm'); if (e) e.textContent = fmtT(sh.sec); }, 1000);
      re();
    };
    return T('Läuft', <><div class="cc-timer" id="cc-tm">{fmtT(sh.sec || 0)}</div><button class={`btn${sh.run ? ' ghost' : ''}`} onClick={timer}>{sh.run ? 'Pause' : sh.sec ? 'Weiter' : 'Los'}</button>
      <ul class="cc-steps plain">{c.steps.map((s, i) => <li key={i} class="sp-card cc-card"><b>{s[0]}</b>{s[1] && <span class="pace">{s[1]}</span>}{s[2] && <small>{s[2]}</small>}</li>)}</ul>
      <button class="btn" onClick={fin}>Lauf beenden</button></>, fin, 'Lauf beenden');
  }
  const est = c.kind === 'run' ? (c.run === 'test' ? 3 : Math.round(((Math.round(sh.sec / 60) || c.min) * 60) / avg2(C.zones(S.test).easy) * 10) / 10) : null;
  const save = () => {
    if (!sh.rpe) return toast('Bitte noch antippen, wie anstrengend es war.');
    let msg;
    if (c.kind === 'gym') {
      const sets = [], any = sh.sets.some((x) => x.some((y) => y.ok));
      c.lines.forEach((l, li) => { const keep = sh.sets[li].filter((s) => s.ok || !any); keep.forEach((s, si) => sets.push({ ex: l.ex, kg: s.kg, reps: s.reps, rir: si === keep.length - 1 ? sh.rir[li] : null })); });
      const e = { day: S.today, kind: 'gym', tpl: c.tpl, title: c.title, min: Math.max(30, Math.round(sh.sec / 60) || 60), rpe: sh.rpe, sets };
      LOG.push(e); msg = C.afterGym(S, e);
    } else {
      const min = num(val('cc-fmin')) || c.min, km = num(val('cc-fkm'));
      const e = { day: S.today, kind: 'run', run: c.run, type: c.type, title: c.run === 'test' ? '3-km-Test' : c.title, min, km, rpe: sh.rpe, hit: sh.hit !== false };
      LOG.push(e); msg = C.afterRun(S, e);
      if (km && c.run !== 'test') { const l30 = C.longest30(LOG.filter((x) => x !== e), S.today); if (l30 && km > l30 * 1.1) msg.push(`Achtung: ${C.n1(km)} km sind mehr als 10 % über deinem längsten Lauf der letzten 30 Tage (${C.n1(l30)} km). Das erhöht das Verletzungsrisiko.`); }
    }
    commit(); fb(msg);
  };
  return T("Wie war's?", <><section class="sp-card cc-card"><h3>{c.title}</h3>
    {c.kind === 'run' && <div class="cc-num"><label>{c.run === 'test' ? 'Zeit für 3 km (min)' : 'Minuten'}<input id="cc-fmin" inputmode="decimal" defaultValue={c.run === 'test' ? C.n1(S.test.sec / 60) : (Math.round(sh.sec / 60) || c.min)} /></label><label>Kilometer<input id="cc-fkm" inputmode="decimal" defaultValue={est ?? ''} /></label></div>}
    <RpePick sh={sh} re={re} />
    {c.run === 'key' && <><h3 class="cc-sub">Tempo in allen Wiederholungen geschafft?</h3><Seg value={sh.hit !== false} options={[[true, 'Ja'], [false, 'Nein']]} onChange={(v) => { sh.hit = v; re(); }} label="Tempo geschafft" /></>}
  </section><button class="btn" onClick={save} disabled={!sh.rpe}>Speichern</button><button class="btn ghost" onClick={() => { sh.step = 'go'; re(); }}>Zurück</button></>, save, 'Speichern');
}
