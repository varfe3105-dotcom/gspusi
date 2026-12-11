// Anmeldung: E-Mail + Passwort, danach Zwei-Faktor-Code (TOTP). Neue Konten gibt es nur per Einladung.
import { useEffect, useState } from 'preact/hooks';
import { supabase } from '../lib/supabase.js';
import { message } from '../lib/store.js';

function Frame({ title, sub, children }) {
  return (
    <main class="auth">
      <div class="auth-card">
        <img src="icons/app-icon.svg" alt="" class="auth-icon" width="72" height="72" />
        <h1>{title}</h1>
        {sub && <p class="auth-sub">{sub}</p>}
        {children}
      </div>
    </main>
  );
}

export function Login() {
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setErr('');
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: pw });
    setBusy(false);
    if (error) setErr(/invalid/i.test(error.message) ? 'E-Mail oder Passwort stimmt nicht.' : message(error));
  };
  return (
    <Frame title="Gspusi" sub="Unser Haushalt – bitte anmelden.">
      <form onSubmit={submit} class="auth-form">
        <div class="list">
          <label class="row plain"><span class="lbl">E-Mail</span>
            <input type="email" autocomplete="username" required value={email} onInput={(e) => setEmail(e.currentTarget.value)} /></label>
          <label class="row plain"><span class="lbl">Passwort</span>
            <input type="password" autocomplete="current-password" required value={pw} onInput={(e) => setPw(e.currentTarget.value)} /></label>
        </div>
        {err && <p class="err" role="alert">{err}</p>}
        <button class="btn" disabled={busy}>{busy ? 'Einen Moment …' : 'Anmelden'}</button>
        <p class="foot center">Noch kein Konto? Vincent legt es im Supabase-Dashboard an.</p>
      </form>
    </Frame>
  );
}

function CodeField({ onCode, busy }) {
  const [code, setCode] = useState('');
  return (
    <form class="auth-form" onSubmit={(e) => { e.preventDefault(); onCode(code); }}>
      <div class="list"><label class="row plain"><span class="lbl">Code</span>
        <input inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required placeholder="123456"
          value={code} onInput={(e) => { const v = e.currentTarget.value.replace(/\D/g, ''); setCode(v); if (v.length === 6) onCode(v); }} />
      </label></div>
      <button class="btn" disabled={busy || code.length !== 6}>{busy ? 'Prüfe …' : 'Bestätigen'}</button>
    </form>
  );
}

const SignOut = () => <button type="button" class="link center" onClick={() => supabase.auth.signOut()}>Abmelden</button>;

// Zwei-Faktor: einrichten (erstes Mal) oder Code eingeben
export function Mfa({ enrolled, onDone }) {
  const [setup, setSetup] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => {
    if (enrolled) return;
    (async () => {
      // alte, nie bestätigte Versuche aufräumen
      const { data } = await supabase.auth.mfa.listFactors();
      for (const f of data?.all || []) if (f.status !== 'verified') await supabase.auth.mfa.unenroll({ factorId: f.id });
      const { data: en, error } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Gspusi ' + new Date().toISOString().slice(0, 10) });
      if (error) setErr(message(error)); else setSetup(en);
    })();
  }, [enrolled]);

  const verify = async (code) => {
    setBusy(true); setErr('');
    let factorId = setup?.id;
    if (enrolled) {
      const { data } = await supabase.auth.mfa.listFactors();
      factorId = data?.totp?.[0]?.id;
    }
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
    setBusy(false);
    if (error) setErr('Der Code passt nicht. Bitte den aktuellen Code eingeben.');
    else onDone();
  };

  if (enrolled) {
    return (
      <Frame title="Code eingeben" sub="Öffne „Passwörter“ (oder deine Authenticator-App) und gib den 6-stelligen Code für Gspusi ein.">
        <CodeField onCode={verify} busy={busy} />
        {err && <p class="err" role="alert">{err}</p>}
        <SignOut />
      </Frame>
    );
  }
  return (
    <Frame title="Zwei-Faktor einrichten" sub="Einmalig: Damit niemand mit deinem Passwort allein an eure Daten kommt.">
      {!setup && !err && <p class="foot center">Wird vorbereitet …</p>}
      {setup && (
        <>
          <ol class="steps">
            <li>Auf dem iPhone: <a class="link" href={setup.totp.uri}>Code in „Passwörter“ hinzufügen</a>. Am PC: den QR-Code mit dem iPhone scannen.</li>
            <li>Den 6-stelligen Code unten eingeben.</li>
          </ol>
          <img class="qr" src={setup.totp.qr_code} alt="QR-Code für die Zwei-Faktor-Einrichtung" width="180" height="180" />
          <details class="foot"><summary>Code lässt sich nicht scannen?</summary>
            <p>Schlüssel von Hand eintragen: <code class="secret">{setup.totp.secret}</code></p></details>
          <CodeField onCode={verify} busy={busy} />
        </>
      )}
      {err && <p class="err" role="alert">{err}</p>}
      <SignOut />
    </Frame>
  );
}

// Noch in keinem Haushalt: gründen (Vincent) oder Einladung annehmen (Lea)
export function Setup({ onDone }) {
  const [mode, setMode] = useState('join');
  const [name, setName] = useState('');
  const [hh, setHh] = useState('Unser Haushalt');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const go = async (e) => {
    e.preventDefault();
    setBusy(true); setErr('');
    const { error } = mode === 'create'
      ? await supabase.rpc('hh_create_household', { p_name: hh.trim(), p_display_name: name.trim(), p_color: '#2F6FC4' })
      : await supabase.rpc('hh_accept_invite', { p_display_name: name.trim(), p_color: '#A85C17' });
    setBusy(false);
    if (error) setErr(message(error)); else onDone();
  };
  return (
    <Frame title="Willkommen" sub="Gehörst du schon zu einem Haushalt?">
      <form class="auth-form" onSubmit={go}>
        <div class="seg" role="group" aria-label="Haushalt">
          <button type="button" aria-pressed={mode === 'join'} onClick={() => setMode('join')}>Ich wurde eingeladen</button>
          <button type="button" aria-pressed={mode === 'create'} onClick={() => setMode('create')}>Neu gründen</button>
        </div>
        <div class="list">
          <label class="row plain"><span class="lbl">Dein Name</span>
            <input required maxlength="30" value={name} onInput={(e) => setName(e.currentTarget.value)} placeholder="z. B. Lea" /></label>
          {mode === 'create' && <label class="row plain"><span class="lbl">Haushalt</span>
            <input required maxlength="60" value={hh} onInput={(e) => setHh(e.currentTarget.value)} /></label>}
        </div>
        {err && <p class="err" role="alert">{err}</p>}
        <button class="btn" disabled={busy}>{mode === 'create' ? 'Haushalt gründen' : 'Beitreten'}</button>
      </form>
      <SignOut />
    </Frame>
  );
}
