"""API tests: FastAPI TestClient against a temporary SQLite database, importer stubbed."""
import os
import sqlite3
from datetime import date, timedelta

import pytest

from app import importer, main

ONION = ("Zwiebel", 1, "Stk.", "Obst & Gemüse")
FLOUR = ("Mehl", 0.5, "kg", "Nudeln, Reis & Getreide")
MILK = ("Milch", 1, "l", "Milch, Käse & Eier")

TODAY = date.today()


def plan(client, recipe_id, day=TODAY, servings=None):
    return client.post("/api/plan", json={"day": day.isoformat(), "recipe_id": recipe_id, "servings": servings}).json()["id"]


def items(client):
    return {i["name"]: (i["amount"], i["unit"], i["checked"]) for i in client.get("/api/shopping").json()["items"]}


def item_id(client, name):
    return next(i["id"] for i in client.get("/api/shopping").json()["items"] if i["name"] == name)


def check(client, name, value=True):
    client.patch(f"/api/shopping/{item_id(client, name)}", json={"checked": value})


# --- Import -----------------------------------------------------------------------

FAKE_RECIPE = {"recipe_found": True, "title": "Suppe", "servings": None, "steps": ["Kochen"],
               "ingredients": [{"name": n, "amount": 1, "unit": "Stk.", "category": "Sonstiges"} for n in "ABC"],
               "thumbnail": None}


def test_import_stores_recipe_with_default_servings(client, monkeypatch):
    monkeypatch.setattr(importer, "import_one", lambda *a, **k: dict(FAKE_RECIPE))
    r = client.post("/api/recipes/import", json={"caption": "Text", "collection": "Mittag"})
    assert r.status_code == 200
    rec = client.get(f"/api/recipes/{r.json()['id']}").json()
    assert (rec["title"], rec["servings"], rec["collection"], len(rec["ingredients"])) == ("Suppe", 2, "Mittag", 3)
    assert rec["servings_guessed"] == 1  # the text didn't say


def test_guessed_servings_flag(client, monkeypatch):
    monkeypatch.setattr(importer, "import_one", lambda *a, **k: {**FAKE_RECIPE, "servings": 4})
    rid = client.post("/api/recipes/import", json={"caption": "Text"}).json()["id"]
    assert client.get(f"/api/recipes/{rid}").json()["servings_guessed"] == 0

    monkeypatch.setattr(importer, "import_one", lambda *a, **k: dict(FAKE_RECIPE))
    rid = client.post("/api/recipes/import", json={"caption": "Text"}).json()["id"]
    rec = client.get(f"/api/recipes/{rid}").json()
    client.put(f"/api/recipes/{rid}", json={k: rec[k] for k in ("title", "servings", "collection", "ingredients", "steps")})
    assert client.get(f"/api/recipes/{rid}").json()["servings_guessed"] == 0  # checked in the editor


def test_import_needs_url_or_caption(client):
    assert client.post("/api/recipes/import", json={}).status_code == 400


def test_import_error_is_returned_as_german_detail(client, monkeypatch):
    def fail(*a, **k):
        raise RuntimeError("kein Rezept im Text: Rezept in den Kommentaren")
    monkeypatch.setattr(importer, "import_one", fail)
    r = client.post("/api/recipes/import", json={"url": "https://www.instagram.com/p/x/"})
    assert r.status_code == 422
    assert r.json()["detail"].startswith("kein Rezept")


@pytest.fixture
def login_seen(client, monkeypatch):
    """Records which cookie file and note the import endpoint hands to the importer."""
    seen = {}
    monkeypatch.setattr(importer, "import_one", lambda url, caption, cookies, cookie_note=None, known_names=():
                        seen.update(cookies=cookies, note=cookie_note) or dict(FAKE_RECIPE))

    def post(**opts):
        monkeypatch.setattr(main, "OPTS", opts)
        assert client.post("/api/recipes/import", json={"url": "https://www.instagram.com/p/x/"}).status_code == 200
        return seen["cookies"], seen["note"]
    return post


def test_import_without_login_options(login_seen):
    assert login_seen() == (None, None)


def test_import_passes_existing_cookie_file(login_seen, tmp_path):
    (tmp_path / "cookies.txt").write_text("# Netscape")
    assert login_seen(instagram_cookies=str(tmp_path / "cookies.txt")) == (str(tmp_path / "cookies.txt"), None)


def test_import_names_missing_cookie_file(login_seen, tmp_path):
    cookies, note = login_seen(instagram_cookies=str(tmp_path / "missing.txt"))
    assert cookies is None
    assert note == f"Cookie-Datei {tmp_path / 'missing.txt'} nicht gefunden"


