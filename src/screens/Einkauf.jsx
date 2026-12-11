import { useMemo, useState } from 'preact/hooks';
import { Screen, Icon, Sheet, attempt, toast } from '../parts/ui.jsx';
import { alive, memberById } from '../lib/store.js';
import { SECTIONS, parseList } from '../lib/parse.js';
import { addShopping, addShoppingList, toggleShopping, clearDoneShopping } from '../lib/actions.js';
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

export function Einkauf({ s, active }) {
  const [text, setText] = useState('');
  const [paste, setPaste] = useState(false);
  const all = alive(s.rows.hh_shopping);
  const open = all.filter((x) => !x.done_at);
  const done = all.filter((x) => x.done_at).sort((a, b) => b.done_at.localeCompare(a.done_at));
  const groups = SECTIONS.map((sec) => [sec, open.filter((x) => (x.section || 'Sonstiges') === sec).sort((a, b) => a.created_at.localeCompare(b.created_at))]).filter(([, l]) => l.length);
  const last = all.slice().sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''))[0];

  const add = async (e) => {
    e.preventDefault();
    const v = text.trim();
    if (!v) return;
    setText('');
    const r = await attempt(() => addShopping(v));
    if (r?.merged) toast(`${r.item.text} steht schon drauf – Menge ergänzt`);
  };

  return (
    <Screen id="s-einkauf" title="Einkauf" active={active}
      sub={`${open.length} offen${last ? ` · zuletzt ${hm(last.updated_at || last.created_at)}` : ''}`}
      actions={<button class="icon-btn" onClick={() => setPaste(true)} aria-label="Liste einfügen"><Icon n="paste" /></button>}>
      <div class="content">
        <form class="add-line" onSubmit={add}>
          <input value={text} onInput={(e) => setText(e.currentTarget.value)} placeholder="Artikel hinzufügen" aria-label="Artikel hinzufügen" autocomplete="off" enterkeyhint="done" maxlength="100" />
          <button class="icon-btn" aria-label="Hinzufügen"><Icon n="plus" /></button>
        </form>
        {!open.length && <div class="list"><div class="row plain"><div class="body"><div class="t">Die Liste ist leer.</div><div class="m">Tipp: Mit „Liste einfügen“ übernimmst du ganze Rezepte oder Notizen.</div></div></div></div>}
        {groups.map(([sec, list]) => (
          <div key={sec} class="shop"><div class="group-h"><span>{sec}</span><b>{list.length}</b></div>
            <div class="list">{list.map((x) => <Item key={x.id} x={x} s={s} />)}</div></div>
        ))}
        {done.length > 0 && (
          <div class="shop"><div class="group-h"><span>Erledigt · {done.length}</span>
            <button class="link" onClick={() => attempt(clearDoneShopping, `${done.length} erledigte Artikel gelöscht`)}>Erledigte löschen</button></div>
            <div class="list">{done.map((x) => <Item key={x.id} x={x} s={s} />)}</div></div>
        )}
        <button class="btn soft" onClick={() => setPaste(true)}><Icon n="paste" />Ganze Liste einfügen</button>
      </div>
      <PasteSheet open={paste} onClose={() => setPaste(false)} existing={open} />
    </Screen>
  );
}

function PasteSheet({ open, onClose, existing }) {
  const [text, setText] = useState('');
  const items = useMemo(() => parseList(text, existing), [text, existing]);
  const take = async () => {
    await attempt(() => addShoppingList(items), `${items.length} Artikel übernommen`);
    setText('');
    onClose();
  };
  const fromClipboard = async () => {
    try { setText(await navigator.clipboard.readText()); } catch { toast('Bitte lange ins Feld tippen und „Einsetzen“ wählen'); }
  };
  return (
    <Sheet open={open} title="Liste einfügen" onClose={onClose} onDone={take} doneLabel="Übernehmen" doneDisabled={!items.length}>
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
