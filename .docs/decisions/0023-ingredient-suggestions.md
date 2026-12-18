# 0023: Suggest probably identical ingredient names

- **Status:** accepted
- **Date:** 2026-12-18
- **Extends:** [0016](0016-merge-ingredients.md)

## Context

The "Zutaten" page merges differently named ingredients, but the user has to spot "Zwiebel" / "Zwiebeln" in a long list. Merging automatically is risky: German compounds are often different ingredients (Kartoffel / Kartoffelmehl, Milch / Kokosmilch).

## Decision

- **`GET api/ingredients/suggestions`** groups names by rules in `app/similar.py`, tuned for few false hits:
  - same stem after removing a German plural/inflection ending (-en, -er, -n, -e, -s; 3+ letters left): Zwiebel/Zwiebeln, Tomate/Tomaten;
  - a name plus variant words or brackets: "Schmelzkäse light", "Mehl (Type 405)" (the merge keeps the variant as note, 0016);
  - a name plus a portion word (zehe, stange, zweig, blatt, scheibe, stück): Knoblauch/Knoblauchzehen; not "würfel" (Brühwürfel ≠ Brühe);
  - typos in names of 6+ letters (difflib ratio ≥ 0.9).
  General compounds and containment don't count.
- Groups are formed transitively; the target is the most used name (shorter on a tie).
- **Only suggestions:** the page lists them above all ingredients; "Zusammenführen" opens the usual merge dialog with the names selected, ✕ hides a suggestion on this device (`localStorage`, keyed by the names, so a changed group shows again).
- No LLM: deterministic, free, works offline from the API key.

## Consequences

- Misses synonyms (Möhre / Karotte, Lauchzwiebel / Frühlingszwiebel); those stay manual.
- Some odd suggestions remain possible ("Salz" / "Salz und Pfeffer"); hiding them is one tap.
