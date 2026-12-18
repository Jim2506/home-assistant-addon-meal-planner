# Essensplaner

Rezepte aus Instagram importieren, im Wochenplaner einplanen und daraus eine Einkaufsliste erstellen. Die Einkaufsliste lässt sich unterwegs über die Home-Assistant-App abhaken; mehrere Handys sehen Änderungen nach wenigen Sekunden.

## Konfiguration

| Option | Beschreibung |
|---|---|
| `anthropic_api_key` | API-Key von Anthropic. Wird für das Auslesen der Rezepte benötigt. |
| `model` | Claude-Modell für das Auslesen. Standard: `claude-sonnet-5-5`. |
| `instagram_sessionid` | Optional. Instagram-Login für den Import, siehe [Instagram-Login](#instagram-login). |
| `instagram_cookies` | Optional. Alternative zur Session-ID: Pfad zu einer `cookies.txt` (Netscape-Format) eines Browsers, in dem Instagram eingeloggt ist, z. B. `/share/instagram_cookies.txt`. Ist eine Session-ID eingetragen, hat sie Vorrang. |
| `todo_entity` | Optional. To-do-Liste in Home Assistant, mit der die Einkaufsliste abgeglichen wird, z. B. `todo.einkaufsliste` (siehe [Einkaufsliste in Home Assistant](#einkaufsliste-in-home-assistant)). |
| `update_ytdlp` | Hält das Werkzeug für den Instagram-Abruf (yt-dlp) aktuell: beim Start und einmal am Tag. Instagram ändert sich oft, ohne Aktualisierung schlagen Importe sonst bis zur nächsten Add-on-Version fehl. Standard: an. Das Ergebnis steht im Protokoll des Add-ons. |

## Rezept importieren

1. Reiter **Sammlungen** → **+ Rezept hinzufügen**
2. Link einfügen, Sammlung wählen, **Importieren**. Das kann ein Instagram-Beitrag oder eine Rezeptseite sein (z. B. Chefkoch oder ein Foodblog). Rezepte von englischsprachigen Seiten werden ins Deutsche übersetzt.
3. Klappt der Link nicht (z. B. weil Instagram oder die Seite blockiert), den Beschreibungstext bzw. das Rezept von der Seite kopieren und in das Textfeld einfügen. Der eingefügte Text hat dann Vorrang; der Link wird nur noch als Quelle gespeichert.

### Direkt aus Instagram teilen

Mit der Home-Assistant-App auf dem Handy geht es auch ohne den Essensplaner zu öffnen:

1. In Instagram (oder im Browser, in der Chefkoch-App …) auf **Teilen** tippen.
2. **Home Assistant** als Ziel wählen (eventuell unter „Mehr“), auf dem iPhone mit **Senden** bestätigen.
3. Der Essensplaner importiert das Rezept nach „Unsortiert“. Nach etwa einer Minute erscheint in Home Assistant eine Benachrichtigung (Glocke in der Seitenleiste): „Rezept „…“ importiert“ oder der Grund, warum es nicht geklappt hat.

Geteilt werden kann alles mit einem Link. Teilst du etwas ohne Link an Home Assistant, ignoriert der Essensplaner es. Ist das Add-on gerade gestoppt oder startet neu, geht das Geteilte verloren; dann einfach nochmal teilen.

Beim Import werden Zutatennamen vereinheitlicht: Gibt es eine Zutat schon in einem anderen Rezept, wird derselbe Name verwendet (z. B. „Knoblauch“ statt „Knoblauchzehen“). Varianten wie „light“, „fettarm“ oder „Bio“ stehen als Hinweis an der Zutat, nicht im Namen, damit sie auf der Einkaufsliste zusammengefasst werden.

Rezepte, deren Zutaten nur in den Kommentaren stehen („Kommentiere REZEPT“), können nicht importiert werden.

## Instagram-Login

Meist klappt der Import ohne Login. Blockiert Instagram Abrufe ohne Login, meldet der Import „Instagram verlangt einen Login“. Dann hilft die Session-ID eines eingeloggten Browsers:

1. Am Computer instagram.com öffnen und einloggen, am besten mit einem Zweitkonto statt dem eigenen.
2. Entwicklertools öffnen (F12) → **Application** (Chrome/Edge) bzw. **Web-Speicher** (Firefox) → **Cookies** → `https://www.instagram.com`.
3. Den Wert von `sessionid` kopieren und in der Add-on-Konfiguration bei **Instagram-Session-ID** einfügen, speichern, Add-on neu starten.
4. Im Browser danach **nicht abmelden**, nur den Tab schließen: Abmelden macht die Session-ID ungültig.

Benutzername und Passwort werden bewusst nicht abgefragt: Instagram reagiert auf Logins von einem Server oft mit Sicherheitsabfragen oder sperrt das Konto.

Die Session-ID gilt meist viele Monate. Sie verfällt, wenn du dich in diesem Browser bei Instagram abmeldest, das Passwort änderst oder Instagram die Sitzung beendet. Dann meldet der Import „Instagram-Login abgelaufen“: Session-ID wie oben neu kopieren. Bis dahin kannst du jederzeit den Beschreibungstext einfügen.

## Sammlungen

Die App startet im Reiter **Sammlungen**. Er zeigt alle Sammlungen als Kacheln mit Vorschaubildern und Anzahl der Rezepte; **Alle Rezepte** zeigt alles auf einmal.

- **Neue Sammlung:** Kachel **Sammlung erstellen**, oder beim Import bzw. im Rezept unter **Sammlung** den Eintrag **+ Neue Sammlung …** wählen und einen Namen eingeben. Gibt es den Namen schon (Groß- und Kleinschreibung egal), landet das Rezept in der bestehenden Sammlung.
- **Sammlung wählen:** Beim Import ist die gerade geöffnete Sammlung vorausgewählt; die Liste zeigt alle Sammlungen.
- **Umbenennen oder löschen:** Sammlung öffnen → **⋮** (oben rechts). Beim Löschen wandern die Rezepte nach „Unsortiert“; „Unsortiert“ selbst bleibt immer bestehen.
- **Portionen umrechnen:** Im Rezept mit **−** und **+** neben den Portionen; die Mengen werden sofort umgerechnet. **Einplanen** und **Einkaufsliste** übernehmen die angezeigten Portionen, das Rezept selbst bleibt unverändert.
- **Einplanen:** Rezept öffnen → **Einplanen**, Tag (heute bis in zwei Wochen) und Portionen wählen. **Zum Planer** springt danach in die passende Woche.
- **Rezept verschieben:** Rezept öffnen → Stift (**Bearbeiten**) → Sammlung ändern.
- **Rezept löschen:** Rezept öffnen → Stift (**Bearbeiten**) → **Rezept löschen**. Es verschwindet auch aus Planer und Einkaufsliste.
- **Sortieren und filtern:** In einer Sammlung oben nach **Neueste zuerst**, **A–Z**, **Beste zuerst**, **Zuletzt gekocht** oder **Lange nicht gekocht** sortieren; **Ab 4 Sternen** zeigt nur die Lieblingsrezepte. „Gekocht“ heißt: an einem vergangenen Tag im Planer eingeplant. Die Auswahl bleibt auf dem Gerät gespeichert.
- **Bewerten:** Rezept öffnen (aus den Sammlungen oder dem Planer) und 1 bis 5 Sterne antippen; nochmal auf denselben Stern tippen entfernt die Bewertung. Die Sterne stehen dann auch auf der Rezeptkarte.
- **Suche:** Das Suchfeld oben durchsucht alle Rezepte nach Titel und Zutaten, z. B. „Linsen“ oder „Hähnchen“.

## Zutaten zusammenführen

Verschiedene Namen für dieselbe Zutat (z. B. „Knoblauch“ und „Knoblauchzehen“) landen auf der Einkaufsliste in getrennten Zeilen. So führst du sie zusammen:

1. Reiter **Sammlungen** → **Zutaten zusammenführen**. Die Liste zeigt alle Zutaten aus allen Rezepten alphabetisch, mit der Anzahl der Rezepte.
2. Die gleichen Zutaten anhaken (das Filterfeld hilft, z. B. „zwiebel“).
3. **N zusammenführen** → neuen Namen wählen (vorausgewählt ist der häufigste) oder **Anderer Name …** → **Zusammenführen**.

Oben stehen **Vorschläge** für Namen, die wahrscheinlich dieselbe Zutat meinen (z. B. „Zwiebel“ und „Zwiebeln“, „Knoblauch“ und „Knoblauchzehen“). **Zusammenführen** öffnet direkt den Dialog dazu, ✕ blendet einen unpassenden Vorschlag auf diesem Gerät aus.

Ist nur eine Zutat angehakt, wird sie umbenannt. Die Änderung gilt für alle Rezepte und die Einkaufsliste und lässt sich nicht rückgängig machen. Varianten wie „Schmelzkäse light“ → „Schmelzkäse“ bleiben als Hinweis („light“) an der Zutat erhalten.

## Rezept selbst eingeben oder korrigieren

- **Neu:** im Dialog **+ Rezept hinzufügen** auf **Manuell eingeben** tippen.
- **Foto:** Rezept öffnen → Stift (**Bearbeiten**) → **Foto wählen** (Kamera oder Galerie) und **Speichern**. Ersetzt auch das importierte Bild; **Entfernen** löscht es.
- **Korrigieren:** Rezept öffnen → Stift (**Bearbeiten**). Nennt ein importiertes Rezept keine Portionen, nimmt der Essensplaner 2 an und zeigt **Portionen geschätzt**, bis das Rezept einmal im Editor gespeichert wurde. So lassen sich auch Fehler beim Import beheben, z. B. falsche Mengen, Einheiten, Kategorien oder Portionen.

Je Zutat gibt es Menge, Einheit, Name, Kategorie und einen optionalen Hinweis. Mengen dürfen mit Komma oder als Bruch eingegeben werden (`1,5` oder `1/2`). Die Zubereitung steht in einem Textfeld, ein Schritt pro Zeile. Ist ein bearbeitetes Rezept auf der Einkaufsliste, wird die Liste automatisch angepasst.

Für längere Rezepte geht es oft schneller, den Text in das Textfeld beim Import einzufügen und mit **Importieren** auslesen zu lassen.

## Einkaufsliste

- **Einkaufsliste / Auf der Liste** an einem Gericht im Planer setzt es auf die Einkaufsliste oder nimmt es wieder herunter.
- **✕** an einem Gericht nimmt es aus dem Plan; **Rückgängig** im Hinweis unten holt es zurück.
- **Woche auf die Einkaufsliste** fügt alle Gerichte der angezeigten Woche hinzu, in der aktuellen Woche ab heute.
- In einem Rezept aus den **Sammlungen** setzt **Einkaufsliste** das Rezept ohne Planung auf die Liste.
- **Für N Rezepte** oben in der Liste zeigt, welche Rezepte enthalten sind. Mit **−** und **+** ändert man die Portionen, für die eingekauft wird (der Planer behält seine Portionen); mit ✕ wird ein Rezept wieder entfernt.
- Hinweise aus den Rezepten stehen klein unter dem Artikel, z. B. „light“ unter Schmelzkäse.

Mengen werden auf die Portionen umgerechnet und gleiche Zutaten zusammengefasst. Dieselbe Zutat in verschiedenen Einheiten steht in einer Zeile, z. B. „Butter 50 g + 2 EL“; ein Haken hakt alles ab. Abgehakte Einträge bleiben abgehakt, außer ein neu hinzugefügtes Rezept braucht mehr davon. Der Papierkorb bei **Erledigt** räumt abgehakte Einträge weg, **Liste leeren** entfernt alles. Von Hand hinzugefügte Artikel bleiben erhalten, bis sie abgehakt und weggeräumt werden.

## Einkaufsliste in Home Assistant

Die Einkaufsliste kann zusätzlich als To-do-Liste in Home Assistant erscheinen. Dann lässt sie sich auch in der Home-Assistant-App, auf Dashboards, in Widgets und per Sprache nutzen („Füge Milch zur Einkaufsliste hinzu“).

1. In Home Assistant unter **Einstellungen → Geräte & Dienste → Integration hinzufügen** die Integration **Lokale To-do-Liste** hinzufügen und z. B. „Einkaufsliste“ nennen. Am besten eine neue, leere Liste verwenden: offene Einträge einer bestehenden Liste werden beim ersten Abgleich übernommen.
2. Die Entität der Liste (z. B. `todo.einkaufsliste`) in der Konfiguration des Add-ons bei `todo_entity` eintragen und das Add-on neu starten.

Danach gilt in beide Richtungen:

- Offene Artikel stehen in der To-do-Liste, Menge und Hinweis in der Beschreibung.
- Abhaken auf einer Seite hakt auf der anderen ab.
- In Home Assistant hinzugefügte Einträge kommen als eigene Artikel in die Einkaufsliste (nach spätestens 15 Sekunden).
- In Home Assistant gelöschte Einträge gelten hier als erledigt; hier weggeräumte Artikel verschwinden auch in Home Assistant.

## Einkaufen ohne Empfang

Ist die Einkaufsliste einmal geöffnet, funktioniert sie auch in Funklöchern weiter. Abhaken, Artikel hinzufügen und Erledigtes wegräumen werden sofort angezeigt und automatisch übertragen, sobald wieder Verbindung besteht. Ein orangefarbener Hinweis zeigt, wie viele Änderungen noch warten; offline hinzugefügte Artikel sind mit einer Uhr markiert. Die wartenden Änderungen bleiben auch erhalten, wenn die App zwischendurch geschlossen wird.

Ohne Verbindung nicht möglich: die App neu öffnen (sie läuft über Home Assistant), Rezepte von der Liste nehmen und die ganze Liste leeren.

## Aussehen

Der Essensplaner übernimmt Farben und Hell-/Dunkelmodus des in Home Assistant eingestellten Designs; ein Wechsel des Designs wirkt sofort.

## Daten

Rezepte, Plan und Liste liegen im Add-on-Datenordner und sind in Home-Assistant-Backups enthalten. Bevor ein Update die Datenbank umbaut, legt das Add-on daneben eine Kopie an (`meal_planner.db.before-vN.bak`).
