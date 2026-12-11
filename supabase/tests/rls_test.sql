-- Gspusi – Test der Zugriffsregeln (RLS)
--
-- Legt drei Testkonten an (A und C in Haushalt 1, B in Haushalt 2), prüft, wer was sehen und
-- ändern darf, und bricht am Ende ABSICHTLICH mit einer Meldung ab. Dadurch wird alles
-- zurückgerollt: Es bleiben keine Testkonten und keine Testdaten in der Datenbank.
--
-- Erwartetes Ergebnis:  ERROR: ALLE TESTS BESTANDEN (…)
-- Bei einem Fehler:      ERROR: FEHLER: <welcher Test>

begin;

create temp table t_ids (k text primary key, v uuid);
create temp table t_res (nr serial, ok text);
grant all on t_ids, t_res to public;
grant usage, select on sequence t_res_nr_seq to public;

-- Testkonten (Adressen der reservierten Test-Domain example.com)
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-8000-00000000000a', 'gspusi-test-a@example.com', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-00000000000b', 'gspusi-test-b@example.com', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-00000000000c', 'gspusi-test-c@example.com', 'authenticated', 'authenticated');

-- als(Konto, Zwei-Faktor-Stufe): wechselt in die Rolle eines angemeldeten Nutzers
create function pg_temp.als(who text, aal text default 'aal2') returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object(
    'sub', '00000000-0000-4000-8000-00000000000' || who,
    'email', 'gspusi-test-' || who || '@example.com',
    'role', 'authenticated', 'aal', aal)::text, true);
end $$;
create function pg_temp.anonym() returns void language plpgsql as $$
begin
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
end $$;
create function pg_temp.admin() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '{}', true);
end $$;
create function pg_temp.ok(cond boolean, msg text) returns void language plpgsql as $$
begin
  if cond is distinct from true then raise exception 'FEHLER: %', msg; end if;
  insert into t_res (ok) values (msg);
end $$;
create function pg_temp.geht_nicht(stmt text, msg text) returns void language plpgsql as $$
declare klappt boolean := false;
begin
  begin
    execute stmt;
    klappt := true;
  exception when others then
    insert into t_res (ok) values (msg || ' (abgelehnt: ' || sqlerrm || ')');
  end;
  if klappt then raise exception 'FEHLER: % – wurde NICHT abgelehnt', msg; end if;
end $$;
create function pg_temp.id(key text) returns uuid language sql as $$ select v from t_ids where k = key $$;
grant execute on all functions in schema pg_temp to public;

-- 1. Haushalte gründen
select pg_temp.als('a');
insert into t_ids values ('h1', public.hh_create_household('Testhaushalt 1', 'Anna', '#2F6FC4'));
select pg_temp.als('b');
insert into t_ids values ('h2', public.hh_create_household('Testhaushalt 2', 'Ben', '#2F6FC4'));

-- 2. Ohne Zwei-Faktor geht nichts
select pg_temp.als('c', 'aal1');
select pg_temp.geht_nicht($$ select public.hh_create_household('X', 'Cleo') $$, 'Haushalt gründen ohne Zwei-Faktor');

-- 3. A lädt C ein, C nimmt an
select pg_temp.als('a');
insert into public.hh_invites (household_id, email) values (pg_temp.id('h1'), 'gspusi-test-c@example.com');
select pg_temp.als('b');
select pg_temp.geht_nicht($$ select public.hh_accept_invite('Ben') $$, 'B kann ohne Einladung nicht beitreten');
select pg_temp.als('c');
select pg_temp.ok(public.hh_accept_invite('Cleo') = pg_temp.id('h1'), 'C nimmt die Einladung an');

-- IDs der Mitglieder merken (als Admin)
select pg_temp.admin();
insert into t_ids select 'm_' || right(user_id::text, 1), id from public.hh_members;

-- 4. A legt Daten an
select pg_temp.als('a');
with x as (
  insert into public.hh_tasks (household_id, title, duration_min, repeat_kind, every_days, assign_kind, member_id)
  values (pg_temp.id('h1'), 'Bad putzen', 20, 'flex', 7, 'rotate', pg_temp.id('m_a')) returning id)
insert into t_ids select 'task', id from x;
insert into public.hh_shopping (household_id, text, qty) values (pg_temp.id('h1'), 'Milch', '2 l');
with x as (insert into public.hh_calendars (household_id, member_id, name)
           values (pg_temp.id('h1'), pg_temp.id('m_a'), 'Arbeit') returning id)
insert into t_ids select 'cal', id from x;
insert into public.hh_calendar_secrets (calendar_id, url) values (pg_temp.id('cal'), 'https://example.com/geheim.ics');
select pg_temp.ok(length(public.hh_create_token(pg_temp.id('h1'), 'shortcut', 'iPhone')) = 64, 'A bekommt ein 64-stelliges Token');
select pg_temp.ok((select count(*) from public.hh_tasks) = 1, 'A sieht die eigene Aufgabe');
select pg_temp.ok((select created_by from public.hh_tasks) = '00000000-0000-4000-8000-00000000000a', 'created_by setzt der Server');

