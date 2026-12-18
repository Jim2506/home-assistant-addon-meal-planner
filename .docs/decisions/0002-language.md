# 0002: English code, German UI

- **Status:** accepted
- **Date:** 2026-12-18

## Context

The app is used by a German-speaking household; German output is a hard requirement ([0001](0001-custom-addon.md)). The developer prefers to work in English in code.

## Decision

- Code, identifiers, comments, docstrings, commit messages and developer docs are **English**.
- Everything a user sees is **German**: UI text, API error messages (they are displayed in the UI), add-on name/description/panel title, HA option labels (`translations/de.yaml`), `DOCS.md`, category and unit names.
- The LLM system prompt and tool schema stay **German**. They directly shape the extracted recipe, and German instructions keep ingredient names, units and steps in German, including translation of non-German captions.
- Internal identifiers are English even when the display name is German: folder/slug `meal_planner`, display name "Essensplaner". The slug was renamed from `essensplaner` before the first install (renaming later would orphan `/data`).

## Consequences

- Error strings raised in `importer.py` remain German although the module is otherwise English.
- Category names are both data and UI; they are German and must stay stable, since stored ingredients reference them.