def test_session_id_becomes_cookie_file_and_wins(login_seen, tmp_path):
    (tmp_path / "cookies.txt").write_text("# Netscape")
    cookies, note = login_seen(instagram_sessionid=" 123%3Aabc ", instagram_cookies=str(tmp_path / "cookies.txt"))
    assert (cookies, note) == (main.SESSION_COOKIES, None)
    assert "\tsessionid\t123%3Aabc\n" in open(cookies, encoding="utf-8").read()


def test_invalid_session_id_is_named(login_seen):
    assert login_seen(instagram_sessionid="abc def") == (None, "Instagram-Session-ID ungültig")


def test_cleared_session_id_removes_cookie_file(login_seen):
    login_seen(instagram_sessionid="123")
    assert os.path.exists(main.SESSION_COOKIES)
    login_seen()
    assert not os.path.exists(main.SESSION_COOKIES)


def test_import_passes_known_ingredient_names(client, monkeypatch, make_recipe):
    make_recipe("A", ings=[("Knoblauch", 1, "Stk.", "Obst & Gemüse"), ONION, ("Schmelzkäse", 100, "g", "Milch, Käse & Eier")])
    make_recipe("B", ings=[("knoblauch", 2, "Stk.", "Obst & Gemüse"), ("Knoblauch ", 1, "TL", "Obst & Gemüse"), ONION])
    make_recipe("C", ings=[("Zwiebel", 2, "Stk.", "Obst & Gemüse")])
    seen = {}
    monkeypatch.setattr(importer, "import_one", lambda url, caption, cookies, cookie_note=None, known_names=():
                        seen.update(names=known_names) or dict(FAKE_RECIPE))
    client.post("/api/recipes/import", json={"caption": "Text"})
    # most frequent first, one spelling per name (the most used one), stripped
    assert seen["names"] == ["Zwiebel", "Knoblauch", "Schmelzkäse"]


def test_no_known_names_without_recipes(client, monkeypatch):
    seen = {}
    monkeypatch.setattr(importer, "import_one", lambda *a, known_names=(), **k: seen.update(names=known_names) or dict(FAKE_RECIPE))
    client.post("/api/recipes/import", json={"caption": "Text"})
    assert seen["names"] == []


# --- Recipes & plan ---------------------------------------------------------------

def test_recipe_detail_and_404(client, make_recipe):
    rid = make_recipe("A", ings=[ONION])
    assert client.get(f"/api/recipes/{rid}").json()["ingredients"][0]["name"] == "Zwiebel"
    assert client.get("/api/recipes/999").status_code == 404


def test_plan_validates_input(client, make_recipe):
    rid = make_recipe()
    assert client.post("/api/plan", json={"day": "kein-datum", "recipe_id": rid}).status_code == 422
    assert client.post("/api/plan", json={"day": TODAY.isoformat(), "recipe_id": 999}).status_code == 404
    assert client.post("/api/plan", json={"day": TODAY.isoformat(), "recipe_id": rid, "servings": 0}).status_code == 422
    assert client.get("/api/plan?start=nope").status_code == 422


def test_plan_defaults_to_recipe_servings_and_filters_range(client, make_recipe):
    rid = make_recipe(servings=3)
    plan(client, rid, TODAY)
    plan(client, rid, TODAY + timedelta(days=7))
    week = client.get(f"/api/plan?start={TODAY}&days=7").json()
    assert [(p["day"], p["servings"], p["list_id"]) for p in week] == [(TODAY.isoformat(), 3, None)]


def test_delete_recipe_cascades(client, make_recipe):
    rid = make_recipe(ings=[ONION])
    pid = plan(client, rid)
    client.post("/api/shopping/recipes", json={"plan_id": pid})
    thumb = os.path.join(main.THUMBS, f"{rid}.jpg")
    open(thumb, "wb").close()
    client.delete(f"/api/recipes/{rid}")
    assert client.get(f"/api/plan?start={TODAY}").json() == []
    assert client.get("/api/shopping").json() == {"recipes": [], "items": []}
    assert not os.path.exists(thumb)


# --- Shopping list ------------------------------------------------------------------

def test_add_plan_entry_scales_and_is_idempotent(client, make_recipe):
    pid = plan(client, make_recipe(servings=2, ings=[ONION, FLOUR]), servings=4)
    first = client.post("/api/shopping/recipes", json={"plan_id": pid}).json()["id"]
    assert client.post("/api/shopping/recipes", json={"plan_id": pid}).json()["id"] == first
    assert items(client) == {"Zwiebel": (2, "Stk.", 0), "Mehl": (1000, "g", 0)}
    assert client.get(f"/api/plan?start={TODAY}").json()[0]["list_id"] == first


def test_checked_items_are_unchecked_only_when_more_is_needed(client, make_recipe):
    a = make_recipe("A", 2, [ONION, FLOUR])
    b = make_recipe("B", 2, [ONION, MILK])
    client.post("/api/shopping/recipes", json={"plan_id": plan(client, a)})
    check(client, "Zwiebel")
    check(client, "Mehl")
    client.post("/api/shopping/recipes", json={"plan_id": plan(client, b)})
    assert items(client) == {"Zwiebel": (2, "Stk.", 0), "Mehl": (500, "g", 1), "Milch": (1000, "ml", 0)}


