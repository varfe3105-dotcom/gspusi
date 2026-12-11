import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseList, parseLine, addQty, sectionFor } from '../src/lib/parse.js';

test('Überschriften, Nummern und Aufzählungszeichen fallen weg', () => {
  const r = parseList('## Einkauf\n\n**Montag: Chili**\n1. 500 g Hackfleisch\n2) 2 Zwiebeln\n- Paprika\n• Milch\n[ ] Brot\nDienstag:\n');
  assert.deepEqual(r.map((x) => x.text), ['Hackfleisch', 'Zwiebeln', 'Paprika', 'Milch', 'Brot']);
});
test('Mengen vorne und hinten werden erkannt', () => {
  assert.deepEqual(parseLine('500 g Hackfleisch'), { text: 'Hackfleisch', qty: '500 g' });
  assert.deepEqual(parseLine('Kidneybohnen (2 Dosen)'), { text: 'Kidneybohnen', qty: '2 Dosen' });
  assert.deepEqual(parseLine('3x Joghurt'), { text: 'Joghurt', qty: '3' });
  assert.deepEqual(parseLine('milch'), { text: 'Milch', qty: '' });
});
test('Doppelte werden zusammengefasst und Mengen addiert', () => {
  const r = parseList('- 2 Milch\n- milch\n- 1 Milch\n- 500 g Mehl\n- 250 g Mehl');
  assert.equal(r.length, 2);
  assert.equal(r[0].qty, '3');
  assert.equal(r[0].count, 3);
  assert.equal(r[1].qty, '750 g');
});
test('Artikel, die schon offen auf der Liste stehen, werden erkannt', () => {
  const r = parseList('Milch\nBrot', [{ id: 'x', text: 'Milch' }, { id: 'y', text: 'Brot', done_at: '2026-01-01' }]);
  assert.equal(r[0].existingId, 'x');
  assert.equal(r[1].existingId, null);
});
test('Bereiche', () => {
  assert.equal(sectionFor('Bananen'), 'Obst & Gemüse');
  assert.equal(sectionFor('Passierte Tomaten'), 'Vorrat');
  assert.equal(sectionFor('Spülmaschinentabs'), 'Drogerie & Haushalt');
  assert.equal(sectionFor('Eier'), 'Kühlregal');
  assert.equal(sectionFor('Irgendwas'), 'Sonstiges');
});
test('Mengen addieren', () => {
  assert.equal(addQty('2', '3'), '5');
  assert.equal(addQty('1,5 l', '0,5 l'), '2 l');
  assert.equal(addQty('2', '1 l'), '2 + 1 l');
  assert.equal(addQty('', '4'), '4');
});
test('Fremdtext bleibt Text (keine Kürzung zu HTML)', () => {
  const r = parseLine('<img src=x onerror=alert(1)>');
  assert.equal(r.text, '<img src=x onerror=alert(1)>');
});
