# 0008: Import from recipe web pages

- **Status:** accepted
- **Date:** 2026-12-18
- **Roadmap:** item 2 of [0006](0006-continue-custom-addon.md); extends [0004](0004-import-pipeline.md)

## Context

Besides Instagram, recipes should be importable from any recipe web page (Chefkoch, blogs, …). Most recipe sites embed schema.org `Recipe` data (JSON-LD or microdata). 0006 planned "`recipe-scrapers` first, LLM as fallback".

## Decision

- **Routing** in `import_one()`: pasted text wins (unchanged); Instagram hosts use the caption pipeline from 0004; **every other http(s) URL** goes to `fetch_web()`.
- `fetch_web()` downloads the page once, then:
  1. **schema.org first:** `recipe-scrapers` (`scrape_html(..., supported_only=False)`, i.e. generic schema.org mode for any site). Title, yield, ingredient lines and steps are rendered into a compact plain-text block.
  2. **Fallback:** the page's visible text (scripts, styles, nav, footer, aside and forms removed), capped at 20,000 characters.
- **Both paths still go through the LLM** (`extract_recipe`), unlike the "LLM only as fallback" plan. schema.org ingredients are plain strings ("200 g rote Linsen"); we still need amount/unit/name split, unit normalisation, shopping categories and translation of non-German sites. The structured data just makes the model's input small and clean. One code path also keeps Instagram and web recipes consistent.
- The thumbnail comes from schema.org `image` or `og:image`, resolved against the page URL.
- The system prompt now covers web text and tells the model to take only the main recipe (ignore comments, ads, "more recipes").

## Consequences

- New dependency `recipe-scrapers` (pulls in `beautifulsoup4`, `extruct`, `lxml`); wheels exist for amd64 and aarch64.
- Pages rendered only by JavaScript or behind bot protection fail ("Seite enthält kaum Text" / "Seite nicht abrufbar"); pasting the text remains the workaround.
- Any http(s) URL can be fetched from inside the home network. Acceptable because only authenticated HA users reach the add-on.
- Redirects are followed silently; the stored `source_url` is the URL the user entered.
