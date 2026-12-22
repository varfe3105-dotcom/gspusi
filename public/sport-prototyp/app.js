// Oberfläche des Prototyps. Alle Daten sind Beispielwerte aus demo.js, nichts wird gesendet.
const C = Coach;
let scen = 'dez';
let { st: S, log: LOG } = Demo.build(scen);
const UI = { tab: 'heute', stage: 'form', lift: 'Hip Thrust', stx: 'ski', trackEdit: false, edit: false, sheet: null, theme: 'light', open: null };
const GN = (name) => C.info(name, S).group;
// Hyrox-Stationen als Test, jeweils die Hälfte der Rennstrecke (Doubles: ihr teilt euch die Stationen)
const STX = [['ski', 'SkiErg', '500 m'], ['push', 'Schlitten schieben', '25 m'], ['pull', 'Schlitten ziehen', '25 m'], ['bbj', 'Burpee-Weitsprünge', '40 m'], ['row', 'Rudern', '500 m'], ['farm', "Farmer's Carry", '100 m'], ['lunge', 'Sandsack-Ausfallschritte', '50 m'], ['wb', 'Wall Balls', '50 Stück']];
const mmss = (sec) => `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, '0')}`;
const PREFL = { arbeit: 'Nach der Arbeit', abends: 'Ab 19 Uhr', morgens: 'Morgens', egal: 'Egal' };

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const dateLong = (d) => `${C.WDL[C.wd(d)]}, ${C.D(d).getDate()}. ${['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'][C.D(d).getMonth()]}`;
const dm = (d) => `${C.D(d).getDate()}.${C.D(d).getMonth() + 1}.`;
const KIND = (x) => (x.kind === 'gym' ? 'gym' : x.kind === 'bike' ? 'bike' : x.run || 'easy');
const LETTER = { gym: 'G', easy: 'L', long: 'L', key: 'I', comp: 'H', test: 'T', bike: 'R' };
const ICON = {
  heute: '<path d="M12 3v2M12 19v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M3 12h2M19 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4"/><circle cx="12" cy="12" r="4"/>',
  buch: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5M8 7h7"/>',
  fort: '<path d="M4 19h16M7 16v-5M12 16V7M17 16v-8"/>',
  essen: '<path d="M4 11h16a8 8 0 0 1-16 0z"/><path d="M8 7c1-1 1-2 0-3M12 7c1-1 1-2 0-3M16 7c1-1 1-2 0-3"/>',
  plan: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>',
};
const ic = (n) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg>`;

// ---------- Diagramm (SVG) mit Zonen, Achsenzahlen und Beschriftung ----------
function chart({ vals, bands = [], invert = false, fmt = (v) => Math.round(v), labels = ['', ''], bars = false, hi = null, extra = null, ref = null, H = 150, min, max }) {
  const W = 340, L = 30, R = 6, T = 8, B = 18;
  const v = vals.filter((x) => x !== null && isFinite(x));
  if (v.length < 2) return '<p style="opacity:.8;font-size:14px">Noch zu wenig Daten.</p>';
  let lo = min !== undefined ? min : Math.min(...v, ...(extra || []).filter(isFinite)), hiV = max !== undefined ? max : Math.max(...v, ...(extra || []).filter(isFinite));
  if (bars) lo = 0;
  const pad = (hiV - lo) * 0.08 || 1; if (min === undefined && !bars) lo -= pad; if (max === undefined) hiV += pad;
  const y = (x) => { const f = (x - lo) / (hiV - lo); return T + (invert ? f : 1 - f) * (H - T - B); };
  const x = (i) => L + (i / (vals.length - 1 || 1)) * (W - L - R);
  let s = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img">`;
  for (const b of bands) {
    const a = Math.max(lo, Math.min(hiV, b.from)), c = Math.max(lo, Math.min(hiV, b.to));
    if (c <= a) continue;
    const y1 = Math.min(y(a), y(c)), y2 = Math.max(y(a), y(c));
    s += `<rect class="band ${b.cls}" x="${L}" width="${W - L - R}" y="${y1.toFixed(1)}" height="${(y2 - y1).toFixed(1)}"/>`;
    if (y2 - y1 > 11) s += `<text class="bl" x="${L + 4}" y="${(y1 + 10).toFixed(1)}">${esc(b.label)}</text>`;
  }
  const ticks = 3;
  for (let i = 0; i <= ticks; i++) { const val = lo + ((hiV - lo) * i) / ticks; s += `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(val).toFixed(1)}" y2="${y(val).toFixed(1)}"/><text x="${L - 4}" y="${(y(val) + 3).toFixed(1)}" text-anchor="end">${esc(fmt(val))}</text>`; }
  if (ref) s += `<line class="ln b" x1="${L}" x2="${W - R}" y1="${y(ref.v).toFixed(1)}" y2="${y(ref.v).toFixed(1)}"/><text class="bl" x="${W - R - 2}" y="${(y(ref.v) - 4).toFixed(1)}" text-anchor="end">${esc(ref.label)}</text>`;
  if (bars) {
    const w = (W - L - R) / vals.length;
    vals.forEach((val, i) => { if (!val) return; const h = H - B - y(val); s += `<rect class="bar ${i === (hi ?? vals.length - 1) ? 'hi' : ''}" x="${(L + i * w + 2).toFixed(1)}" width="${(w - 4).toFixed(1)}" y="${y(val).toFixed(1)}" height="${h.toFixed(1)}" rx="3"/>`; });
  } else {
    const pts = vals.map((val, i) => (val === null ? null : `${x(i).toFixed(1)},${y(val).toFixed(1)}`)).filter(Boolean);
    s += `<polygon class="ar" points="${x(0)},${H - B} ${pts.join(' ')} ${x(vals.length - 1)},${H - B}"/>`;
    s += `<polyline class="ln" points="${pts.join(' ')}"/>`;
    const lp = pts[pts.length - 1].split(',');
    s += `<circle class="dot2" cx="${lp[0]}" cy="${lp[1]}" r="3.5"/>`;
  }
  s += `<text x="${L}" y="${H - 4}">${esc(labels[0])}</text><text x="${W - R}" y="${H - 4}" text-anchor="end">${esc(labels[1])}</text></svg>`;
  return s;
}
function spark(vals, bars = false, invert = false, smooth = 0) {
  let v = vals.filter((x) => x !== null && isFinite(x));
  if (smooth) v = v.map((_, i) => { const w = v.slice(Math.max(0, i - smooth), i + 1); return w.reduce((a, b) => a + b, 0) / w.length; });
  if (v.length < 2) return '';
  const lo = bars ? 0 : Math.min(...v), hi = Math.max(...v), sp = hi - lo || 1;
  const Y = (x) => { const f = (x - lo) / sp; return 32 - (invert ? 1 - f : f) * 26; };
  if (bars) { const w = 100 / vals.length; return `<svg viewBox="0 0 100 34" preserveAspectRatio="none" aria-hidden="true">${vals.map((x, i) => `<rect x="${(i * w + 1.2).toFixed(1)}" width="${(w - 2.4).toFixed(1)}" y="${Y(x || 0).toFixed(1)}" height="${Math.max(1, 32 - Y(x || 0)).toFixed(1)}" rx="1.5" class="${i === vals.length - 1 ? 'on' : ''}"/>`).filter((_, i) => vals[i]).join('')}</svg>`; }
  const P = v.map((x, i) => [(i / (v.length - 1)) * 100, Y(x)]);
  const pts = P.map((q) => `${q[0].toFixed(1)},${q[1].toFixed(1)}`).join(' ');
  const L = P[P.length - 1];
  return `<svg viewBox="0 0 100 34" preserveAspectRatio="none" aria-hidden="true"><polygon class="a" points="0,34 ${pts} 100,34"/><polyline points="${pts}" vector-effect="non-scaling-stroke"/></svg><i class="end" style="top:${((L[1] / 34) * 100).toFixed(0)}%"></i>`;
}

