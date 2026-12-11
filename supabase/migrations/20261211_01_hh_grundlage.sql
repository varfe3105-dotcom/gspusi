-- Gspusi – Migration 01: Tabellen, Zugriffsregeln (RLS) und Funktionen für den gemeinsamen Haushalt
-- Stand: 11.12.2026 · Projekt des Charakterbogens (ovkxoqgqocspwjvxhige)
--
-- Was diese Datei NICHT anfasst: alle Tabellen/Funktionen des Charakterbogens (charbogen_*, d3_*),
-- Auth-Einstellungen, API-Einstellungen („Exposed schemas“), Erweiterungen.
-- Neu angelegt wird ausschließlich, was mit hh_ beginnt. Die einzige Änderung an Vorhandenem:
-- die neuen hh_-Tabellen werden der Realtime-Liste (Publikation supabase_realtime) hinzugefügt.
--
-- Grundsätze:
--  * RLS auf jeder Tabelle, ohne passende Regel kein Zugriff (deny by default).
--  * Zugriff nur für Mitglieder des Haushalts UND nur mit Zwei-Faktor-Anmeldung (aal2).
--  * Die Rolle „anon“ (nicht angemeldet) bekommt auf keine hh_-Tabelle Rechte.
--  * Nichts wird hart gelöscht: Löschen = deleted_at setzen (damit Offline-Geräte es mitbekommen).
--  * Geheime Kalender-Links, Push-Abos und Tokens sieht nur die eigene Person.
--  * Tokens werden nur als SHA-256-Hash gespeichert.

begin;

-- ───────────────────────── Hilfsfunktionen ─────────────────────────

create or replace function public.hh_aal2() returns boolean
language sql stable set search_path = '' as $$
  select coalesce((select auth.jwt() ->> 'aal'), '') = 'aal2'
$$;

-- ───────────────────────── Tabellen ─────────────────────────

create table public.hh_households (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 1 and 60),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz
);

