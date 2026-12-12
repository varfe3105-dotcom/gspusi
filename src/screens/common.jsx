import { useRef } from 'preact/hooks';
import { Icon } from '../parts/ui.jsx';
import { memberById, me } from '../lib/store.js';

// Farbklasse für eine Person: Vincent/Lea je nach Mitglieds-Farbe; „egal“ in Pflaume
export function personClass(memberId, s) {
  if (!memberId) return 'p-x';
  const m = memberById(memberId, s);
  if (!m) return 'p-x';
  return m.color?.toUpperCase() === '#A85C17' ? 'p-l' : 'p-v';
}
export function whoText(task, s) {
  const m = memberById(task.member_id, s);
  if (task.assign_kind === 'any' || !m) return 'Egal wer';
  if (task.assign_kind === 'rotate') return `${m.display_name} (abwechselnd)`;
  return m.display_name;
}
// Termin aus einem verbundenen Kalender (nur Anzeige)
export function EventRow({ e, s }) {
  const names = e.members.map((id) => memberById(id, s)?.display_name).filter(Boolean).join(' und ');
  return (
    <div class={`row plain ${e.members.length > 1 ? 'p-x' : personClass(e.members[0], s)}`}><i class="dot" />
      <div class="body"><div class="t">{e.title}</div><div class="m">{names}</div></div>
      <span class="time">{e.time}</span></div>
  );
}
export const isMine = (row, s) => !row.member_id || row.member_id === me(s)?.id;

// Zeile mit Abhak-Kreis; nach links wischen = erledigt
export function CheckRow({ id, done, pClass, title, meta, right, onToggle, onOpen }) {
  const row = useRef();
  const st = useRef({});
  const down = (e) => {
    if (e.target.closest('.check')) return;
    st.current = { x: e.clientX, y: e.clientY, dx: 0, lock: false, on: true };
  };
  const move = (e) => {
    const s = st.current;
    if (!s.on) return;
    const mx = e.clientX - s.x, my = e.clientY - s.y;
    if (!s.lock && Math.abs(my) > Math.abs(mx) && Math.abs(my) > 6) { s.on = false; return; }
    if (Math.abs(mx) > 6 && !s.lock) { s.lock = true; row.current.classList.add('dragging'); row.current.setPointerCapture(e.pointerId); }
    if (s.lock) { s.dx = Math.min(0, mx); row.current.style.transform = `translateX(${s.dx}px)`; }
  };
  const up = () => {
    const s = st.current;
    if (!s.on) return;
    s.on = false;
    row.current.classList.remove('dragging');
    row.current.style.transform = '';
    if (s.dx < -90) onToggle();
    else if (!s.lock && onOpen) onOpen();
  };
  return (
    <div class="swipe">
      <div class="under"><Icon n="check" />{done ? 'Öffnen' : 'Erledigt'}</div>
      <div ref={row} class={`row ${pClass}${done ? ' done' : ''}${onOpen ? ' tap' : ''}`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => (st.current.on = false)}>
        <button type="button" class="check" aria-label={`${done ? 'Wieder öffnen' : 'Erledigt'}: ${title}`} onClick={onToggle}><Icon n="check" /></button>
        <div class="body"><div class="t">{title}</div><div class="m">{meta}</div></div>
        {right}
      </div>
    </div>
  );
}

export const Dot = () => <i class="dot" />;
export const Sep = () => <span class="sepdot" />;