// ---------- Heute ----------
function heute() {
  const t = C.today(S, LOG);
  const ph = C.PHASE[t.plan.ph];
  const ci = S.checkin || {};
  const chip = (k, lab, lo, hi) => `<div class="ci-row"><span>${lab}</span><div class="chips">${[1, 2, 3, 4, 5].map((n) => `<button data-act="ci" data-k="${k}" data-v="${n}" aria-pressed="${ci[k] === n}">${n}</button>`).join('')}</div></div><div class="ci-ends"><span>${lo}</span><span>${hi}</span></div>`;
  const card = t.done.length
    ? `<section class="hero done"><div class="eb">Heute erledigt</div><h2 style="margin-bottom:4px">${esc(t.done[0].title)}</h2><p style="margin:0;color:var(--sec)">${t.done[0].min} min · Gefühl ${t.done[0].rpe}${t.done[0].km ? ` · ${C.n1(t.done[0].km)} km` : ''}</p></section>`
    : `<section class="hero" aria-label="Vorschlag für heute">
      <div class="eb">${t.rest ? 'Heute' : 'Vorschlag für heute'}${!t.rest && t.item && t.item.time ? ` · ab ${t.item.time}` : ''}${t.changed ? '<span class="tag">angepasst</span>' : ''}</div>
      <h2>${esc(t.card.title)}</h2>
      ${t.card.steps && t.card.steps.length ? `<ul class="steps">${t.card.steps.map((s) => `<li><b>${esc(s[0])}</b>${s[1] ? `<span class="pace">${esc(s[1])}</span>` : ''}${s[2] ? `<small>${esc(s[2])}</small>` : ''}</li>`).join('')}</ul>` : ''}
      ${t.card.kind === 'gym' ? `<ul class="steps">${t.card.lines.map((l) => `<li><b>${esc(l.ex)}</b><span class="pace">${l.sets} × ${l.reps} mit ${C.n1(l.kg)} kg</span></li>`).join('')}</ul>` : ''}
      ${t.why.map((w) => `<p class="why">${esc(w)}</p>`).join('')}
      ${t.card.note && !t.rest ? `<p class="note">${esc(t.card.note)}</p>` : ''}
      ${!t.rest && t.item && t.item.time ? (S.cal.ok && S.cal.ok[S.today] ? `<p class="when">Heute um ${t.item.time}. <button class="lk" data-act="time" data-day="${S.today}">ändern</button></p>` : `<div class="when ask"><span>Passt dir ${t.item.time} Uhr?</span><button data-act="timeok">Ja</button><button data-act="time" data-day="${S.today}">Andere Zeit</button></div>`) : ''}
      ${t.rest ? (t.next ? `<p class="note">Als Nächstes: ${esc(C.content(t.next, S, LOG, { day: t.next.day }).title)} am ${C.WDL[C.wd(t.next.day)]}.</p>` : '') + '<div class="btns"><button class="btn ghost" data-act="bike" style="width:100%">Rad oder anderes eintragen</button></div>'
        : `<div class="btns"><button class="btn" data-act="start">Starten</button><button class="btn ghost" data-act="skip">Heute nicht</button></div>`}
    </section>`;
  const mon = C.monday(S.today);
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = C.add(mon, i), p = t.plan.items.find((x) => x.day === d), done = LOG.find((x) => x.day === d);
    const k = done ? KIND(done) : p ? (p.kind === 'gym' ? 'gym' : p.run) : null;
    return `<div class="d${d === S.today ? ' now' : ''}"><span>${C.WD[i]}</span><i class="${done ? 'k-' + k : p ? 'p' : ''}" title="${done ? esc(done.title) : p ? 'geplant' : 'frei'}">${k ? LETTER[k] : ''}</i></div>`;
  }).join('');
  const rep = C.report(S, LOG);
  return `<div class="head"><h1>Heute</h1><p>${dateLong(S.today)} · ${ph.name}${t.plan.deload ? ', leichtere Woche' : ''}</p></div>
  <div class="content">
    ${t.done.length ? '' : `<section class="card ci" aria-label="Wie geht es dir"><h2 style="font-size:17px">Wie geht's dir heute?</h2>${chip('sleep', 'Schlaf', 'schlecht', 'super')}${chip('legs', 'Beine', 'schwer', 'frisch')}${chip('energy', 'Energie', 'leer', 'voll')}</section>`}
    ${card}
    <section class="card"><div class="week">${week}</div><div class="legend"><span><i class="dot k-gym"></i>G Gym</span><span><i class="dot k-easy"></i>L locker</span><span><i class="dot k-key"></i>I/H/T hart</span><span><i class="dot k-bike"></i>R Rad</span></div></section>
    <section class="card rep"><h2>${esc(rep.head)}</h2><p>${esc(rep.text)}</p><p style="color:var(--text);margin-top:8px">${esc(rep.tip)}</p></section>
  </div>`;
}

// ---------- Tagebuch ----------
function buch() {
  const weeks = {};
  for (const x of LOG) (weeks[C.monday(x.day)] ||= []).push(x);
  const keys = Object.keys(weeks).sort().reverse();
  return `<div class="head"><h1>Tagebuch</h1><p>${LOG.length} Einheiten seit ${dm(S.start)}</p></div>
  <div class="content">
    <button class="btn soft" data-act="body">Körperwerte der Woche eintragen</button>
    ${keys.map((k) => {
      const w = weeks[k], km = C.sum(w, (x) => (x.kind === 'run' ? x.km || 0 : 0)), ld = Math.round(C.sum(w, C.load));
      return `<div><div class="group-h"><span>Woche ab ${dm(k)}</span><b>${w.length} ${w.length === 1 ? 'Einheit' : 'Einheiten'}${km ? ` · ${C.n1(km)} km` : ''} · ${ld} Punkte</b></div><div class="list">${w.slice().reverse().map((x) => {
        const p = x.km && x.kind === 'run' ? ` · ${C.pace((x.min * 60) / x.km)} min/km` : '';
        return `<details class="row entry" data-k="${esc(x.day + x.title)}"><summary><i class="dot k-${KIND(x)}"></i><div class="body"><div class="t">${esc(x.title)}</div><div class="m">${x.min < 20 && x.run === 'test' ? `3 km in ${C.pace(x.min * 60)}` : `${Math.round(x.min)} min`}${x.km && x.run !== 'test' ? ` · ${C.n1(x.km)} km` : ''}${p} · Gefühl ${x.rpe}</div></div><span class="r">${C.WD[C.wd(x.day)]} ${dm(x.day)}</span><svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></summary>${entryDetail(x)}</details>`;
      }).join('')}</div></div>`;
    }).join('')}
  </div>`;
}

function entryDetail(x) {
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
    if (x.run === 'test') rows.push(['3-km-Test', `${C.pace(x.min * 60 / 3 * 3)} gesamt, ${C.pace((x.min * 60) / 3)} min/km`, 'Daraus hat der Coach neue Tempos gerechnet']);
    else {
      rows.push(['Art', { easy: 'Lockerer Lauf', long: 'Langer lockerer Lauf', key: `Intervalle${x.type ? ` (Tempo ${x.type})` : ''}`, comp: 'Hyrox-Kombi' }[x.run] || 'Lauf', x.run === 'key' || x.run === 'comp' ? (x.hit ? 'Tempo geschafft' : 'Tempo nicht ganz geschafft') : '']);
      if (x.km) rows.push(['Schnitt', `${C.pace((x.min * 60) / x.km)} min/km`, x.run === 'easy' || x.run === 'long' ? `Dein lockerer Bereich: ${C.zoneText(z, 'easy')}` : '']);
    }
  } else if (x.kind === 'bike') rows.push(['Rad', `${Math.round(x.min)} min${x.km ? `, ${C.n1(x.km)} km` : ''}`, 'Zählt zur Ausdauer']);
  rows.push(['Gefühl', `${x.rpe} von 10 · ${RPE_T[x.rpe] || ''}`, `${Math.round(C.load(x))} Belastungspunkte`]);
  return `<div class="det">${rows.map((r) => `<div><span>${esc(r[0])}</span><b>${esc(r[1])}</b>${r[2] ? `<small>${esc(r[2])}</small>` : ''}</div>`).join('')}</div>`;
}

// ---------- Fortschritt ----------
function stages() {
  const day = S.today;
  const series = C.pmc(LOG, S.start, day);
  const f = series[series.length - 1], f6 = series[Math.max(0, series.length - 43)];
  const [fw, fk] = C.formWord(f.tsb);
  const z = C.zones(S.test);
  const ep = C.easyPaceSeries(LOG);
  const lifts = S.track.filter((n) => S.gymPlan.some((t) => t.ex.some((e) => e.name === n)));
  if (!lifts.includes(UI.lift) && lifts.length) UI.lift = lifts[0];
  const planEx = [...new Set(S.gymPlan.flatMap((t) => t.ex.map((e) => e.name)))];
  const pct = lifts.map((n) => { const q = C.strengthSeries(LOG, n); return q.length > 1 ? q[q.length - 1].v / q[0].v - 1 : null; }).filter((x) => x !== null);
  const avgPct = pct.length ? Math.round((C.sum(pct) / pct.length) * 100) : null;
  const stl = (S.stationLog || []).filter((x) => x.st === UI.stx && x.day <= day);
  const stName = STX.find((x) => x[0] === UI.stx);
  const ls = C.strengthSeries(LOG, UI.lift);
  const body = S.body.filter((x) => x.day <= day);
  const wks = Array.from({ length: 10 }, (_, i) => { const m = C.add(C.monday(day), -7 * (10 - i)); const r = LOG.filter((x) => x.kind === 'run' && x.day >= m && x.day < C.add(m, 7)); return C.sum(r, (x) => x.km || 0); });
  const ph = C.phaseOf(day, S);
  const longest = C.longest30(LOG, C.add(day, 1));
  const comps = LOG.filter((x) => x.run === 'comp').length;
  const km7 = C.sum(LOG.filter((x) => x.kind === 'run' && x.day > C.add(day, -7)), (x) => x.km || 0);
  const toRace = S.hyrox ? Math.ceil(C.days(day, S.hyrox) / 7) : null;
  const list = [
    {
      key: 'form', label: 'Form', num: `${f.tsb > 0 ? '+' : f.tsb < -0.5 ? '−' : ''}${Math.abs(Math.round(f.tsb))}`, unit: 'Frische', word: fw,
      say: `Fitness ${Math.round(f.ctl)} (vor 6 Wochen ${Math.round(f6.ctl)}), Müdigkeit ${Math.round(f.atl)}. ${fk === 'good' && f.tsb < 0 ? 'Etwas müde, genau so wirst du besser.' : f.tsb > 18 ? 'Lange wenig trainiert, die Fitness sinkt.' : f.tsb < -25 ? 'Zu viel auf einmal. Ein paar lockere Tage einbauen.' : 'Belastung und Erholung halten sich die Waage.'}`,
      chart: chart({ vals: series.slice(-90).map((p) => p.tsb), bands: C.FORM_BANDS, min: -40, max: 28, labels: ['vor 3 Monaten', 'heute'], H: 190 }),
      mini: spark(series.slice(-42).map((p) => p.tsb), false, false, 4), mu: '',
      foot: 'Gerechnet aus Gefühl × Minuten jeder Einheit (Session-RPE), ohne Uhr.',
    },
    {
      key: 'lauf', label: 'Laufen', num: C.pace(ep.length ? ep[ep.length - 1].v : avg2(z.easy)), unit: 'min/km locker', word: ep.length >= 6 && ep[0].v - ep[ep.length - 1].v > 4 ? 'Wird schneller' : 'Hält sich',
      say: `Bei lockerem Gefühl läufst du jetzt ${C.pace(ep.length ? ep[ep.length - 1].v : 0)} min/km${ep.length > 1 ? `, am Anfang waren es ${C.pace(ep[0].v)}` : ''}. Letzter 3-km-Test am ${dm(S.test.day)}: ${C.pace(S.test.sec / 3)} min/km.`,
      chart: chart({ vals: ep.map((p) => p.v), invert: true, fmt: C.pace, labels: [ep.length ? dm(ep[0].day) : '', 'heute'], bands: [{ from: z.easy[0], to: z.easy[1], label: 'Dein lockerer Bereich', cls: 'good' }], extra: z.easy }),
      chips: [`locker ${C.zoneText(z, 'easy')}`, `zügig ${C.zoneText(z, 'B')}`, `hart ${C.zoneText(z, 'C')}`].map((x) => `<span>${esc(x)}</span>`).join(''),
      mini: spark(ep.map((p) => p.v), false, true, 1), mu: 'min/km',
      foot: 'Höher heißt schneller. Nur lockere Läufe mit Gefühl bis 4 zählen, damit der Vergleich fair ist.',
    },
    {
      key: 'kraft', short: 'Beine & Po', label: `Kraft · ${UI.lift}`, num: ls.length ? C.n1(ls[ls.length - 1].v) : '–', unit: 'kg geschätztes Maximum', word: avgPct !== null ? `Deine Auswahl ${avgPct >= 0 ? '+' : '−'}${Math.abs(avgPct)} %` : 'Hält sich',
      say: ls.length ? `Geschätztes Maximum für eine Wiederholung, gerechnet aus deinen Sätzen. ${S.strength[UI.lift] ? `Beim Krafttest ${C.n1(S.strength[UI.lift].max)} kg` : `Am Anfang ${C.n1(ls[0].v)} kg`}, jetzt ${C.n1(ls[ls.length - 1].v)} kg.` : 'Noch keine Einheiten mit dieser Übung.',
      chart: chart({ vals: ls.map((p) => p.v), fmt: (v) => Math.round(v), labels: [ls.length ? dm(ls[0].day) : '', 'heute'], extra: S.strength[UI.lift] ? [S.strength[UI.lift].max] : null, ref: S.strength[UI.lift] ? { v: S.strength[UI.lift].max, label: 'Krafttest' } : null }),
      chips: UI.trackEdit ? planEx.map((l) => `<button data-act="track" data-v="${esc(l)}" aria-pressed="${S.track.includes(l)}">${S.track.includes(l) ? '✓ ' : ''}${esc(l)}</button>`).join('') + '<button class="done" data-act="trackedit">Fertig</button>'
        : lifts.map((l) => `<button data-act="lift" data-v="${esc(l)}" aria-pressed="${UI.lift === l}">${esc(l)}</button>`).join('') + '<button class="more" data-act="trackedit">Auswahl ändern</button>',
      mini: spark(C.strengthSeries(LOG, lifts[0] || 'Hip Thrust').map((p) => p.v)), mu: 'kg', mnum: avgPct !== null ? `${avgPct >= 0 ? '+' : '−'}${Math.abs(avgPct)}` : '–', mu2: '%', mword: `Schnitt aus ${lifts.length} Übungen`,
      foot: 'Gestrichelt: Wert aus deinem Krafttest. Oben im Kärtchen: Schnitt aller Übungen, die du verfolgst. Jetzt im Aufbau zählen vor allem Beine und Po.',
    },
    {
      key: 'koerper', label: 'Körper', num: body.length ? C.n1(body[body.length - 1].kg) : '–', unit: 'kg', word: ph === 'grundlage' ? 'Aufbau' : 'Defizit',
      say: body.length >= 2 ? `${ph === 'grundlage' ? 'Im Aufbau ist ein langsamer Anstieg gewollt.' : 'Im Defizit sind 0,5–1 % pro Woche gut.'} Ø ${body[body.length - 1].kcal} kcal und ${body[body.length - 1].protein} g Eiweiß pro Tag (${C.n1(body[body.length - 1].protein / body[body.length - 1].kg)} g pro kg).` : 'Trag einmal pro Woche Gewicht und den Schnitt aus MyFitnessPal ein.',
      chart: chart({ vals: body.map((x) => x.kg), fmt: (v) => C.n1(v), labels: [body.length ? dm(body[0].day) : '', 'heute'] }),
      mini: spark(body.map((x) => x.kg)), mu: 'kg',
      foot: 'Gewicht von der Waage, einmal pro Woche. Kalorien und Eiweiß kommen aus dem Bereich Essen.',
    },
    {
      key: 'hyrox', label: 'Hyrox', num: toRace !== null ? (toRace > 0 ? String(toRace) : 'Ziel') : 'offen', unit: toRace !== null ? 'Wochen bis zum Rennen' : 'Termin, im Plan eintragen', word: `${C.PHASE[ph].name}, zu zweit`,
      say: `Bei Hyrox entscheidet vor allem die Ausdauer. Darum liegt der Schwerpunkt aufs Laufen, die Stationen kommen in den letzten 8–10 Wochen dazu. Zu zweit lauft ihr alle 8 km gemeinsam und teilt euch die Stationen.`,
      rows: [
        ['Längster Lauf (30 Tage)', Math.min(1, longest / 10), `${C.n1(longest)} von 10 km`],
        ['Laufen letzte 7 Tage', Math.min(1, km7 / 20), `${C.n1(km7)} von 20 km`],
        ['Hyrox-Kombis geübt', Math.min(1, comps / 8), `${comps} von 8`],
        ['Hyrox-Lauftempo', Math.min(1, 380 / z.hyrox), `${C.pace(z.hyrox)} min/km`],
      ],
      chart: chart({ vals: wks, bars: true, fmt: (v) => Math.round(v), labels: ['vor 10 Wochen', 'letzte Woche'] }),
      mini: spark(wks, true), mnum: C.n1(wks[wks.length - 1]), mu2: 'km/Woche', mword: toRace !== null ? (toRace > 0 ? `${toRace} Wochen bis zum Rennen` : 'Renntag') : 'Termin noch offen',
      foot: 'Balken: Laufkilometer pro Woche. Die Zielwerte sind Richtwerte für ein erstes Hyrox-Rennen.',
    },
    {
      key: 'stx', short: 'Stationen', label: `Station · ${stName[1]} ${stName[2]}`, num: stl.length ? mmss(Math.min(...stl.map((x) => x.sec))) : '–', unit: 'Bestzeit (min:s)',
      word: stl.length > 1 ? `${stl[stl.length - 1].sec <= stl[0].sec ? '−' : '+'}${Math.abs(Math.round(stl[0].sec - stl[stl.length - 1].sec))} s seit ${dm(stl[0].day)}` : stl.length ? 'erste Zeit' : 'noch keine Zeit',
      say: stl.length ? `Jeweils die Hälfte der Rennstrecke, weil ihr euch die Stationen teilt. ${stl.length} Mal gemessen, zuletzt ${mmss(stl[stl.length - 1].sec)} am ${dm(stl[stl.length - 1].day)}` : S.stationsFrom ? 'Nach einer Hyrox-Einheit die Zeit einer Station eintragen, dann siehst du hier den Verlauf.' : 'Sobald die Geräte im Studio sind (Plan → Hyrox-Geräte), kannst du hier Zeiten pro Station verfolgen.',
      chips: STX.map((x) => `<button data-act="stx" data-v="${x[0]}" aria-pressed="${UI.stx === x[0]}">${esc(x[1])}</button>`).join('') + '<button class="more" data-act="stadd">Zeit eintragen</button>',
      chart: stl.length > 1 ? chart({ vals: stl.map((x) => x.sec), invert: true, fmt: mmss, labels: [dm(stl[0].day), dm(stl[stl.length - 1].day)] }) : '',
      mini: spark((S.stationLog || []).filter((x) => x.st === 'ski').map((x) => x.sec), false, true), mu: '', mempty: S.stationsFrom ? 'erste Zeit eintragen' : 'kommt ab März', mword: (S.stationLog || []).length ? undefined : '8 Stationen',
      foot: 'Höher heißt schneller.',
    },
  ];
  return list;
}
const avg2 = (a) => (a[0] + a[1]) / 2;
function fort() {
  const list = stages();
  const x = list.find((y) => y.key === UI.stage) || list[0];
  const hs = C.hints(S, LOG);
  const rep = C.report(S, LOG);
  return `<div class="head"><h1>Fortschritt</h1><p>${C.PHASE[C.phaseOf(S.today, S)].name} · ${C.PHASE[C.phaseOf(S.today, S)].short}</p></div>
  <div class="content">
    <section class="stage" aria-live="polite">
      <div class="lab">${esc(x.label)}</div>
      <div class="fig"><b>${esc(x.num)}</b><span>${esc(x.unit)}</span></div>
      <span class="word">${esc(x.word)}</span>
      <p>${esc(x.say)}</p>
      ${x.chips ? `<div class="chips">${x.chips}</div>` : ''}
      ${x.rows ? `<div class="rows">${x.rows.map((r) => `<div class="rw"><span>${esc(r[0])}</span><span>${esc(r[2])}</span><i><u style="width:${Math.round(r[1] * 100)}%"></u></i></div>`).join('')}</div>` : ''}
      ${x.chart}
      <p style="font-size:12.5px;opacity:.75;margin:2px 0 0">${esc(x.foot)}</p>
    </section>
    <div class="minis" role="tablist" aria-label="Wert wählen">${list.map((y) => `<button class="mini" role="tab" data-act="stage" data-v="${y.key}" aria-pressed="${y === x}"><span class="ml">${esc(y.short || y.label)}</span><span class="mn">${esc(y.mnum ?? y.num)}${(y.mu2 ?? y.mu) ? `<small>${esc(y.mu2 ?? y.mu)}</small>` : ''}</span><span class="sp">${y.mini || `<em>${esc(y.mempty || '')}</em>`}</span><span class="mw">${esc(y.mword || y.word)}</span></button>`).join('')}</div>
    <section class="card rep"><h2>Coach: ${esc(rep.head)}</h2><p>${esc(rep.text)}</p></section>
    <div><div class="group-h"><span>Hinweise</span><b>${hs.length}</b></div><div class="list">${hs.length ? hs.map((h) => `<div class="row hint ${h.kind}"><i class="dot"></i><div><b>${esc(h.title)}</b><span>${esc(h.text)}</span>${h.src ? `<a href="${C.SOURCES[h.src][1]}" target="_blank" rel="noopener">Quelle: ${esc(C.SOURCES[h.src][0])}</a>` : ''}</div></div>`).join('') : '<div class="row"><div class="body"><div class="t">Alles im grünen Bereich.</div></div></div>'}</div></div>
  </div>`;
}

// ---------- Essen: Werte aus MyFitnessPal, per Übertrag (abtippen/einfügen) oder Kurzbefehl (Apple Health) ----------
const SRC = { hand: 'übertragen', kurz: 'Kurzbefehl' };
function bar(lab, val, goal, unit, note) {
  const f = val == null ? 0 : Math.min(1.15, val / goal);
  return `<div class="fbar"><div class="fl"><span>${esc(lab)}</span><b>${val == null ? '–' : Math.round(val)}<small> / ${goal} ${unit}</small></b></div><i><u style="width:${Math.min(100, f * 100).toFixed(0)}%"${f > 1.08 ? ' class="over"' : ''}></u></i>${note ? `<small>${esc(note)}</small>` : ''}</div>`;
}
function essen() {
  const day = S.today;
  const t = C.foodTargets(S, day);
  const fr = C.foodReport(S, LOG, day);
  const td = (S.food || []).find((x) => x.day === day);
  const md = C.FOODMODE[t.mode];
  const sc = S.shortcut || {};
  const days7 = Array.from({ length: 7 }, (_, i) => C.add(day, i - 6));
  const mx = Math.max(...days7.map((d) => ((S.food || []).find((x) => x.day === d) || {}).kcal || 0), t.kcalAvg) * 1.1;
  const yT = (v) => (1 - v / mx) * 100;
  const wk = `<div class="kbars">${days7.map((d) => { const x = (S.food || []).find((y) => y.day === d), tt = C.foodTargets(S, d); return `<div class="kb${d === day ? ' now' : ''}"><div class="col">${x ? `<u style="height:${((x.kcal / mx) * 100).toFixed(0)}%"></u>` : '<em>–</em>'}<s style="top:${yT(tt.kcal).toFixed(0)}%"></s></div><i class="${x && x.p >= tt.protein ? 'ok' : ''}" title="Eiweiß ${x ? x.p + ' g' : 'fehlt'}"></i><span>${C.WD[C.wd(d)]}</span></div>`; }).join('')}</div>`;
  const recent = (S.food || []).filter((x) => x.day <= day).slice(-14).reverse();
  return `<div class="head"><h1>Essen</h1><p>${esc(md[0])}, ${esc(md[1])}</p></div>
  <div class="content">
    <section class="card food">
      <div class="eb2"><span>Heute · ${esc(t.dayType)}</span>${td ? `<span class="pill">${SRC[td.src]}</span>` : ''}</div>
      <div class="fig2"><b>${td ? td.kcal : t.kcal}</b><span>${td ? `von ${t.kcal} kcal` : 'kcal Ziel'}</span></div>
      <p class="sub2">${esc(t.carbWhy)}. Erhaltung etwa ${t.maint} kcal${t.est ? ', geschätzt aus Essen und Gewicht' : ''}.</p>
      ${bar('Eiweiß', td ? td.p : null, t.protein, 'g', `${C.n1(t.protein / t.kg)} g pro kg, mehr als ${t.proteinHi} g bringt nichts`)}
      ${bar('Kohlenhydrate', td ? td.c : null, t.carbs, 'g', '')}
      ${bar('Fett', td ? td.f : null, t.fat, 'g', '')}
      ${td ? '' : `<p class="when">${sc.on ? `Der Kurzbefehl schickt die Werte heute um ${esc(sc.at)}.` : 'Heute noch nichts eingetragen.'}</p>`}
      <div class="btns"><button class="btn" data-act="food">Übertragen</button>${sc.on ? '<button class="btn ghost" data-act="kurzrun">Kurzbefehl jetzt</button>' : '<button class="btn ghost" data-act="kurz">Kurzbefehl einrichten</button>'}</div>
    </section>
    <section class="card"><div class="eb2"><span>Letzte 7 Tage</span><span>Ø ${fr.kcal ?? '–'} kcal</span></div>${wk}
      <div class="legend"><span><i class="ln2"></i>Ziel des Tages</span><span><i class="dot ok2"></i>Eiweiß erreicht</span></div>
      <p>Eiweiß an ${fr.hits} von ${fr.n} Tagen geschafft${fr.n < 7 ? `, ${7 - fr.n} ${7 - fr.n === 1 ? 'Tag fehlt' : 'Tage fehlen'}` : ''}.</p></section>
    <div><div class="group-h"><span>Coach</span><b>${fr.tips.length}</b></div><div class="list">${fr.tips.map((h) => `<div class="row hint ${h.kind}"><i class="dot"></i><div><b>${esc(h.title)}</b><span>${esc(h.text)}</span>${h.src ? `<a href="${C.SOURCES[h.src][1]}" target="_blank" rel="noopener">Quelle: ${esc(C.SOURCES[h.src][0])}</a>` : ''}</div></div>`).join('')}</div></div>
    <div><div class="group-h"><span>So kommen die Werte rein</span></div><div class="list">
      <button class="row" data-act="kurz"><div class="body"><div class="t">Kurzbefehl</div><div class="m">${sc.on ? `Jeden Abend um ${esc(sc.at)} aus Apple Health, ohne Tippen` : 'Einmal einrichten, dann automatisch jeden Abend'}</div></div><span class="r">${sc.on ? 'an' : 'aus'}</span><svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></button>
      <button class="row" data-act="food"><div class="body"><div class="t">Übertragen</div><div class="m">Tagessumme aus MyFitnessPal abtippen oder Text einfügen</div></div><svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></button>
    </div></div>
    <div><div class="group-h"><span>Tage</span><b>${(S.food || []).length} eingetragen</b></div><div class="list">${recent.map((x) => `<div class="row"><div class="body"><div class="t">${x.kcal} kcal</div><div class="m">Eiweiß ${x.p} g · KH ${x.c} g · Fett ${x.f} g · ${SRC[x.src]}</div></div><span class="r">${C.WD[C.wd(x.day)]} ${dm(x.day)}</span></div>`).join('')}</div></div>
  </div>`;
}
// Text aus MyFitnessPal (z. B. Nährwerte des Tages kopiert) nach Zahlen durchsuchen. Nur lesen, nie als HTML einsetzen.
function parseFood(txt) {
  const t = String(txt).slice(0, 4000).toLowerCase().replace(/(\d)\.(\d{3})/g, '$1$2');
  const num = (re) => { const m = t.match(re); return m ? Math.round(parseFloat(m[1].replace(',', '.'))) : null; };
  return {
    kcal: num(/(?:kalorien|kcal|energie|calories)[^\d]{0,20}(\d+(?:[.,]\d+)?)/) ?? num(/(\d{3,4})\s*kcal/),
    p: num(/(?:eiweiß|eiweiss|protein)[^\d]{0,20}(\d+(?:[.,]\d+)?)/),
    c: num(/(?:kohlenhydrate|carbs|carbohydrates)[^\d]{0,20}(\d+(?:[.,]\d+)?)/),
    f: num(/(?:fett|fat)[^\d]{0,20}(\d+(?:[.,]\d+)?)/),
  };
}

// ---------- Plan ----------
function plan() {
  const ph = C.phaseOf(S.today, S);
  const wp = C.weekPlan(C.monday(S.today), S);
  const z = C.zones(S.test);
  const order = ['grundlage', 'aufbau', 'wettkampf', 'taper'];
  const auto = !S.phaseSet;
  const gpw = C.needs(ph).filter((k) => k === 'gym').length;
  const ws = C.weeklySets(S, gpw);
  const gym = S.gymPlan.map((t, ti) => `<div><div class="group-h"><span>${esc(t.name)}${t.legs ? ' · Beintag' : ''}</span>${UI.edit ? `<button class="link sm" data-act="legs" data-t="${ti}">${t.legs ? 'kein Beintag' : 'ist Beintag'}</button>` : S.gymNext === ti ? '<b>als Nächstes</b>' : ''}</div><div class="list">${t.ex.map((e, ei) => { const inf = C.info(e.name, S); return `<div class="row ex"><div><div class="t">${esc(e.name)}</div><div class="m">${e.sets} × ${e.lo}–${e.hi} · ${esc(inf.group)}${e.step ? ` · +${C.n1(e.step)} kg wenn alle Sätze voll` : ''}</div></div>${UI.edit ? `<div class="tools"><button data-act="exup" data-t="${ti}" data-e="${ei}" aria-label="nach oben">↑</button><button data-act="exsets" data-t="${ti}" data-e="${ei}" aria-label="Sätze ändern">${e.sets}</button><button data-act="exhi" data-t="${ti}" data-e="${ei}" aria-label="Wiederholungen ändern">±</button><button data-act="exdel" data-t="${ti}" data-e="${ei}" aria-label="entfernen">×</button></div>` : ''}</div>`; }).join('')}${UI.edit ? `<button class="row" data-act="cat" data-t="${ti}"><div class="body"><div class="t link">Übung aus dem Katalog</div></div></button>` : ''}</div></div>`).join('');
  const strengthRows = Object.entries(S.strength).filter(([n]) => S.track.includes(n) && S.gymPlan.some((t) => t.ex.some((e) => e.name === n)));
  const exOf = (n) => S.gymPlan.flatMap((t) => t.ex).find((e) => e.name === n);
  return `<div class="head"><h1>Plan</h1><p>Laufen plant der Coach, Gym ist dein Plan</p></div>
  <div class="content">
    <section class="card"><h2 style="font-size:17px">Phase: ${C.PHASE[ph].name}</h2><p>${C.PHASE[ph].short}</p>
      <div class="phases">${order.map((k) => `<button data-act="phase" data-v="${k}" class="${k === ph ? 'on' : ''}" ${S.hyrox ? 'disabled' : ''}>${C.PHASE[k].name}</button>`).join('')}</div>
      <p style="font-size:13px">${S.hyrox ? `Hyrox am ${dm(S.hyrox)}: noch ${Math.ceil(C.days(S.today, S.hyrox) / 7)} Wochen. Die Phasen laufen ab jetzt automatisch: 9 Wochen vorher Wettkampf, die letzten 10 Tage Tapering.` : auto ? 'Automatisch: Grundlage bis Februar, ab März Aufbau. Tipp auf eine Phase, um selbst umzuschalten.' : `Von dir umgeschaltet am ${dm(S.phaseSet.from)} <button class="link sm" data-act="phase" data-v="auto">Wieder automatisch</button>`}</p>
      <div class="field"><span>Hyrox-Termin (Doubles)</span><input type="date" data-act="hyrox" value="${S.hyrox || ''}" aria-label="Hyrox-Termin"></div>
      <label class="tog"><span><b>Hyrox-Geräte im Studio</b><small>SkiErg, Rudergerät, Schlitten, Wall Balls. Dann übt der Coach Stationen mit.</small></span><input type="checkbox" data-act="stations" ${S.stationsFrom ? 'checked' : ''}></label>
    </section>
    <div><div class="group-h"><span>Diese Woche</span><b>${wp.deload ? 'leichtere Woche' : `${wp.items.length} Einheiten`}</b></div><div class="list">${wp.items.map((it) => { const c = C.content(it, S, LOG, { day: it.day, deload: wp.deload }); const done = LOG.find((x) => x.day === it.day && x.kind !== 'rest'); return `<div class="row"><i class="dot k-${done ? KIND(done) : it.kind === 'gym' ? 'gym' : it.run}"></i><div class="body"><div class="t">${esc(done ? done.title : c.title)}</div><div class="m">${C.WDL[C.wd(it.day)]}${it.day === S.today ? ' · heute' : ''}${c.hard ? ' · hart' : ''}</div></div>${done ? '<span class="pill good">erledigt</span>' : `<button class="tbtn" data-act="time" data-day="${it.day}" aria-label="Uhrzeit ändern">${it.time || 'Zeit'}</button>`}</div>`; }).join('')}</div>
      <p style="font-size:13px;color:var(--sec);padding:6px 16px 0">Uhrzeit antippen zum Ändern. Gym-Tage möglichst weit auseinander, harte Läufe nie am Tag vor dem Beintag und nie zwei harte Tage hintereinander. Jede 4. Woche leichter.</p></div>
    <section class="card"><h2 style="font-size:17px">Wann trainierst du?</h2><p>Der Coach liest deinen Kalender (Arbeitszeiten und Termine) und schlägt eine Uhrzeit vor. Passt sie nicht, tippst du einfach eine andere an.</p>
      <div class="sub">Am liebsten</div><div class="seg">${Object.keys(PREFL).map((k) => `<button data-act="pref" data-v="${k}" aria-pressed="${S.cal.pref === k}">${PREFL[k]}</button>`).join('')}</div>
      <div class="sub">Weg von der Arbeit zum Training</div><div class="seg">${[[0, 'Studio bei der Arbeit'], [15, '15 min'], [30, '30 min']].map(([v, l]) => `<button data-act="gap" data-v="${v}" aria-pressed="${(S.cal.gap ?? 30) === v}">${l}</button>`).join('')}</div>
      ${Object.keys(S.cal.fixed || {}).length ? `<div class="sub">Feste Zeiten</div><div class="fixed">${Object.entries(S.cal.fixed).map(([w, t]) => `<button data-act="unfix" data-v="${w}">${C.WD[w]} ${t} ×</button>`).join('')}</div>` : ''}
      <div class="sub">Einheiten pro Woche</div><div class="seg">${[3, 4].map((n) => `<button data-act="per" data-v="${n}" aria-pressed="${S.cal.perWeek === n}">${n}</button>`).join('')}</div>
      <div class="sub">Diese Woche</div>
      <div class="cal">${C.WD.map((d, i) => { const day = C.add(C.monday(S.today), i), w = S.cal.work[i], ev = S.cal.events.filter((e) => e.day === day), it = wp.items.find((x) => x.day === day), off = S.cal.off.includes(i); return `<button data-act="off" data-v="${i}" class="${off ? 'off' : ''}" aria-pressed="${!off}"><b>${d}</b><span>${w ? `${w[0]}–${w[1]}` : 'frei'}</span>${ev.map((e) => `<span class="ev">${e.from} Termin</span>`).join('')}${it ? `<span class="tr">${it.time || ''} ${it.kind === 'gym' ? 'Gym' : 'Lauf'}</span>` : off ? '<span>kein Sport</span>' : ''}</button>`; }).join('')}</div>
      <p style="font-size:12.5px">Tag antippen: an diesem Tag kein Sport. In Gspusi kommen Arbeitszeiten und Termine aus dem gemeinsamen Kalender.</p></section>
    <section class="card"><h2 style="font-size:17px">Deine Lauftempos</h2><p>Aus dem 3-km-Test am ${dm(S.test.day)} (${C.pace(S.test.sec / 3)} min/km). Nächster Test in ${Math.max(0, C.RULES.retestWeeks - Math.floor(C.days(S.test.day, S.today) / 7))} Wochen.</p>
      <div style="display:grid;gap:6px;margin-top:10px"><div class="zone"><span>Locker</span><b>${C.zoneText(z, 'easy')}</b></div><div class="zone"><span>Zügig (Tempo B)</span><b>${C.zoneText(z, 'B')}</b></div><div class="zone"><span>Hart (Tempo C)</span><b>${C.zoneText(z, 'C')}</b></div><div class="zone"><span>Hyrox-Lauf</span><b>${C.pace(z.hyrox)} min/km</b></div></div></section>
    <section class="card"><h2 style="font-size:17px">Kraft: Bestandsaufnahme</h2><p>Für die Übungen, die du verfolgst (unter Fortschritt → Kraft wählbar). Pro Übung ein schwerer Satz, bei dem noch 1–3 Wiederholungen gingen. Daraus rechnet der Coach dein Maximum und die Gewichte für den Aufbau. Kein Satz bis zum Versagen nötig.</p>
      ${strengthRows.length ? `<div class="str">${strengthRows.map(([n, v]) => { const e = exOf(n); return `<div><span>${esc(n)}</span><b>${C.n1(v.max)} kg</b><small>Aufbau: ${e.sets} × ${e.lo}–${e.hi} mit ${C.n1(C.startFrom(v.max, { ...C.info(n, S), ...e }))} kg</small></div>`; }).join('')}</div><p style="font-size:12.5px">Getestet am ${dm(strengthRows[0][1].day)} · Maximum = geschätzt für eine Wiederholung.</p>` : ''}
      <button class="btn soft" style="margin-top:10px" data-act="test">${strengthRows.length ? 'Neu testen' : 'Krafttest starten'}</button></section>
    <div style="display:flex;justify-content:space-between;align-items:center;padding:0 16px"><span style="font-size:13px;color:var(--sec);text-transform:uppercase">Dein Gym-Plan</span><button class="link" data-act="edit">${UI.edit ? 'Fertig' : 'Bearbeiten'}</button></div>
    ${gym}
    ${UI.edit ? '<button class="btn soft" data-act="tpladd">Trainingstag hinzufügen</button>' : ''}
    <section class="card"><h2 style="font-size:17px">Sätze pro Woche</h2><p>Mit ${gpw} Gym-Einheiten pro Woche in der Phase ${C.PHASE[ph].name}. Für Muskelaufbau sind etwa 10 harte Sätze pro Muskelgruppe gut, zum Halten reicht ein Drittel davon.</p>
      <div class="rows2">${['Beine', 'Po', 'Rücken', 'Brust', 'Schultern', 'Arme', 'Rumpf'].map((g) => { const n = Math.round(ws[g] || 0); return `<div class="rw2"><span>${g}</span><i><u style="width:${Math.min(100, n * 5)}%" class="${n >= 10 ? 'ok' : ''}"></u><em style="left:50%"></em></i><b>${n}</b></div>`; }).join('')}</div></section>
    <section class="card"><h2 style="font-size:17px">Nach welchen Regeln der Coach arbeitet</h2>
      <div style="display:grid;gap:10px;margin-top:10px;font-size:14px;line-height:1.45">
        <div><b>Ausdauer zuerst.</b> Die Hyrox-Zeit hängt vor allem an der Ausdauer. <a class="link" style="font-size:13px" href="${C.SOURCES.hyrox[1]}" target="_blank" rel="noopener">Studie</a></div>
        <div><b>Kraft und Laufen vertragen sich.</b> Ausdauer bremst Muskelaufbau nicht, nur harte Läufe nicht direkt vor dem Beintag. <a class="link" style="font-size:13px" href="${C.SOURCES.concurrent[1]}" target="_blank" rel="noopener">Studie</a></div>
        <div><b>Muskeln wachsen bei 6–15 Wiederholungen,</b> wenn der Satz nah ans Limit geht (1–2 in Reserve). Ganz bis zum Versagen bringt kaum mehr. <a class="link" style="font-size:13px" href="${C.SOURCES.failure[1]}" target="_blank" rel="noopener">Studie</a> <a class="link" style="font-size:13px" href="${C.SOURCES.load[1]}" target="_blank" rel="noopener">Studie</a></div>
        <div><b>Mehr Sätze, mehr Aufbau</b> bis etwa 10 pro Muskelgruppe und Woche. <a class="link" style="font-size:13px" href="${C.SOURCES.volume[1]}" target="_blank" rel="noopener">Studie</a></div>
        <div><b>Doppelte Steigerung.</b> Erst Wiederholungen bis zum oberen Ende, dann Gewicht rauf. Noch 3 in Reserve: doppelter Schritt.</div>
        <div><b>Etwa ${Math.round(C.RULES.easyShare * 100)} % locker.</b> Viel locker, wenig hart wirkt besser als immer mittel. <a class="link" style="font-size:13px" href="${C.SOURCES.tid[1]}" target="_blank" rel="noopener">Studie</a></div>
        <div><b>Kein Lauf mehr als 10 % länger</b> als der längste der letzten 30 Tage. <a class="link" style="font-size:13px" href="${C.SOURCES.spike[1]}" target="_blank" rel="noopener">Studie</a></div>
        <div><b>Stufen statt fester Plan.</b> Intervalle werden eine Stufe schwerer, wenn du das Tempo mit Gefühl bis 7 (zügig) bzw. 8 (hart) schaffst. Zweimal zu schwer: eine Stufe zurück.</div>
        <div><b>Befinden zählt.</b> Schlecht geschlafen oder schwere Beine: Aus hart wird locker oder kürzer. Ausgefallenes wird nicht nachgeholt.</div>
        <div><b>3 : 1.</b> Drei Wochen steigern, eine leichter. Test alle ${C.RULES.retestWeeks} Wochen, die Tempos passen sich an.</div>
      </div></section>
    <section class="card"><h2 style="font-size:17px">Prototyp: Zeitpunkt</h2><p>Nur zum Ausprobieren, gibt es in der echten App nicht.</p>
      <div class="seg" style="margin-top:10px">${Object.entries(Demo.SCEN).map(([k, v]) => `<button data-act="scen" data-v="${k}" aria-pressed="${scen === k}">${esc(v.label.replace(/ \(.*\)/, ''))}</button>`).join('')}</div>
      <div class="seg" style="margin-top:8px"><button data-act="theme" data-v="light" aria-pressed="${UI.theme === 'light'}">Hell</button><button data-act="theme" data-v="dark" aria-pressed="${UI.theme === 'dark'}">Dunkel</button></div></section>
  </div>`;
}

// ---------- Blätter: Training läuft, Rückmeldung, Körperwerte ----------
function sheet() {
  const sh = UI.sheet;
  if (!sh) return '';
  if (sh.type === 'fb') return `<div class="sheet"><div class="content"><section class="fb"><h2>Gespeichert</h2>${sh.msg.map((m) => `<p>${esc(m)}</p>`).join('')}</section><button class="btn" data-act="close">Fertig</button></div></div>`;
  if (sh.type === 'body') {
    const b = S.body[S.body.length - 1] || {};
    return `<div class="sheet"><div class="top"><button class="link" data-act="close">Abbrechen</button><b>Körper diese Woche</b><span style="width:70px"></span></div><div class="content"><section class="card"><p style="margin:0">Gewicht von der Waage, am besten morgens. Kalorien und Eiweiß holt die App aus dem Bereich Essen.</p>
      <div class="num"><label>Gewicht (kg)<input id="bkg" inputmode="decimal" value="${b.kg || ''}"></label></div></section>
      <button class="btn" data-act="bodysave">Speichern</button></div></div>`;
  }
  if (sh.type === 'food') {
    const v = sh.v || {};
    return `<div class="sheet"><div class="top"><button class="link" data-act="close">Abbrechen</button><b>Übertragen</b><span style="width:70px"></span></div><div class="content">
      <section class="card"><h2 style="font-size:17px">Welcher Tag?</h2>
        <div class="seg" style="margin-top:10px">${[[S.today, 'Heute'], [C.add(S.today, -1), 'Gestern']].map(([d, l]) => `<button data-act="fday" data-v="${d}" aria-pressed="${sh.day === d}">${l}</button>`).join('')}</div>
        <p style="margin-top:12px">In MyFitnessPal unter Tagebuch → Nährwerte die Summe ablesen. Oder den Text dort kopieren und hier einfügen, dann füllt die App die Felder.</p>
        <textarea id="fpaste" class="paste" rows="3" placeholder="Text aus MyFitnessPal einfügen"></textarea>
        <button class="btn soft" data-act="fparse" style="margin-top:8px">Zahlen aus dem Text holen</button>
        ${sh.miss ? `<p class="warn2">${esc(sh.miss)}</p>` : ''}
        <div class="num"><label>Kalorien<input id="fk" inputmode="numeric" value="${v.kcal ?? ''}"></label><label>Eiweiß (g)<input id="fp" inputmode="numeric" value="${v.p ?? ''}"></label></div>
        <div class="num"><label>Kohlenhydrate (g)<input id="fc" inputmode="numeric" value="${v.c ?? ''}"></label><label>Fett (g)<input id="ff" inputmode="numeric" value="${v.f ?? ''}"></label></div></section>
      <button class="btn" data-act="foodsave">Speichern</button></div></div>`;
  }
  if (sh.type === 'kurz') {
    const sc = S.shortcut || {};
    return `<div class="sheet"><div class="top"><button class="link" data-act="close">Fertig</button><b>Kurzbefehl</b><span style="width:70px"></span></div><div class="content">
      <section class="card"><h2 style="font-size:17px">So funktioniert's</h2><p>MyFitnessPal schreibt jede Mahlzeit in Apple Health. Der Kurzbefehl liest abends die Tagessumme dort aus und schickt vier Zahlen an Gspusi: Kalorien, Eiweiß, Kohlenhydrate, Fett. Sonst nichts.</p></section>
      <section class="card"><h2 style="font-size:17px">Einmal einrichten, etwa 3 Minuten</h2><ol class="howto">
        <li>MyFitnessPal: Mehr → Apps &amp; Geräte → Health. Bei „Ernährung“ Schreiben erlauben.</li>
        <li>In Gspusi auf „Kurzbefehl laden“ tippen und hinzufügen. Er bringt deinen persönlichen Schlüssel mit.</li>
        <li>Beim ersten Start fragt iPhone nach Health: Nahrungsenergie, Protein, Kohlenhydrate und Fett lesen erlauben.</li>
        <li>Kurzbefehle-App → Automation → Tageszeit, z. B. 21:30 → „Sofort ausführen“.</li></ol>
        <button class="btn soft" disabled style="margin-top:10px;opacity:.6">Kurzbefehl laden</button><p style="font-size:13px;margin-top:6px">Geht erst in der echten App.</p></section>
      <section class="card">
        <label class="tog"><span>Kurzbefehl ist eingerichtet<small>Der Coach erwartet dann jeden Abend Werte</small></span><input type="checkbox" data-act="kurzon" ${sc.on ? 'checked' : ''}></label>
        <div class="num"><label>Uhrzeit der Automation<select id="kat" data-act="kurzat">${['20:00', '21:00', '21:30', '22:00', '23:00'].map((x) => `<option ${sc.at === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label></div>
        <p style="margin-top:10px">Wer später am Abend noch isst: der Kurzbefehl schickt am nächsten Morgen den Vortag noch einmal, Gspusi überschreibt dann die Zahlen.</p>
        <button class="btn ghost" data-act="kurzrun" style="margin-top:10px">Testlauf mit Beispielwerten</button></section>
    </div></div>`;
  }
  if (sh.type === 'stadd') {
    return `<div class="sheet"><div class="top"><button class="link" data-act="close">Abbrechen</button><b>Stationszeit</b><span style="width:70px"></span></div><div class="content">
      <section class="card"><h2 style="font-size:17px">Welche Station?</h2><p>Halbe Rennstrecke, so wie bei Doubles.</p>
        <div class="times">${STX.map((x) => `<button data-act="stpick" data-v="${x[0]}" aria-pressed="${sh.st === x[0]}">${esc(x[1])}<small>${esc(x[2])}</small></button>`).join('')}</div>
        <div class="num"><label>Minuten<input id="smin" inputmode="numeric" value="2"></label><label>Sekunden<input id="ssec" inputmode="numeric" value="30"></label></div></section>
      <button class="btn" data-act="stsave">Speichern</button></div></div>`;
  }
  if (sh.type === 'time') {
    const opts = C.slotOptions(sh.day, S), cur = (C.slot(sh.day, S) || {}).start, w = C.wd(sh.day), work = S.cal.work[w];
    return `<div class="sheet"><div class="top"><button class="link" data-act="close">Abbrechen</button><b>Uhrzeit</b><span style="width:70px"></span></div><div class="content">
      <section class="card"><h2 style="font-size:17px">${C.WDL[w]}, ${dm(sh.day)}</h2><p>${work ? `Arbeit ${work[0]}–${work[1]}` : 'Kein Arbeitstag'}${S.cal.events.filter((e) => e.day === sh.day).map((e) => `, Termin ${e.from}–${e.to}`).join('')}. Vorschlag des Coachs: ${cur || '–'}.</p>
        <div class="times">${opts.map((t) => `<button data-act="tpick" data-v="${t}" aria-pressed="${sh.pick === t}">${t}${work && C.mins(t) === C.mins(work[1]) + (S.cal.gap ?? 30) ? '<small>nach der Arbeit</small>' : ''}</button>`).join('')}</div>
        <div class="num"><label>Eigene Uhrzeit<input id="tcustom" type="time" value="${sh.pick || cur || '19:00'}"></label></div>
        <label class="tog"><span><b>Jeden ${C.WDL[w]} so</b><small>Sonst gilt die Zeit nur für diesen Tag.</small></span><input type="checkbox" id="tfix" ${S.cal.fixed && S.cal.fixed[w] ? 'checked' : ''}></label></section>
      <button class="btn" data-act="tsave">Übernehmen</button>
      ${(S.cal.at && S.cal.at[sh.day]) || (S.cal.fixed && S.cal.fixed[w]) ? '<button class="btn ghost" data-act="treset">Wieder Vorschlag des Coachs</button>' : ''}
    </div></div>`;
  }
  if (sh.type === 'cat') {
    const t = S.gymPlan[sh.t], q = (sh.q || '').toLowerCase();
    const all = (S.custom || []).concat(C.CATALOG).filter((x) => (!sh.g || x.group === sh.g) && (!q || x.name.toLowerCase().includes(q)));
    return `<div class="sheet"><div class="top"><button class="link" data-act="close">Fertig</button><b>Übungskatalog</b><span style="width:50px"></span></div><div class="content">
      <input class="search" id="cq" placeholder="Suchen" value="${esc(sh.q || '')}" aria-label="Übung suchen">
      <div class="gchips"><button data-act="cg" data-v="" aria-pressed="${!sh.g}">Alle</button>${C.GROUPS.map((g) => `<button data-act="cg" data-v="${g}" aria-pressed="${sh.g === g}">${g}</button>`).join('')}</div>
      <div><div class="group-h"><span>Für ${esc(t.name)}</span><b>${all.length}</b></div><div class="list">${all.map((x) => { const inPlan = t.ex.some((e) => e.name === x.name); return `<button class="row" data-act="catadd" data-v="${esc(x.name)}" ${inPlan ? 'disabled' : ''}><div class="body"><div class="t">${esc(x.name)}</div><div class="m">${esc(x.group)} · ${esc(x.equip || 'eigene')} · ${x.lo}–${x.hi}</div></div>${inPlan ? '<span class="pill">im Plan</span>' : '<span class="plus">+</span>'}</button>`; }).join('') || '<div class="row"><div class="body"><div class="t">Nichts gefunden</div></div></div>'}</div></div>
      <section class="card"><h2 style="font-size:17px">Eigene Übung</h2><p>Für alles, was nicht im Katalog steht.</p>
        <div class="num"><label>Name<input id="cn" value="${esc(sh.q || '')}"></label></div>
        <div class="num"><label>Muskelgruppe<select id="cgp">${C.GROUPS.map((g) => `<option>${g}</option>`).join('')}</select></label><label>Steigerung (kg)<input id="cst" inputmode="decimal" value="2,5"></label></div>
        <button class="btn soft" style="margin-top:10px" data-act="custom">Hinzufügen</button></section>
    </div></div>`;
  }
  if (sh.type === 'test') {
    return `<div class="sheet"><div class="top"><button class="link" data-act="close">Abbrechen</button><b>Krafttest</b><span style="width:70px"></span></div><div class="content">
      <section class="card"><p style="margin:0">Nach dem Aufwärmen pro Übung einen schweren Satz mit 3–8 Wiederholungen. Aufhören, wenn noch 1–3 gehen würden, und eintragen, wie viele noch drin waren.</p></section>
      ${sh.rows.map((r, i) => `<section class="card"><h2 style="font-size:17px">${esc(r.name)}</h2><div class="set" style="grid-template-columns:1fr 1fr"><div class="step"><button data-act="tkg" data-i="${i}" data-d="-1" aria-label="weniger Gewicht">−</button><b>${C.n1(r.kg)} kg</b><button data-act="tkg" data-i="${i}" data-d="1" aria-label="mehr Gewicht">+</button></div><div class="step"><button data-act="trp" data-i="${i}" data-d="-1" aria-label="weniger Wiederholungen">−</button><b>${r.reps} ×</b><button data-act="trp" data-i="${i}" data-d="1" aria-label="mehr Wiederholungen">+</button></div></div>
        <div class="sub">Wie viele wären noch gegangen?</div><div class="seg">${[0, 1, 2, 3, 4].map((n) => `<button data-act="trir" data-i="${i}" data-v="${n}" aria-pressed="${r.rir === n}">${n === 4 ? '4+' : n}</button>`).join('')}</div>
        <p style="font-size:13px">Geschätztes Maximum: <b style="color:var(--text)">${C.n1(C.testMax(r.kg, r.reps, r.rir))} kg</b></p></section>`).join('')}
      <button class="btn" data-act="testsave">Auswerten</button></div></div>`;
  }
  if (sh.type === 'bike') return `<div class="sheet"><div class="top"><button class="link" data-act="close">Abbrechen</button><b>Eintragen</b><span style="width:70px"></span></div><div class="content"><section class="card"><h2 style="font-size:17px">Rad oder andere Einheit</h2><div class="num"><label>Minuten<input id="fmin" inputmode="numeric" value="60"></label><label>Kilometer<input id="fkm" inputmode="decimal" value="25"></label></div>${rpePick()}</section><button class="btn" data-act="bikesave">Speichern</button></div></div>`;
  const c = sh.card;
  if (sh.step === 'go') {
    if (c.kind === 'gym') {
      return `<div class="sheet"><div class="top"><button class="link" data-act="close">Abbrechen</button><b>${esc(c.title)}</b><button class="link" data-act="fin">Fertig</button></div><div class="content">${c.lines.map((l, li) => `<section class="card"><h2 style="font-size:17px">${esc(l.ex)}</h2><p style="margin:2px 0 6px">${esc(l.why)} · Bereich ${l.range}</p>${sh.sets[li].map((s, si) => `<div class="set"><span class="n">${si + 1}</span><div class="step"><button data-act="kg" data-l="${li}" data-s="${si}" data-d="-1" aria-label="weniger Gewicht">−</button><b>${C.n1(s.kg)} kg</b><button data-act="kg" data-l="${li}" data-s="${si}" data-d="1" aria-label="mehr Gewicht">+</button></div><div class="step"><button data-act="rp" data-l="${li}" data-s="${si}" data-d="-1" aria-label="weniger Wiederholungen">−</button><b>${s.reps} ×</b><button data-act="rp" data-l="${li}" data-s="${si}" data-d="1" aria-label="mehr Wiederholungen">+</button></div><button class="tick" data-act="tick" data-l="${li}" data-s="${si}" aria-pressed="${s.ok}" aria-label="Satz erledigt">✓</button></div>`).join('')}<div class="sub">Letzter Satz: wie viele wären noch gegangen?</div><div class="seg">${[0, 1, 2, 3].map((n) => `<button data-act="rir" data-l="${li}" data-v="${n}" aria-pressed="${sh.rir[li] === n}">${n === 3 ? '3+' : n}</button>`).join('')}</div></section>`).join('')}<button class="btn" data-act="fin">Training beenden</button></div></div>`;
    }
    return `<div class="sheet"><div class="top"><button class="link" data-act="close">Abbrechen</button><b>Läuft</b><button class="link" data-act="fin">Fertig</button></div><div class="content"><div class="timer" id="tm">${fmtT(sh.sec || 0)}</div><button class="btn ${sh.run ? 'ghost' : ''}" data-act="timer">${sh.run ? 'Pause' : sh.sec ? 'Weiter' : 'Los'}</button><ul class="steps" style="margin:0">${c.steps.map((s) => `<li class="card" style="padding:12px"><b>${esc(s[0])}</b>${s[1] ? `<span style="color:var(--acc);font-weight:600;font-size:14px">${esc(s[1])}</span>` : ''}${s[2] ? `<small style="color:var(--sec)">${esc(s[2])}</small>` : ''}</li>`).join('')}</ul><button class="btn" data-act="fin">Lauf beenden</button></div></div>`;
  }
  // Abschluss: Werte und Gefühl
  const est = c.kind === 'run' ? (c.run === 'test' ? 3 : Math.round((c.min * 60) / avg2(C.zones(S.test)[c.run === 'key' ? 'easy' : 'easy']) * 10) / 10) : null;
  return `<div class="sheet"><div class="top"><button class="link" data-act="back">Zurück</button><b>Wie war's?</b><span style="width:50px"></span></div><div class="content"><section class="card">
    <h2 style="font-size:17px">${esc(c.title)}</h2>
    ${c.kind === 'run' ? `<div class="num"><label>${c.run === 'test' ? 'Zeit für 3 km (min)' : 'Minuten'}<input id="fmin" inputmode="decimal" value="${c.run === 'test' ? C.n1(S.test.sec / 60) : (Math.round(sh.sec / 60) || c.min)}"></label><label>Kilometer<input id="fkm" inputmode="decimal" value="${est}"></label></div>` : ''}
    ${rpePick()}
    ${c.run === 'key' ? `<h2 style="font-size:15px;margin-top:14px">Tempo in allen Wiederholungen geschafft?</h2><div class="seg" style="margin-top:8px"><button data-act="hit" data-v="1" aria-pressed="${sh.hit !== false}">Ja</button><button data-act="hit" data-v="0" aria-pressed="${sh.hit === false}">Nein</button></div>` : ''}
  </section><button class="btn" data-act="save" ${sh.rpe ? '' : 'disabled style="opacity:.4"'}>Speichern</button></div></div>`;
}
const RPE_T = ['', 'ganz leicht', 'sehr leicht', 'leicht, unterhalten geht', 'locker, noch gut reden', 'etwas anstrengend', 'anstrengend, kurze Sätze', 'hart, nur ein paar Worte', 'sehr hart', 'fast maximal', 'maximal'];
function rpePick() {
  const v = UI.sheet && UI.sheet.rpe;
  return `<h2 style="font-size:15px;margin-top:14px">Wie anstrengend war es insgesamt?</h2><div class="rpe">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => `<button data-act="rpe" data-v="${n}" aria-pressed="${v === n}">${n}</button>`).join('')}</div><div class="rpe-t">${v ? esc(RPE_T[v]) : 'Antippen'}</div>`;
}
const fmtT = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