create table public.hh_members (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.hh_households(id),
  user_id       uuid not null references auth.users(id) on delete cascade,
  display_name  text not null check (char_length(display_name) between 1 and 30),
  color         text not null default '#2F6FC4' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  role          text not null default 'member' check (role in ('owner', 'member')),
  tz            text not null default 'Europe/Berlin' check (char_length(tz) <= 40),
  joined_at     timestamptz not null default now(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz,
  unique (household_id, user_id)
);

create table public.hh_invites (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.hh_households(id),
  email         text not null check (char_length(email) between 3 and 254 and email like '%_@_%'),
  expires_at    timestamptz not null default now() + interval '7 days',
  accepted_at   timestamptz,
  accepted_by   uuid references auth.users(id) on delete set null,
  created_by    uuid,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz
);

-- Wiederkehrende Haushaltsaufgaben (Haushaltsplan)
create table public.hh_tasks (
  id              uuid primary key default gen_random_uuid(),
  household_id    uuid not null references public.hh_households(id),
  title           text not null check (char_length(title) between 1 and 120),
  area            text check (char_length(area) <= 40),
  duration_min    int  not null default 15 check (duration_min between 1 and 600),
  repeat_kind     text not null default 'flex' check (repeat_kind in ('flex', 'fixed', 'once')),
  every_days      int  check (every_days between 1 and 730),          -- flex: ca. alle N Tage
  tolerance_days  int  not null default 2 check (tolerance_days between 0 and 60),
  weekdays        smallint[] check (weekdays <@ array[1,2,3,4,5,6,7]::smallint[]),  -- fixed: 1 = Mo … 7 = So
  every_weeks     int  not null default 1 check (every_weeks between 1 and 52),
  window_from     time,                                                -- bevorzugtes Zeitfenster
  window_to       time,
  window_days     smallint[] check (window_days <@ array[1,2,3,4,5,6,7]::smallint[]),
  assign_kind     text not null default 'any' check (assign_kind in ('fixed', 'rotate', 'any')),
  member_id       uuid references public.hh_members(id),               -- zuständig (bei rotate: als Nächstes dran)
  next_due        date,
  last_done_at    timestamptz,
  paused          boolean not null default false,
  auto_plan       boolean not null default true,
  sort            int not null default 0,
  created_by      uuid,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  deleted_at      timestamptz,
  check (repeat_kind <> 'flex'  or every_days is not null),
  check (repeat_kind <> 'fixed' or cardinality(weekdays) > 0)
);

-- Haushalts-To-dos (private To-dos gibt es hier nicht – die bleiben auf dem PC)
create table public.hh_todos (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.hh_households(id),
  title         text not null check (char_length(title) between 1 and 120),
  due_date      date,
  member_id     uuid references public.hh_members(id),
  duration_min  int check (duration_min between 1 and 600),
  done_at       timestamptz,
  done_by       uuid references public.hh_members(id),
  sort          int not null default 0,
  created_by    uuid,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz
);

-- Erledigt-Protokoll (nur anhängen; Rückgängig = deleted_at setzen)
create table public.hh_completions (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.hh_households(id),
  task_id       uuid references public.hh_tasks(id),
  todo_id       uuid references public.hh_todos(id),
  member_id     uuid not null references public.hh_members(id),
  minutes       int not null default 0 check (minutes between 0 and 600),
  done_at       timestamptz not null default now(),
  created_by    uuid,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz,
  check (task_id is not null or todo_id is not null)
);

-- Eingeplante Zeiten für Aufgaben und To-dos
create table public.hh_slots (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.hh_households(id),
  task_id       uuid references public.hh_tasks(id),
  todo_id       uuid references public.hh_todos(id),
  member_id     uuid not null references public.hh_members(id),
  starts_at     timestamptz not null,
  ends_at       timestamptz not null,
  status        text not null default 'planned' check (status in ('planned', 'done', 'missed')),
  pinned        boolean not null default false,   -- von Hand verschoben → bleibt fix
  created_by    uuid,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz,
  check (ends_at > starts_at and ends_at - starts_at <= interval '12 hours'),
  check (task_id is not null or todo_id is not null)
);

-- Arbeitszeit-Muster (Schichtwechsel = mehrere Muster mit cycle_weeks/cycle_offset)
create table public.hh_work (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.hh_households(id),
  member_id     uuid not null references public.hh_members(id),
  weekday       smallint not null check (weekday between 1 and 7),
  start_time    time not null,
  end_time      time not null,
  cycle_weeks   smallint not null default 1 check (cycle_weeks between 1 and 8),
  cycle_offset  smallint not null default 0 check (cycle_offset between 0 and 7),
  valid_from    date,
  valid_to      date,
  created_by    uuid,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz
);

-- Ausnahmen: frei, andere Zeiten, Abwesenheit/Urlaub
create table public.hh_exceptions (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.hh_households(id),
  member_id     uuid not null references public.hh_members(id),
  kind          text not null check (kind in ('off', 'hours', 'away')),
  day_from      date not null,
  day_to        date not null,
  start_time    time,
  end_time      time,
  away_mode     text check (away_mode in ('pause', 'redistribute')),
  note          text check (char_length(note) <= 80),
  created_by    uuid,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz,
  check (day_to >= day_from)
);

-- Ruhezeiten (gelten auch für Push)
create table public.hh_quiet (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.hh_households(id),
  member_id     uuid not null references public.hh_members(id),
  start_time    time not null,
  end_time      time not null,
  weekdays      smallint[] not null default array[1,2,3,4,5,6,7]::smallint[]
                check (weekdays <@ array[1,2,3,4,5,6,7]::smallint[]),
  created_by    uuid,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz
);

-- Externe Kalender (ICS-Abo). Der geheime Link steckt NICHT hier, sondern in hh_calendar_secrets.
create table public.hh_calendars (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.hh_households(id),
  member_id     uuid not null references public.hh_members(id),
  name          text not null check (char_length(name) between 1 and 40),
  color         text check (color ~ '^#[0-9A-Fa-f]{6}$'),
  last_sync_at  timestamptz,
  last_error    text check (char_length(last_error) <= 200),
  created_by    uuid,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz
);

create table public.hh_calendar_secrets (
  calendar_id   uuid primary key references public.hh_calendars(id) on delete cascade,
  owner         uuid not null default auth.uid() references auth.users(id) on delete cascade,
  url           text not null check (url ~ '^https://' and char_length(url) <= 2000),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- Belegte Zeiten (aus Kalendern, Training vom PC nur als „Belegt“, manuell)
create table public.hh_busy (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.hh_households(id),
  member_id     uuid not null references public.hh_members(id),
  source        text not null check (source in ('ics', 'training', 'manual')),
  calendar_id   uuid references public.hh_calendars(id),
  ext_uid       text check (char_length(ext_uid) <= 300),
  title         text not null default 'Belegt' check (char_length(title) <= 120),
  starts_at     timestamptz not null,
  ends_at       timestamptz not null,
  all_day       boolean not null default false,
  created_by    uuid,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz,
  check (ends_at > starts_at),
  check (source <> 'training' or title = 'Belegt')   -- Trainingsdetails verlassen den PC nie
);

-- Einkaufsliste
create table public.hh_shopping (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.hh_households(id),
  text          text not null check (char_length(text) between 1 and 80),
  qty           text check (char_length(qty) <= 20),
  section       text check (char_length(section) <= 40),
  done_at       timestamptz,
  done_by       uuid references public.hh_members(id),
  sort          int not null default 0,
  created_by    uuid,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz
);

-- Wochenrückblick
create table public.hh_reviews (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.hh_households(id),
  week_start    date not null,
  confirmed_by  uuid[] not null default '{}',
  created_by    uuid,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz,
  unique (household_id, week_start)
);

-- Push-Abos (pro Gerät, nur die eigene Person)
create table public.hh_push_subs (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  household_id  uuid not null references public.hh_households(id),
  endpoint      text not null unique check (endpoint ~ '^https://' and char_length(endpoint) <= 1000),
  p256dh        text not null check (char_length(p256dh) <= 200),
  auth          text not null check (char_length(auth) <= 100),
  device        text check (char_length(device) <= 40),
  prefs         jsonb not null default '{}' check (octet_length(prefs::text) <= 2000),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz
);

-- Persönliche Tokens (ICS-Feed, Kurzbefehl): nur der Hash wird gespeichert
create table public.hh_tokens (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  household_id  uuid not null references public.hh_households(id),
  kind          text not null check (kind in ('ics', 'shortcut')),
  label         text check (char_length(label) <= 40),
  token_hash    text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  last_used_at  timestamptz,
  revoked_at    timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- ───────────────────────── Zugriffsprüfungen ─────────────────────────

create or replace function public.hh_is_member(h uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.hh_aal2() and exists (
    select 1 from public.hh_members m
    where m.household_id = h and m.user_id = (select auth.uid()) and m.deleted_at is null)
$$;

create or replace function public.hh_is_owner(h uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.hh_aal2() and exists (
    select 1 from public.hh_members m
    where m.household_id = h and m.user_id = (select auth.uid()) and m.role = 'owner' and m.deleted_at is null)
$$;

-- ───────────────────────── Trigger ─────────────────────────

-- updated_at/created_at setzt immer der Server (Grundlage für den Abgleich „alles seit …“)
create or replace function public.hh_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  if tg_op = 'INSERT' then
    new.created_at := now();
  else
    new.created_at := old.created_at;
  end if;
  return new;
end $$;

-- Haushalt einer Zeile ist fest; verknüpfte Personen/Aufgaben müssen zum selben Haushalt gehören;
-- created_by setzt der Server.
create or replace function public.hh_check_refs() returns trigger
language plpgsql security definer set search_path = '' as $$
declare j jsonb := to_jsonb(new);
begin
  if tg_op = 'UPDATE' and new.household_id is distinct from old.household_id then
    raise exception 'Der Haushalt einer Zeile kann nicht geändert werden';
  end if;
  if j ? 'member_id' and j ->> 'member_id' is not null and not exists (
      select 1 from public.hh_members m where m.id = (j ->> 'member_id')::uuid and m.household_id = new.household_id) then
    raise exception 'Person gehört nicht zu diesem Haushalt';
  end if;
  if j ? 'done_by' and j ->> 'done_by' is not null and not exists (
      select 1 from public.hh_members m where m.id = (j ->> 'done_by')::uuid and m.household_id = new.household_id) then
    raise exception 'Person gehört nicht zu diesem Haushalt';
  end if;
  if j ? 'task_id' and j ->> 'task_id' is not null and not exists (
      select 1 from public.hh_tasks t where t.id = (j ->> 'task_id')::uuid and t.household_id = new.household_id) then
    raise exception 'Aufgabe gehört nicht zu diesem Haushalt';
  end if;
  if j ? 'todo_id' and j ->> 'todo_id' is not null and not exists (
      select 1 from public.hh_todos t where t.id = (j ->> 'todo_id')::uuid and t.household_id = new.household_id) then
    raise exception 'To-do gehört nicht zu diesem Haushalt';
  end if;
  if j ? 'calendar_id' and j ->> 'calendar_id' is not null and not exists (
      select 1 from public.hh_calendars c where c.id = (j ->> 'calendar_id')::uuid and c.household_id = new.household_id) then
    raise exception 'Kalender gehört nicht zu diesem Haushalt';
  end if;
  if j ? 'created_by' then
    if tg_op = 'INSERT' then
      new := jsonb_populate_record(new, jsonb_build_object('created_by', (select auth.uid())));
    else
      new := jsonb_populate_record(new, jsonb_build_object('created_by', to_jsonb(old) ->> 'created_by'));
    end if;
  end if;
  return new;
end $$;

-- Erledigt → nächste Fälligkeit und (bei „abwechselnd“) nächste Person berechnet der Server.
-- So können zwei Geräte gleichzeitig abhaken, ohne dass etwas verloren geht.
create or replace function public.hh_recompute_task(t uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  tk   public.hh_tasks;
  lst  public.hh_completions;
  tz   text;
  d    date;
  nxt  date;
  nm   uuid;
  i    int;
begin
  select * into tk from public.hh_tasks where id = t;
  if tk.id is null then return; end if;
  select * into lst from public.hh_completions
    where task_id = t and deleted_at is null order by done_at desc limit 1;
  if lst.id is null then
    update public.hh_tasks set last_done_at = null where id = t;
    return;
  end if;
  select coalesce(m.tz, 'Europe/Berlin') into tz from public.hh_members m where m.id = lst.member_id;
  d := (lst.done_at at time zone coalesce(tz, 'Europe/Berlin'))::date;

  if tk.repeat_kind = 'flex' then
    nxt := d + tk.every_days;
  elsif tk.repeat_kind = 'fixed' then
    for i in 1..7 loop
      if extract(isodow from d + i)::smallint = any (tk.weekdays) then nxt := d + i; exit; end if;
    end loop;
    if nxt is not null and tk.every_weeks > 1 and date_trunc('week', nxt) > date_trunc('week', d) then
      nxt := nxt + 7 * (tk.every_weeks - 1);
    end if;
  else
    nxt := null;   -- einmalig: erledigt ist erledigt
  end if;

  if tk.assign_kind = 'rotate' then
    select m.id into nm from public.hh_members m
      where m.household_id = tk.household_id and m.deleted_at is null
        and m.joined_at > (select joined_at from public.hh_members where id = lst.member_id)
      order by m.joined_at limit 1;
    if nm is null then
      select m.id into nm from public.hh_members m
        where m.household_id = tk.household_id and m.deleted_at is null
        order by m.joined_at limit 1;
    end if;
  end if;

  update public.hh_tasks
     set last_done_at = lst.done_at,
         next_due     = nxt,
         member_id    = coalesce(nm, member_id)
   where id = t;
end $$;

create or replace function public.hh_after_completion() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.task_id is not null then
    perform public.hh_recompute_task(new.task_id);
  end if;
  return null;
end $$;

-- ───────────────────────── Funktionen für die App ─────────────────────────

-- Neuen Haushalt gründen (wer gründet, ist „owner“). Pro Person nur ein Haushalt.
create or replace function public.hh_create_household(p_name text, p_display_name text, p_color text default '#2F6FC4')
returns uuid language plpgsql security definer set search_path = '' as $$
declare h uuid; uid uuid := (select auth.uid());
begin
  if uid is null or not public.hh_aal2() then
    raise exception 'Anmeldung mit Zwei-Faktor-Code nötig';
  end if;
  if exists (select 1 from public.hh_members where user_id = uid and deleted_at is null) then
    raise exception 'Du gehörst schon zu einem Haushalt';
  end if;
  insert into public.hh_households (name) values (p_name) returning id into h;
  insert into public.hh_members (household_id, user_id, display_name, color, role)
    values (h, uid, p_display_name, p_color, 'owner');
  return h;
end $$;

-- Einladung annehmen: nur mit passender E-Mail-Adresse, nicht abgelaufen, mit Zwei-Faktor.
create or replace function public.hh_accept_invite(p_display_name text, p_color text default '#A85C17')
returns uuid language plpgsql security definer set search_path = '' as $$
declare inv public.hh_invites; uid uuid := (select auth.uid()); em text := lower((select auth.jwt()) ->> 'email');
begin
  if uid is null or em is null or not public.hh_aal2() then
    raise exception 'Anmeldung mit Zwei-Faktor-Code nötig';
  end if;
  if exists (select 1 from public.hh_members where user_id = uid and deleted_at is null) then
    raise exception 'Du gehörst schon zu einem Haushalt';
  end if;
  select * into inv from public.hh_invites
   where lower(email) = em and accepted_at is null and deleted_at is null and expires_at > now()
   order by created_at desc limit 1;
  if inv.id is null then
    raise exception 'Keine gültige Einladung für diese E-Mail-Adresse';
  end if;
  insert into public.hh_members (household_id, user_id, display_name, color, role)
    values (inv.household_id, uid, p_display_name, p_color, 'member');
  update public.hh_invites set accepted_at = now(), accepted_by = uid where id = inv.id;
  return inv.household_id;
end $$;

-- Persönliches Token erzeugen (für ICS-Feed oder Kurzbefehl). Das Token wird genau einmal
-- zurückgegeben; gespeichert wird nur sein SHA-256-Hash.
create or replace function public.hh_create_token(p_household uuid, p_kind text, p_label text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare tok text;
begin
  if not public.hh_is_member(p_household) then
    raise exception 'Kein Zugriff';
  end if;
  if (select count(*) from public.hh_tokens
       where user_id = (select auth.uid()) and revoked_at is null) >= 10 then
    raise exception 'Zu viele aktive Tokens – bitte erst eins widerrufen';
  end if;
  -- zwei zufällige UUIDs = 244 Zufallsbits
  tok := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  insert into public.hh_tokens (user_id, household_id, kind, label, token_hash)
    values ((select auth.uid()), p_household, p_kind, left(p_label, 40),
            encode(sha256(convert_to(tok, 'UTF8')), 'hex'));
  return tok;
end $$;

-- ───────────────────────── Rechte und Regeln ─────────────────────────

-- Haushaltstabellen mit gleichen Regeln: lesen/anlegen/ändern nur als Mitglied, nie löschen.
do $$
declare t text;
begin
  foreach t in array array['hh_tasks', 'hh_todos', 'hh_completions', 'hh_slots', 'hh_work',
                           'hh_exceptions', 'hh_quiet', 'hh_calendars', 'hh_busy', 'hh_shopping',
                           'hh_reviews'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update on public.%I to authenticated', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.hh_is_member(household_id))', t || '_lesen', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.hh_is_member(household_id))', t || '_anlegen', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.hh_is_member(household_id)) with check (public.hh_is_member(household_id))', t || '_aendern', t);
    execute format('create trigger hh_10_refs before insert or update on public.%I for each row execute function public.hh_check_refs()', t);
    execute format('create trigger hh_20_touch before insert or update on public.%I for each row execute function public.hh_touch()', t);
    execute format('create index %I on public.%I (household_id, updated_at)', t || '_abgleich', t);
    execute format('alter publication supabase_realtime add table public.%I', t);
  end loop;
end $$;

-- Erledigt-Protokoll: nur anhängen; ändern darf man nur deleted_at (= Rückgängig)
revoke update on public.hh_completions from authenticated;
grant update (deleted_at) on public.hh_completions to authenticated;
create trigger hh_30_folgen after insert or update of deleted_at on public.hh_completions
  for each row execute function public.hh_after_completion();

-- Haushalte: lesen als Mitglied, Namen ändern nur als owner, anlegen nur über hh_create_household
alter table public.hh_households enable row level security;
revoke all on public.hh_households from anon, authenticated;
grant select on public.hh_households to authenticated;
grant update (name) on public.hh_households to authenticated;
create policy hh_households_lesen on public.hh_households for select to authenticated
  using (public.hh_is_member(id));
create policy hh_households_aendern on public.hh_households for update to authenticated
  using (public.hh_is_owner(id)) with check (public.hh_is_owner(id));
create trigger hh_20_touch before insert or update on public.hh_households
  for each row execute function public.hh_touch();
alter publication supabase_realtime add table public.hh_households;

-- Mitglieder: alle im Haushalt sehen sich; ändern nur eigenen Namen/Farbe/Zeitzone.
-- Rolle und Haushalt kann niemand selbst ändern; aufnehmen nur über die Funktionen oben.
alter table public.hh_members enable row level security;
revoke all on public.hh_members from anon, authenticated;
grant select on public.hh_members to authenticated;
grant update (display_name, color, tz) on public.hh_members to authenticated;
create policy hh_members_lesen on public.hh_members for select to authenticated
  using (public.hh_is_member(household_id));
create policy hh_members_aendern on public.hh_members for update to authenticated
  using (user_id = (select auth.uid()) and public.hh_aal2())
  with check (user_id = (select auth.uid()) and public.hh_aal2());
create trigger hh_10_refs before insert or update on public.hh_members
  for each row execute function public.hh_check_refs();
create trigger hh_20_touch before insert or update on public.hh_members
  for each row execute function public.hh_touch();
create index hh_members_user on public.hh_members (user_id);
alter publication supabase_realtime add table public.hh_members;

-- Einladungen: nur der owner sieht, legt an und widerruft (deleted_at)
alter table public.hh_invites enable row level security;
revoke all on public.hh_invites from anon, authenticated;
grant select on public.hh_invites to authenticated;
grant insert (household_id, email, expires_at) on public.hh_invites to authenticated;
grant update (deleted_at) on public.hh_invites to authenticated;
create policy hh_invites_lesen on public.hh_invites for select to authenticated
  using (public.hh_is_owner(household_id));
create policy hh_invites_anlegen on public.hh_invites for insert to authenticated
  with check (public.hh_is_owner(household_id) and expires_at <= now() + interval '14 days');
create policy hh_invites_aendern on public.hh_invites for update to authenticated
  using (public.hh_is_owner(household_id)) with check (public.hh_is_owner(household_id));
create trigger hh_10_refs before insert or update on public.hh_invites
  for each row execute function public.hh_check_refs();
create trigger hh_20_touch before insert or update on public.hh_invites
  for each row execute function public.hh_touch();

-- Geheime Kalender-Links: nur die Person, der der Kalender gehört
alter table public.hh_calendar_secrets enable row level security;
revoke all on public.hh_calendar_secrets from anon, authenticated;
grant select, insert, update, delete on public.hh_calendar_secrets to authenticated;
create policy hh_calendar_secrets_eigene on public.hh_calendar_secrets for all to authenticated
  using (owner = (select auth.uid()) and public.hh_aal2())
  with check (owner = (select auth.uid()) and public.hh_aal2() and exists (
    select 1 from public.hh_calendars c join public.hh_members m on m.id = c.member_id
    where c.id = calendar_id and m.user_id = (select auth.uid())));
create trigger hh_20_touch before insert or update on public.hh_calendar_secrets
  for each row execute function public.hh_touch();

-- Push-Abos: nur die eigene Person
alter table public.hh_push_subs enable row level security;
revoke all on public.hh_push_subs from anon, authenticated;
grant select, insert, update, delete on public.hh_push_subs to authenticated;
create policy hh_push_subs_eigene on public.hh_push_subs for all to authenticated
  using (user_id = (select auth.uid()) and public.hh_aal2())
  with check (user_id = (select auth.uid()) and public.hh_is_member(household_id));
create trigger hh_10_refs before insert or update on public.hh_push_subs
  for each row execute function public.hh_check_refs();
create trigger hh_20_touch before insert or update on public.hh_push_subs
  for each row execute function public.hh_touch();

-- Tokens: nur die eigene Person sieht sie; anlegen nur über hh_create_token; widerrufen = revoked_at
alter table public.hh_tokens enable row level security;
revoke all on public.hh_tokens from anon, authenticated;
grant select on public.hh_tokens to authenticated;
grant update (label, revoked_at) on public.hh_tokens to authenticated;
create policy hh_tokens_lesen on public.hh_tokens for select to authenticated
  using (user_id = (select auth.uid()) and public.hh_aal2());
create policy hh_tokens_aendern on public.hh_tokens for update to authenticated
  using (user_id = (select auth.uid()) and public.hh_aal2())
  with check (user_id = (select auth.uid()));
create trigger hh_10_refs before insert or update on public.hh_tokens
  for each row execute function public.hh_check_refs();
create trigger hh_20_touch before insert or update on public.hh_tokens
  for each row execute function public.hh_touch();

-- Funktionen: nur für angemeldete Nutzer; interne Funktionen für niemanden direkt
revoke all on function public.hh_aal2()                         from public, anon;
revoke all on function public.hh_is_member(uuid)                from public, anon;
revoke all on function public.hh_is_owner(uuid)                 from public, anon;
revoke all on function public.hh_touch()                        from public, anon, authenticated;
revoke all on function public.hh_check_refs()                   from public, anon, authenticated;
revoke all on function public.hh_recompute_task(uuid)           from public, anon, authenticated;
revoke all on function public.hh_after_completion()             from public, anon, authenticated;
revoke all on function public.hh_create_household(text, text, text) from public, anon;
revoke all on function public.hh_accept_invite(text, text)      from public, anon;
revoke all on function public.hh_create_token(uuid, text, text) from public, anon;
grant execute on function public.hh_aal2(), public.hh_is_member(uuid), public.hh_is_owner(uuid),
  public.hh_create_household(text, text, text), public.hh_accept_invite(text, text),
  public.hh_create_token(uuid, text, text) to authenticated;

commit;
