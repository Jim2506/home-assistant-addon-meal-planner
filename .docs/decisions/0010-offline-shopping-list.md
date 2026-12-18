# 0010: Shopping list that survives dead spots

- **Status:** accepted
- **Date:** 2026-12-18
- **Roadmap:** item 4 of [0006](0006-continue-custom-addon.md)

## Context

The shopping list is used in supermarkets, where reception is often poor. Until now every check-off was a request; without a connection nothing worked and the UI showed error popups.

Home Assistant limits what "offline" can mean: the page is served through HA ingress inside the HA frontend, so it **cannot be opened** without a connection to HA, and a service worker is not an option (ingress path, HA session). What we can do is keep an **already open** list working and keep unsent changes safe across a reload.

## Decision

- **Cache:** every successful `GET api/shopping` is stored in `localStorage` (`meal_planner.shop`). The shopping tab renders from cache + pending queue, so it shows instantly, with or without connection.
- **Queue:** check-offs, added items and "clear checked" are appended to a persistent queue (`meal_planner.queue`), applied to the displayed list immediately, and replayed **in order** by `flush()`. The queue survives closing the app; it is flushed on the next start.
- **Addressing:** check-offs use the new `POST api/shopping/check {name, unit, checked}` instead of item ids, because `rebuild_list()` reassigns ids (SQLite may even reuse an id for a different item, see [0007](0007-per-recipe-shopping-list.md)). Name match is case-insensitive, unit match exact; a check that matches nothing is not an error.
- **Connection detection:** requests time out after 8 s; network errors, timeouts and HA proxy/session statuses (401, 502, 503, 504) count as "offline". Other HTTP errors are real errors; a queued op the server rejects is dropped (logged to the console).
- **Freshness:** a server response that raced with a sent op is discarded and fetched again. Switching to the tab waits at most 1.5 s for fresh data before showing the cache. Polling every 5 s, returning to the app and the browser's `online` event trigger a sync.
- **Online-only actions:** removing a recipe from the list and "Liste leeren" change the list structure on the server; offline they show "Dafür ist eine Verbindung zu Home Assistant nötig." The planner and collections show a "Keine Verbindung" notice instead of error popups.
- **UI:** an orange banner says the app is offline and how many changes are waiting; items added offline are marked ⏳.

## Consequences

- Conflicts are last-write-wins per item in replay order: two phones that check/uncheck the same item offline end with whichever change reaches the server last.
- If a request reaches the server but its response is lost (timeout), the op is replayed: harmless for check-offs, but an added item can appear twice.
- Clearing checked items offline applies to whatever is checked on the server when the op is replayed, which matches the local view because earlier check-offs are replayed first.
- The cache is per browser/device and per HA origin; it is not cleared when switching HA users on the same device.
