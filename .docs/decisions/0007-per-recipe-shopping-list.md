# 0007: Per-recipe shopping list

- **Status:** accepted
- **Date:** 2026-12-18
- **Supersedes:** [0003](0003-shopping-list-scope.md)
- **Roadmap:** item 1 of [0006](0006-continue-custom-addon.md)

## Context

0003 rebuilt the shopping list from a date range of the plan. The reference app works per recipe instead: every planned meal has a cart button, and the list shows "Für N Rezepte". Users add or remove single meals, for example when something is cooked from leftovers or bought elsewhere.

## Decision

- New table `shopping_recipes(id, plan_id UNIQUE NULL, recipe_id, servings)`: the recipes that are on the list. A plan entry can be on the list at most once; recipes can also be added without a plan entry (from the collections), then `plan_id` is NULL and the same recipe may appear several times.
- The list is driven by `shopping_recipes`: derived items (`manual=0`) are **recomputed** by `rebuild_list()` whenever a recipe is added or removed, including when a plan entry or recipe is deleted. Manual items are never touched.
- Checked state carries over per `(lowercased name, unit)`, **unless the required amount grew**: then the item is unchecked again, because the newly added recipe needs more than what was already bought. A smaller or equal amount keeps the check.
- "Clear checked" deletes checked manual items and **hides** checked derived items (`shopping.cleared=1`), so a rebuild doesn't bring them back. They reappear only if more is needed (same rule as above) or after the source recipe is removed and added again.
- "Woche auf die Einkaufsliste" in the planner adds all plan entries of the displayed week that aren't on the list yet; in the current week only from today on. This replaces "Einkaufsliste erstellen".
- "Liste leeren" removes all recipes and items, manual ones included.

## Consequences

- Additive operations: navigating weeks and adding never loses items, which was the problem 0003 worked around.
- Servings are copied into `shopping_recipes` when added. Changing a plan entry's servings later (not possible in the UI yet) would not update the list.
- `rebuild_list()` rewrites all derived rows, so item ids change on every add/remove. The frontend always re-renders from the server, so this is fine; a future offline queue (roadmap item 4) must key check-offs by `(name, unit)` instead of id, or tolerate stale ids.
- First schema migration: `ensure_column()` adds `shopping.cleared` to existing databases.
