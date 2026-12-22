-- Test für Migration 04 (Leas Coach in hh_private). Im SQL Editor ausführen.
-- Erwartet ist eine rote Meldung „ALLE TESTS BESTANDEN …“: der Abbruch ist Absicht, damit keine Testdaten bleiben.
do $$
declare
  a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); n int; ok int := 0;
  probe text;
begin
  insert into auth.users (id, email) values (a, 'test-a@example.com'), (b, 'test-b@example.com');

  perform set_config('request.jwt.claims', json_build_object('sub', a, 'aal', 'aal2', 'role', 'authenticated')::text, true);
  set local role authenticated;
  insert into public.hh_private (name, data) values ('coach', 'v1.x.y'), ('coach:2026-12', 'v1.x.y'), ('sleep:2026-12-22', 'v1.x.y');
  select count(*) into n from public.hh_private; if n <> 3 then raise exception 'FEHLER: A sieht eigene Coach-Zeilen nicht'; end if; ok := ok + 1;

  -- Falsche Namen und Klartext bleiben verboten
  foreach probe in array array[
    $q$insert into public.hh_private (name, data) values ('coach:2026-12-22', 'v1.x.y')$q$,
    $q$insert into public.hh_private (name, data) values ('coachx', 'v1.x.y')$q$,
    $q$insert into public.hh_private (name, data) values ('coach:2027-01', '{"kcal":2000}')$q$,
    format($q$insert into public.hh_private (user_id, name, data) values (%L, 'coach', 'v1.x.y')$q$, b)] loop
    begin execute probe; raise exception using errcode = 'P0099', message = 'FEHLER: erlaubt: ' || probe;
    exception when sqlstate 'P0099' then raise; when others then ok := ok + 1; end;
  end loop;

  -- Zweite Person sieht, ändert und löscht nichts davon
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'aal', 'aal2', 'role', 'authenticated')::text, true);
  select count(*) into n from public.hh_private; if n <> 0 then raise exception 'FEHLER: B sieht Coach-Daten von A'; end if; ok := ok + 1;
  update public.hh_private set data = 'v1.b.b'; get diagnostics n = row_count; if n <> 0 then raise exception 'FEHLER: B ändert Daten von A'; end if; ok := ok + 1;
  delete from public.hh_private; get diagnostics n = row_count; if n <> 0 then raise exception 'FEHLER: B löscht Daten von A'; end if; ok := ok + 1;

  -- Ohne Zwei-Faktor nichts
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'aal', 'aal1', 'role', 'authenticated')::text, true);
  select count(*) into n from public.hh_private; if n <> 0 then raise exception 'FEHLER: ohne Zwei-Faktor lesbar'; end if; ok := ok + 1;
  reset role;

  raise exception 'ALLE TESTS BESTANDEN (% Prüfungen) – Abbruch ist Absicht', ok;
end $$;