def test_removing_a_recipe_keeps_checks(client, make_recipe):
    a = make_recipe("A", 2, [ONION])
    b = make_recipe("B", 2, [ONION])
    client.post("/api/shopping/recipes", json={"plan_id": plan(client, a)})
    lb = client.post("/api/shopping/recipes", json={"plan_id": plan(client, b)}).json()["id"]
    check(client, "Zwiebel")
    client.delete(f"/api/shopping/recipes/{lb}")
    assert items(client) == {"Zwiebel": (1, "Stk.", 1)}


def test_clear_checked_hides_derived_and_deletes_manual(client, make_recipe):
    a = make_recipe("A", 2, [ONION, FLOUR])
    client.post("/api/shopping/recipes", json={"plan_id": plan(client, a)})
    client.post("/api/shopping", json={"name": "Brot"})
    check(client, "Mehl")
    check(client, "Brot")
    client.delete("/api/shopping/checked")
    assert items(client) == {"Zwiebel": (1, "Stk.", 0)}
    # a rebuild (another recipe without flour) must not bring the flour back
    client.post("/api/shopping/recipes", json={"plan_id": plan(client, make_recipe("B", 2, [ONION]))})
    assert "Mehl" not in items(client)
    # ... but needing more flour does
    client.post("/api/shopping/recipes", json={"plan_id": plan(client, a)})
    assert items(client)["Mehl"] == (1000, "g", 0)


def test_manual_items_survive_rebuilds(client, make_recipe):
    client.post("/api/shopping", json={"name": "Kaffee"})
    lid = client.post("/api/shopping/recipes", json={"plan_id": plan(client, make_recipe(ings=[ONION]))}).json()["id"]
    client.delete(f"/api/shopping/recipes/{lid}")
    assert items(client) == {"Kaffee": (None, None, 0)}
    assert client.post("/api/shopping", json={"name": "  "}).status_code == 400


def test_range_adds_only_missing_plan_entries(client, make_recipe):
    rid = make_recipe(ings=[ONION])
    p1 = plan(client, rid, TODAY)
    plan(client, rid, TODAY + timedelta(days=1))
    plan(client, rid, TODAY + timedelta(days=10))
    client.post("/api/shopping/recipes", json={"plan_id": p1})
    body = {"start": TODAY.isoformat(), "end": (TODAY + timedelta(days=7)).isoformat()}
    assert client.post("/api/shopping/recipes/range", json=body).json() == {"added": 1}
    assert client.post("/api/shopping/recipes/range", json=body).json() == {"added": 0}
    assert items(client)["Zwiebel"] == (2, "Stk.", 0)


def test_standalone_recipe_and_validation(client, make_recipe):
    rid = make_recipe(servings=2, ings=[ONION])
    client.post("/api/shopping/recipes", json={"recipe_id": rid, "servings": 6})
    client.post("/api/shopping/recipes", json={"recipe_id": rid})
    recipes = client.get("/api/shopping").json()["recipes"]
    assert [(r["servings"], r["plan_id"], r["day"]) for r in recipes] == [(6, None, None), (2, None, None)]
    assert items(client)["Zwiebel"] == (4, "Stk.", 0)
    assert client.post("/api/shopping/recipes", json={}).status_code == 400
    assert client.post("/api/shopping/recipes", json={"plan_id": 999}).status_code == 404
    assert client.post("/api/shopping/recipes", json={"recipe_id": 999}).status_code == 404


def test_deleting_plan_entry_takes_it_off_the_list(client, make_recipe):
    pid = plan(client, make_recipe(ings=[ONION]))
    client.post("/api/shopping/recipes", json={"plan_id": pid})
    client.delete(f"/api/plan/{pid}")
    assert client.get("/api/shopping").json() == {"recipes": [], "items": []}


def test_items_sorted_unchecked_first_then_store_order(client):
    for name, cat in [("Zucker", "Sonstiges"), ("Apfel", "Obst & Gemüse"), ("Unbekannt", "Gibt es nicht"), ("Brot", "Brot & Backwaren")]:
        main.q("INSERT INTO shopping(name,category) VALUES(?,?)", name, cat)
    main.q("INSERT INTO shopping(name,category,checked) VALUES('Milch','Milch, Käse & Eier',1)")
    assert [i["name"] for i in client.get("/api/shopping").json()["items"]] == ["Apfel", "Brot", "Zucker", "Unbekannt", "Milch"]


def test_clear_all(client, make_recipe):
    client.post("/api/shopping/recipes", json={"plan_id": plan(client, make_recipe(ings=[ONION]))})
    client.post("/api/shopping", json={"name": "Kaffee"})
    client.delete("/api/shopping")
    assert client.get("/api/shopping").json() == {"recipes": [], "items": []}


