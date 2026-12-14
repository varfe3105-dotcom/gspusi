-- Test für Migration 03 (hh_lists). Im SQL Editor ausführen.
-- Erwartet ist eine rote Meldung „ALLE TESTS BESTANDEN …“: der Abbruch ist Absicht, damit keine Testdaten bleiben.
do $$
declare
  a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); c uuid := gen_random_uuid();
  h1 uuid := gen_random_uuid(); h2 uuid := gen_random_uuid();
  l1 uuid := gen_random_uuid(); l2 uuid := gen_random_uuid();
  n int; ok int := 0; probe text;
begin
  insert into auth.users (id, email) values (a, 'test-a@example.com'), (b, 'test-b@example.com'), (c, 'test-c@example.com');
  insert into public.hh_households (id, name) values (h1, 'Test 1'), (h2, 'Test 2');
  insert into public.hh_members (household_id, user_id, display_name) values (h1, a, 'A'), (h1, c, 'C'), (h2, b, 'B');

  -- B legt im eigenen Haushalt eine Liste an
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'aal', 'aal2', 'role', 'authenticated')::text, true);
  set local role authenticated;
  insert into public.hh_lists (id, household_id, name) values (l2, h2, 'Geheim');

  -- A legt eine Liste mit Artikel an, dazu einen normalen Artikel ohne Liste
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'aal', 'aal2', 'role', 'authenticated')::text, true);
  insert into public.hh_lists (id, household_id, name) values (l1, h1, 'Weihnachten');
  insert into public.hh_shopping (household_id, text, list_id) values (h1, 'Rotkohl', l1);
  insert into public.hh_shopping (household_id, text) values (h1, 'Milch');
  select count(*) into n from public.hh_shopping where list_id = l1; if n <> 1 then raise exception 'FEHLER: Artikel in Liste'; end if; ok := ok + 1;
  select count(*) into n from public.hh_lists; if n <> 1 then raise exception 'FEHLER: A sieht fremde Listen'; end if; ok := ok + 1;
  select count(*) into n from public.hh_lists where created_by = a; if n <> 1 then raise exception 'FEHLER: created_by'; end if; ok := ok + 1;

  foreach probe in array array[
    format($q$insert into public.hh_lists (household_id, name) values (%L, 'Fremd')$q$, h2),
    format($q$insert into public.hh_lists (household_id, name) values (%L, '')$q$, h1),
    format($q$insert into public.hh_shopping (household_id, text, list_id) values (%L, 'Fremd', %L)$q$, h1, l2),
    format($q$update public.hh_lists set household_id = %L$q$, h2),
    $q$delete from public.hh_lists$q$] loop
    begin execute probe; raise exception using errcode = 'P0099', message = 'FEHLER: erlaubt: ' || probe;
    exception when sqlstate 'P0099' then raise; when others then ok := ok + 1; end;
  end loop;

  -- C (gleicher Haushalt) sieht die Liste und darf sie umbenennen
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'aal', 'aal2', 'role', 'authenticated')::text, true);
  update public.hh_lists set name = 'Heiligabend' where id = l1; get diagnostics n = row_count; if n <> 1 then raise exception 'FEHLER: C kann nicht ändern'; end if; ok := ok + 1;

  -- B (anderer Haushalt) sieht und ändert nichts davon
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'aal', 'aal2', 'role', 'authenticated')::text, true);
  select count(*) into n from public.hh_lists where id = l1; if n <> 0 then raise exception 'FEHLER: B sieht Liste von A'; end if; ok := ok + 1;
  update public.hh_lists set name = 'X' where id = l1; get diagnostics n = row_count; if n <> 0 then raise exception 'FEHLER: B ändert Liste von A'; end if; ok := ok + 1;

  -- A ohne Zwei-Faktor sieht nichts
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'aal', 'aal1', 'role', 'authenticated')::text, true);
  select count(*) into n from public.hh_lists; if n <> 0 then raise exception 'FEHLER: ohne Zwei-Faktor lesbar'; end if; ok := ok + 1;

  -- Nicht angemeldet: keine Rechte
  reset role; set local role anon;
  begin perform count(*) from public.hh_lists; raise exception using errcode = 'P0099', message = 'FEHLER: anon kann lesen';
  exception when sqlstate 'P0099' then raise; when others then ok := ok + 1; end;
  reset role;

  raise exception 'ALLE TESTS BESTANDEN (% Prüfungen) – Abbruch ist Absicht', ok;
end $$;
