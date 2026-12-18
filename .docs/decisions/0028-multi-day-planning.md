# 0028: Several days, meal prep, moving and copying plans, suggestions

- **Status:** accepted
- **Date:** 2026-12-18

## Context

A recipe could be planned on several days only by repeating "+" per day, each entry counted fully on the shopping list. Cooking once for several days (meal prep) wasn't expressible; a meal couldn't be moved to another day; a good week couldn't be repeated; and choosing what to cook was left to browsing.

## Decision

- **Several days:** the plan dialog (from a recipe and from "+" in the planner) shows 14 days as toggle chips; `POST api/plan` accepts `days` (list) besides `day`. Each day is an ordinary entry with the given servings per day.
- **Meal prep:** with two or more days and "Meal Prep" ticked, the first day is the cook day with the servings of all days; the others are leftover entries (`plan.leftover_of` → cook day, migration 5). Leftovers have no cart chip, are skipped by "Woche auf die Einkaufsliste" and are rejected by `POST api/shopping/recipes` (400): only the cook day is shopped for. The planner shows "Reste vom Mo., 21.12." and "Meal Prep" on the cook day. Deleting a cook day turns its leftovers into ordinary meals.
- **Move / change:** a meal's ⋮ opens a dialog for day (four weeks around the shown week) and servings, plus "Entfernen" (undo keeps a leftover link if the cook day still exists). `PUT api/plan/{id}`. The shopping list keeps its own servings ([0007](0007-per-recipe-shopping-list.md)).
- **Copy last week:** an empty week offers "Vorwoche übernehmen" (`POST api/plan/copy` {source, target, days}); meal prep links within the copied range are kept. Undo deletes the copied entries.
- **"Was kochen wir?":** `GET api/plan/suggestions` ranks recipes not planned in the shown week and not cooked in the last 14 days by rating (unrated = 3 stars) × 10 plus days since last cooked / 3 (capped at 90; never cooked counts as 60). The dialog lists the top 6; a tap opens the plan dialog.

## Consequences

- Multi-day planning and leftovers need no change to the shopping list logic beyond skipping leftover entries.
- Suggestions are deterministic (same data, same list); no randomness or "skip" yet.