# --- Schema migration --------------------------------------------------------------

def test_init_db_adds_missing_columns(tmp_path, monkeypatch):
    db = tmp_path / "old.db"
    c = sqlite3.connect(db)
    c.execute("CREATE TABLE shopping(id INTEGER PRIMARY KEY, name TEXT, amount REAL, unit TEXT, category TEXT, checked INTEGER DEFAULT 0, manual INTEGER DEFAULT 0)")
    c.execute("INSERT INTO shopping(name) VALUES('alt')")
    c.commit()
    c.close()
    monkeypatch.setattr(main, "DB", str(db))
    main.init_db()
    assert main.q("SELECT name, cleared FROM shopping") == [{"name": "alt", "cleared": 0}]


def test_init_db_adds_rating_to_old_recipes(tmp_path, monkeypatch):
    db = tmp_path / "old.db"
    c = sqlite3.connect(db)
    c.execute("CREATE TABLE recipes(id INTEGER PRIMARY KEY, title TEXT, servings INTEGER, collection TEXT, source_url TEXT, "
              "thumbnail TEXT, ingredients TEXT, steps TEXT)")
    c.execute("INSERT INTO recipes(title, servings, collection, ingredients, steps) VALUES('Alt', 2, 'Unsortiert', '[]', '[]')")
    c.commit()
    c.close()
    monkeypatch.setattr(main, "DB", str(db))
    main.init_db()
    assert main.q("SELECT title, rating FROM recipes") == [{"title": "Alt", "rating": None}]


@pytest.mark.parametrize("path", ["/", "/index.html"])
def test_frontend_is_served(client, path):
    r = client.get(path)
    assert r.status_code == 200
    assert "Essensplaner" in r.text


# --- Manual recipes and editing ---------------------------------------------------

MANUAL = {
    "title": "  Linsensuppe ", "servings": 4, "collection": "", "source_url": " ",
    "ingredients": [
        {"name": "Rote Linsen", "amount": 200, "unit": "g", "category": "Nudeln, Reis & Getreide", "note": ""},
        {"name": "Zwiebel", "amount": 1, "unit": "Stk.", "category": "Obst & Gemüse", "note": "gewürfelt"},
        {"name": "Salz", "amount": None, "unit": None},
    ],
    "steps": ["Zwiebel anschwitzen.", "  ", "Linsen kochen. "],
}


def test_meta_lists_units_and_categories(client):
    m = client.get("/api/meta").json()
    assert m["units"] == importer.UNITS
    assert m["categories"] == importer.CATEGORIES


def test_create_manual_recipe_normalises_input(client):
    r = client.post("/api/recipes", json=MANUAL)
    assert r.status_code == 200
    rec = r.json()
    assert (rec["title"], rec["servings"], rec["collection"], rec["source_url"], rec["thumbnail"]) == \
        ("Linsensuppe", 4, "Unsortiert", None, None)
    assert rec["steps"] == ["Zwiebel anschwitzen.", "Linsen kochen."]
    assert rec["ingredients"][0]["note"] is None
    assert rec["ingredients"][2] == {"name": "Salz", "amount": None, "unit": None, "note": None, "category": "Sonstiges"}
    assert client.get(f"/api/recipes/{rec['id']}").json() == rec


def test_update_recipe_rebuilds_shopping_list(client, make_recipe):
    rid = make_recipe("Alt", 2, [ONION])
    client.post("/api/shopping/recipes", json={"plan_id": plan(client, rid, servings=2)})
    check(client, "Zwiebel")
    body = {**MANUAL, "title": "Neu", "servings": 2,
            "ingredients": [{"name": "Zwiebel", "amount": 3, "unit": "Stk.", "category": "Obst & Gemüse"}]}
    r = client.put(f"/api/recipes/{rid}", json=body)
    assert (r.json()["title"], r.json()["id"]) == ("Neu", rid)
    assert items(client) == {"Zwiebel": (3, "Stk.", 0)}  # more needed than checked -> unchecked again


def test_update_keeps_thumbnail(client, make_recipe):
    rid = make_recipe()
    main.q("UPDATE recipes SET thumbnail=? WHERE id=?", f"thumbs/{rid}.jpg", rid)
    assert client.put(f"/api/recipes/{rid}", json=MANUAL).json()["thumbnail"] == f"thumbs/{rid}.jpg"


def test_update_unknown_recipe(client):
    assert client.put("/api/recipes/999", json=MANUAL).status_code == 404


