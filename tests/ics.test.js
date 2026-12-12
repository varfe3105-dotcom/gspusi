import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
// Supabase lädt „npm:ical.js@…“ selbst, in den Tests kommt dasselbe Paket aus node_modules
registerHooks({ resolve: (s, c, next) => next(s.startsWith('npm:ical.js') ? 'ical.js' : s, c) });
const { readEvents, checkUrl, handle, rowId } = await import('../supabase/functions/ics-sync/index.ts');

const NOW = Date.parse('2026-12-12T12:00:00Z'), D = 86400000;
const read = (body, from = NOW - 31 * D, to = NOW + 365 * D) => readEvents(`BEGIN:VCALENDAR\r\nVERSION:2.0\r\n${body.trim().replace(/\n/g, '\r\n')}\r\nEND:VCALENDAR\r\n`, from, to);
const ev = (s) => `BEGIN:VEVENT\n${s.trim()}\nEND:VEVENT\n`;
const at = (e) => new Date(e.start).toISOString();

test('Ortszeit, UTC, ganztägig und ohne Ende', () => {
  const r = read(ev('UID:a\nSUMMARY:Zahnarzt\\, Kontrolle\nDTSTART;TZID=Europe/Berlin:20261215T090000\nDTEND;TZID=Europe/Berlin:20261215T100000')
    + ev('UID:b\nSUMMARY:UTC\nDTSTART:20260701T100000Z\nDTEND:20260701T110000Z')
    + ev('UID:c\nSUMMARY:Geburtstag\nDTSTART;VALUE=DATE:20261220\nDTEND;VALUE=DATE:20261222')
    + ev('UID:d\nDTSTART:20261223T180000'), Date.parse('2026-06-01'));
  assert.deepEqual(r.map((e) => [e.uid, at(e), (e.end - e.start) / 3600000, e.allDay]), [
    ['b', '2026-07-01T10:00:00.000Z', 1, false],
    ['a', '2026-12-15T08:00:00.000Z', 1, false],
    ['c', '2026-12-19T23:00:00.000Z', 48, true],
    ['d', '2026-12-23T17:00:00.000Z', 1 / 60, false],
  ]);
  assert.equal(r[1].title, 'Zahnarzt, Kontrolle');
  assert.equal(r[3].title, 'Termin');
});

test('Serie bleibt über die Zeitumstellung bei gleicher Uhrzeit, Ausfälle und Verschiebungen gelten', () => {
  const r = read(ev('UID:s\nSUMMARY:Chor\nDTSTART;TZID=Europe/Berlin:20200106T190000\nDTEND;TZID=Europe/Berlin:20200106T203000\nRRULE:FREQ=WEEKLY;BYDAY=MO\nEXDATE;TZID=Europe/Berlin:20261221T190000')
    + ev('UID:s\nSUMMARY:Chor (verlegt)\nRECURRENCE-ID;TZID=Europe/Berlin:20261228T190000\nDTSTART;TZID=Europe/Berlin:20261229T200000\nDTEND;TZID=Europe/Berlin:20261229T210000')
    + ev('UID:s\nSUMMARY:Chor\nSTATUS:CANCELLED\nRECURRENCE-ID;TZID=Europe/Berlin:20270104T190000\nDTSTART;TZID=Europe/Berlin:20270104T190000\nDTEND;TZID=Europe/Berlin:20270104T203000'), NOW);
  const starts = r.map(at);
  assert.equal(starts[0], '2026-12-14T18:00:00.000Z');
  assert.ok(!starts.includes('2026-12-21T18:00:00.000Z'), 'ausgefallen');
  assert.ok(!starts.includes('2026-12-28T18:00:00.000Z'), 'verlegt: alter Termin weg');
  assert.equal(r.find((e) => e.title === 'Chor (verlegt)').start, Date.parse('2026-12-29T19:00:00Z'));
  assert.ok(!starts.includes('2027-01-04T18:00:00.000Z'), 'abgesagt');
  assert.ok(starts.includes('2027-07-05T17:00:00.000Z'), 'Sommerzeit');
});

test('Serien wie aus der PC-App: Enddatum, werktags, monatlich, jährlich ganztägig', () => {
  const r = read(ev('UID:w\nDTSTART;TZID=Europe/Berlin:20261214T080000\nDTEND;TZID=Europe/Berlin:20261214T090000\nRRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR;UNTIL=20261222T225959Z'));
  assert.equal(r.length, 7);
  assert.equal(read(ev('UID:m\nDTSTART;TZID=Europe/Berlin:20260115T080000\nDTEND;TZID=Europe/Berlin:20260115T090000\nRRULE:FREQ=MONTHLY;COUNT=14')).length, 4);
  const y = read(ev('UID:y\nSUMMARY:Oma\nDTSTART;VALUE=DATE:19500203\nDTEND;VALUE=DATE:19500204\nRRULE:FREQ=YEARLY'));
  assert.deepEqual(y.map((e) => [at(e), e.allDay]), [['2027-02-02T23:00:00.000Z', true]]);
});