-- 5. B (anderer Haushalt) sieht und ändert nichts
select pg_temp.als('b');
select pg_temp.ok((select count(*) from public.hh_tasks) = 0, 'B sieht keine Aufgaben von Haushalt 1');
select pg_temp.ok((select count(*) from public.hh_shopping) = 0, 'B sieht die Einkaufsliste von Haushalt 1 nicht');
select pg_temp.ok((select count(*) from public.hh_members) = 1, 'B sieht nur sich selbst als Mitglied');
select pg_temp.ok((select count(*) from public.hh_households) = 1, 'B sieht nur den eigenen Haushalt');
select pg_temp.ok((select count(*) from public.hh_calendars) = 0, 'B sieht keine fremden Kalender');
select pg_temp.ok((select count(*) from public.hh_calendar_secrets) = 0, 'B sieht keine geheimen Kalender-Links');
select pg_temp.ok((select count(*) from public.hh_tokens) = 0, 'B sieht keine fremden Tokens');
select pg_temp.ok((select count(*) from public.hh_invites) = 0, 'B sieht keine fremden Einladungen');
with u as (update public.hh_tasks set title = 'gehackt' returning 1)
select pg_temp.ok((select count(*) from u) = 0, 'B kann Aufgaben von Haushalt 1 nicht ändern');
select pg_temp.geht_nicht($$ insert into public.hh_shopping (household_id, text) values (pg_temp.id('h1'), 'Fremd') $$,
  'B kann nicht in die Einkaufsliste von Haushalt 1 schreiben');
select pg_temp.geht_nicht($$ insert into public.hh_members (household_id, user_id, display_name) values (pg_temp.id('h1'), '00000000-0000-4000-8000-00000000000b', 'Ben') $$,
  'B kann sich nicht selbst in Haushalt 1 eintragen');
select pg_temp.geht_nicht($$ insert into public.hh_shopping (household_id, text, done_by) values (pg_temp.id('h2'), 'Brot', pg_temp.id('m_a')) $$,
  'B kann keine Person aus Haushalt 1 verknüpfen');
select pg_temp.geht_nicht($$ delete from public.hh_shopping $$, 'Hartes Löschen ist nicht erlaubt');

-- 6. Nicht angemeldet: kein Zugriff
select pg_temp.anonym();
select pg_temp.geht_nicht($$ select count(*) from public.hh_tasks $$, 'Nicht angemeldet: Aufgaben lesen');
select pg_temp.geht_nicht($$ select count(*) from public.hh_shopping $$, 'Nicht angemeldet: Einkaufsliste lesen');
select pg_temp.geht_nicht($$ select public.hh_create_household('X', 'Y') $$, 'Nicht angemeldet: Funktion aufrufen');

-- 7. A ohne Zwei-Faktor sieht nichts
select pg_temp.als('a', 'aal1');
select pg_temp.ok((select count(*) from public.hh_tasks) = 0, 'A ohne Zwei-Faktor sieht keine Aufgaben');

-- 8. C (gleicher Haushalt) sieht Haushaltsdaten, aber keine Geheimnisse von A
select pg_temp.als('c');
select pg_temp.ok((select count(*) from public.hh_tasks) = 1, 'C sieht die Aufgabe im gemeinsamen Haushalt');
select pg_temp.ok((select count(*) from public.hh_shopping) = 1, 'C sieht die gemeinsame Einkaufsliste');
select pg_temp.ok((select count(*) from public.hh_calendars) = 1, 'C sieht, dass A einen Kalender hat');
select pg_temp.ok((select count(*) from public.hh_calendar_secrets) = 0, 'C sieht den geheimen Kalender-Link von A nicht');
select pg_temp.ok((select count(*) from public.hh_tokens) = 0, 'C sieht die Tokens von A nicht');
select pg_temp.ok((select count(*) from public.hh_invites) = 0, 'C (kein owner) sieht keine Einladungen');
select pg_temp.geht_nicht($$ update public.hh_members set role = 'owner' where user_id = '00000000-0000-4000-8000-00000000000c' $$,
  'C kann sich nicht selbst zum owner machen');
with u as (update public.hh_members set display_name = 'Gehackt' where user_id = '00000000-0000-4000-8000-00000000000a' returning 1)
select pg_temp.ok((select count(*) from u) = 0, 'C kann den Namen von A nicht ändern');
select pg_temp.geht_nicht($$ insert into public.hh_busy (household_id, member_id, source, title, starts_at, ends_at) values (pg_temp.id('h1'), pg_temp.id('m_c'), 'training', 'Intervalle 4x8', now(), now() + interval '1 hour') $$,
  'Training darf nur als „Belegt“ gespeichert werden');
select pg_temp.geht_nicht($$ insert into public.hh_calendar_secrets (calendar_id, url) values (pg_temp.id('cal'), 'https://example.com/x.ics') $$,
  'C kann keinen Link für den Kalender von A hinterlegen');

-- 9. Erledigen: nächste Fälligkeit und nächste Person rechnet der Server
with x as (insert into public.hh_completions (household_id, task_id, member_id, minutes)
           values (pg_temp.id('h1'), pg_temp.id('task'), pg_temp.id('m_c'), 20) returning id)
insert into t_ids select 'done', id from x;
select pg_temp.ok((select next_due from public.hh_tasks) = (now() at time zone 'Europe/Berlin')::date + 7,
  'Nach dem Erledigen ist die Aufgabe in 7 Tagen wieder fällig');
select pg_temp.ok((select member_id from public.hh_tasks) = pg_temp.id('m_a'), 'Abwechselnd: danach ist A dran');
select pg_temp.geht_nicht($$ update public.hh_completions set minutes = 999 $$, 'Erledigt-Protokoll kann nicht umgeschrieben werden');
update public.hh_completions set deleted_at = now() where id = pg_temp.id('done');
select pg_temp.ok((select last_done_at from public.hh_tasks) is null, 'Rückgängig setzt „zuletzt erledigt“ zurück');

-- Fertig: absichtlich abbrechen, damit alles zurückgerollt wird
select pg_temp.admin();
do $$ begin
  raise exception 'ALLE TESTS BESTANDEN (% Prüfungen) – Abbruch ist Absicht, so bleiben keine Testdaten zurück',
    (select count(*) from t_res);
end $$;
