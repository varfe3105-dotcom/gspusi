-- Gspusi – Migration 03: eigene Einkaufslisten (z. B. „Weihnachten“)
-- Stand: 14.12.2026
--
--  * Neu ist eine Tabelle: hh_lists (nur der Name der Liste).
--  * hh_shopping bekommt eine zusätzliche Spalte list_id. Leer bedeutet: normaler Einkauf.
--    Vorhandene Artikel bleiben unverändert.
--  * Beide im Haushalt sehen und ändern die Listen, sonst niemand. Nur mit Zwei-Faktor-Anmeldung.
--  * Unabhängig von Migration 02 (Sport), die Reihenfolge ist egal.

begin;

create table public.hh_lists (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.hh_households(id),
  name          text not null check (char_length(name) between 1 and 40),
  created_by    uuid,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz,
  unique (id, household_id)
);

alter table public.hh_lists enable row level security;
revoke all on public.hh_lists from anon, authenticated;
grant select, insert, update on public.hh_lists to authenticated; -- kein hartes Löschen

create policy hh_lists_lesen on public.hh_lists for select to authenticated
  using (public.hh_is_member(household_id));
create policy hh_lists_anlegen on public.hh_lists for insert to authenticated
  with check (public.hh_is_member(household_id));
create policy hh_lists_aendern on public.hh_lists for update to authenticated
  using (public.hh_is_member(household_id)) with check (public.hh_is_member(household_id));

create trigger hh_10_refs before insert or update on public.hh_lists
  for each row execute function public.hh_check_refs();
create trigger hh_20_touch before insert or update on public.hh_lists
  for each row execute function public.hh_touch();
create index hh_lists_abgleich on public.hh_lists (household_id, updated_at);
alter publication supabase_realtime add table public.hh_lists;

-- Ein Artikel kann nur in einer Liste des eigenen Haushalts stehen
alter table public.hh_shopping add column list_id uuid;
alter table public.hh_shopping add constraint hh_shopping_liste
  foreign key (list_id, household_id) references public.hh_lists (id, household_id);
create index hh_shopping_liste on public.hh_shopping (list_id);

commit;
