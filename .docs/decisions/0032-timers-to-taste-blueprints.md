# 0032: Timers that survive a reload, "n.B." next to an amount, automation blueprints

- **Status:** accepted
- **Date:** 2026-12-18

## Context

Three gaps left after 0.21.0:

- Cooking timers (0030) lived in the page. A reload, or the Companion app being restarted in the background, silently lost them.
- The list sums an ingredient by name and unit. If one recipe wants "1 Bund Petersilie" and another "Petersilie n.B." in the same unit (also after merging names, 0016), the row read "1 Bund" and the "to taste" part was gone.
- The plan sensors (0031) were there, but every household had to write its own automations for the obvious uses.

## Decision

- **Timers:** stored on the device (`localStorage` `cookTimers`: id, label, end time). On load they run on; one that ended meanwhile rings and shows its snackbar at once. Outside cooking mode, running timers sit in a strip at the top of the page that pushes the content down. Tapping a timer stops it, as in cooking mode. Still no HA timer entities: it should ring on the phone in the kitchen.
- **"n.B." next to an amount:** derived list items get `to_taste` (migration 11). It is set when the same name and unit have an amount from one recipe and none from another. The app shows "1 Bund + n.B.", and the HA to-do description says the same. An item that is only "n.B." stays as before. The flag is filled at the next rebuild of the list.
- **Blueprints:** `blueprints/automation/essensplaner/` in the repository, imported into HA by URL (my.home-assistant.io link in DOCS.md):
  - `heute.yaml`: notification at a chosen time with today's meals ("Mittag: Linsensuppe · Abend: Chili (Reste)"); nothing if nothing is planned.
  - `auftauen.yaml`: evening reminder with tomorrow's ingredients to thaw.
  - To support the thaw reminder, the sensors get `frozen` and `meat_fish` attributes (per meal and per day): names of ingredients in "Tiefkühl" and "Fleisch & Fisch", leftover days excluded. Meat and fish are optional in the blueprint, since they are often but not always frozen.
  - Notifications go to a mobile_app device via the device action, so no notify service name has to be typed.

## Consequences

- Timers are per device: started on the phone, they don't show on the tablet.
- The thaw reminder can only go by category; it doesn't know what is actually in the freezer.
- Blueprints are imported from GitHub `main`: changes reach a household only when it re-imports the blueprint.
