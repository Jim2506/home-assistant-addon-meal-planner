# 0030: Meal slots, notes, timers, photo import and other kitchen details

- **Status:** accepted
- **Date:** 2026-12-18

## Context

After 0.20.0 a list of smaller gaps remained: the planner had no breakfast/lunch/dinner, "Was kochen wir?" always showed the same six recipes, there was no place for one's own remarks on a recipe, cooking mode had no timers, recipes from cookbooks could only be typed in, things bought every week had to be typed each time, the list showed "50 g + 2 EL" Butter, imports shared to HA were invisible in the app and import jobs were lost on a restart. A per-store aisle layout was considered and rejected: supermarkets differ, and a rough order is enough.

## Decision

- **Category order = a typical walk through a German supermarket:** fruit and vegetables, bread, dry goods, tins, spices/oils, drinks, then the chilled and frozen goods (meat, dairy, frozen) and "Sonstiges" last. It is the order of `importer.CATEGORIES`, which the list already sorted by; no per-store settings.
- **Meal slots:** `plan.meal` is "Frühstück", "Mittag", "Abend" or NULL ("Egal"). Set in the plan form and the ⋮ menu (`""` clears it), copied by meal prep, leftovers and "Vorwoche übernehmen". A day lists breakfast, lunch, dinner, then meals without a slot.
- **Suggestions:** `offset` pages through the ranked list ("Andere Vorschläge", wrapping to the start), `tag` limits it to recipes with that tag (chips in the dialog).
- **Notes:** `recipes.notes` (≤ 2000 characters, `PUT api/recipes/{id}/notes`): one's own remarks, shown in the recipe and in cooking mode; part of the backup file. Kept apart from the imported text, which the editor rewrites.
- **Timers:** cooking mode finds durations in a step ("20 Minuten", "1 Std.", "10–12 Min." → the lower number) and offers "Timer …" buttons. Timers run in the browser, keep running across steps, show as chips in the header and ring (WebAudio beep, vibration, snackbar). No HA timer entities: the phone in the kitchen is where it should ring.
- **Photo import:** up to four images (cookbook page, screenshot), scaled to 2000 px in the browser, sent as base64 JPEG in `images` to `api/imports`; the model reads them (image blocks before the text). Method `image`, no thumbnail.
- **Frequent items:** items added by hand are counted per casefolded name (`manual_history`). `GET api/shopping` returns `frequent`: up to eight names added at least twice and not on the list now. Chips under the list add them with one tap.
- **Spoons on the list:** the frontend (`js/units.js`) folds EL/TL into ml when the same item also has ml (15 / 5 ml) and into g when it has g and the ingredient has a known weight per spoon (butter, flour, sugar, …). Otherwise the row still shows "50 g + 2 EL". The server keeps the units apart (0015).
- **Import jobs in the database** (`import_jobs`): a restart marks running jobs as failed with a German message instead of losing them; the last 20 finished jobs are kept. Links shared to HA (0018) are jobs too (`source` "share"), so the app's banner counts every running import, from any device.
- **Old preparation hints:** migration 10 moves known preparation words ("gewürfelt", "zimmerwarm", "in Scheiben", …) from the variant (`note`) of existing ingredients to `prep`, and updates the list notes derived from them.
- **Housekeeping:** at start, recipes whose `thumbs/` file is missing lose the reference (placeholder instead of a broken image); the log says which Instagram login is configured.

## Consequences

- The category order is fixed; someone whose store differs reads the list in a different order, as before.
- Timers stop when the page is closed or reloaded.
- Weights per spoon are approximate and only cover common ingredients.
- Photo imports cost more tokens than text imports.
