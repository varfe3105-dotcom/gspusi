import { useEffect, useState } from 'preact/hooks';
import { supabase } from './lib/supabase.js';
import { useStore, loadHousehold, stop, alive, refresh, me } from './lib/store.js';
import { Login, Mfa, Setup } from './screens/Auth.jsx';
import { Heute } from './screens/Heute.jsx';
import { Plan } from './screens/Plan.jsx';
import { Einkauf } from './screens/Einkauf.jsx';
import { Kalender } from './screens/Kalender.jsx';
import { TaskSheet } from './parts/TaskSheet.jsx';
import { WorkSheet } from './parts/WorkSheet.jsx';
import { CalendarSheet } from './parts/CalendarSheet.jsx';
import { syncStale } from './lib/calendars.js';
import { splitShopping } from './lib/lists.js';
import { Sport } from './screens/Sport.jsx';
import { SleepSheet } from './parts/SleepSheet.jsx';
import { useSport, loadSport, closeSport, forgetSport } from './lib/sport.js';
import { Coach } from './screens/Coach.jsx';
import { useCoach, loadCoach, closeCoach, forgetCoach, setCalendar } from './lib/coachdata.js';
import { Settings } from './parts/Settings.jsx';
import { Icon, ToastHost } from './parts/ui.jsx';
import { today } from './lib/dates.js';

const SCREENS = [['heute', 'Heute', 'sun'], ['plan', 'Plan', 'plan'], ['einkauf', 'Einkauf', 'cart'], ['kalender', 'Kalender', 'cal']];

export function App() {
  const [session, setSession] = useState(undefined);
  const [aal, setAal] = useState(null);
  const s = useStore();

  const checkAal = async () => {
    const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    setAal(data);
  };
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((ev, sess) => {
      setSession(sess);
      if (ev === 'SIGNED_OUT') { stop(); closeSport(); closeCoach(); setAal(null); }
    });
    return () => data.subscription.unsubscribe();
  }, []);
  useEffect(() => { if (session) checkAal(); }, [session?.access_token]);
  useEffect(() => {
    if (session && aal?.currentLevel === 'aal2' && s.status === 'idle') loadHousehold(session.user.id);
  }, [session?.user?.id, aal?.currentLevel, s.status]);

  if (import.meta.env.DEV && s.demo) return <Shell s={s} />;
  if (session === undefined) return <Splash />;
  if (!session) return <><Login /><ToastHost /></>;
  if (!aal) return <Splash />;
  if (aal.currentLevel !== 'aal2') return <Mfa enrolled={aal.nextLevel === 'aal2'} onDone={checkAal} />;
  if (s.status === 'loading' || s.status === 'idle') return <Splash />;
  if (s.status === 'error') return <ErrorView text={s.error} />;
  if (s.status === 'nohousehold') return <Setup onDone={() => loadHousehold(session.user.id)} />;
  return <Shell s={s} />;
}

const Splash = () => <main class="auth"><img src="icons/app-icon.svg" alt="Gspusi" class="auth-icon pulse" width="72" height="72" /></main>;
const ErrorView = ({ text }) => (
  <main class="auth"><div class="auth-card"><h1>Hoppla</h1><p class="auth-sub">{text}</p>
    <button class="btn" onClick={() => location.reload()}>Nochmal versuchen</button>
    <button class="link center" onClick={async () => { await forgetSport(); await forgetCoach(); supabase.auth.signOut(); }}>Abmelden</button></div></main>
);

