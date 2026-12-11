// Datumshilfen – immer mit lokalem Datum rechnen (nie toISOString für „heute“)
export const WD = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
export const WD_LONG = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
export const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

export function iso(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function parse(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}
export const today = () => iso(new Date());
export function addDays(s, n) {
  const d = parse(s);
  d.setDate(d.getDate() + n);
  return iso(d);
}
export function diffDays(a, b) {
  return Math.round((parse(a) - parse(b)) / 86400000);
}
// 0 = Montag … 6 = Sonntag
export const wdIndex = (s) => (parse(s).getDay() + 6) % 7;
export function weekStart(s) {
  return addDays(s, -wdIndex(s));
}
export function longDate(s) {
  const d = parse(s);
  return `${WD_LONG[wdIndex(s)]}, ${d.getDate()}. ${MONTHS[d.getMonth()]}`;
}
export function shortDate(s) {
  const d = parse(s);
  return `${d.getDate()}.${d.getMonth() + 1}.`;
}
// „heute“, „morgen“, „Samstag“, „in 3 Wochen“, „seit 2 Tagen“
export function dueText(due, now = today()) {
  if (!due) return '';
  const n = diffDays(due, now);
  if (n < -1) return `seit ${-n} Tagen`;
  if (n === -1) return 'seit gestern';
  if (n === 0) return 'heute';
  if (n === 1) return 'morgen';
  if (n < 7) return WD_LONG[wdIndex(due)];
  if (n < 14) return `nächste Woche ${WD[wdIndex(due)]}`;
  if (n < 60) return `in ${Math.round(n / 7)} Wochen`;
  return `im ${MONTHS[parse(due).getMonth()]}`;
}
export function hm(date) {
  const d = new Date(date);
  return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
}
