# 0016: Merge ingredients across recipes

- **Status:** accepted
- **Date:** 2026-12-18
- **Extends:** [0015](0015-ingredient-names.md)

## Context

0015 keeps new imports consistent, but recipes imported earlier or typed in by hand still use different names for the same ingredient ("Knoblauch" / "Knoblauchzehen", "Zwiebel" / "Zwiebeln"), which split the shopping list.

## Decision

- **Page "Zutaten"**, opened from the Sammlungen overview ("Zutaten zusammenführen"); a view without its own nav button (`registerView('ing', fn, 'rec')` highlights Sammlungen).
- Lists every ingredient name over all recipes (case ignored, most used spelling) with the number of recipes, sorted alphabetically so variants sit next to each other; filter field; checkboxes; a sticky action bar ("N zusammenführen" / "Umbenennen").
- **Target name:** one of the selected names (default: used in most recipes) or any other name; with one selection it is a rename.
- **API:** `GET api/ingredients` → `[{name, recipes, category}]`; `POST api/ingredients/merge {names, target}` renames every matching ingredient (case ignored) in all recipes in one transaction, then `rebuild_list()`. Ingredients already named like the target are included, so all of them end up with the same spelling and category.
- **Category:** the merged ingredients take the category used most among them and the target.
- **Variants:** a merged name that is the target plus extra words ("Schmelzkäse light" → "Schmelzkäse") keeps the extra words as note, in line with 0015.
- No undo; the result dialog says how many recipes changed.

## Consequences

- Amounts and units are untouched; different units of the merged ingredient appear as one grouped row on the shopping list (0015).
- Checked state on the shopping list carries over by (name, unit), so merged items can show up unchecked again.
- No automatic similarity suggestions; alphabetical order and the filter have to do.
