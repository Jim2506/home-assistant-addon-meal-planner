# 0025: Versioned schema migrations

- **Status:** accepted
- **Date:** 2026-12-18
- **Supersedes:** the `ensure_column()`-only schema changes used since [0007](0007-per-recipe-shopping-list.md) (also [0017](0017-recipe-rating.md))

## Context

Schema changes were `ensure_column()` calls at startup: fine for adding columns, but renames, data changes or new indexes had no place, there was no record of what a database had been through, and a downgraded add-on would run against a schema it doesn't know.

## Decision

- **`PRAGMA user_version`** holds the number of applied migrations.
- **`MIGRATIONS` in `main.py`**: an ordered tuple of `(name, step(connection))`. `migrate()` (from `init_db()` at startup) runs the missing ones in order; each step and its version bump are one explicit transaction (`isolation_level=None` + `BEGIN IMMEDIATE`, because Python's sqlite3 would otherwise autocommit DDL). A failing step rolls back and stops the start.
- **Append only**: released migrations are never changed, removed or reordered. `SCHEMA` keeps the tables as they were before migration 1 (plus new tables), so fresh and old databases go through the same steps.
- The former `ensure_column()` calls are migrations 1–4. They stay idempotent, since old databases may have some of those columns already; later migrations needn't be.
- **Backup before migrating** a database with recipes: `meal_planner.db.before-vN.bak` next to it (SQLite backup API), overwritten by the next migration to the same version.
- **A database newer than the add-on** (downgrade) stops the start with an error in the log instead of running on an unknown schema.

## Consequences

- Renames, data fixes and indexes can be shipped as migrations.
- `/data` holds one more file per schema version; it is included in HA backups.
