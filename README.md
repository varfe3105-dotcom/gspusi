# Gspusi

Gemeinsamer Haushalt für zwei: Haushaltsplan, To-dos, Einkaufsliste und Kalender als Web-App (PWA) für iPhone und iPad.

- Vite + Preact, Daten in Supabase (Tabellen mit Präfix `hh_`, Zugriff nur für Haushaltsmitglieder mit Zwei-Faktor-Anmeldung).
- Im Repository steht nur der öffentliche Supabase-Schlüssel (`sb_publishable_…`). Er gibt ohne Anmeldung keinen Zugriff auf Daten; das regeln die RLS-Regeln in `supabase/migrations`.
- Keine echten Daten im Repository.

## Entwickeln

```
npm install
npm run dev        # http://localhost:5173 (mit ?demo: Beispieldaten ohne Server)
npm test
npm run build      # Ergebnis in dist/
```

## Datenbank

`supabase/migrations/*.sql` im Supabase-SQL-Editor ausführen, danach `supabase/tests/rls_test.sql` (muss mit „ALLE TESTS BESTANDEN“ enden). Schritt für Schritt: `supabase/ANLEITUNG.md`.
