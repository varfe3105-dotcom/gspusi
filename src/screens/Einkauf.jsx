import { useEffect, useMemo, useState } from 'preact/hooks';
import { Screen, Icon, Sheet, attempt, toast } from '../parts/ui.jsx';
import { memberById } from '../lib/store.js';
import { SECTIONS, parseList } from '../lib/parse.js';
import { splitShopping, bySection, doneOf } from '../lib/lists.js';
import { addShopping, addShoppingList, toggleShopping, clearDoneShopping, saveList, removeList } from '../lib/actions.js';
import { hm } from '../lib/dates.js';

function Item({ x, s }) {
  const done = !!x.done_at;
  return (
    <div class={`row plain${done ? ' done' : ''}`} role="checkbox" aria-checked={done} tabindex="0"
      onClick={() => attempt(() => toggleShopping(x))} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), attempt(() => toggleShopping(x)))}>
      <span class="box"><Icon n="check" /></span>
      <div class="body"><div class="t">{x.text}</div>{done && x.done_by && <div class="m">{memberById(x.done_by, s)?.display_name}</div>}</div>
      <span class="qty">{x.qty}</span>
    </div>
  );
}

function AddLine({ list, cls = '' }) {
  const [text, setText] = useState('');
  const label = list ? `Artikel zu „${list.name}“ hinzufügen` : 'Artikel hinzufügen';
  const add = async (e) => {
    e.preventDefault();
    const v = text.trim();
    if (!v) return;
    setText('');
    const r = await attempt(() => addShopping(v, list?.id));
    if (r?.merged) toast(`${r.item.text} steht schon drauf – Menge ergänzt`);
  };
  return (
    <form class={`add-line ${cls}`} onSubmit={add}>
      <input value={text} onInput={(e) => setText(e.currentTarget.value)} placeholder={list ? `Zu „${list.name}“ hinzufügen` : label} aria-label={label} autocomplete="off" enterkeyhint="done" maxlength="100" />
      <button class="icon-btn" aria-label={list ? label : 'Hinzufügen'}><Icon n="plus" /></button>
    </form>
  );
}

// Welche Listen aufgeklappt sind, merkt sich jedes Gerät selbst
const KEY = 'gspusi-listen-offen';
const readOpen = () => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } };

export function Einkauf({ s, active }) {
  const [paste, setPaste] = useState(null); // { list } oder { list: null } für den normalen Einkauf
  const [edit, setEdit] = useState(null);   // { list } oder {} für eine neue Liste
  const [opened, setOpened] = useState(readOpen);
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(opened)); } catch { /* ohne Merken */ } }, [opened]);
  const { normal, lists } = splitShopping(s.rows.hh_shopping, s.rows.hh_lists);
  const open = normal.filter((x) => !x.done_at), done = doneOf(normal);
  const last = normal.slice().sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''))[0];
  const pasteInto = paste && (paste.list ? lists.find((l) => l.list.id === paste.list.id)?.items || [] : normal);

  return (
    <Screen id="s-einkauf" title="Einkauf" active={active}
      sub={`${open.length} offen${last ? ` · zuletzt ${hm(last.updated_at || last.created_at)}` : ''}`}
      actions={<button class="icon-btn" onClick={() => setPaste({ list: null })} aria-label="Liste einfügen"><Icon n="paste" /></button>}>
      <div class="content">
        <AddLine />
        {lists.length > 0 && (
          <div><div class="group-h"><span>Eigene Listen</span><button class="link" onClick={() => setEdit({})}>Neue Liste</button></div>
            <div class="own-lists">{lists.map((l) => (
              <OwnList key={l.list.id} {...l} s={s} opened={opened.includes(l.list.id)}
                onToggle={() => setOpened((o) => (o.includes(l.list.id) ? o.filter((x) => x !== l.list.id) : [...o, l.list.id]))}
                onPaste={() => setPaste({ list: l.list })} onEdit={() => setEdit({ list: l.list })} />
            ))}</div></div>
        )}
        {!open.length && <div class="list"><div class="row plain"><div class="body"><div class="t">{lists.length ? 'Für den normalen Einkauf fehlt nichts.' : 'Die Liste ist leer.'}</div><div class="m">Tipp: Mit „Liste einfügen“ übernimmst du ganze Rezepte oder Notizen.</div></div></div></div>}
        {bySection(normal, SECTIONS).map(([sec, list]) => (
          <div key={sec} class="shop"><div class="group-h"><span>{sec}</span><b>{list.length}</b></div>
            <div class="list">{list.map((x) => <Item key={x.id} x={x} s={s} />)}</div></div>
        ))}
        {done.length > 0 && (
          <div class="shop"><div class="group-h"><span>Erledigt · {done.length}</span>
            <button class="link" onClick={() => attempt(() => clearDoneShopping(), `${done.length} erledigte Artikel gelöscht`)}>Erledigte löschen</button></div>
            <div class="list">{done.map((x) => <Item key={x.id} x={x} s={s} />)}</div></div>
        )}
        <button class="btn soft" onClick={() => setPaste({ list: null })}><Icon n="paste" />Ganze Liste einfügen</button>
        {s.hasLists && !lists.length && <button class="btn soft" onClick={() => setEdit({})}><Icon n="plus" />Eigene Liste anlegen, z. B. Weihnachten</button>}
      </div>
      <PasteSheet open={!!paste} list={paste?.list} onClose={() => setPaste(null)} existing={pasteInto || []} />
      <ListSheet edit={edit} doneCount={edit?.list ? doneOf(lists.find((l) => l.list.id === edit.list.id)?.items || []).length : 0}
        onClose={() => setEdit(null)} onNew={(id) => setOpened((o) => [...o, id])} />
    </Screen>
  );
}