function Shell({ s }) {
  const sport = useSport();
  const coach = useCoach();
  // Sport-Tab: wer PC-Sportdaten hat (Vincent), bekommt seinen Bereich; alle anderen (Lea) den Coach
  const showCoach = sport.checked && sport.status === 'none' && coach.status !== 'off';
  const tabs = sport.status !== 'none' ? [...SCREENS, ['sport', 'Sport', 'sport']] : showCoach ? [...SCREENS, ['coach', 'Sport', 'sport']] : SCREENS;
  useEffect(() => { if (sport.checked && sport.status === 'none') loadCoach(s.uid); }, [sport.checked, sport.status, s.uid]);
  const mine = me(s);
  useEffect(() => { if (mine) setCalendar(s.rows, mine.id); }, [s.rows, mine?.id]);
  const [want, setCur] = useState(location.hash.slice(1));
  const cur = tabs.some(([k]) => k === want) ? want : 'heute';
  const [sleep, setSleep] = useState(null); // Tag
  useEffect(() => { loadSport(s.uid); }, [s.uid]);
  const [sheet, setSheet] = useState(null); // {edit, kind, date}
  const [settings, setSettings] = useState(false);
  const [work, setWork] = useState(null); // Mitglieds-ID
  const [calSheet, setCalSheet] = useState(false);
  const go = (k) => { setCur(k); history.replaceState(null, '', '#' + k); };
  const t = today();
  const dueCount = alive(s.rows.hh_tasks).filter((x) => !x.paused && x.next_due && x.next_due <= t).length;
  const shopCount = splitShopping(s.rows.hh_shopping).normal.filter((x) => !x.done_at).length;
  const badge = { heute: dueCount, einkauf: shopCount };

  // App-Symbol-Zähler (iOS 16.4+ als Home-Bildschirm-App)
  useEffect(() => { try { navigator.setAppBadge?.(dueCount); } catch { /* nicht unterstützt */ } }, [dueCount]);

  // Termine aktualisieren, wenn die App geöffnet wird, und alle 5 Minuten nachsehen, solange sie offen ist
  useEffect(() => {
    const run = () => { if (document.visibilityState === 'visible') syncStale(); };
    run();
    const timer = setInterval(run, 5 * 60000);
    document.addEventListener('visibilitychange', run);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', run); };
  }, [s.hid, s.online]);

  const p = {
    s,
    go,
    openTask: (row) => setSheet({ edit: { type: 'task', row } }),
    openTodo: (row) => setSheet({ edit: { type: 'todo', row } }),
    newItem: (kind = 'rec', date) => setSheet({ kind, date }),
    openSettings: () => setSettings(true),
    openWork: (id) => { setSettings(false); setWork(id); },
    openCalendar: () => { setSettings(false); setCalSheet(true); },
    openSleep: (day = t) => setSleep(day),
  };
  return (
    <>
      <div class="app">
        <aside class="sidebar" aria-label="Bereiche">
          <div class="brand"><img src="icons/app-icon.svg" alt="" /><b>Gspusi</b></div>
          <nav>{tabs.map(([k, l, i]) => (
            <button key={k} aria-current={cur === k ? 'page' : undefined} onClick={() => go(k)}><Icon n={i} /><span>{l}</span>{badge[k] ? <span class="cnt">{badge[k]}</span> : null}</button>
          ))}</nav>
          <div class="side-people"><button class="link" onClick={() => setSettings(true)}><Icon n="gear" /> Einstellungen</button></div>
        </aside>
        <main>
          {!s.online && <div class="offline" role="status">Offline – Änderungen brauchen eine Verbindung</div>}
          <Heute {...p} active={cur === 'heute'} />
          <Plan {...p} active={cur === 'plan'} />
          <Einkauf {...p} active={cur === 'einkauf'} />
          <Kalender {...p} active={cur === 'kalender'} />
          {sport.status !== 'none' && <Sport {...p} active={cur === 'sport'} />}
          {showCoach && <Coach {...p} active={cur === 'coach'} />}
        </main>
      </div>
      <nav class="tabbar" aria-label="Bereiche">
        {tabs.map(([k, l, i]) => (
          <button key={k} aria-current={cur === k ? 'page' : undefined} onClick={() => go(k)}>
            <Icon n={i} /><span>{l}</span>{k === 'einkauf' && shopCount ? <span class="badge">{shopCount}</span> : null}
          </button>
        ))}
      </nav>
      {cur !== 'sport' && cur !== 'coach' && <button class="fab" onClick={() => p.newItem(cur === 'kalender' ? 'once' : 'rec')} aria-label="Neue Aufgabe"><Icon n="plus" /></button>}
      {cur === 'sport' && sport.status === 'ready' && <button class="fab" onClick={() => p.openSleep()} aria-label="Schlaf eintragen"><Icon n="moon" /></button>}
      <SleepSheet day={sleep} onClose={() => setSleep(null)} />
      <TaskSheet open={!!sheet} edit={sheet?.edit} kind={sheet?.kind} date={sheet?.date} onClose={() => setSheet(null)} />
      <Settings open={settings} onClose={() => { setSettings(false); refresh(); }} s={s} openWork={p.openWork} openCalendar={p.openCalendar} />
      <CalendarSheet open={calSheet} s={s} onClose={() => setCalSheet(false)} />
      <WorkSheet open={!!work} memberId={work} s={s} onClose={() => setWork(null)} />
      <ToastHost />
      <UpdateBanner />
    </>
  );
}

// „Neue Version – neu laden“
function UpdateBanner() {
  const [waiting, setWaiting] = useState(null);
  useEffect(() => {
    const h = (e) => setWaiting(e.detail);
    addEventListener('gspusi-update', h);
    return () => removeEventListener('gspusi-update', h);
  }, []);
  if (!waiting) return null;
  return (
    <div class="update" role="status">
      <span>Neue Version verfügbar</span>
      <button onClick={() => waiting.postMessage('update')}>Neu laden</button>
    </div>
  );
}
