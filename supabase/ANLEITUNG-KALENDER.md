# Gspusi – Kalender anbinden

Einmalige Einrichtung im Supabase-Dashboard (etwa 5 Minuten). An der Datenbank ändert sich nichts,
und der Charakterbogen ist nicht betroffen. Es kommt nur eine neue Funktion dazu.

## Schritt 1 – Funktion anlegen
1. Im Dashboard des Projekts links **Edge Functions** öffnen.
2. **Deploy a new function** → **Via Editor**.
3. Als Name genau `ics-sync` eintragen.
4. Den Beispiel-Code im Editor komplett löschen und den ganzen Inhalt von
   `functions/ics-sync/index.ts` einfügen.
5. **Deploy function** drücken.

## Schritt 2 – Einen Schalter ausschalten
In der Funktion `ics-sync` unter **Details** (oder **Settings**) den Schalter
**Verify JWT with legacy secret** ausschalten und speichern.

Warum das in Ordnung ist: Der Schalter prüft nur das alte Schlüsselformat. Unsere Funktion fragt bei
jedem Aufruf die Datenbank, ob die Person angemeldet ist, den 6-stelligen Code eingegeben hat und zum
Haushalt gehört. Sonst passiert nichts.

Schlüssel musst du nirgends eintragen. Die Funktion bekommt sie von Supabase automatisch.

## Schritt 3 – Kalender verbinden
In Gspusi: **Zahnrad → Kalender verbinden**. Dort steht, wo du den Link bei Google oder Apple findest.
Das macht jede Person für sich.

**Wichtig:** Wer den Link kennt, kann den Kalender lesen. Bitte nur in Gspusi einfügen, nie verschicken,
auch nicht in den Chat mit Claude.

## Gut zu wissen
- Termine werden beim Öffnen der App aktualisiert, wenn sie älter als 15 Minuten sind.
- Gespeichert werden Titel und Uhrzeit, 1 Monat zurück und 12 Monate voraus.
- Geändert wird ein Termin weiterhin in Google bzw. in der Kalender-App.
- „Entfernen“ in den Einstellungen löscht den Link und blendet alle Termine daraus aus.

## Wenn etwas nicht klappt
| Meldung in Gspusi | Bedeutung |
|---|---|
| Der Kalender-Dienst ist noch nicht eingerichtet | Schritt 1 fehlt oder der Name ist nicht genau `ics-sync` |
| Keine Verbindung, obwohl Internet da ist | Meist fehlt Schritt 1 oder Schritt 2 |
| Der Kalender-Dienst ist nicht richtig eingerichtet | Claude Bescheid geben |
| Der Kalender wurde nicht gefunden | Der Link ist falsch oder wurde zurückgesetzt |
