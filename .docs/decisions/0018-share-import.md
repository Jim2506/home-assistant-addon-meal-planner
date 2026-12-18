# 0018: Import links shared to Home Assistant

- **Status:** accepted
- **Date:** 2026-12-18
- **Extends:** [0004](0004-import-pipeline.md)

## Context

Other recipe apps appear in Instagram's share sheet and import with one tap. An add-on can't register its own share target, but the HA Companion app (Android and iOS) is one: sharing to "Home Assistant" fires a `mobile_app.share` event with the shared `url`/`text` (Android also `subject`, iOS `entered`).

## Decision

- **The add-on listens itself** (`app/share.py`), no user automation: `homeassistant_api: true` in `config.yaml`; at startup, if `SUPERVISOR_TOKEN` is set (i.e. running under HA), `main.lifespan` starts `ShareListener`, which connects to `ws://supervisor/core/websocket`, authenticates and subscribes to `mobile_app.share`. It reconnects every 30 s after errors (HA restart).
- **Only shares containing an http(s) link** are imported (first link in `url`, `text`, `subject`, `entered`); other shares to HA, e.g. for the user's own automations, are ignored.
- The import is the same as the dialog's (`main.import_and_store`, run in a thread): collection "Unsortiert", Instagram login, known ingredient names.
- **Result as a persistent notification in HA** (`persistent_notification.create`, German): "Rezept „…“ importiert." or the error with the link and the hint to paste the text instead.
- **No push to the phone** (user decision): the event doesn't reliably identify the sending device, and a push to a fixed phone would be wrong for the other household members.
- New dependency `websockets`.

## Consequences

- Works from any app that shares a link (Instagram, browser, Chefkoch app).
- Shares sent while the add-on is stopped or restarting are lost; HA doesn't queue events.
- The share sheet entry is named "Home Assistant", not "Essensplaner".
- The add-on now has access to HA's API (shown in the add-on's security rating).
