# 0019: Visual system following the Home Assistant theme

- **Status:** accepted
- **Date:** 2026-12-18
- **Extends:** [0012](0012-frontend-modules.md)

## Context

The UI used emojis and text characters as icons (🛒, ✕, ‹, ★), one generic button style, fixed light colors and small tap targets. Inside HA it looked like a foreign page: other colors, no dark mode, other icons. The user asked to make it look like it belongs in Home Assistant. Screen layouts are a separate, later step.

## Decision

- **Colors come from HA's theme.** The ingress iframe is same-origin with the HA frontend, so `js/theme.js` reads HA's theme variables (`--primary-color`, `--primary-background-color`, `--card-background-color`, `--primary-text-color`, `--secondary-text-color`, `--divider-color`, `--error-color`, …) from `window.parent.document.documentElement`, copies them onto our `<html>` and sets `data-theme="dark"|"light"` from the background's brightness. A `MutationObserver` follows theme switches without reload. `app.css` uses only these variables; its fallbacks are HA's default theme, dark under `prefers-color-scheme: dark`, so it also looks right outside HA (local dev, tests).
- **Icons are Material Design Icons**, the set HA uses: the needed SVG paths are copied into `js/icons.js` (`icon(name)` returns inline SVG in the current text color; Apache-2.0). No emojis or text characters as icons. Icon-only buttons have `aria-label`.
- **Three button types:** `.btn` (filled, primary color: one main action per screen or dialog), `.btn.secondary` (tonal), `.icon-btn` (round, 44 px tap target). `.btn.danger` for destructive text buttons. Dialog buttons sit in `.actions`, main action last.
- **Bottom navigation** with icon and label, the active tab gets a tinted pill.
- **Lists in cards** (`.list`) with row separators; shopping list with large round checks on the left, quantity right-aligned, done items faded; the add field sticks above the navigation (`.bar`).
- Derived colors use `color-mix()` on the theme's primary color (`--tint`).

## Consequences

- Changing HA's theme (or light/dark mode) changes the add-on immediately.
- New icons must be added to `icons.js` by name; `tests/test_frontend.py` checks every used name exists.
- Roboto isn't loaded inside the iframe; the app uses HA's font variable if set, else the system font.
- `color-mix()` needs a current browser (HA's frontend needs one too).
