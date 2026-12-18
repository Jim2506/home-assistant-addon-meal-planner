# 0012: Frontend as ES modules without a build step

- **Status:** accepted
- **Date:** 2026-12-18
- **Roadmap:** item 6 of [0006](0006-continue-custom-addon.md); revises the frontend part of [0005](0005-tech-stack.md)

## Context

The frontend was one `index.html` with about 200 dense lines of inline CSS and JavaScript, global functions and inline `onclick="…"` handlers. Escaping relied on remembering `esc()` at every interpolation. Four features had just been added; the next ones would make it unmaintainable. 0006 suggested ES modules, "maybe Lit".

## Options

1. **ES modules, keep render-to-string:** split by concern, no dependency, no build step; behaviour unchanged.
2. **Lit (vendored, no build):** reactive components, no focus loss on re-render; but every view would be rewritten, plus a vendored dependency to keep updated.
3. **A framework with a build step (Vite, …):** contradicts "no build step" in the add-on image and adds tooling for a small app.

## Decision

Option 1.

- **Files:** `index.html` (shell), `css/app.css`, `js/app.js` (entry), `js/core.js` (state, render, dialog, action dispatcher), `js/api.js`, `js/format.js` (escaping, `html` tag, formatting), `js/shopping-store.js` (offline cache and queue, no DOM), `js/views/{planner,collections,recipe,shopping}.js`.
- **`html` template tag:** escapes every interpolated value unless it is itself `html` (or `raw()`); arrays are joined; null/undefined/false render as nothing. Escaping is the default instead of something to remember.
- **Declarative actions instead of inline handlers** (modules have no globals): markup uses `data-act` (click), `data-change`, `data-input`, `data-enter` (Enter key) and `data-toggle` (`<details>`); arguments travel in `data-*` attributes. One delegated listener per event type calls the handler registered with `on(name, fn)`. The innermost element wins, so buttons inside clickable cards need no `stopPropagation`. Handler errors are shown as an alert (German messages from the API).
- Views register themselves with `registerView(tab, fn)`; `app.js` only imports them.
- **Serving:** `.js` is explicitly mapped to `text/javascript` (some platforms map it to `text/plain`, which browsers refuse for modules). All non-API responses get `Cache-Control: no-cache`, so phones revalidate and never mix cached modules from an older add-on version with new ones.
- **Safety net:** the behaviour was pinned by browser tests before the split (`tests/test_ui.py`, opt-in `pytest -m ui`) and verified unchanged after it. `tests/test_frontend.py` checks statically that modules are served correctly, relative imports resolve, every action used in markup has a handler, and no inline `on…=` handlers remain.

## Consequences

- Re-rendering still replaces `innerHTML`; views must avoid redrawing inputs the user is typing in (search and shopping list already handle this). If that becomes a recurring problem, revisit Lit.
- Action names are global; `on()` throws on duplicates.
- Modern browser features are assumed (ES modules, `structuredClone`, `AbortSignal.timeout`, `||=`), which HA's companion apps and current browsers provide.
