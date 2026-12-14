import { test } from 'node:test';
import assert from 'node:assert/strict';
import { splitShopping, bySection, doneOf } from '../src/lib/lists.js';
import { SECTIONS, sectionFor } from '../src/lib/parse.js';

const item = (id, o = {}) => ({ id, text: id, section: 'Vorrat', created_at: `2026-12-14T10:00:0${id.length}Z`, done_at: null, deleted_at: null, ...o });
const lists = [{ id: 'w', name: 'Weihnachten', created_at: '2' }, { id: 'g', name: 'Geburtstag', created_at: '1' }, { id: 'x', name: 'Alt', created_at: '0', deleted_at: 'z' }];

test('Listen-Artikel stehen nie im normalen Einkauf, auch nicht nach dem Löschen der Liste', () => {
  const r = splitShopping([item('a'), item('b', { list_id: 'w' }), item('c', { list_id: 'x' }), item('d', { list_id: 'unbekannt' }), item('e', { list_id: 'w', done_at: '1' }), item('f', { deleted_at: '1' })], lists);
  assert.deepEqual(r.normal.map((x) => x.id), ['a']);
  assert.deepEqual(r.lists.map((l) => [l.list.name, l.open, l.items.length]), [['Geburtstag', 0, 0], ['Weihnachten', 1, 2]]);
});
test('Ohne die neue Spalte (alte Datenbank) bleibt alles im normalen Einkauf', () => {
  assert.equal(splitShopping([item('a'), item('b')]).normal.length, 2);
});
test('Bereiche: offene Artikel gruppiert, Unbekanntes unter Sonstiges', () => {
  const g = bySection([item('a'), item('b', { section: null }), item('c', { done_at: '1' })], SECTIONS);
  assert.deepEqual(g.map(([s, l]) => [s, l.length]), [['Vorrat', 1], ['Sonstiges', 1]]);
  assert.deepEqual(doneOf([item('c', { done_at: '1' }), item('d', { done_at: '2' })]).map((x) => x.id), ['d', 'c']);
});
test('Weihnachtliches landet im richtigen Bereich', () => {
  const want = { Gans: 'Fleisch & Fisch', Entenbrust: 'Fleisch & Fisch', Rotkohl: 'Obst & Gemüse', Klöße: 'Vorrat', Preiselbeeren: 'Obst & Gemüse', Lebkuchen: 'Vorrat', Marzipan: 'Vorrat', Sekt: 'Getränke', Geschenkpapier: 'Drogerie & Haushalt', Rotwein: 'Getränke' };
  for (const [t, s] of Object.entries(want)) assert.equal(sectionFor(t), s, t);
});