function OwnList({ list, items, open, s, opened, onToggle, onPaste, onEdit }) {
  const done = doneOf(items);
  const info = !items.length ? 'Noch leer' : !open ? 'Alles erledigt' : done.length ? `${open} von ${items.length} offen` : `${open} offen`;
  return (
    <div class="list shop own">
      <button type="button" class="row plain tap wide" aria-expanded={opened} onClick={onToggle}>
        <div class="body"><div class="t">{list.name}</div><div class="m">{info}</div></div><Icon n="chev" cls={`i chev${opened ? ' open' : ''}`} />
      </button>
      {opened && (
        <div class="own-in">
          <AddLine list={list} cls="in" />
          {bySection(items, SECTIONS).map(([sec, l]) => (
            <div key={sec}><div class="sub-h">{sec}</div>{l.map((x) => <Item key={x.id} x={x} s={s} />)}</div>
          ))}
          {done.length > 0 && <div><div class="sub-h">Erledigt · {done.length}</div>{done.map((x) => <Item key={x.id} x={x} s={s} />)}</div>}
          <div class="own-acts"><button type="button" class="link" onClick={onPaste}>Liste einfügen</button><button type="button" class="link" onClick={onEdit}>Bearbeiten</button></div>
        </div>
      )}
    </div>
  );
}

function ListSheet({ edit, doneCount, onClose, onNew }) {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const list = edit?.list;
  useEffect(() => { if (edit) setName(list?.name || ''); }, [edit]);
  const save = async (e) => {
    e?.preventDefault();
    if (busy || !name.trim()) return;
    setBusy(true);
    const r = await attempt(() => saveList(name, list));
    setBusy(false);
    if (!r) return;
    if (!list) onNew(r.id);
    onClose();
  };
  return (
    <Sheet open={!!edit} title={list ? 'Liste bearbeiten' : 'Neue Liste'} onClose={onClose} onDone={save} doneLabel="Speichern" doneDisabled={busy || !name.trim()}>
      <form onSubmit={save}>
        <div class="field"><input value={name} onInput={(e) => setName(e.currentTarget.value)} aria-label="Name der Liste" placeholder="Name, z. B. Weihnachten" maxlength="40" autocomplete="off" enterkeyhint="done" /></div>
        <div class="foot">Die Artikel bleiben getrennt vom normalen Einkauf. Ihr seht die Liste beide.</div>
      </form>
      {list && (
        <div class="list">
          {doneCount > 0 && <button type="button" class="row plain tap wide" onClick={() => { onClose(); attempt(() => clearDoneShopping(list.id), `${doneCount} erledigte Artikel gelöscht`); }}>Erledigte löschen ({doneCount})</button>}
          <button type="button" class="row plain tap danger-text" onClick={() => { onClose(); attempt(() => removeList(list), `„${list.name}“ gelöscht`); }}>Liste löschen</button>
        </div>
      )}
    </Sheet>
  );
}

function PasteSheet({ open, list, onClose, existing }) {
  const [text, setText] = useState('');
  const items = useMemo(() => parseList(text, existing), [text, existing]);
  const take = async () => {
    await attempt(() => addShoppingList(items, list?.id), `${items.length} Artikel übernommen`);
    setText('');
    onClose();
  };
  const fromClipboard = async () => {
    try { setText(await navigator.clipboard.readText()); } catch { toast('Bitte lange ins Feld tippen und „Einsetzen“ wählen'); }
  };
  return (
    <Sheet open={open} title={list ? `In „${list.name}“` : 'Liste einfügen'} onClose={onClose} onDone={take} doneLabel="Übernehmen" doneDisabled={!items.length}>
      <div class="field"><textarea value={text} onInput={(e) => setText(e.currentTarget.value)} aria-label="Eingefügte Liste"
        placeholder={'Liste hier einfügen, z. B.\n– 500 g Hackfleisch\n– 2 Zwiebeln\n– Milch'} maxlength="10000" /></div>
      {navigator.clipboard?.readText && <button class="btn soft" type="button" onClick={fromClipboard}><Icon n="paste" />Aus der Zwischenablage</button>}
      {items.length > 0 && (
        <div><div class="group-h"><span>Wird so übernommen</span><b>{items.length} Artikel</b></div>
          <div class="list">{items.map((it) => (
            <div key={it.text} class="row plain"><div class="body"><div class="t">{it.text}</div>
              <div class="m">{it.section}{it.count > 1 ? ` · ${it.count}× in der Liste, zusammengefasst` : ''}{it.existingId ? ' · steht schon drauf, Menge wird ergänzt' : ''}</div></div>
              <span class="qty">{it.qty}</span></div>
          ))}</div>
          <div class="foot">Überschriften, Nummern und Aufzählungszeichen fallen weg. Doppelte werden zusammengefasst.</div></div>
      )}
    </Sheet>
  );
}
