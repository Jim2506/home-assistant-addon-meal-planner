# 0031: Today's and tomorrow's meals as HA sensors

- **Status:** accepted
- **Date:** 2026-12-18

## Context

The plan was only visible inside the add-on. Dashboards, voice assistants and automations ("what's for dinner?", a morning notification) need it as HA state.

## Decision

- Inside HA (with `SUPERVISOR_TOKEN`), `app/ha_sensors.py` writes `sensor.essensplaner_heute` and `sensor.essensplaner_morgen` via `POST /api/states/<entity>` of the Supervisor's Core API (`homeassistant_api: true`, already needed for 0018/0022).
- State: the titles of the day's meals, joined with ", " (cut to HA's 255 characters), or "Nichts geplant". Attributes: `date`, `meals` (title, meal slot, servings, leftover), `count`, `friendly_name`, `icon`.
- Written at start, after every change to the plan or recipes (the middleware wakes the loop), and every 10 minutes, which also moves "heute" to the next day after midnight. Failures are logged and retried at the next turn.
- Option `plan_sensors` (default on) switches it off.

## Consequences

- States written this way are not registered entities: no unique ID, can't be renamed in the UI, and they disappear on an HA restart until the add-on writes them again (at the latest 10 minutes later).
- A real integration (custom component) would fix that, but means a second thing to install; not worth it for two sensors.
