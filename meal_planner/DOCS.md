# Essensplaner

Rezepte aus Instagram importieren, im Wochenplaner einplanen und daraus eine Einkaufsliste erstellen. Die Einkaufsliste lässt sich unterwegs über die Home-Assistant-App abhaken; mehrere Handys sehen Änderungen nach wenigen Sekunden.

## Konfiguration

| Option | Beschreibung |
|---|---|
| `anthropic_api_key` | API-Key von Anthropic. Wird für das Auslesen der Rezepte benötigt. |
| `model` | Claude-Modell für das Auslesen. Standard: `claude-sonnet-5-5`. |
| `instagram_cookies` | Optional. Pfad zu einer `cookies.txt` (Netscape-Format) eines Browsers, in dem Instagram eingeloggt ist, z. B. `/share/instagram_cookies.txt`. Hilft, wenn Instagram Abrufe ohne Login blockiert. |

## Rezept importieren

1. Reiter **Sammlungen** → **+ Rezept hinzufügen**
2. Link einfügen, Sammlung wählen, **Importieren**. Das kann ein Instagram-Beitrag oder eine Rezeptseite sein (z. B. Chefkoch oder ein Foodblog). Rezepte von englischsprachigen Seiten werden ins Deutsche übersetzt.
3. Klappt der Link nicht (z. B. weil Instagram oder die Seite blockiert), den Beschreibungstext bzw. das Rezept von der Seite kopieren und in das Textfeld einfügen. Der eingefügte Text hat dann Vorrang; der Link wird nur noch als Quelle gespeichert.

Rezepte, deren Zutaten nur in den Kommentaren stehen („Kommentiere REZEPT“), können nicht importiert werden.

## Sammlungen

Der Reiter **Sammlungen** zeigt alle Sammlungen als Kacheln mit Vorschaubildern und Anzahl der Rezepte; **Alle Rezepte** zeigt alles auf einmal.

- **Neue Sammlung:** Kachel **Sammlung erstellen**. Rezepte landen außerdem automatisch in der Sammlung, die beim Import oder im Rezept eingetragen ist; Groß- und Kleinschreibung spielt dabei keine Rolle.
- **Umbenennen oder löschen:** Sammlung öffnen → **⋯**. Beim Löschen wandern die Rezepte nach „Unsortiert“; „Unsortiert“ selbst bleibt immer bestehen.
- **Rezept verschieben:** Rezept öffnen → **Bearbeiten** → Sammlung ändern.
- **Suche:** Das Suchfeld oben durchsucht alle Rezepte nach Titel und Zutaten, z. B. „Linsen“ oder „Hähnchen“.

## Rezept selbst eingeben oder korrigieren

- **Neu:** im Dialog **+ Rezept hinzufügen** auf **Manuell eingeben** tippen.
- **Korrigieren:** Rezept öffnen → **Bearbeiten**. So lassen sich auch Fehler beim Import beheben, z. B. falsche Mengen, Einheiten, Kategorien oder Portionen.

Je Zutat gibt es Menge, Einheit, Name, Kategorie und einen optionalen Hinweis. Mengen dürfen mit Komma oder als Bruch eingegeben werden (`1,5` oder `1/2`). Die Zubereitung steht in einem Textfeld, ein Schritt pro Zeile. Ist ein bearbeitetes Rezept auf der Einkaufsliste, wird die Liste automatisch angepasst.

Für längere Rezepte geht es oft schneller, den Text in das Textfeld beim Import einzufügen und mit **Importieren** auslesen zu lassen.

## Einkaufsliste

- **🛒 im Planer** setzt ein geplantes Gericht auf die Einkaufsliste oder nimmt es wieder herunter.
- **Woche auf die Einkaufsliste** fügt alle Gerichte der angezeigten Woche hinzu, in der aktuellen Woche ab heute.
- In einem Rezept aus den **Sammlungen** setzt **Auf die Einkaufsliste** das Rezept ohne Planung auf die Liste.
- **Für N Rezepte** oben in der Liste zeigt, welche Rezepte enthalten sind; mit ✕ wird ein Rezept wieder entfernt.

Mengen werden auf die Portionen umgerechnet und gleiche Zutaten zusammengefasst. Abgehakte Einträge bleiben abgehakt, außer ein neu hinzugefügtes Rezept braucht mehr davon. **Erledigt leeren** (🗑) räumt abgehakte Einträge weg, **Liste leeren** entfernt alles. Von Hand hinzugefügte Artikel bleiben erhalten, bis sie abgehakt und weggeräumt werden.

## Einkaufen ohne Empfang

Ist die Einkaufsliste einmal geöffnet, funktioniert sie auch in Funklöchern weiter. Abhaken, Artikel hinzufügen und **Erledigt leeren** werden sofort angezeigt und automatisch übertragen, sobald wieder Verbindung besteht. Ein orangefarbener Hinweis zeigt, wie viele Änderungen noch warten; offline hinzugefügte Artikel sind mit ⏳ markiert. Die wartenden Änderungen bleiben auch erhalten, wenn die App zwischendurch geschlossen wird.

Ohne Verbindung nicht möglich: die App neu öffnen (sie läuft über Home Assistant), Rezepte von der Liste nehmen und die ganze Liste leeren.

## Daten

Rezepte, Plan und Liste liegen im Add-on-Datenordner und sind in Home-Assistant-Backups enthalten.
