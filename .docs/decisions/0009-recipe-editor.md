# 0009: Manual recipe entry and editing

- **Status:** accepted
- **Date:** 2026-12-18
- **Roadmap:** item 3 of [0006](0006-continue-custom-addon.md)

## Context

Recipes must be enterable by hand, and imported recipes need fixing when the LLM gets something wrong (amount, unit, category, servings).

## Options for ingredient entry

1. **Structured rows** (amount, unit, name, category, note): exact, no parsing, no LLM; more tapping on a phone.
2. **Free text, one ingredient per line**, parsed locally: fast to type, but amount/unit parsing is fragile and categories can't be guessed locally.
3. **Free text, parsed by the LLM:** already exists as "paste text" in the import dialog.

## Decision

- **One structured editor** (option 1) for both creating and editing. It produces exactly the ingredient shape the importer produces, so manual and imported recipes are interchangeable.
- The fast path for longer recipes stays option 3: paste text into the import dialog. The import dialog offers "Manuell eingeben" next to "Importieren".
- Units and categories come from `GET api/meta` (the lists in `importer.py`), so there is a single source of truth.
- Amount input accepts German decimal comma and simple fractions (`1,5`, `1/2`).
- Steps are edited as a textarea, one step per line.
- `POST api/recipes` creates, `PUT api/recipes/{id}` replaces title, servings, collection, source URL, ingredients and steps; the thumbnail is kept. An update rebuilds the shopping list, since a recipe on the list may have changed.
- **Validation errors are German:** a global `RequestValidationError` handler turns FastAPI's English messages into `Ungültige Eingabe: <German field path>`, e.g. `Zutaten 1. Einheit`. The editor also validates client-side with German messages.

## Consequences

- No photo upload yet: manually created recipes have no thumbnail.
- Editing a recipe on the shopping list re-applies the check-carry-over rule from [0007](0007-per-recipe-shopping-list.md).
- New request fields need an entry in `FIELD_LABELS` in `main.py`, or the error shows the English field name.