test('Zeitzonen-Namen von Outlook stehen in der Datei', () => {
  const r = read(`BEGIN:VTIMEZONE
TZID:W. Europe Standard Time
BEGIN:STANDARD
DTSTART:16010101T030000
TZOFFSETFROM:+0200
TZOFFSETTO:+0100
RRULE:FREQ=YEARLY;BYDAY=-1SU;BYMONTH=10
END:STANDARD
BEGIN:DAYLIGHT
DTSTART:16010101T020000
TZOFFSETFROM:+0100
TZOFFSETTO:+0200
RRULE:FREQ=YEARLY;BYDAY=-1SU;BYMONTH=3
END:DAYLIGHT
END:VTIMEZONE
${ev('UID:o\nDTSTART;TZID=W. Europe Standard Time:20261215T090000\nDTEND;TZID=W. Europe Standard Time:20261215T100000\nRRULE:FREQ=MONTHLY;COUNT=8')}`);
  assert.equal(at(r[0]), '2026-12-15T08:00:00.000Z');
  assert.equal(at(r[7]), '2027-07-15T07:00:00.000Z');
});

test('Private Termine heißen „Belegt“, Titel sind bereinigt und begrenzt, Kaputtes wird übersprungen', () => {
  const t = 'DTSTART:20261215T090000Z\nDTEND:20261215T100000Z';
  const r = read(ev(`UID:p\nSUMMARY:Geheim\nCLASS:PRIVATE\n${t}`) + ev(`UID:l\nSUMMARY:${'🎉'.repeat(150)}\n${t}`) + ev('UID:k\nSUMMARY:kaputt') + ev(`UID:x\nSUMMARY:A\\nB‮ C\n${t}`));
  assert.deepEqual(r.map((e) => e.uid).sort(), ['l', 'p', 'x']);
  assert.equal(r.find((e) => e.uid === 'p').title, 'Belegt');
  assert.ok(r.find((e) => e.uid === 'l').title.length <= 120);
  assert.equal(r.find((e) => e.uid === 'x').title, 'A B C');
  assert.throws(() => readEvents('<html>Anmelden</html>', 0, 1), /kein Kalender/);
});

test('Großer, alter Kalender wird schnell gelesen', () => {
  let s = '';
  for (let i = 0; i < 12000; i++) s += ev(`UID:alt${i}\nSUMMARY:Alt\nDTSTART:2015${String(1 + (i % 12)).padStart(2, '0')}10T090000Z\nDTEND:2015${String(1 + (i % 12)).padStart(2, '0')}10T100000Z\nDESCRIPTION:${'x'.repeat(200)}`);
  for (let i = 0; i < 20; i++) s += ev(`UID:tgl${i}\nDTSTART;TZID=Europe/Berlin:20120101T070000\nDTEND;TZID=Europe/Berlin:20120101T073000\nRRULE:FREQ=DAILY`);
  const c = process.cpuUsage();
  const r = read(s);
  const ms = process.cpuUsage(c).user / 1000;
  assert.equal(r.length, 2500); // Obergrenze
  console.log(`  ${Math.round(s.length / 1024)} kB, ${Math.round(ms)} ms Rechenzeit`);
});

test('Nur bekannte Kalender-Anbieter über https', () => {
  assert.equal(checkUrl('webcal://p12-caldav.icloud.com/published/2/abc').href, 'https://p12-caldav.icloud.com/published/2/abc');
  checkUrl('https://calendar.google.com/calendar/ical/x/private-y/basic.ics');
  for (const u of ['http://calendar.google.com/x', 'https://localhost/x', 'https://169.254.169.254/latest', 'https://calendar.google.com.evil.com/x', 'https://evilicloud.com/x', 'https://calendar.google.com:8443/x', 'https://a:b@calendar.google.com/x', 'file:///etc/passwd', 'quatsch'])
    assert.throws(() => checkUrl(u), u);
});

