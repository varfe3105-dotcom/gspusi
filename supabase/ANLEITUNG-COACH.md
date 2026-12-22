# Leas Sport-Coach einrichten

Der Coach ist der Sport-Tab für alle, die keine Sportdaten vom PC haben (also Lea).
Vincent sieht weiter seinen eigenen Sport-Tab. Alles, was Lea einträgt, wird auf ihrem
Handy verschlüsselt und landet als unlesbarer Text in `hh_private`, nur in ihren eigenen Zeilen.

## 1. Migration 04 (einmal, Vincent)

1. Supabase-Dashboard → Projekt → **SQL Editor** → neue Abfrage.
2. Inhalt von `migrations/20261222_04_hh_coach.sql` einfügen → **Run**.
   Die Migration erlaubt in `hh_private` zusätzlich die Namen `coach` und `coach:JJJJ-MM`.
   Sonst ändert sich nichts, auch nichts an Tabellen oder Regeln der anderen Website.
3. Test: Inhalt von `tests/coach_test.sql` einfügen → **Run**.
   Richtig ist eine rote Meldung **„ALLE TESTS BESTANDEN (9 Prüfungen)“**. Der Abbruch ist
   Absicht, so bleiben keine Testdaten zurück.

## 2. Coach einrichten (Lea, auf dem iPhone)

1. Gspusi öffnen → Tab **Sport**.
2. 5-km-Zeit eintragen, 3 oder 4 Einheiten pro Woche wählen, Hyrox-Termin (wenn schon bekannt).
3. Gspusi zeigt einmal einen **Code**. Den in den iPhone-Passwörtern speichern.
   Er wird gebraucht nach dem Abmelden oder auf einem neuen Gerät. Ohne ihn sind die Daten
   verloren, auch Vincent kann sie nicht wiederherstellen.
4. Unter **Plan**: Gym-Übungen anpassen, Lieblingszeit wählen. Arbeitszeiten und Termine
   nimmt der Coach aus dem gemeinsamen Kalender.

## 3. Essen per Kurzbefehl (Lea, etwa 5 Minuten)

Gspusi bekommt dafür keine neue Verbindung. Der Kurzbefehl kopiert nur Text, Lea fügt ihn ein.

1. **MyFitnessPal mit Health verbinden:** MyFitnessPal → Mehr → Apps & Geräte → Health →
   bei „Ernährung“ Schreiben erlauben.
2. **Kurzbefehl bauen:** App Kurzbefehle → + → Name „Gspusi Essen“. Aktionen:
   1. „Health-Samples suchen“: Typ *Nahrungsenergie*, Startdatum *ist heute*.
      Danach „Statistik berechnen“ → *Summe*.
   2. Dasselbe für *Protein*, *Kohlenhydrate* und *Fett gesamt*.
   3. „Text“: `Gspusi Essen Kalorien [1] Eiweiß [2] Kohlenhydrate [3] Fett [4]`
      (die Platzhalter durch die vier Summen ersetzen).
   4. „In Zwischenablage kopieren“.
   5. „Mitteilung anzeigen“: „Essen kopiert, in Gspusi Einfügen tippen“.
3. **Automatisch jeden Abend:** Kurzbefehle → Automation → + → Tageszeit (z. B. 21:30, täglich)
   → „Sofort ausführen“ → „Gspusi Essen“.
4. In Gspusi unter Sport → Essen → Kurzbefehl den Schalter „ist eingerichtet“ einschalten.
5. Jeden Abend: Mitteilung kommt → Gspusi öffnen → Essen → **Einfügen**. iOS fragt beim
   Einfügen kurz nach, das mit „Einfügen erlauben“ bestätigen.

Ohne Kurzbefehl geht es auch: Essen → **Abtippen**, oder den Text der Tagesübersicht aus
MyFitnessPal kopieren und dort einfügen.

## Was gespeichert wird

| Zeile in `hh_private` | Inhalt (verschlüsselt) |
|---|---|
| `coach` | Einstellungen, Gym-Plan, Testwerte, Stufen |
| `coach:JJJJ-MM` | Einheiten, Essen, Gewicht und Stationszeiten dieses Monats |

Schlüssel: aus Leas Code, nur auf ihrem Gerät (IndexedDB), beim Abmelden gelöscht.