@pytest.mark.parametrize("change,label", [
    ({"title": "   "}, "Titel"),
    ({"servings": 0}, "Portionen"),
    ({"source_url": "javascript:alert(1)"}, "Quelle"),
    ({"ingredients": [{"name": "X", "unit": "Tasse"}]}, "Zutaten 1. Einheit"),
    ({"ingredients": [{"name": "X", "category": "Süßes"}]}, "Zutaten 1. Kategorie"),
    ({"ingredients": [{"name": "X", "amount": -1}]}, "Zutaten 1. Menge"),
    ({"ingredients": [{"name": " "}]}, "Zutaten 1. Name"),
])
def test_recipe_validation_errors_are_german(client, change, label):
    r = client.post("/api/recipes", json={**MANUAL, **change})
    assert r.status_code == 422
    assert r.json()["detail"] == f"Ungültige Eingabe: {label}"


# --- Check-off by (name, unit): used by the offline queue ---------------------------

def test_check_by_key_is_case_insensitive_and_unit_exact(client, make_recipe):
    rid = make_recipe("A", 2, [("Äpfel", 3, "Stk.", "Obst & Gemüse"), ("Salz", 1, "TL", "Sonstiges"), ("Salz", None, None, "Sonstiges")])
    client.post("/api/shopping/recipes", json={"plan_id": plan(client, rid)})
    assert client.post("/api/shopping/check", json={"name": "äpfel ", "unit": "Stk.", "checked": True}).json() == {"updated": 1}
    assert client.post("/api/shopping/check", json={"name": "Salz", "unit": None, "checked": True}).json() == {"updated": 1}
    rows = {(i["name"], i["unit"]): i["checked"] for i in client.get("/api/shopping").json()["items"]}
    assert rows == {("Äpfel", "Stk."): 1, ("Salz", "TL"): 0, ("Salz", None): 1}


def test_check_by_key_for_manual_item_and_missing_item(client):
    client.post("/api/shopping", json={"name": "Kaffee"})
    assert client.post("/api/shopping/check", json={"name": "Kaffee", "checked": True}).json() == {"updated": 1}
    assert client.post("/api/shopping/check", json={"name": "Gibt es nicht", "checked": True}).json() == {"updated": 0}
    assert items(client) == {"Kaffee": (None, None, 1)}


def test_check_by_key_survives_a_rebuild(client, make_recipe):
    """The offline scenario: rebuild_list() reassigns ids (SQLite may even reuse an id for a
    different item), so a queued check must be addressed by (name, unit)."""
    a = make_recipe("A", 2, [ONION])
    client.post("/api/shopping/recipes", json={"plan_id": plan(client, a)})
    client.post("/api/shopping/recipes", json={"recipe_id": make_recipe("B", 2, [MILK])})  # rebuild
    client.post("/api/shopping/check", json={"name": "Zwiebel", "unit": "Stk.", "checked": True})
    assert items(client)["Zwiebel"] == (1, "Stk.", 1)


# --- Collections --------------------------------------------------------------------

def colls(client):
    return {c["name"]: c["count"] for c in client.get("/api/collections").json()}


def new_recipe(client, collection, title="R"):
    return client.post("/api/recipes", json={**MANUAL, "title": title, "collection": collection}).json()


def test_empty_default_collection_is_hidden(client):
    assert client.get("/api/collections").json() == []


def test_collections_count_recipes_default_first_then_creation_order(client):
    client.post("/api/collections", json={"name": "Mittag"})
    new_recipe(client, "Abends")
    new_recipe(client, "")
    new_recipe(client, "mittag")  # case-insensitive: lands in "Mittag"
    assert list(colls(client).items()) == [("Unsortiert", 1), ("Mittag", 1), ("Abends", 1)]
    assert new_recipe(client, "ABENDS")["collection"] == "Abends"


def test_collection_thumbnails_newest_first_max_three(client):
    ids = [new_recipe(client, "Mittag", f"R{n}")["id"] for n in range(4)]
    for rid in ids:
        main.q("UPDATE recipes SET thumbnail=? WHERE id=?", f"thumbs/{rid}.jpg", rid)
    mittag = next(c for c in client.get("/api/collections").json() if c["name"] == "Mittag")
    assert mittag["thumbs"] == [f"thumbs/{rid}.jpg" for rid in reversed(ids[1:])]


def test_create_empty_collection_and_duplicate(client):
    r = client.post("/api/collections", json={"name": "  Frühstück "})
    assert r.json()["name"] == "Frühstück"
    assert colls(client) == {"Frühstück": 0}
    dup = client.post("/api/collections", json={"name": "frühstück"})
    assert dup.status_code == 409
    assert dup.json()["detail"] == "Die Sammlung „Frühstück“ gibt es schon"
    assert client.post("/api/collections", json={"name": " "}).json()["detail"] == "Ungültige Eingabe: Name"


