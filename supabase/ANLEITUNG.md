# Gspusi – Supabase einrichten (Etappe 2, Teil 1)

Alles passiert im Supabase-Dashboard deines Charakterbogen-Projekts
(`ovkxoqgqocspwjvxhige`). Dauer: etwa 5 Minuten.

## Schritt 1 – Selbstregistrierung abschalten (Entscheidung D2)
1. Links **Authentication** öffnen → **Sign In / Providers**.
2. Bei **User Signups** den Schalter **„Allow new users to sign up“** ausschalten → **Save**.

Der Charakterbogen ist davon nicht betroffen, weil er keine Anmeldung benutzt.
Lea bekommt ihr Konto später per Einladung. Das funktioniert auch mit ausgeschalteter Registrierung.

## Schritt 2 – Zwei-Faktor (TOTP) prüfen
**Authentication → Multi-Factor**: Bei **TOTP (App Authenticator)** muss **Enabled** stehen.
Das ist normalerweise schon eingestellt.

## Schritt 3 – Tabellen anlegen
1. Links **SQL Editor** → **New query**.
2. Den ganzen Inhalt von `migrations/20261211_01_hh_grundlage.sql` einfügen → **Run**.
3. Erwartet: „Success. No rows returned“.

## Schritt 4 – Zugriffsregeln testen
1. Wieder **New query**, den Inhalt von `tests/rls_test.sql` einfügen → **Run**.
2. Erwartet ist eine **rote Meldung**, die so beginnt: `ALLE TESTS BESTANDEN (37 Prüfungen)`.
   Das ist richtig so: Der Test bricht absichtlich ab, damit keine Testkonten zurückbleiben.
3. Beginnt die Meldung dagegen mit `FEHLER:`, schick mir den Text.

Du kannst den Test jederzeit wiederholen.
