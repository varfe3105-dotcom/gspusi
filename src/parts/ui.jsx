import { useEffect, useRef, useState } from 'preact/hooks';

export const Icon = ({ n, cls = 'i' }) => (
  <svg class={cls} aria-hidden="true"><use href={`#i-${n}`} /></svg>
);

export function Seg({ value, options, onChange, label, style }) {
  return (
    <div class="seg" role="group" aria-label={label} style={style}>
      {options.map(([k, l]) => (
        <button type="button" key={k} aria-pressed={value === k} onClick={() => onChange(k)}>{l}</button>
      ))}
    </div>
  );
}

export function Chips({ value, options, onChange, label, multi }) {
  const on = (k) => (multi ? value.includes(k) : value === k);
  return (
    <div class="chips" role="group" aria-label={label}>
      {options.map(([k, l]) => (
        <button type="button" key={k} aria-pressed={on(k)}
          onClick={() => onChange(multi ? (on(k) ? value.filter((x) => x !== k) : [...value, k].sort()) : k)}>{l}</button>
      ))}
    </div>
  );
}

export const Switch = ({ on, onChange, labelledby }) => (
  <button type="button" class="sw" role="switch" aria-checked={on} aria-labelledby={labelledby} onClick={() => onChange(!on)} />
);

export function Stepper({ value, onChange, step, min, max, unit, label }) {
  return (
    <>
      <span class="val">{value} {unit}</span>
      <div class="stepper">
        <button type="button" aria-label={`${label} weniger`} onClick={() => onChange(Math.max(min, value - step))}><Icon n="minus" /></button>
        <button type="button" aria-label={`${label} mehr`} onClick={() => onChange(Math.min(max, value + step))}><Icon n="plus" /></button>
      </div>
    </>
  );
}

// Bottom Sheet (iPhone) bzw. schwebendes Fenster (iPad)
export function Sheet({ open, title, onClose, onDone, doneLabel = 'Fertig', doneDisabled, children }) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!open) return setShown(false);
    const r = requestAnimationFrame(() => setShown(true));
    const key = (e) => e.key === 'Escape' && onClose();
    addEventListener('keydown', key);
    return () => { cancelAnimationFrame(r); removeEventListener('keydown', key); };
  }, [open]);
  if (!open) return null;
  return (
    <>
      <div class={`scrim${shown ? ' open' : ''}`} onClick={onClose} />
      <div class={`sheet${shown ? ' open' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div class="grab" />
        <div class="sheet-bar">
          <button type="button" class="gbtn" onClick={onClose} aria-label="Abbrechen"><Icon n="x" /></button>
          <b>{title}</b>
          {onDone ? (
            <button type="button" class="gbtn acc done" onClick={onDone} aria-label={doneLabel} disabled={doneDisabled}><Icon n="check" /></button>
          ) : <span />}
        </div>
        <div class="sheet-body">{children}</div>
      </div>
    </>
  );
}

// Hinweis unten mit optionalem „Rückgängig“
let toastFn = () => {};
export const toast = (text, undo) => toastFn(text, undo);
export function ToastHost() {
  const [t, setT] = useState(null);
  const timer = useRef();
  toastFn = (text, undo) => {
    clearTimeout(timer.current);
    setT({ text, undo, key: Date.now() });
    timer.current = setTimeout(() => setT(null), undo ? 5000 : 3500);
  };
  return (
    <div class={`toast${t ? ' show' : ''}`} role="status">
      <span>{t?.text}</span>
      {t?.undo && <button type="button" onClick={() => { t.undo(); setT(null); }}>Rückgängig</button>}
    </div>
  );
}

// Fehler freundlich melden
export async function attempt(fn, okText, undo) {
  try {
    const r = await fn();
    if (okText) toast(okText, undo ? () => attempt(undo) : r && typeof r === 'function' ? () => attempt(r) : null);
    return r;
  } catch (e) {
    toast(e.message || 'Das hat nicht geklappt');
    return null;
  }
}

// Großer Titel + Navigationsleiste, die beim Scrollen den kleinen Titel zeigt
export function Screen({ id, title, sub, actions, children, active }) {
  const [scrolled, setScrolled] = useState(false);
  return (
    <section class={`screen${scrolled ? ' scrolled' : ''}`} id={id} hidden={!active} aria-label={title}
      onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 30)}>
      <div class="nav"><span class="small">{title}</span><div class="nav-acts">{actions}</div></div>
      <div class="head"><h1>{title}</h1>{sub && <p>{sub}</p>}</div>
      {children}
    </section>
  );
}
