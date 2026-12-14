# Gspusi – Eigene Einkaufslisten einschalten

Einmalig, etwa 2 Minuten. Vorhandene Artikel bleiben, wie sie sind.

1. Im Supabase-Dashboard links **SQL Editor** öffnen und eine neue Abfrage anlegen.
2. Den ganzen Inhalt von `migrations/20261214_03_hh_listen.sql` einfügen und **Run** drücken.
   Falls gefragt wird: Die Sicherheitsregeln (RLS) stehen schon im Text, also ohne Zusatz ausführen.
3. Erwartet: „Success. No rows returned“.
4. Gspusi ganz schließen und neu öffnen. Unter **Einkauf** steht ganz unten „Eigene Liste anlegen“.

Freiwillig: `tests/listen_test.sql` genauso ausführen. Eine rote Meldung mit „ALLE TESTS BESTANDEN“ ist richtig.
