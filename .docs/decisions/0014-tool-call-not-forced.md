# 0014: Ask for the save_recipe call instead of forcing it

- **Status:** accepted
- **Date:** 2026-12-18
- **Amends:** [0004](0004-import-pipeline.md) (step 2, forced tool call)

## Context

0004 forced the `save_recipe` tool with `tool_choice: {"type": "tool"}`. Current models think by default, and the API rejects forced tool use (`"tool"` and `"any"`) for them: the first real import failed with `400 tool_choice: type "tool" and "any" are not supported for this model`.

## Decision

- `tool_choice: {"type": "auto", "disable_parallel_tool_use": true}`. The system prompt and the tool description tell the model to answer only with exactly one `save_recipe` call, also when no recipe is found (`recipe_found: false`).
- `max_tokens` raised from 4,000 to 16,000, because thinking tokens count against it.
- If the model still answers with text only, the error shows the start of that text, so the reason is visible in the UI.
- Not chosen: structured outputs (`output_config.format`). They would also work without a tool, but they constrain the JSON schema further and couldn't be tested against the live API at the time; the tool schema is unchanged this way.

## Consequences

- Works for models with and without thinking; the model choice stays a free option.
- A model may in rare cases skip the call; that surfaces as "Modell hat kein Rezept geliefert: …" and the import can be retried.
