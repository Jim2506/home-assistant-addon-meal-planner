# 0005: Tech stack

- **Status:** accepted; frontend structure revised by [0012](0012-frontend-modules.md)
- **Date:** 2026-12 (initial project)

> The original discussion of this choice was not recorded; the rationale below is reconstructed from the code.

## Decision

- **Backend:** Python 3.12, FastAPI, uvicorn, single process. Python because the import tooling (yt-dlp, instaloader, Anthropic SDK) is Python.
- **Storage:** SQLite in `/data`, no ORM. One small household, so no server database is needed, and `/data` is covered by HA backups.
- **Frontend:** one static `index.html` with vanilla JS, no build step, mobile-first, dark-mode aware.
- **HA integration:** add-on with ingress panel (own sidebar tab, HA handles auth), not a custom integration/Lovelace card.
- **Multi-device sync:** polling every 5 s on the shopping tab instead of WebSockets/SSE. That's simple and enough for a few phones.
- **Base image:** `python:3.12-slim` (multi-arch: amd64, aarch64) instead of HA base images with `BUILD_FROM`.

## Consequences

- Very small codebase; easy to change.
- No offline support: the shopping list needs a connection to HA.
- Polling causes a request every 5 s per open shopping tab.
