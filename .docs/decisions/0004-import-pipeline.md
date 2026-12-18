# 0004: Recipe import pipeline

- **Status:** accepted
- **Date:** 2026-12 (pipeline), 2026-12-18 (caption precedence, cookies option)
- **Extended by:** [0008](0008-web-page-import.md) (web pages)

## Context

Instagram has no public API for post captions, and fetching without login is increasingly blocked. Captions are free text in any language, often with hashtags, ads, or "recipe in the comments".

## Decision

1. **Fetch the caption** with several methods in order; the first one returning ≥ 40 characters wins:
   `yt-dlp --dump-single-json` → `instaloader` → page HTML `og:description`/`og:image`.
2. **Extract** with the Anthropic Messages API using a forced tool call (`save_recipe`) with a JSON schema: fixed unit and category enums, `recipe_found` + `missing_reason` for posts without a recipe. The prompt forbids inventing ingredients and translates to German.
3. **Validate:** reject when `recipe_found` is false or fewer than 3 ingredients were recognized.
4. **Thumbnail** is downloaded once and stored under `/data/thumbs/` because Instagram image URLs expire.
5. **Pasted caption wins over the link.** If the user pastes the caption (typically after the link failed), it is used directly; the link is only stored as source and tried once via HTML for a thumbnail.
6. **Optional cookies:** the `instagram_cookies` option points to a Netscape `cookies.txt` (e.g. under `/share`) and is passed to yt-dlp.

The model is configurable (`model` option, default `claude-sonnet-5-5`).

## Consequences

- Import can take up to about a minute (yt-dlp timeout 90 s plus fallbacks plus LLM).
- Reliability depends on yt-dlp's Instagram extractor; see backlog for update strategy.
- `importer.py` doubles as a CLI (`python -m app.importer`) for testing links in batch.
