# 0003: Shopping list scope

- **Status:** superseded by [0007](0007-per-recipe-shopping-list.md)
- **Date:** 2026-12-18

## Context

Originally "Einkaufsliste erstellen" rebuilt the list from the displayed week only, after deleting all generated items. Generating for next week therefore wiped this week's remaining items. The rebuild was also not atomic.

## Decision

- `POST api/shopping/generate` takes an explicit range `{start, end}` (end exclusive).
- The frontend sends **start = today** and **end = end of the displayed week**. For a week fully in the past it sends that week.
- Generated items (`manual=0`) are replaced; manual items (`manual=1`) are kept. Checked state carries over by `(lowercased name, unit)`.
- The whole rebuild runs in one SQLite transaction.

## Consequences

- Planning ahead and generating for a future week includes the rest of the current week, which matches shopping once for "everything until then".
- There is still only one shopping list; no per-week lists.
- Items cleared via "clear checked" reappear on the next regeneration (see backlog).
