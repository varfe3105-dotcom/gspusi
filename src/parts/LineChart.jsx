// Einfache Linie mit Ablesen per Finger, Maus oder Pfeiltasten. points: [{ label, y }]
import { useEffect, useRef, useState } from 'preact/hooks';

const H = 168, L = 34, R = 14, T = 14, B = 24;
function ticks(lo, hi) {
  const raw = Math.max(hi - lo, 1) / 3, p = 10 ** Math.floor(Math.log10(raw));
  const step = Math.max(1, [1, 2, 5, 10].map((k) => k * p).find((k) => k >= raw));
  const out = [];
  for (let v = Math.floor(lo / step) * step; v < hi + step; v += step) out.push(v);
  return out.length > 1 ? out : [out[0], out[0] + step];
}

export function LineChart({ points, unit = '', name, dots }) {
  const box = useRef();
  const [w, setW] = useState(320);
  const [at, setAt] = useState(null);
  useEffect(() => {
    const o = new ResizeObserver(([e]) => e.contentRect.width && setW(Math.round(e.contentRect.width)));
    o.observe(box.current);
    return () => o.disconnect();
  }, []);
  const ys = points.map((p) => p.y), tk = ticks(Math.min(...ys), Math.max(...ys));
  const lo = tk[0], hi = tk[tk.length - 1], n = points.length;
  const x = (i) => L + (n < 2 ? 0 : (i / (n - 1)) * (w - L - R));
  const y = (v) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.y).toFixed(1)}`).join('');
  const i = at === null || at >= n ? n - 1 : at, cur = points[i];
  const move = (j) => setAt(Math.max(0, Math.min(n - 1, j)));
  const pick = (e) => { const r = box.current.getBoundingClientRect(); move(Math.round(((e.clientX - r.left - L) / (w - L - R)) * (n - 1))); };
  const key = (e) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); move(i + d); } };
  return (
    <div class="lc">
      <div class="lc-read" aria-live="polite"><b>{Math.round(cur.y)}{unit && ` ${unit}`}</b><span>{at === null ? 'aktuell' : cur.label}</span></div>
      <div ref={box} class="lc-plot" tabIndex={0} role="img" aria-label={`${name}: von ${Math.round(points[0].y)} auf ${Math.round(points[n - 1].y)} ${unit}. Mit den Pfeiltasten ablesen.`}
        onPointerDown={pick} onPointerMove={pick} onPointerLeave={() => setAt(null)} onPointerCancel={() => setAt(null)} onKeyDown={key} onBlur={() => setAt(null)}>
        <svg width={w} height={H} aria-hidden="true">
          {tk.map((v) => <g key={v}><line class="lc-grid" x1={L} x2={w - R} y1={y(v)} y2={y(v)} /><text class="lc-tx" x={L - 8} y={y(v) + 4} text-anchor="end">{v}</text></g>)}
          <path class="lc-area" d={`${line}L${x(n - 1)} ${y(lo)}L${x(0)} ${y(lo)}Z`} />
          <path class="lc-line" d={line} />
          {dots && points.map((p, j) => <circle key={j} class="lc-dot" cx={x(j)} cy={y(p.y)} r="4" />)}
          {at !== null && <line class="lc-cross" x1={x(i)} x2={x(i)} y1={T} y2={H - B} />}
          <circle class="lc-dot" cx={x(i)} cy={y(cur.y)} r="5" />
          <text class="lc-tx" x={L} y={H - 6}>{points[0].label}</text>
          <text class="lc-tx" x={w - R} y={H - 6} text-anchor="end">{points[n - 1].label}</text>
        </svg>
      </div>
    </div>
  );
}
