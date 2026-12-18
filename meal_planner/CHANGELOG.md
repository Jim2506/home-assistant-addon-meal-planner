# Changelog

## 0.9.0

- Rezeptansicht neu: großes Bild, Portionen, Sammlung und Link zum Original auf einen Blick, Zutaten als Tabelle, nummerierte Schritte; **Einplanen** und **Einkaufsliste** bleiben unten immer sichtbar.
- Auf dem Handy öffnen sich Dialoge als Blatt von unten über die ganze Breite.
- Planer: kompaktere Tage mit „Heute“-Markierung, Schalter „Einkaufsliste“ / „Auf der Liste“ an jedem Gericht, Sprung zurück zu dieser Woche.
- Gericht aus dem Plan nehmen lässt sich rückgängig machen.
- Rezepte löschen jetzt im Editor statt über ein Symbol auf jeder Karte.
- Rezepte ohne Bild zeigen den Anfangsbuchstaben auf einer eigenen Farbe.
- Rückfragen und Hinweise erscheinen in der App statt als Browser-Fenster.

## 0.8.0

- Neues Aussehen passend zu Home Assistant: Farben und Hell-/Dunkelmodus kommen aus dem in Home Assistant eingestellten Design, ein Wechsel wirkt sofort.
- Symbole wie in Home Assistant statt Emojis, größere Schaltflächen, Navigation mit Symbolen.
- Einkaufsliste: große runde Haken links, Mengen rechtsbündig, Eingabefeld für neue Artikel bleibt über der Navigation sichtbar.
- Planer: heutiger Tag hervorgehoben, „+“ direkt im Tageskopf.
- Rezept-Editor: Zutatenname in eigener Zeile, damit er lesbar bleibt.

## 0.7.0

- Links aus anderen Apps (z. B. Instagram) über „Teilen“ → „Home Assistant“ in der Companion-App importieren. Das Ergebnis erscheint als Benachrichtigung in Home Assistant.

## 0.6.0

- Rezepte mit 1–5 Sternen bewerten; die Bewertung steht auf den Rezeptkarten.

## 0.5.0

- Neue Seite „Zutaten zusammenführen“ (unter Sammlungen): verschieden benannte gleiche Zutaten in allen Rezepten vereinheitlichen oder umbenennen.

## 0.4.0

- Beim Import werden schon vorhandene Zutatennamen wiederverwendet; Varianten wie „light“ landen im Hinweis.
- Einkaufsliste: dieselbe Zutat in verschiedenen Einheiten steht in einer Zeile („50 g + 2 EL“) mit einem Haken.

## 0.3.1

- Sammlung beim Import und im Editor aus einer Liste aller Sammlungen wählen, oder eine neue anlegen.

## 0.3.0

- Rezepte direkt aus der Sammlung einplanen (heute bis in zwei Wochen).
- Neue Reihenfolge der Tabs: Sammlungen, Planer, Einkaufsliste; die App startet bei den Sammlungen.

## 0.2.2

- Behoben: Import brach nach 8 Sekunden mit „Keine Verbindung zu Home Assistant“ ab; er darf jetzt bis zu 5 Minuten dauern.

## 0.2.1

- Behoben: Import schlug mit neueren Claude-Modellen mit Fehler 400 (`tool_choice`) fehl.

## 0.2.0

- Neue Option `instagram_sessionid`: Instagram-Login über die Sitzungs-ID statt Cookie-Datei.
- Verständliche Fehlermeldung, wenn der Instagram-Login fehlt oder abgelaufen ist.

## 0.1.0

- Erste Version: Rezepte aus Instagram-Links, Rezeptseiten oder eingefügtem Text importieren (Claude wandelt sie in deutsche Rezepte um), Rezepte von Hand eingeben und bearbeiten.
- Sammlungen mit Kachelübersicht und Suche über Titel und Zutaten.
- Wochenplaner; geplante Gerichte einzeln oder die ganze Woche auf die Einkaufsliste setzen.
- Einkaufsliste nach Supermarkt-Bereichen sortiert, auf mehreren Handys gleichzeitig nutzbar und auch ohne Empfang.
- Eigener Eintrag „Essensplaner“ in der Seitenleiste von Home Assistant.
