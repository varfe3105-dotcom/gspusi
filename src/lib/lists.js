// Einkauf aufteilen: normaler Einkauf und eigene Listen (z. B. „Weihnachten“).
// Reine Funktionen – getestet in tests/lists.test.js.

const byCreated = (a, b) => (a.created_at || '').localeCompare(b.created_at || '');

/** { normal: [Artikel], lists: [{ list, items, open }] } – Artikel gelöschter Listen fallen weg */
export function splitShopping(shopping, lists = []) {
  const items = shopping.filter((x) => !x.deleted_at);
  return {
    normal: items.filter((x) => !x.list_id),
    lists: lists.filter((l) => !l.deleted_at).sort(byCreated).map((list) => {
      const own = items.filter((x) => x.list_id === list.id);
      return { list, items: own, open: own.filter((x) => !x.done_at).length };
    }),
  };
}

/** Offene Artikel nach Bereichen, jeweils in der Reihenfolge des Aufschreibens */
export function bySection(items, sections) {
  const known = (x) => (sections.includes(x.section) ? x.section : 'Sonstiges');
  return sections.map((sec) => [sec, items.filter((x) => !x.done_at && known(x) === sec).sort(byCreated)]).filter(([, l]) => l.length);
}

export const doneOf = (items) => items.filter((x) => x.done_at).sort((a, b) => b.done_at.localeCompare(a.done_at));