def test_rename_collection_moves_recipes(client):
    cid = client.post("/api/collections", json={"name": "Mitag"}).json()["id"]
    rid = new_recipe(client, "Mitag")["id"]
    assert client.put(f"/api/collections/{cid}", json={"name": "Mittag"}).status_code == 200
    assert colls(client) == {"Mittag": 1}
    assert client.get(f"/api/recipes/{rid}").json()["collection"] == "Mittag"
    assert client.put(f"/api/collections/{cid}", json={"name": "MITTAG"}).status_code == 200  # case-only rename
    other = client.post("/api/collections", json={"name": "Abends"}).json()["id"]
    assert client.put(f"/api/collections/{other}", json={"name": "mittag"}).status_code == 409


def test_delete_collection_moves_recipes_to_default(client):
    cid = client.post("/api/collections", json={"name": "Abends"}).json()["id"]
    new_recipe(client, "Abends")
    new_recipe(client, "Abends")
    assert client.delete(f"/api/collections/{cid}").json() == {"moved": 2}
    assert colls(client) == {"Unsortiert": 2}


def test_default_collection_is_protected(client):
    new_recipe(client, "")
    default = client.get("/api/collections").json()[0]
    assert client.put(f"/api/collections/{default['id']}", json={"name": "X"}).status_code == 400
    assert client.delete(f"/api/collections/{default['id']}").status_code == 400
    assert client.delete("/api/collections/999").status_code == 404


def test_import_registers_collection(client, monkeypatch):
    monkeypatch.setattr(importer, "import_one", lambda *a, **k: dict(FAKE_RECIPE))
    client.post("/api/recipes/import", json={"caption": "x", "collection": "Neu"})
    assert colls(client) == {"Neu": 1}


def test_init_db_registers_existing_collection_names(client, make_recipe):
    for name in ("B", "A", "B"):
        main.q("INSERT INTO recipes(title,servings,collection,ingredients,steps) VALUES('t',2,?,'[]','[]')", name)
    main.init_db()
    assert list(colls(client)) == ["B", "A"]


# --- Ingredients: list and merge ----------------------------------------------------

GARLIC = ("Knoblauch", 1, "Stk.", "Obst & Gemüse")


def ingredient_names(client, rid):
    return [(i["name"], i.get("note"), i["category"]) for i in client.get(f"/api/recipes/{rid}").json()["ingredients"]]


def test_ingredients_list_counts_recipes_case_insensitive(client, make_recipe):
    make_recipe("A", ings=[GARLIC, ONION])
    make_recipe("B", ings=[("knoblauch", 2, "Stk.", "Sonstiges"), ("Knoblauch", 1, "TL", "Obst & Gemüse")])
    make_recipe("C", ings=[("Knoblauchzehen", 2, "Stk.", "Obst & Gemüse")])
    rows = {r["name"]: (r["recipes"], r["category"]) for r in client.get("/api/ingredients").json()}
    assert rows == {"Knoblauch": (2, "Obst & Gemüse"), "Zwiebel": (1, "Obst & Gemüse"), "Knoblauchzehen": (1, "Obst & Gemüse")}


def test_ingredients_list_empty(client):
    assert client.get("/api/ingredients").json() == []


def test_merge_renames_in_all_recipes_and_adopts_category(client, make_recipe):
    a = make_recipe("A", ings=[GARLIC, ONION])
    b = make_recipe("B", ings=[("Knoblauchzehen", 2, "Stk.", "Sonstiges")])
    c = make_recipe("C", ings=[("knoblauchzehe", 1, "Stk.", "Obst & Gemüse"), ("Zwiebel", 1, "Stk.", "Obst & Gemüse")])
    r = client.post("/api/ingredients/merge", json={"names": ["Knoblauchzehen", "Knoblauchzehe"], "target": "Knoblauch"})
    assert r.json() == {"recipes": 3}
    assert ingredient_names(client, b) == [("Knoblauch", None, "Obst & Gemüse")]
    assert ingredient_names(client, c)[0] == ("Knoblauch", None, "Obst & Gemüse")
    assert ingredient_names(client, a)[0] == ("Knoblauch", None, "Obst & Gemüse")
    assert [i["name"] for i in client.get("/api/ingredients").json()] == ["Knoblauch", "Zwiebel"]


def test_merge_keeps_variant_as_note(client):
    rid = client.post("/api/recipes", json={"title": "Dip", "servings": 2, "steps": ["Rühren"], "ingredients": [
        {"name": "Schmelzkäse light", "amount": 100, "unit": "g", "category": "Milch, Käse & Eier", "note": "zimmerwarm"},
        {"name": "Schmelzkäse", "amount": 50, "unit": "g", "category": "Milch, Käse & Eier"}]}).json()["id"]
    client.post("/api/ingredients/merge", json={"names": ["Schmelzkäse light"], "target": "Schmelzkäse"})
    assert ingredient_names(client, rid) == [("Schmelzkäse", "light, zimmerwarm", "Milch, Käse & Eier"),
                                             ("Schmelzkäse", None, "Milch, Käse & Eier")]


