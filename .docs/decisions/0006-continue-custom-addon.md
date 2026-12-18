# 0006: Continue the custom add-on (Mealie re-evaluated)

- **Status:** accepted
- **Date:** 2026-12-18
- **Revisits:** [0001](0001-custom-addon.md)

## Context

The requirements were restated as:

- a meal planner inside Home Assistant, usable on several devices, including as a shopping list in the store;
- recipe import **manually**, **from web pages** and **from Instagram**;
- adding recipes to a **weekly planner** and to the **shopping list**;
- German UI and German recipe content (from [0001](0001-custom-addon.md)).

The reference is the app currently in use ("was kann ich essen"): collections as an image grid, a weekly planner with per-recipe "add to shopping list", a shopping list grouped by category that shows how many recipes it covers, plus price features.

Since 0001, Mealie v3.13.0 lists "social media video import (YouTube, TikTok, Instagram)" in its release notes: it downloads and transcribes the video and builds the recipe with OpenAI. Combined with web import, meal plans, store-ordered shopping lists and Mealie's HA integration (to-do lists and a meal-plan calendar in HA), Mealie now covers most requirements on paper. Tandoor still has no native Instagram import.

## Options

1. **Mealie (+ HA integration)**, optionally with a small bridge that pushes caption-based recipes from our importer into Mealie's API.
   - Open risks: German ingredient output of its AI import is unverified. It extracts from the **audio transcript**, while many German Instagram recipes keep the ingredients in the **caption**. It depends on OpenAI.
2. **Continue the custom add-on.**

A hands-on test of Mealie with real Instagram links was proposed but not done.

## Decision

Continue the custom add-on (option 2). Decided by the user on 2026-12-18.

The custom add-on keeps full control over the two hard requirements: caption-based Instagram extraction and German output. It also lets the UI follow the app the household already uses.

## Consequences

The feature set grows beyond the MVP. Planned work, in order, is tracked in [backlog.md](../backlog.md#roadmap):

1. **Shopping list per recipe**: shopping items are linked to the plan entries/recipes they come from, with an "add to list" action per planned recipe and a "for N recipes" summary. Supersedes [0003](0003-shopping-list-scope.md) once implemented. Do this before the first install so no data migration is needed.
2. **Import from web pages**: schema.org/JSON-LD via `recipe-scrapers` first, LLM extraction from page text as fallback.
3. **Manual recipe entry and editing** (also for fixing import errors).
4. **Shopping list in dead zones**: cache the list on the device and queue check-offs while offline.
5. **Collections grid** with "create collection", plus recipe search.
6. **Frontend restructure** into ES modules without a build step (possibly Lit), since a single file won't hold this UI.

Possible later: pushing the list into an HA to-do entity (Assist voice input, widgets), automatic plan suggestions, sharing.

Out of scope: supermarket prices/offers and product images, because there is no usable public data source.

If Instagram import becomes too costly to maintain, option 1 with the importer as a bridge into Mealie remains the fallback.
