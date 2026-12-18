# 0015: Consistent ingredient names and grouped shopping rows

- **Status:** accepted
- **Date:** 2026-12-18
- **Extends:** [0004](0004-import-pipeline.md), [0007](0007-per-recipe-shopping-list.md)

## Context

Recipes come from many creators. Each import was extracted on its own, so the same ingredient got different names ("Knoblauch" / "Knoblauchzehen", "Schmelzkäse" / "Schmelzkäse light") and the shopping list showed them as separate lines. The same ingredient in different units (50 g and 2 EL Butter) were also separate lines.

## Decision

- **Reuse names on import:** `main.known_ingredient_names()` collects the ingredient names of all recipes, most frequent first, one spelling per name (case ignored). `import_one(..., known_names=...)` passes them to `extract_recipe`, which appends them to the user message ("Bereits verwendete Zutatennamen", at most 500). The system prompt tells the model to take a listed name exactly when it is the same ingredient, with counted units as `Stk.` under that name.
- **Variants as note:** the name is the base product; variants such as light, fettarm, laktosefrei, Bio or brand names go into `note` (user decision: "Schmelzkäse light" becomes "Schmelzkäse" with note "light", so it merges on the list).
- **Grouped rows on the shopping list:** the frontend groups items by lowercased name into one row with the quantities joined ("50 g + 2 EL") and one checkbox. Checking it queues one check per (name, unit); a row is done once all its items are checked. The server model is unchanged: items stay keyed by (name, unit), because EL/TL/Stk. can't be converted to g reliably.
- Not now: a "merge ingredients" page to clean up recipes imported before this change (see backlog).

## Consequences

- No new endpoints or schema; offline queue and check-by-key keep working.
- Each import sends the name list along: a few hundred input tokens, under a cent.
- Notes are not shown on the shopping list, so a variant ("light") is only visible in the recipe.
- Existing recipes keep their names until edited.
