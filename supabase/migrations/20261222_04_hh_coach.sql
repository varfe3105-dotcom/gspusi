-- Gspusi – Migration 04: Leas Sport-Coach darf in hh_private speichern
-- Stand: 22.12.2026
--
-- Geändert wird nur EINE Regel an der eigenen Tabelle hh_private: welche Namen eine Zeile haben darf.
-- Bisher: „sport“ und „sleep:JJJJ-MM-TT“. Neu dazu: „coach“ und „coach:JJJJ-MM“.
--  * Keine neue Tabelle, keine neuen Rechte. RLS bleibt wie in Migration 02:
--    jede Person sieht und ändert nur die eigenen Zeilen, nur mit Zwei-Faktor-Anmeldung.
--  * Inhalt weiterhin nur verschlüsselt (v1.…), höchstens 200 000 Zeichen pro Zeile.
--  * Tabellen der anderen Website werden nicht berührt.

begin;

alter table public.hh_private drop constraint hh_private_name_check;
alter table public.hh_private add constraint hh_private_name_check
  check (name ~ '^(sport|sleep:[0-9]{4}-[0-9]{2}-[0-9]{2}|coach|coach:[0-9]{4}-[0-9]{2})$');

commit;
