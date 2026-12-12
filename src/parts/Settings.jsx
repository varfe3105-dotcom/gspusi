import { useState } from 'preact/hooks';
import { Sheet, Icon, attempt, toast } from './ui.jsx';
import { supabase } from '../lib/supabase.js';
import { alive, me, members, update, refresh, getStore, message } from '../lib/store.js';
import { shortDate } from '../lib/dates.js';
import { personClass } from '../screens/common.jsx';

export function Settings({ open, onClose, s, openWork }) {
  const my = me(s);
  const isOwner = my?.role === 'owner';
  const [email, setEmail] = useState('');
  const [name, setName] = useState(my?.display_name || '');
  const invites = alive(s.rows.hh_invites || []);
  const hh = s.rows.hh_households[0];

  const invite = async (e) => {
    e.preventDefault();
    const v = email.trim().toLowerCase();
    if (!v) return;
    // Einladungen: nur household_id und email senden – die ID vergibt die Datenbank (Spaltenrechte)
    const r = await attempt(async () => {
      const { error } = await supabase.from('hh_invites').insert({ household_id: getStore().hid, email: v });
      if (error) throw new Error(message(error));
      await refresh();
      return true;
    }, `Einladung für ${v} angelegt. Jetzt kann ${v} in Gspusi „Ich wurde eingeladen“ wählen.`);
    if (r) setEmail('');
  };
  const rename = () => name.trim() && name.trim() !== my.display_name && attempt(() => update('hh_members', my.id, { display_name: name.trim() }), 'Name gespeichert');

  return (
    <Sheet open={open} title="Einstellungen" onClose={onClose}>
      <div>
        <div class="group-h"><span>{hh?.name || 'Haushalt'}</span></div>
        <div class="list">
          {members(s).map((m) => (
            <div key={m.id} class={`row plain ${m.color?.toUpperCase() === '#A85C17' ? 'p-l' : 'p-v'}`}><i class="dot" />
              <div class="body"><div class="t">{m.display_name}{m.id === my?.id ? ' (du)' : ''}</div><div class="m">{m.role === 'owner' ? 'Hat den Haushalt gegründet' : 'Mitglied'}</div></div></div>
          ))}
        </div>
      </div>
      <div>
        <div class="group-h"><span>Dein Name</span></div>
        <div class="list form"><div class="row plain">
          <input class="native-sel grow" value={name} maxlength="30" aria-label="Dein Name" onInput={(e) => setName(e.currentTarget.value)} onBlur={rename} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
        </div></div>
      </div>
      <div>
        <div class="group-h"><span>Arbeitszeiten</span></div>
        <div class="list">
          {members(s).map((m) => {
            const n = new Set(alive(s.rows.hh_work).filter((w) => w.member_id === m.id).map((w) => w.weekday)).size;
            return (
              <button key={m.id} class={`row plain tap wide ${personClass(m.id, s)}`} onClick={() => openWork(m.id)}><i class="dot" />
                <div class="body"><div class="t">{m.display_name}</div><div class="m">{n ? `${n} ${n === 1 ? 'Arbeitstag' : 'Arbeitstage'}` : 'Noch nicht eingetragen'}</div></div>
                <Icon n="chev" cls="i chev" /></button>
            );
          })}
        </div>
      </div>
      {isOwner && (
        <div>
          <div class="group-h"><span>Jemanden einladen</span></div>
          <form class="add-line" onSubmit={invite}>
            <input type="email" value={email} onInput={(e) => setEmail(e.currentTarget.value)} placeholder="E-Mail-Adresse" aria-label="E-Mail-Adresse" autocomplete="off" />
            <button class="icon-btn" aria-label="Einladen"><svg class="i" aria-hidden="true"><use href="#i-plus" /></svg></button>
          </form>
          {invites.length > 0 && (
            <div class="list" style={{ marginTop: '10px' }}>
              {invites.map((v) => (
                <div key={v.id} class="row plain"><div class="body"><div class="t">{v.email}</div>
                  <div class="m">{v.accepted_at ? `Angenommen am ${shortDate(v.accepted_at.slice(0, 10))}` : `Offen bis ${shortDate(v.expires_at.slice(0, 10))}`}</div></div>
                  {!v.accepted_at && <button class="link" onClick={() => attempt(() => update('hh_invites', v.id, { deleted_at: new Date().toISOString() }), 'Einladung zurückgezogen')}>Zurückziehen</button>}
                </div>
              ))}
            </div>
          )}
          <div class="foot">So kommt Lea dazu: 1. Konto im Supabase-Dashboard anlegen (Authentication → Users → Add user). 2. Hier ihre E-Mail eintragen. 3. Sie meldet sich an, richtet den Code ein und tippt „Ich wurde eingeladen“.</div>
        </div>
      )}
      <div class="list">
        <button class="row plain tap danger-text" onClick={async () => { await supabase.auth.signOut(); toast('Abgemeldet'); }}>Abmelden</button>
      </div>
      <p class="note">Gspusi {__APP_VERSION__}</p>
    </Sheet>
  );
}