// ───────────── Ganze Anfrage gegen eine nachgebaute Datenbank ─────────────
const CAL = '11111111-1111-4111-8111-111111111111', SECRET = 'https://calendar.google.com/calendar/ical/test/private-GEHEIM/basic.ics';
function world({ ics, cal = {}, member = true, icsStatus = 200, location } = {}) {
  const w = {
    ics, cals: [{ id: CAL, household_id: 'h1', member_id: 'm1', last_sync_at: null, last_error: null, updated_at: '2026-12-12T11:59:59Z', ...cal }], busy: new Map(), writes: 0, icsCalls: 0,
    fetch: async (url, o = {}) => {
      const u = new URL(url);
      if (u.host !== 'db.test') {
        w.icsCalls++;
        assert.equal(o.redirect, 'manual');
        return new Response(icsStatus >= 300 && icsStatus < 400 ? null : w.ics, { status: icsStatus, headers: location ? { location } : {} });
      }
      const admin = o.headers.apikey === 'dienst', t = u.pathname.split('/').pop(), j = (x) => new Response(JSON.stringify(x));
      if (t === 'hh_calendars' && o.method === 'GET') { assert.ok(!admin, 'Kalenderliste nur mit der Anmeldung des Nutzers'); return j(member ? w.cals : []); }
      assert.ok(admin, `${t} nur mit Dienst-Schlüssel`);
      if (t === 'hh_calendars') { Object.assign(w.cals[0], JSON.parse(o.body), { updated_at: new Date(w.now).toISOString() }); return new Response(null, { status: 204 }); }
      if (t === 'hh_calendar_secrets') return j([{ calendar_id: CAL, url: SECRET }]);
      if (o.method === 'GET') return j([...w.busy.values()].filter((r) => !r.deleted_at));
      w.writes++;
      if (o.method === 'POST') for (const r of JSON.parse(o.body)) w.busy.set(r.id, r);
      else for (const id of u.searchParams.get('id').slice(4, -1).split(',')) Object.assign(w.busy.get(id), JSON.parse(o.body));
      return new Response(null, { status: 204 });
    },
  };
  w.run = async (now = NOW, o = {}) => {
    w.now = now;
    const r = await handle(new Request('https://f.test/', { method: 'POST', headers: { authorization: 'Bearer a.b.c', apikey: 'pub', ...o.headers }, body: o.body ?? '{}' }), { url: 'https://db.test', secret: 'dienst' }, w.fetch, now);
    const text = await r.text();
    assert.ok(!text.includes('GEHEIM'), 'Link darf nie in der Antwort stehen');
    return { status: r.status, body: JSON.parse(text) };
  };
  return w;
}
const ics = (...e) => `BEGIN:VCALENDAR\nVERSION:2.0\n${e.join('')}END:VCALENDAR\n`;
const A = ev('UID:a\nSUMMARY:Arzt\nDTSTART:20261215T090000Z\nDTEND:20261215T100000Z'), B = ev('UID:b\nSUMMARY:Kino\nDTSTART:20261216T190000Z\nDTEND:20261216T210000Z');

test('Abruf schreibt Termine, wiederholt nichts Unnötiges, übernimmt Änderungen und Löschungen', async () => {
  const w = world({ ics: ics(A, B) });
  assert.deepEqual((await w.run()).body, { calendars: [{ id: CAL, events: 2 }] });
  assert.equal(w.busy.size, 2);
  assert.equal(w.busy.get(await rowId(CAL, 'a')).title, 'Arzt');
  const n = w.writes;
  assert.deepEqual((await w.run(NOW + 60000)).body, { calendars: [] }, 'nach einer Minute noch aktuell');
  await w.run(NOW + 11 * 60000);
  assert.equal(w.writes, n, 'ohne Änderung wird nichts geschrieben');
  w.ics = ics(A.replace('Arzt', 'Zahnarzt'));
  await w.run(NOW + 22 * 60000);
  assert.equal(w.busy.get(await rowId(CAL, 'a')).title, 'Zahnarzt');
  assert.ok(w.busy.get(await rowId(CAL, 'b')).deleted_at);
  w.ics = ics(A, B);
  await w.run(NOW + 33 * 60000);
  assert.equal(w.busy.get(await rowId(CAL, 'b')).deleted_at, null, 'taucht ein Termin wieder auf, gilt er wieder');
});

test('Fehler beim Abruf lassen gespeicherte Termine stehen', async () => {
  const w = world({ ics: ics(A) });
  await w.run();
  w.ics = '<html>Wartung</html>';
  const r = await w.run(NOW + 11 * 60000);
  assert.match(r.body.calendars[0].error, /kein Kalender/);
  assert.equal([...w.busy.values()].filter((x) => !x.deleted_at).length, 1);
  assert.match(w.cals[0].last_error, /kein Kalender/);
  for (const o of [{ icsStatus: 404 }, { icsStatus: 500 }, { icsStatus: 302, location: 'https://127.0.0.1/x' }, { icsStatus: 302, location: '/x' }, { ics: 'x'.repeat(5 * 1024 * 1024 + 1) }]) {
    const z = world({ ics: ics(A), ...o });
    assert.ok((await z.run()).body.calendars[0].error);
    assert.equal(z.busy.size, 0);
    assert.ok(z.icsCalls <= 4);
  }
});

test('Ohne Anmeldung oder ohne Zugriff wird nichts abgerufen', async () => {
  const w = world({ ics: ics(A), member: false });
  assert.equal((await w.run(NOW, { headers: { authorization: '' } })).status, 401);
  assert.equal((await w.run(NOW, { body: '{"calendar":"x&select=*"}' })).status, 400);
  assert.equal((await w.run(NOW, { body: 'kaputt' })).status, 400);
  assert.deepEqual((await w.run()).body, { calendars: [] });
  assert.equal(w.icsCalls, 0);
});
