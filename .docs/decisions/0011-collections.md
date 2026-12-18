# 0011: Collections as first-class objects, grid and search

- **Status:** accepted
- **Date:** 2026-12-18
- **Roadmap:** item 5 of [0006](0006-continue-custom-addon.md)

## Context

Collections ("Sammlungen") were a free-text field on recipes and shown as filter chips. A collection existed only while some recipe used its name, so it was impossible to create an empty one, rename one or delete one. The reference app shows collections as a grid of tiles with an image collage and a recipe count, plus "Sammlung erstellen" and a recipe search.

## Options

1. **`collection_id` foreign key on recipes:** clean relational model, but every recipe query, the import, the editor and existing data have to change.
2. **Registry table, recipes keep the name:** `collections(id, name UNIQUE COLLATE NOCASE)`; `recipes.collection` stays text. Minimal change to existing code and data.

## Decision

Option 2.

- `init_db()` registers the default "Unsortiert" and every collection name already used by recipes (oldest first), so existing databases migrate on startup.
- Saving, editing or importing a recipe calls `ensure_collection()`: unknown names are registered, known names are mapped to their **canonical spelling** (names are case-insensitive: "mittag" → "Mittag").
- `GET api/collections` returns id, name, recipe count and up to 3 newest thumbnails; "Unsortiert" first (hidden while empty), then creation order.
- Rename (`PUT`) updates the recipes' collection names in the same transaction; case-only renames are allowed; name clashes return 409. Delete moves the recipes to "Unsortiert". "Unsortiert" itself can't be renamed or deleted (400).
- **UI:** a 2-column grid with an "Alle Rezepte" tile first, the collections, and a dashed "Sammlung erstellen" tile. A collection view has back (‹) and a ⋯ menu (Umbenennen, Löschen). New recipes and imports default to the collection currently open.
- **Search** runs client-side over the already loaded recipes, matching title and ingredient names; it replaces the grid while there is search text, and only the results container is redrawn, so typing isn't interrupted.

## Consequences

- One recipe belongs to exactly one collection.
- `recipes.collection` and `collections.name` must stay in sync; all writes go through `ensure_collection()` or the rename/delete endpoints.
- Client-side search is fine for hundreds of recipes; a much larger library would need a server-side search endpoint.
