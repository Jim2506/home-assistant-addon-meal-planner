# 0022: Two-way sync with a Home Assistant to-do list

- **Status:** accepted
- **Date:** 2026-12-18
- **Extends:** [0003](0003-shopping-list-scope.md), [0010](0010-offline-shopping-list.md)

## Context

The shopping list lived only inside the add-on's panel. HA's own to-do lists are what Assist ("Füge Milch zur Einkaufsliste hinzu"), dashboard cards, phone widgets and automations use. An add-on can't create a to-do entity of its own (that needs an integration), but it can use an existing one through HA's API.

## Decision

- **Option `todo_entity`** (e.g. `todo.einkaufsliste`, a "Local To-do" list the user creates). Empty: no sync.
- **`app/todo_sync.py`** runs in the add-on (only inside HA): every 15 s, and right after any successful non-GET API request (middleware in `main.py` calls `todo.changed()`).
- **Through the REST API** (`http://supervisor/core/api/services/todo/...`, Supervisor token): `get_items` with `?return_response`, `add_item`, `update_item`, `remove_item`. REST instead of the WebSocket used for the share listener because reading needs a service response; a plain request is simpler than request/response matching on the socket.
- **Matched by name**, case ignored, one HA item per row of the app's list (same grouping as the frontend: all units of a name are one row). The quantity and notes go into the HA item's description ("50 g + 2 EL · weich").
- **Three-way merge** with the state of the last sync, stored per name in the table `todo_sync`:
  - checked on one side → checked on the other; both changed differently → the add-on wins;
  - new in HA and open → manual item here (skipped if the name already exists, so a retried round can't duplicate);
  - gone here (cleared, recipe taken off the list, list emptied) → removed in HA;
  - gone in HA → done here, and not added to HA again until it is needed again (unchecked here);
  - done items are not pushed to HA; completed HA items that were never ours are left alone.
- Errors (HA restarting, wrong entity) are logged once until the sync works again.

## Consequences

- Assist, widgets and automations see the shopping list; items added by voice land in the app within 15 s.
- Use a dedicated list: open items already in it are taken over as manual items on the first sync.
- Renaming an item in HA looks like remove + add.
- Offline changes in the app reach HA once they have reached the add-on.
