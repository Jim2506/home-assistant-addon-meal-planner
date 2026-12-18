# Home Assistant Add-ons: Meal Planner

Home Assistant add-on repository containing **Essensplaner** (`meal_planner/`): import recipes from Instagram links, recipe web pages or pasted text, plan them in a weekly planner, and generate a shopping list that can be checked off on the go via the HA sidebar.

The UI is German; code and developer docs are English. See [CLAUDE.md](CLAUDE.md) for conventions and [.docs/](.docs/README.md) for architecture and decisions.

## Installation

1. Settings → Add-ons → Add-on Store → ⋮ → Repositories → add this repository's URL
2. Install "Essensplaner"
3. On the "Configuration" tab, enter the Anthropic API key and start the add-on
4. Enable "Show in sidebar"

## Updates

After changing the add-on, bump `version` in [meal_planner/config.yaml](meal_planner/config.yaml), push, and check for updates in the add-on store. Without a version bump Home Assistant does not rebuild the image.