// ---------- Zeichnen und Aktionen ----------
const root = document.getElementById('phone');
function paint() {
  const scr = { heute, buch, fort, essen, plan }[UI.tab]();
  const sc = root.querySelector('.screen');
  const top = sc && sc.dataset.tab === UI.tab ? sc.scrollTop : 0;
  const osh = root.querySelector('.sheet'); UI._shTop = osh ? osh.scrollTop : 0;
  const openD = [...root.querySelectorAll('details.entry[open]')].map((x) => x.dataset.k);
  root.innerHTML = `<main class="screen" data-tab="${UI.tab}">${scr}</main>${sheet()}<nav class="tabs" aria-label="Bereiche">${[['heute', 'Heute'], ['buch', 'Tagebuch'], ['fort', 'Fortschritt'], ['essen', 'Essen'], ['plan', 'Plan']].map(([k, l]) => `<button data-act="tab" data-v="${k}" ${UI.tab === k ? 'aria-current="page"' : ''}>${ic(k)}${l}</button>`).join('')}</nav>`;
  root.querySelector('.screen').scrollTop = top;
  const nsh = root.querySelector('.sheet'); if (nsh && UI.sheet && UI.sheet === UI._sh) { nsh.classList.add('still'); nsh.scrollTop = UI._shTop; }
  UI._sh = UI.sheet;
  root.querySelectorAll('details.entry').forEach((x) => { if (openD.includes(x.dataset.k)) x.open = true; });
  document.querySelectorAll('.side [data-scen]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.scen === scen)));
  document.querySelectorAll('.side [data-th]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.th === UI.theme)));
}
let tick = null;
const readFood = () => Object.fromEntries([['kcal', 'fk'], ['p', 'fp'], ['c', 'fc'], ['f', 'ff']].map(([k, id]) => { const n = parseInt(String(document.getElementById(id).value).replace(/\D/g, ''), 10); return [k, Number.isFinite(n) ? Math.min(n, k === 'kcal' ? 9000 : 900) : null]; }).filter(([, v]) => v != null));
function saveFood(x) { S.food = (S.food || []).filter((y) => y.day !== x.day).concat(x).sort((a, b) => (a.day < b.day ? -1 : 1)); }
function foodMsg(day) {
  const x = S.food.find((y) => y.day === day), t = C.foodTargets(S, day), out = [`${x.kcal} kcal, ${x.p} g Eiweiß, ${x.c} g Kohlenhydrate, ${x.f} g Fett.`];
  out.push(x.p >= t.protein ? `Eiweiß geschafft (Ziel ${t.protein} g).` : `Beim Eiweiß fehlen ${t.protein - x.p} g. Morgen z. B. Skyr oder Eier zum Frühstück.`);
  const d = x.kcal - t.kcal; out.push(Math.abs(d) <= 150 ? 'Kalorien genau im Ziel.' : d > 0 ? `${d} kcal über dem Ziel. Ein Tag ist egal, es zählt der Wochenschnitt.` : `${-d} kcal unter dem Ziel.${t.mode === 'ab' ? ' Nicht zu wenig essen, sonst leidet das Training.' : ''}`);
  return out;
}
function act(a, d, el) {
  const sh = UI.sheet;
  switch (a) {
    case 'tab': UI.tab = d.v; UI.sheet = null; break;
    case 'ci': S.checkin = { sleep: 3, legs: 3, energy: 3, ...(S.checkin || {}), [d.k]: +d.v }; break;
    case 'start': {
      const t = C.today(S, LOG);
      UI.sheet = { type: 'run', card: t.card, step: 'go', sec: 0, run: false, sets: t.card.kind === 'gym' ? t.card.lines.map((l) => Array.from({ length: l.sets }, () => ({ kg: l.kg, reps: l.reps, ok: false }))) : null, rir: t.card.kind === 'gym' ? t.card.lines.map(() => null) : null };
      break;
    }
    case 'skip': LOG.push({ day: S.today, kind: 'rest', title: 'Heute nicht', min: 0, rpe: 0 }); UI.sheet = { type: 'fb', msg: ['Kein Problem. Der Coach holt das nicht nach, die Woche geht normal weiter.'] }; break;
    case 'close': clearInterval(tick); UI.sheet = null; break;
    case 'back': sh.step = 'go'; break;
    case 'fin': clearInterval(tick); sh.run = false; sh.step = 'end'; break;
    case 'timer': sh.run = !sh.run; clearInterval(tick); if (sh.run) tick = setInterval(() => { sh.sec += 1; const e = document.getElementById('tm'); if (e) e.textContent = fmtT(sh.sec); }, 1000); break;
    case 'kg': { const s = sh.sets[+d.l][+d.s]; const e = sh.card.lines[+d.l]; const step = (S.gymPlan[sh.card.tpl].ex.find((x) => x.name === e.ex) || {}).step || 1; s.kg = Math.max(0, +(s.kg + step * +d.d).toFixed(2)); break; }
    case 'rp': { const s = sh.sets[+d.l][+d.s]; s.reps = Math.max(0, s.reps + +d.d); break; }
    case 'tick': { const s = sh.sets[+d.l][+d.s]; s.ok = !s.ok; break; }
    case 'rpe': sh.rpe = +d.v; break;
    case 'hit': sh.hit = d.v === '1'; break;
    case 'save': {
      if (!sh.rpe) return;
      const c = sh.card;
      let msg;
      if (c.kind === 'gym') {
        const sets = [];
        const any = sh.sets.some((x) => x.some((y) => y.ok));
        c.lines.forEach((l, li) => { const keep = sh.sets[li].filter((s) => s.ok || !any); keep.forEach((s, si) => sets.push({ ex: l.ex, kg: s.kg, reps: s.reps, rir: si === keep.length - 1 ? sh.rir[li] : null })); });
        const e = { day: S.today, kind: 'gym', tpl: c.tpl, title: c.title, min: Math.max(30, Math.round(sh.sec / 60) || 60), rpe: sh.rpe, sets };
        LOG.push(e); msg = C.afterGym(S, e);
      } else {
        const min = parseFloat(String(document.getElementById('fmin').value).replace(',', '.')) || c.min;
        const km = parseFloat(String(document.getElementById('fkm').value).replace(',', '.')) || null;
        const e = { day: S.today, kind: 'run', run: c.run, type: c.type, title: c.run === 'test' ? '3-km-Test' : c.title, min, km, rpe: sh.rpe, hit: sh.hit !== false };
        LOG.push(e); msg = C.afterRun(S, e);
        if (km) { const l30 = C.longest30(LOG, S.today); if (l30 && km > l30 * 1.1) msg.push(`Achtung: ${C.n1(km)} km sind mehr als 10 % über deinem längsten Lauf der letzten 30 Tage (${C.n1(l30)} km). Das erhöht das Verletzungsrisiko.`); }
      }
      UI.sheet = { type: 'fb', msg };
      break;
    }
    case 'bike': UI.sheet = { type: 'bike' }; break;
    case 'bikesave': { if (!sh.rpe) return; const min = +document.getElementById('fmin').value || 60, km = parseFloat(String(document.getElementById('fkm').value).replace(',', '.')) || null; LOG.push({ day: S.today, kind: 'bike', title: 'Rad', min, km, rpe: sh.rpe }); UI.sheet = { type: 'fb', msg: ['Gespeichert. Lockeres Radfahren zählt zur Ausdauer und schont die Gelenke.'] }; break; }
    case 'body': UI.sheet = { type: 'body' }; break;
    case 'bodysave': {
      const kg = parseFloat(String(document.getElementById('bkg').value).replace(',', '.')), wf = (S.food || []).filter((x) => x.day > C.add(S.today, -7)), kcal = wf.length ? Math.round(C.avg(wf.map((x) => x.kcal))) : 0, protein = wf.length ? Math.round(C.avg(wf.map((x) => x.p))) : 0;
      if (kg) { S.body = S.body.filter((x) => x.day !== S.today); S.body.push({ day: S.today, kg, kcal, protein }); }
      UI.sheet = { type: 'fb', msg: [`Gespeichert: ${C.n1(kg)} kg.${wf.length ? ` Aus dem Bereich Essen: Ø ${kcal} kcal und ${protein} g Eiweiß pro Tag (${C.n1(protein / kg)} g pro kg).` : ''}`] };
      break;
    }
    case 'food': { const x = (S.food || []).find((y) => y.day === S.today); UI.sheet = { type: 'food', day: S.today, v: x ? { ...x } : {} }; break; }
    case 'fday': { const x = (S.food || []).find((y) => y.day === d.v); sh.day = d.v; sh.v = x ? { ...x } : {}; sh.miss = null; break; }
    case 'fparse': {
      const r = parseFood(document.getElementById('fpaste').value);
      const miss = [['kcal', 'Kalorien'], ['p', 'Eiweiß'], ['c', 'Kohlenhydrate'], ['f', 'Fett']].filter(([k]) => r[k] == null).map((x) => x[1]);
      sh.v = { ...readFood(), ...Object.fromEntries(Object.entries(r).filter(([, v]) => v != null)) };
      sh.miss = miss.length === 4 ? 'Im Text keine Zahlen gefunden. Bitte von Hand eintragen.' : miss.length ? `Nicht gefunden: ${miss.join(', ')}. Bitte ergänzen.` : null;
      break;
    }
    case 'foodsave': {
      const v = readFood(); if (!v.kcal) { sh.miss = 'Bitte mindestens die Kalorien eintragen.'; break; }
      saveFood({ day: sh.day, kcal: v.kcal, p: v.p || 0, c: v.c || 0, f: v.f || 0, src: 'hand' });
      UI.sheet = { type: 'fb', msg: foodMsg(sh.day) };
      break;
    }
    case 'kurz': UI.sheet = { type: 'kurz' }; break;
    case 'kurzrun': {
      const t = C.foodTargets(S, S.today), kcal = t.kcal - 60, p = t.protein + 6, f = t.fat + 4;
      S.shortcut = { ...(S.shortcut || { at: '21:30' }), on: true };
      saveFood({ day: S.today, kcal, p, c: Math.round((kcal - p * 4 - f * 9) / 4), f, src: 'kurz' });
      UI.sheet = { type: 'fb', msg: ['Kurzbefehl hat geliefert (Beispielwerte aus Apple Health).', ...foodMsg(S.today)] };
      break;
    }
    case 'scen': scen = d.v; ({ st: S, log: LOG } = Demo.build(scen)); UI.sheet = null; break;
    case 'theme': UI.theme = d.v; document.documentElement.dataset.theme = d.v; break;
    case 'stage': UI.stage = d.v; break;
    case 'lift': UI.lift = d.v; break;
    case 'rir': sh.rir[+d.l] = +d.v; break;
    case 'phase': if (d.v === 'auto') S.phaseSet = null; else S.phaseSet = { ph: d.v, from: S.today }; break;
    case 'stations': break;
    case 'pref': S.cal.pref = d.v; break;
    case 'track': S.track = S.track.includes(d.v) ? S.track.filter((x) => x !== d.v) : [...S.track, d.v]; break;
    case 'trackedit': UI.trackEdit = !UI.trackEdit; break;
    case 'stx': UI.stx = d.v; break;
    case 'stadd': UI.sheet = { type: 'stadd', st: UI.stx }; break;
    case 'stpick': sh.st = d.v; break;
    case 'stsave': {
      const sec = (+document.getElementById('smin').value || 0) * 60 + (+document.getElementById('ssec').value || 0); if (!sec) return;
      const prev = (S.stationLog || []).filter((x) => x.st === sh.st), best = prev.length ? Math.min(...prev.map((x) => x.sec)) : null, nm = STX.find((x) => x[0] === sh.st);
      (S.stationLog ||= []).push({ day: S.today, st: sh.st, sec }); UI.stx = sh.st;
      UI.sheet = { type: 'fb', msg: [best === null ? `${nm[1]}: erste Zeit ${mmss(sec)}. Ab jetzt siehst du den Verlauf.` : sec < best ? `${nm[1]}: neue Bestzeit, ${Math.round(best - sec)} s schneller als bisher.` : `${nm[1]}: ${mmss(sec)}, Bestzeit bleibt ${mmss(best)}. Mit müden Beinen nach dem Laufen ist das normal.`] };
      break;
    }
    case 'gap': S.cal.gap = +d.v; break;
    case 'unfix': delete S.cal.fixed[d.v]; break;
    case 'timeok': (S.cal.ok ||= {})[S.today] = true; break;
    case 'time': UI.sheet = { type: 'time', day: d.day, pick: null }; break;
    case 'tpick': sh.pick = d.v; break;
    case 'tsave': {
      const t = document.getElementById('tcustom').value || sh.pick; if (!t) return;
      const fix = document.getElementById('tfix').checked, w = C.wd(sh.day);
      if (fix) { (S.cal.fixed ||= {})[w] = t; if (S.cal.at) delete S.cal.at[sh.day]; } else { if (S.cal.fixed) delete S.cal.fixed[w]; (S.cal.at ||= {})[sh.day] = t; }
      (S.cal.ok ||= {})[sh.day] = true;
      UI.sheet = { type: 'fb', msg: [fix ? `Jeden ${C.WDL[w]} um ${t}. Der Coach plant ab jetzt so.` : `${C.WDL[w]} um ${t}. Gilt nur für diesen Tag.`] };
      break;
    }
    case 'treset': { const w = C.wd(sh.day); if (S.cal.at) delete S.cal.at[sh.day]; if (S.cal.fixed) delete S.cal.fixed[w]; UI.sheet = null; break; }
    case 'per': S.cal.perWeek = +d.v; break;
    case 'off': { const v = +d.v; S.cal.off = S.cal.off.includes(v) ? S.cal.off.filter((x) => x !== v) : [...S.cal.off, v]; break; }
    case 'legs': S.gymPlan[+d.t].legs = !S.gymPlan[+d.t].legs; break;
    case 'exsets': { const e = S.gymPlan[+d.t].ex[+d.e]; e.sets = e.sets >= 5 ? 2 : e.sets + 1; break; }
    case 'tpladd': { const L = 'ABCDEF'[S.gymPlan.length] || 'X'; S.gymPlan.push({ name: `${L} · Neuer Tag`, legs: false, ex: [] }); break; }
    case 'cat': UI.sheet = { type: 'cat', t: +d.t, q: '', g: '' }; break;
    case 'cg': sh.g = d.v; break;
    case 'catadd': { const x = C.info(d.v, S), t = S.gymPlan[sh.t]; if (!t.ex.some((e) => e.name === x.name)) t.ex.push({ name: x.name, sets: 3, lo: x.lo, hi: x.hi, step: x.step, startKg: 0 }); if (x.group === 'Beine' || x.group === 'Po') t.legs = true; break; }
    case 'custom': { const name = document.getElementById('cn').value.trim(); if (!name) return; const group = document.getElementById('cgp').value, step = parseFloat(String(document.getElementById('cst').value).replace(',', '.')) || 0; S.custom = (S.custom || []).filter((x) => x.name !== name).concat({ name, group, equip: 'eigene', step, test: false, lo: 8, hi: 12 }); const t = S.gymPlan[sh.t]; if (!t.ex.some((e) => e.name === name)) t.ex.push({ name, sets: 3, lo: 8, hi: 12, step, startKg: 0 }); sh.q = ''; break; }
    case 'test': { const names = S.track.filter((n) => S.gymPlan.some((t) => t.ex.some((e) => e.name === n))); UI.sheet = { type: 'test', rows: names.map((n) => { const e = S.gymPlan.flatMap((t) => t.ex).find((x) => x.name === n), m = S.strength[n]; return { name: n, kg: m ? C.startFrom(m.max, { ...C.info(n, S), lo: 5 }) : e.startKg || 10, reps: 5, rir: 2 }; }) }; break; }
    case 'tkg': { const r = sh.rows[+d.i]; r.kg = Math.max(0, +(r.kg + (C.info(r.name, S).step || 1) * +d.d).toFixed(2)); break; }
    case 'trp': { const r = sh.rows[+d.i]; r.reps = Math.max(1, Math.min(15, r.reps + +d.d)); break; }
    case 'trir': sh.rows[+d.i].rir = +d.v; break;
    case 'testsave': {
      const msg = [];
      for (const r of sh.rows) {
        const max = Math.round(C.testMax(r.kg, r.reps, r.rir) * 10) / 10, old = S.strength[r.name], e = S.gymPlan.flatMap((t) => t.ex).find((x) => x.name === r.name);
        S.strength[r.name] = { max, day: S.today };
        const kg = C.startFrom(max, { ...C.info(r.name, S), ...e });
        msg.push(`${r.name}: Maximum etwa ${C.n1(max)} kg${old ? ` (vorher ${C.n1(old.max)})` : ''}. Für Muskelaufbau ${e.sets} × ${e.lo}–${e.hi} mit ${C.n1(kg)} kg, das sind ${Math.round((kg / max) * 100)} % davon.`);
      }
      msg.push('Jeder Satz endet mit 1–2 Wiederholungen in Reserve. Schaffst du alle Sätze mit der oberen Zahl, geht das Gewicht hoch.');
      UI.sheet = { type: 'fb', msg };
      break;
    }
    case 'edit': UI.edit = !UI.edit; break;
    case 'exup': { const ex = S.gymPlan[+d.t].ex, i = +d.e; if (i > 0) [ex[i - 1], ex[i]] = [ex[i], ex[i - 1]]; break; }
    case 'exdel': S.gymPlan[+d.t].ex.splice(+d.e, 1); break;
    case 'exhi': { const e = S.gymPlan[+d.t].ex[+d.e]; const R = [[6, 8], [8, 10], [8, 12], [10, 12], [12, 15]]; const i = R.findIndex((r) => r[0] === e.lo && r[1] === e.hi); [e.lo, e.hi] = R[(i + 1) % R.length]; break; }
    case 'exadd': { const lib = ['Bulgarian Split Squat', 'Beinbeuger', 'Face Pulls', 'Bizepscurls', 'Wall Balls', 'Schlitten schieben']; const t = S.gymPlan[+d.t]; const n = lib.find((x) => !t.ex.some((e) => e.name === x)); if (n) t.ex.push({ name: n, sets: 3, lo: 8, hi: 12, step: 2.5, startKg: 10 }); break; }
    default: return;
  }
  paint();
}
root.addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (b && b.tagName !== 'INPUT') act(b.dataset.act, b.dataset, b); });
root.addEventListener('change', (e) => {
  if (e.target.dataset.act === 'hyrox') { S.hyrox = e.target.value || null; paint(); }
  if (e.target.dataset.act === 'kurzon') { S.shortcut = { ...(S.shortcut || { at: '21:30' }), on: e.target.checked }; paint(); }
  if (e.target.dataset.act === 'kurzat') { S.shortcut = { ...(S.shortcut || {}), at: e.target.value }; paint(); }
  if (e.target.dataset.act === 'stations') { S.stationsFrom = e.target.checked ? S.today : null; paint(); }
});
root.addEventListener('input', (e) => { if (e.target.id === 'cq' && UI.sheet) { UI.sheet.q = e.target.value; const pos = e.target.selectionStart; paint(); const n = document.getElementById('cq'); n.focus(); n.setSelectionRange(pos, pos); } });
document.querySelector('.side').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.scen) { scen = b.dataset.scen; ({ st: S, log: LOG } = Demo.build(scen)); UI.sheet = null; }
  if (b.dataset.th) { UI.theme = b.dataset.th; document.documentElement.dataset.theme = UI.theme; }
  if (b.dataset.reset) { ({ st: S, log: LOG } = Demo.build(scen)); UI.sheet = null; }
  paint();
});
if (matchMedia('(prefers-color-scheme: dark)').matches) { UI.theme = 'dark'; document.documentElement.dataset.theme = 'dark'; }
paint();
