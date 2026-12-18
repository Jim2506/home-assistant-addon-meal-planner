# 0017: Recipe rating

- **Status:** accepted
- **Date:** 2026-12-18

## Context

With more imported recipes, the household wants to remember which ones were worth cooking again.

## Decision

- **One 1–5 star rating per recipe for the household**, no per-person ratings: the add-on doesn't distinguish HA users (ingress gives no user identity to the app), and one shared opinion matches how the planner and list are shared.
- Column `recipes.rating INTEGER` (NULL = not rated), added via `ensure_column()`.
- Set with `PUT api/recipes/{id}/rating {rating: 1..5 | null}`, separate from `PUT api/recipes/{id}` so saving in the editor never resets it. Recipes from the API include `rating`.
- UI: five stars in the recipe detail (also when opened from the planner, i.e. right after cooking); tapping the current rating removes it. Rated recipes show their stars on the recipe cards.

## Consequences

- No sorting or filtering by rating yet (see backlog).
- The detail dialog gives initial focus to the title, so the first star doesn't show a focus ring.
