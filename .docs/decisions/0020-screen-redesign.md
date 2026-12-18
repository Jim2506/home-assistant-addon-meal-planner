# 0020: Screen redesign: bottom sheets, in-app confirmations, undo

- **Status:** accepted
- **Date:** 2026-12-18
- **Extends:** [0019](0019-visual-system.md)

## Context

After the visual system (0019) the screens still had the old layout: the recipe detail ended in four equal buttons, every recipe card had a delete button next to it, removing a planned meal was immediate and final, the planner's cart icon didn't say what it did, and confirmations used the browser's `confirm()`/`alert()`, which look foreign inside HA and in the Companion app.

## Decision

- **Dialogs are bottom sheets on phones** (≤ 600 px: full width, docked to the bottom); on larger screens they stay centered. Long dialogs (recipe detail, editor) keep their main actions visible in a sticky footer (`.actions.sticky`).
- **Recipe detail:** picture over the full width with close and edit buttons on it, chips for servings, collection and source link, ingredient table with right-aligned amounts, numbered steps. Footer: **Einplanen** (main action) and **Einkaufsliste**; opened from the planner the footer is left out (the planner card has those actions).
- **Deleting a recipe moved into the editor** ("Rezept löschen"), with confirmation; cards have no delete button anymore.
- **In-app confirmations and messages:** `ask(message, {ok, danger})` in `core.js` (own `<dialog id="ask">`, resolves true/false) replaces `confirm()`; `toast(message, {action, run})` replaces `alert()` and shows errors. The snackbar is a `popover`; while a modal dialog is open it is moved into that dialog, because everything outside a modal dialog is inert.
- **Undo instead of asking** where it is cheap: removing a planned meal happens at once, the snackbar offers "Rückgängig", which plans the meal again (same day and servings) and puts it back on the shopping list if it was there. Checked items survive because the list keeps checked state by name and unit.
- **Planner:** compact day headers (weekday, date, "Heute" badge, +), cart toggle as a labeled chip ("Einkaufsliste" / "Auf der Liste"), week label with "Diese Woche" or a link back to it.
- **Placeholders:** recipes without a picture show the first letter of the title on a color derived from the title (`placeholder()` in `format.js`), also used for collection tiles without pictures.

## Consequences

- No native browser dialogs are left in the frontend; browser tests check `#ask` and `#toast` instead of `page.on("dialog")`.
- Undo re-creates the plan entry with a new id.
- The popover API needs Chrome 114, Safari 17 or Firefox 125.
