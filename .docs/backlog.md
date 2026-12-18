# Backlog

## Roadmap

From [decision 0006](decisions/0006-continue-custom-addon.md), in order:

1. [x] **Shopping list per recipe**: done, see [0007](decisions/0007-per-recipe-shopping-list.md).
2. [x] **Web page import**: done, see [0008](decisions/0008-web-page-import.md).
3. [x] **Manual recipe entry and editing**: done, see [0009](decisions/0009-recipe-editor.md).
4. [x] **Offline-tolerant shopping list**: done, see [0010](decisions/0010-offline-shopping-list.md).
5. [x] **Collections grid** with "create collection"; recipe search: done, see [0011](decisions/0011-collections.md).
6. [x] **Frontend restructure** into ES modules, no build step: done, see [0012](decisions/0012-frontend-modules.md).

Later: sharing. (HA to-do sync: done, see [0022](decisions/0022-todo-sync.md); plan suggestions: done, see [0028](decisions/0028-multi-day-planning.md).)
Out of scope: prices/offers, product images.

## Known limitations

Roughly by priority.

## Import reliability

- **instaloader ignores the Instagram login** (session ID / cookies); it is only the fallback after yt-dlp.
- **JavaScript-only or bot-protected pages** can't be fetched; only pasting the text helps.

## Recipes

- A recipe belongs to exactly one collection (tags add cross-cutting groups).
- Cooking timers are per device: one started on the phone doesn't show on the tablet.

## Shopping list

- Ingredient names are merged only on exact (case-insensitive) match. New imports reuse existing names ([0015](decisions/0015-ingredient-names.md)), but recipes imported earlier or typed in by hand can still differ ("Zwiebel" / "Zwiebeln"). The "Zutaten" page merges them by hand ([0016](decisions/0016-merge-ingredients.md)); it suggests similar names and a small list of synonyms such as Möhre / Karotte ([0023](decisions/0023-ingredient-suggestions.md)).
- Preparation hints in the variant field of older recipes are moved only for known words (migration 10); others stay until fixed in the editor.
- Spoons are folded into grams only for ingredients with a known weight per spoon.
- Left-off ingredients are matched by name: renaming or merging an ingredient later doesn't carry the choice over.
- Offline: the app can't be opened without a connection to HA (ingress); an item added offline can appear twice if the response was lost; conflicting offline checks are last-write-wins.

## Home Assistant

- The plan sensors are plain states, not registered entities: no unique ID, gone after an HA restart until the add-on writes them again ([0031](decisions/0031-plan-sensors.md)).
- The thaw reminder goes by category (Tiefkühl, Fleisch & Fisch); it doesn't know what is actually frozen.

## Engineering

- Browser tests (`pytest -m ui`) cover the main flows but not every dialog. Live tests (`pytest -m live`) don't run in CI.
- Only direct dependencies are pinned ([0024](decisions/0024-pinned-dependencies.md)); transitive ones can still change on a rebuild.
