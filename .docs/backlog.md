# Backlog

## Roadmap

From [decision 0006](decisions/0006-continue-custom-addon.md), in order:

1. [x] **Shopping list per recipe**: done, see [0007](decisions/0007-per-recipe-shopping-list.md).
2. [x] **Web page import**: done, see [0008](decisions/0008-web-page-import.md).
3. [x] **Manual recipe entry and editing**: done, see [0009](decisions/0009-recipe-editor.md).
4. [x] **Offline-tolerant shopping list**: done, see [0010](decisions/0010-offline-shopping-list.md).
5. [x] **Collections grid** with "create collection"; recipe search: done, see [0011](decisions/0011-collections.md).
6. [x] **Frontend restructure** into ES modules, no build step: done, see [0012](decisions/0012-frontend-modules.md).

Later: HA to-do sync (Assist voice, widgets), automatic plan suggestions, sharing.
Out of scope: prices/offers, product images.

## Known limitations

Roughly by priority.

## Import reliability

- **yt-dlp is frozen at image build time.** Instagram extraction breaks regularly; updates only arrive with a version bump. Consider `yt-dlp -U` at container start.
- **instaloader without login can stall** for minutes on rate limits. Lower `max_connection_attempts` or drop it. It also ignores the Instagram login (session ID / cookies).
- **Redirects go unnoticed:** a recipe site redirecting a dead link to another recipe imports that other recipe; `source_url` keeps the entered URL. Store the final URL and/or show it before saving.
- **JavaScript-only or bot-protected pages** can't be fetched; only pasting the text helps.
- **Recipes with fewer than 3 ingredients are rejected** (`importer.import_one`). Could become a warning.

## Recipes

- No photo upload; manually created recipes have no thumbnail.
- A recipe belongs to exactly one collection.
- Unknown servings silently default to 2 on import; fixable in the editor, but not flagged in the UI.
- Ingredient name field in the editor is still fairly narrow on small phones.
- No sorting or filtering by rating (e.g. "Beste zuerst" in a collection).

## Shopping list

- Ingredient names are merged only on exact (case-insensitive) match. New imports reuse existing names ([0015](decisions/0015-ingredient-names.md)), but recipes imported earlier or typed in by hand can still differ ("Zwiebel" / "Zwiebeln"). The "Zutaten" page merges them by hand ([0016](decisions/0016-merge-ingredients.md)); there are no automatic suggestions for similar names.
- Variants moved to the note ("light") aren't shown on the shopping list.
- Merging an ingredient with and without amount loses the "n.B." hint.
- Servings of a list entry are copied when added; there is no UI to change them afterwards.
- Offline: the app can't be opened without a connection to HA (ingress); an item added offline can appear twice if the response was lost; conflicting offline checks are last-write-wins.

## Engineering

- Browser tests (`pytest -m ui`) cover the main flows but not every dialog. Live tests (`pytest -m live`) don't run in CI.
- Only additive migrations (`ensure_column()` in `main.py`); no versioned migrations for renames or data changes.
- `requirements.txt` is unpinned (reproducibility vs. fresh yt-dlp).
