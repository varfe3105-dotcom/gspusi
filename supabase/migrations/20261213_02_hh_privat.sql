-- Gspusi – Migration 02: private, verschlüsselte Ablage je Person (Sport und Schlaf)
-- Stand: 13.12.2026
--
-- Neu ist genau EINE Tabelle: hh_private. Nichts Vorhandenes wird geändert.
--  * Jede Person sieht und ändert nur die eigenen Zeilen, und nur mit Zwei-Faktor-Anmeldung.
--    Andere Haushaltsmitglieder sehen nichts, auch nicht, dass es Einträge gibt.
--  * Der Inhalt ist schon auf dem Gerät verschlüsselt (AES-256). Die Datenbank kennt den Schlüssel nicht.
--  * Die Tabelle kommt bewusst NICHT in die Realtime-Liste.

begin;

create table public.hh_private (
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name        text not null check (name ~ '^(sport|sleep:[0-9]{4}-[0-9]{2}-[0-9]{2})$'),
  data        text not null check (data like 'v1.%' and char_length(data) <= 200000), -- nur verschlüsselter Text
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (user_id, name)
);

alter table public.hh_private enable row level security;
revoke all on public.hh_private from anon, authenticated;
grant select, insert, update, delete on public.hh_private to authenticated;

create policy hh_private_eigene on public.hh_private for all to authenticated
  using (user_id = (select auth.uid()) and public.hh_aal2())
  with check (user_id = (select auth.uid()) and public.hh_aal2());

create trigger hh_20_touch before insert or update on public.hh_private
  for each row execute function public.hh_touch();

commit;