def test_merge_to_new_name_renames(client, make_recipe):
    rid = make_recipe("A", ings=[("Lauchzwiebeln", 2, "Stk.", "Obst & Gemüse")])
    client.post("/api/ingredients/merge", json={"names": ["Lauchzwiebeln"], "target": " Frühlingszwiebel "})
    assert ingredient_names(client, rid) == [("Frühlingszwiebel", None, "Obst & Gemüse")]


def test_merge_updates_shopping_list(client, make_recipe):
    for title, name in [("A", "Knoblauch"), ("B", "Knoblauchzehen")]:
        rid = make_recipe(title, ings=[(name, 2, "Stk.", "Obst & Gemüse")])
        client.post("/api/shopping/recipes", json={"recipe_id": rid})
    assert set(items(client)) == {"Knoblauch", "Knoblauchzehen"}
    client.post("/api/ingredients/merge", json={"names": ["Knoblauchzehen"], "target": "Knoblauch"})
    assert items(client) == {"Knoblauch": (4, "Stk.", 0)}


def test_merge_unknown_name_is_404(client, make_recipe):
    make_recipe("A", ings=[GARLIC])
    r = client.post("/api/ingredients/merge", json={"names": ["Ingwer"], "target": "Knoblauch"})
    assert (r.status_code, r.json()["detail"]) == (404, "Zutat nicht gefunden")


@pytest.mark.parametrize("body,field", [
    ({"names": [], "target": "Knoblauch"}, "Zutaten"),
    ({"names": ["Knoblauch"], "target": "  "}, "Neuer Name"),
])
def test_merge_validation_is_german(client, body, field):
    r = client.post("/api/ingredients/merge", json=body)
    assert (r.status_code, r.json()["detail"]) == (422, f"Ungültige Eingabe: {field}")


# --- Rating -------------------------------------------------------------------------

def test_new_recipe_is_unrated(client, make_recipe):
    rid = make_recipe("A", ings=[ONION])
    assert client.get(f"/api/recipes/{rid}").json()["rating"] is None
    assert client.get("/api/recipes").json()[0]["rating"] is None


def test_rate_and_unrate_recipe(client, make_recipe):
    rid = make_recipe("A", ings=[ONION])
    assert client.put(f"/api/recipes/{rid}/rating", json={"rating": 4}).json() == {"id": rid, "rating": 4}
    assert client.get(f"/api/recipes/{rid}").json()["rating"] == 4
    assert client.get("/api/recipes").json()[0]["rating"] == 4
    client.put(f"/api/recipes/{rid}/rating", json={"rating": None})
    assert client.get(f"/api/recipes/{rid}").json()["rating"] is None


def test_editing_a_recipe_keeps_its_rating(client, make_recipe):
    rid = make_recipe("A", ings=[ONION])
    client.put(f"/api/recipes/{rid}/rating", json={"rating": 5})
    r = client.get(f"/api/recipes/{rid}").json()
    body = {**{k: r[k] for k in ("title", "servings", "ingredients", "steps")}, "collection": "Unsortiert"}
    assert client.put(f"/api/recipes/{rid}", json={**body, "title": "B"}).status_code == 200
    assert client.get(f"/api/recipes/{rid}").json()["rating"] == 5


@pytest.mark.parametrize("rating", [0, 6, "gut"])
def test_rating_out_of_range_is_rejected_in_german(client, make_recipe, rating):
    rid = make_recipe("A", ings=[ONION])
    r = client.put(f"/api/recipes/{rid}/rating", json={"rating": rating})
    assert (r.status_code, r.json()["detail"]) == (422, "Ungültige Eingabe: Bewertung")


def test_rating_unknown_recipe_is_404(client):
    assert client.put("/api/recipes/999/rating", json={"rating": 3}).status_code == 404


def test_list_servings_can_be_changed(client, make_recipe):
    rid = make_recipe("Suppe", 2, [("Kartoffeln", 500, "g", "Obst & Gemüse")])
    pid = plan(client, rid)
    lid = client.post("/api/shopping/recipes", json={"plan_id": pid}).json()["id"]
    check(client, "Kartoffeln")

    assert client.put(f"/api/shopping/recipes/{lid}", json={"servings": 1}).status_code == 200
    shopping = client.get("/api/shopping").json()
    assert shopping["recipes"][0]["servings"] == 1
    assert [(i["amount"], i["checked"]) for i in shopping["items"]] == [(250, 1)]  # less needed: stays checked

    client.put(f"/api/shopping/recipes/{lid}", json={"servings": 4})
    assert items(client) == {"Kartoffeln": (1000, "g", 0)}  # more needed: unchecked
    assert client.get("/api/plan", params={"start": TODAY.isoformat()}).json()[0]["servings"] == 2  # plan unchanged


