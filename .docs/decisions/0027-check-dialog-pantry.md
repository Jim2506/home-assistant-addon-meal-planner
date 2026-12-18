# 0027: Check ingredients before shopping, pantry staples

- **Status:** accepted
- **Date:** 2026-12-18
- **Extends:** [0007](0007-per-recipe-shopping-list.md)

## Context

A recipe on the shopping list brought all its ingredients, including salt, oil and whatever was still in the fridge. Users crossed these off by hand in every shop.

## Decision

- **Check dialog** ("Was brauchst du?", `js/views/check.js`): putting a recipe on the list (recipe view, planner cart chip) first shows its ingredients, scaled to the servings, with checkboxes. Unticked ingredients stay off the list. The choice can be changed later from "Für N Rezepte" on the list ("Zutaten auswählen" / "N Zutaten weggelassen").
- **Stored per list entry:** `shopping_recipes.excluded`, a JSON list of casefolded names (migration 6). `aggregate()` skips them for that entry only; the same ingredient from another recipe still counts. Exclusion is by name, so an ingredient listed twice in one recipe is left off together.
- **Pantry staples:** table `pantry(key, name)` (key casefolded). Toggled per ingredient in the check dialog ("Habe ich immer da"), listed and removable on the ingredients page. `GET/PUT api/pantry`.
- **Defaults:** without an explicit `excluded` (API calls, "Woche auf die Einkaufsliste"), the recipe's pantry staples are left off. The dialog sends its choice explicitly, so a ticked staple is bought.
- **Reminder:** `GET api/shopping` returns `pantry`, the staples that list recipes need but were left off; the list shows "Vorrat prüfen: Salz, Öl" so a near-empty bottle is noticed before the shop.

## Consequences

- One more tap when putting a single recipe on the list; "Woche auf die Einkaufsliste" stays one tap (pantry applied automatically, no per-recipe check).
- Changing the pantry doesn't change entries already on the list.
