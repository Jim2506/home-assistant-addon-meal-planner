# 0001: Build a custom add-on instead of using Mealie/Tandoor

- **Status:** accepted; re-evaluated and confirmed in [0006](0006-continue-custom-addon.md)
- **Date:** 2026-12 (initial project)

## Context

The household uses the app "was kann ich essen": import recipes from Instagram links, organize them in collections, plan them in a weekly planner and generate a shopping list. The goal is the same feature set inside Home Assistant, because HA is reachable on the go and the shopping list can be checked off while shopping. It should appear as its own tab in the HA navigation.

Hard requirements: **Instagram import** and **German language** (including ingredients).

## Options

- **Mealie:** no Instagram import; ingredients come out in English. Rejected.
- **Tandoor:** not evaluated at the time of the decision.
- **Custom HA add-on with ingress panel:** full control over Instagram import and German output; small scope.

## Decision

Build a custom HA add-on with an ingress sidebar panel.

## Consequences

- We own import reliability (Instagram changes, scraping tools), see [0004](0004-import-pipeline.md).
- Needs an Anthropic API key and has per-import API cost.
- Feature scope stays deliberately small: collections, planner, shopping list.
