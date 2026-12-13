-- Test für Migration 02 (hh_private). Im SQL Editor ausführen.
-- Erwartet ist eine rote Meldung „ALLE TESTS BESTANDEN …“: der Abbruch ist Absicht, damit keine Testdaten bleiben.
do $$
declare
  a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); n int; ok int := 0;
  probe text;
begin
  insert into auth.users (id, email) values (a, 'test-a@example.com'), (b, 'test-b@example.com');

  perform set_config('request.jwt.claims', json_build_object('sub', a, 'aal', 'aal2', 'role', 'authenticated')::text, true);
  set local role authenticated;
  insert into public.hh_private (name, data) values ('sport', 'v1.x.y'), ('sleep:2026-12-13', 'v1.x.y');
  insert into public.hh_private (user_id, name, data) values (a, 'sport', 'v1.neu.y')
    on conflict (user_id, name) do update set data = excluded.data;
  select count(*) into n from public.hh_private; if n <> 2 then raise exception 'FEHLER: A sieht eigene Zeilen nicht'; end if; ok := ok + 1;
  select count(*) into n from public.hh_private where data = 'v1.neu.y'; if n <> 1 then raise exception 'FEHLER: Überschreiben'; end if; ok := ok + 1;

  -- Unverschlüsseltes und fremde Namen werden abgelehnt
  foreach probe in array array[
    $q$insert into public.hh_private (name, data) values ('sleep:2026-12-14', '{"klartext":1}')$q$,
    $q$insert into public.hh_private (name, data) values ('finanzen', 'v1.x.y')$q$,
    format($q$insert into public.hh_private (user_id, name, data) values (%L, 'sport', 'v1.x.y')$q$, b)] loop
    begin execute probe; raise exception using errcode = 'P0099', message = 'FEHLER: erlaubt: ' || probe;
    exception when sqlstate 'P0099' then raise; when others then ok := ok + 1; end;
  end loop;

  -- Zweite Person: sieht nichts, ändert nichts, löscht nichts
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'aal', 'aal2', 'role', 'authenticated')::text, true);
  select count(*) into n from public.hh_private; if n <> 0 then raise exception 'FEHLER: B sieht Daten von A'; end if; ok := ok + 1;
  update public.hh_private set data = 'v1.b.b'; get diagnostics n = row_count; if n <> 0 then raise exception 'FEHLER: B ändert Daten von A'; end if; ok := ok + 1;
  delete from public.hh_private; get diagnostics n = row_count; if n <> 0 then raise exception 'FEHLER: B löscht Daten von A'; end if; ok := ok + 1;

  -- A ohne Zwei-Faktor sieht nichts und kann nichts schreiben
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'aal', 'aal1', 'role', 'authenticated')::text, true);
  select count(*) into n from public.hh_private; if n <> 0 then raise exception 'FEHLER: ohne Zwei-Faktor lesbar'; end if; ok := ok + 1;
  begin insert into public.hh_private (name, data) values ('sleep:2026-12-15', 'v1.x.y'); raise exception using errcode = 'P0099', message = 'FEHLER: ohne Zwei-Faktor schreibbar';
  exception when sqlstate 'P0099' then raise; when others then ok := ok + 1; end;

  -- Nicht angemeldet: keine Rechte
  reset role; set local role anon;
  begin perform count(*) from public.hh_private; raise exception using errcode = 'P0099', message = 'FEHLER: anon kann lesen';
  exception when sqlstate 'P0099' then raise; when others then ok := ok + 1; end;
  reset role;

  raise exception 'ALLE TESTS BESTANDEN (% Prüfungen) – Abbruch ist Absicht', ok;
end $$;
