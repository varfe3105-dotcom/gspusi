// Einen Kalender verbinden: Anbieter wählen, Link einfügen, fertig
import { useEffect, useState } from 'preact/hooks';
import { Sheet, Seg, toast } from './ui.jsx';
import { me } from '../lib/store.js';
import { connectCalendar } from '../lib/calendars.js';
import { cleanLink } from '../lib/events.js';

const HELP = {
  google: ['Am PC calendar.google.com öffnen und anmelden.', 'Links beim Kalender auf die drei Punkte tippen, dann „Einstellungen und Freigabe“.', 'Ganz unten „Privatadresse im iCal-Format“ kopieren und hier einfügen.'],
  apple: ['Auf dem iPhone die App „Kalender“ öffnen und unten auf „Kalender“ tippen.', 'Beim gewünschten Kalender auf das i tippen und „Öffentlicher Kalender“ einschalten.', '„Link teilen“ wählen, kopieren und hier einfügen.'],
};

export function CalendarSheet({ open, s, onClose }) {
  const [kind, setKind] = useState('google');
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (!open) { setUrl(''); setName(''); setErr(''); } }, [open]); // Link nicht im Speicher behalten

  const save = async () => {
    if (busy) return;
    setErr('');
    setBusy(true);
    try {
      const link = cleanLink(url);
      const r = await connectCalendar(me(s).id, name.trim() || (link.includes('icloud') ? 'Apple' : link.includes('outlook') ? 'Outlook' : 'Google'), link);
      toast(r.events == null ? 'Kalender verbunden' : `Kalender verbunden, ${r.events} ${r.events === 1 ? 'Termin' : 'Termine'} geladen`);
      onClose();
    } catch (e) { setErr(e.message); }
    setBusy(false);
  };

  return (
    <Sheet open={open} title="Kalender verbinden" onClose={onClose} onDone={save} doneLabel="Verbinden" doneDisabled={busy || !url.trim()}>
      <Seg label="Anbieter" value={kind} onChange={setKind} options={[['google', 'Google'], ['apple', 'Apple']]} />
      <ol class="steps">{HELP[kind].map((t) => <li key={t}>{t}</li>)}</ol>
      <div class="list form">
        <div class="row plain"><label for="cal-url">Link</label>
          <input id="cal-url" class="native-sel grow" type="url" inputmode="url" value={url} placeholder={kind === 'google' ? 'https://…/basic.ics' : 'webcal://…'} autocomplete="off" autocapitalize="off" spellcheck={false} maxlength="2000" onInput={(e) => { setUrl(e.currentTarget.value); setErr(''); }} /></div>
        <div class="row plain"><label for="cal-name">Name</label>
          <input id="cal-name" class="native-sel grow" value={name} placeholder="optional, z. B. Privat" maxlength="40" onInput={(e) => setName(e.currentTarget.value)} /></div>
      </div>
      {busy && <p class="note" role="status">Termine werden geladen …</p>}
      {err && <p class="err" role="alert">{err}</p>}
      <div class="foot">Ihr seht beide Titel und Uhrzeit. Orte, Notizen und Gäste werden nicht übernommen. Als „privat“ markierte Termine heißen hier nur „Belegt“. In der App sieht den Link niemand außer dir. Bitte gib ihn auch sonst nicht weiter.</div>
    </Sheet>
  );
}
