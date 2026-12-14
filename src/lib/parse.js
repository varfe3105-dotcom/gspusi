// Einkaufsliste: eingefügten Text in Artikel zerlegen, Bereiche zuordnen, Mengen zusammenfassen.
// Reine Funktionen ohne DOM – getestet in tests/parse.test.js.

export const SECTIONS = ['Obst & Gemüse', 'Brot & Backwaren', 'Kühlregal', 'Fleisch & Fisch', 'Tiefkühl', 'Vorrat', 'Getränke', 'Drogerie & Haushalt', 'Sonstiges'];

const WORDS = [
  ['Obst & Gemüse', /apfel|äpfel|banane|zwiebel|paprika|tomate|gurke|salat|kartoffel|karotte|möhre|knoblauch|zitrone|limette|beere|avocado|zucchini|brokkoli|spinat|kräuter|petersilie|basilikum|ingwer|pilz|champignon|lauch|sellerie|kohl|obst|gemüse|birne|marone|traube|orange|mango|ananas|melone/i],
  ['Brot & Backwaren', /brot|brötchen|toast|baguette|wrap|tortilla|croissant|semmel|breze|brezn/i],
  ['Kühlregal', /milch|joghurt|quark|butter|käse|sahne|\beier?\b|frischkäse|feta|mozzarella|skyr|schmand|tofu|hummus|margarine/i],
  ['Fleisch & Fisch', /hack|hähnchen|huhn|pute|rind|schwein|lachs|fisch|thunfisch|wurst|schinken|speck|garnele|\bgans|gänse|\bente|braten|würst|salami|steak/i],
  ['Tiefkühl', /tiefkühl|tk-|pizza|eis\b|erbsen tk|pommes/i],
  ['Vorrat', /nudel|pasta|spaghetti|reis|mehl|zucker|öl\b|olivenöl|essig|passiert|dose|bohnen|linsen|kichererbsen|kaffee|tee\b|haferflocken|müsli|brühe|gewürz|salz|pfeffer|honig|senf|ketchup|mayo|marmelade|nüsse|schokolade|chips|kekse|spekulatius|stollen|lebkuchen|plätzchen|marzipan|mandel|backpulver|vanille|zimt|kloß|klöße|knödel|tomatenmark/i],
  ['Getränke', /wasser|saft|bier|wein|cola|limo|sprudel|schorle|sekt\b|glühwein/i],
  ['Drogerie & Haushalt', /tabs|spülmittel|waschmittel|papier|zahnpasta|zahnbürste|shampoo|duschgel|seife|müllbeutel|schwamm|reiniger|deo|windel|taschentücher|alufolie|frischhalte/i],
];

export function sectionFor(text) {
  // „Passierte Tomaten“ ist Vorrat, nicht Gemüse
  if (/passiert|tomatenmark|dose/i.test(text)) return 'Vorrat';
  return (WORDS.find(([, re]) => re.test(text)) || ['Sonstiges'])[0];
}

const UNIT = '(?:g|kg|ml|l|stk\\.?|stück|pck\\.?|packung(?:en)?|dosen?|bund|el|tl|flaschen?|becher|gläser|glas|beutel|kisten?)';
const QTY_FRONT = new RegExp(`^(\\d+(?:[.,]\\d+)?\\s*${UNIT}?|\\d+\\s*x)\\s+(.+)$`, 'i');
const QTY_BACK = new RegExp(`^(.+?)\\s*[(,–-]\\s*(\\d+(?:[.,]\\d+)?\\s*${UNIT}?)\\)?$`, 'i');

// Eine Zeile in {text, qty} zerlegen; null bei Überschriften und Leerzeilen
export function parseLine(raw) {
  let line = String(raw).replace(/ /g, ' ').trim();
  if (!line) return null;
  if (/^#{1,6}\s/.test(line)) return null;                         // Markdown-Überschrift
  if (/^(\*\*|__)(.+)(\*\*|__):?$/.test(line)) return null;         // **Fett** als Überschrift
  if (/:$/.test(line)) return null;                                  // „Dienstag:“
  line = line.replace(/^(?:[-*•–·▪◦]|\d+[.)]|\[[ xX]?\]|☐|☑|✓|✔)\s*/, '').replace(/\*\*|__/g, '').trim();
  if (!line) return null;
  let qty = '', text = line;
  let m = line.match(QTY_FRONT);
  if (m) { qty = m[1]; text = m[2]; }
  else if ((m = line.match(QTY_BACK))) { text = m[1]; qty = m[2]; }
  text = text.replace(/\s+/g, ' ').trim().slice(0, 80);
  qty = qty.replace(/\s+/g, ' ').replace(/\s*x$/i, '').trim().slice(0, 20);
  if (!text) return null;
  text = text.charAt(0).toUpperCase() + text.slice(1);
  return { text, qty };
}

const norm = (t) => t.toLowerCase().replace(/[^a-zäöüß0-9]/g, '');

// Zwei Mengenangaben zusammenführen: „2“ + „3“ = „5“, „500 g“ + „250 g“ = „750 g“, sonst „2 + 1 l“
export function addQty(a, b) {
  if (!a) return b || '';
  if (!b) return a;
  const pa = a.match(/^(\d+(?:[.,]\d+)?)\s*(.*)$/), pb = b.match(/^(\d+(?:[.,]\d+)?)\s*(.*)$/);
  if (pa && pb && pa[2].toLowerCase() === pb[2].toLowerCase()) {
    const n = parseFloat(pa[1].replace(',', '.')) + parseFloat(pb[1].replace(',', '.'));
    return `${String(Math.round(n * 100) / 100).replace('.', ',')}${pa[2] ? ' ' + pa[2] : ''}`;
  }
  return `${a} + ${b}`.slice(0, 20);
}

// Ganzen Text zerlegen; Doppelte (auch mit der bestehenden Liste) zusammenfassen
export function parseList(text, existing = []) {
  const out = [];
  for (const raw of String(text).split(/\r?\n/).slice(0, 300)) {
    const it = parseLine(raw);
    if (!it) continue;
    const key = norm(it.text);
    const same = out.find((x) => norm(x.text) === key);
    if (same) { same.qty = addQty(same.qty, it.qty); same.count += 1; continue; }
    const ex = existing.find((x) => !x.done_at && !x.deleted_at && norm(x.text) === key);
    out.push({ ...it, section: sectionFor(it.text), count: 1, existingId: ex ? ex.id : null });
  }
  return out;
}

export const sameItem = (a, b) => norm(a) === norm(b);
