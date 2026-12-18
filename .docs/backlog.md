# Backlog

## Roadmap

From [decision 0006](decisions/0006-continue-custom-addon.md), in order:

1. [x] **Shopping list per recipe**: done, see [0007](decisions/0007-per-recipe-shopping-list.md).
2. [ ] **Web page import**: `recipe-scrapers` (schema.org/JSON-LD), LLM fallback on page text.
3. [ ] **Manual recipe entry and editing.**
4. [ ] **Offline-tolerant shopping list**: local cache, queued check-offs.
5. [ ] **Collections grid** with "create collection"; recipe search.
6. [ ] **Frontend restructure** into ES modules, no build step (maybe Lit).

Later: HA to-do sync (Assist voice, widgets), automatic plan suggestions, sharing.
Out of scope: prices/offers, product images.

## Known limitations

Roughly by priority.

## Import reliability

- **yt-dlp is frozen at image build time.** Instagram extraction breaks regularly; updates only arrive with a version bump. Consider `yt-dlp -U` at container start.
- **instaloader without login can stall** for minutes on rate limits. Lower `max_connection_attempts` or drop it. It also ignores the cookies option.
- **LLM edge cases:** `extract_recipe` raises a bare `StopIteration` if no tool call is returned, and doesn't check `stop_reason == "max_tokens"` (truncated recipe).
- **Recipes with fewer than 3 ingredients are rejected** (`importer.import_one`). Could become a warning.

## Recipes

- No editing of imported recipes (fixing wrong LLM extraction, moving to another collection).
- Unknown servings silently default to 2; not visible in the UI.

## Shopping list

- Ingredient names are merged only on exact (case-insensitive) match: "Zwiebel" and "Zwiebeln" stay separate.
- Merging an ingredient with and without amount loses the "n.B." hint.
- Servings of a list entry are copied when added; there is no UI to change them afterwards.

## Engineering

- No automated tests.
- Only additive migrations (`ensure_column()` in `main.py`); no versioned migrations for renames or data changes.
- `requirements.txt` is unpinned (reproducibility vs. fresh yt-dlp).