def test_list_servings_validation(client):
    r = client.put("/api/shopping/recipes/1", json={"servings": 0})
    assert r.status_code == 422 and "Portionen" in r.json()["detail"]
    r = client.put("/api/shopping/recipes/999", json={"servings": 2})
    assert r.status_code == 404 and r.json()["detail"] == "Rezept ist nicht auf der Einkaufsliste"


def test_shopping_items_carry_ingredient_notes(client):
    rid = client.post("/api/recipes", json={"title": "Nudeln", "servings": 2, "collection": "Unsortiert", "steps": ["Kochen"],
                                            "ingredients": [{"name": "Schmelzkäse", "amount": 100, "unit": "g", "note": "light"}]}).json()["id"]
    client.post("/api/shopping/recipes", json={"recipe_id": rid})
    assert [(i["name"], i["note"]) for i in client.get("/api/shopping").json()["items"]] == [("Schmelzkäse", "light")]


JPEG = b"\xff\xd8\xff\xe0" + b"\x00" * 100


def test_photo_upload_replace_and_remove(client, make_recipe):
    rid = make_recipe("Suppe")
    r = client.put(f"/api/recipes/{rid}/photo", content=JPEG, headers={"Content-Type": "image/jpeg"})
    assert r.status_code == 200
    url = r.json()["thumbnail"]
    assert url.startswith(f"thumbs/{rid}.jpg?v=")
    assert client.get(f"/api/recipes/{rid}").json()["thumbnail"] == url
    assert open(f"{main.THUMBS}/{rid}.jpg", "rb").read() == JPEG  # served under /thumbs (tests use a temp dir)

    url2 = client.put(f"/api/recipes/{rid}/photo", content=JPEG + b"x", headers={"Content-Type": "image/jpeg"}).json()["thumbnail"]
    assert url2 != url  # new URL, so phones don't show the cached old picture

    assert client.delete(f"/api/recipes/{rid}/photo").json() == {"thumbnail": None}
    assert client.get(f"/api/recipes/{rid}").json()["thumbnail"] is None
    assert not os.path.exists(f"{main.THUMBS}/{rid}.jpg")


def test_photo_validation(client, make_recipe, monkeypatch):
    rid = make_recipe("Suppe")
    r = client.put(f"/api/recipes/{rid}/photo", content=b"<html>", headers={"Content-Type": "image/jpeg"})
    assert (r.status_code, r.json()["detail"]) == (415, "Das Foto muss ein JPEG-Bild sein.")
    monkeypatch.setattr(main, "PHOTO_MAX_BYTES", 10)
    r = client.put(f"/api/recipes/{rid}/photo", content=JPEG, headers={"Content-Type": "image/jpeg"})
    assert (r.status_code, r.json()["detail"]) == (413, "Das Foto ist zu groß (höchstens 5 MB).")
    assert client.put("/api/recipes/999/photo", content=JPEG).status_code == 404
    assert client.delete("/api/recipes/999/photo").status_code == 404


def test_editor_save_keeps_own_photo(client, make_recipe):
    rid = make_recipe("Suppe")
    url = client.put(f"/api/recipes/{rid}/photo", content=JPEG, headers={"Content-Type": "image/jpeg"}).json()["thumbnail"]
    client.put(f"/api/recipes/{rid}", json={"title": "Suppe 2", "servings": 2, "collection": "Unsortiert", "ingredients": [], "steps": []})
    assert client.get(f"/api/recipes/{rid}").json()["thumbnail"] == url


def test_recipes_carry_last_cooked_day(client, make_recipe):
    soup, salad, cake = make_recipe("Suppe"), make_recipe("Salat"), make_recipe("Kuchen")
    plan(client, soup, TODAY - timedelta(days=10))
    plan(client, soup, TODAY - timedelta(days=3))
    plan(client, soup, TODAY + timedelta(days=2))  # planned, not cooked yet
    plan(client, salad, TODAY)
    plan(client, cake, TODAY + timedelta(days=1))
    last = {r["title"]: r["last_cooked"] for r in client.get("/api/recipes").json()}
    assert last == {"Suppe": (TODAY - timedelta(days=3)).isoformat(), "Salat": TODAY.isoformat(), "Kuchen": None}


def test_ingredient_suggestions(client, make_recipe):
    make_recipe("A", 2, [("Zwiebel", 1, "Stk.", "Obst & Gemüse"), ("Salz", None, None, "Gewürze, Öle & Soßen")])
    make_recipe("B", 2, [("Zwiebeln", 2, "Stk.", "Obst & Gemüse"), ("zwiebel", 1, "Stk.", "Obst & Gemüse")])
    make_recipe("C", 2, [("Zwiebel", 1, "Stk.", "Obst & Gemüse")])
    assert client.get("/api/ingredients/suggestions").json() == [{"names": ["Zwiebel", "Zwiebeln"], "target": "Zwiebel"}]
