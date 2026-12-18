# 0021: Keep yt-dlp current at runtime

- **Status:** accepted
- **Date:** 2026-12-18
- **Extends:** [0004](0004-import-pipeline.md)

## Context

Instagram changes its pages often; yt-dlp follows within days. The add-on installs yt-dlp when HA builds the image, so a fix only arrived with the next add-on version, and Instagram imports failed until then.

## Decision

- **`app/updater.py` upgrades yt-dlp with pip inside the running container**: 30 s after start, then every 24 h (`keep_ytdlp_current`, an asyncio task started in `main.lifespan`). Only inside HA (`SUPERVISOR_TOKEN` set), so local runs and tests never touch the environment.
- **Option `update_ytdlp`** (default `true`) switches it off.
- The importer runs the `yt-dlp` command per import, so the new version is used from the next import on, no restart needed.
- Failures (no network, PyPI down) are logged as warnings and retried the next day; the installed version keeps working.
- Results go to the add-on log: "yt-dlp updated: A -> B" / "yt-dlp is up to date (B)".

## Consequences

- The upgrade is lost when the container is recreated (restart, add-on update) and redone 30 s later.
- The add-on runs code from PyPI that HA didn't build. Accepted: yt-dlp was already installed from PyPI unpinned at build time; this only moves the moment.
- Other dependencies stay at their build-time versions.
