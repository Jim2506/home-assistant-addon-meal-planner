"""Importer tests: routing, web page extraction and LLM-response handling, all offline."""
import os
import sys
import types

import pytest

from app import importer

LD_JSON_PAGE = """<html><head><title>Linsensuppe</title>
<script type="application/ld+json">
{"@context": "https://schema.org", "@graph": [{"@type": "WebPage", "name": "Seite"},
 {"@type": "Recipe", "name": "Linsensuppe", "recipeYield": "4 Portionen", "image": "/img/suppe.jpg",
  "recipeIngredient": ["200 g rote Linsen", "1 Zwiebel", "1 l Gemüsebrühe"],
  "recipeInstructions": [{"@type": "HowToStep", "text": "Zwiebel würfeln."}, {"@type": "HowToStep", "text": "Alles kochen."}]}]}
</script></head><body><nav>Menü</nav><p>Blog</p></body></html>"""

PLAIN_PAGE = """<html><head><meta property="og:image" content="https://cdn.example.org/bild.jpg">
<script>var tracking = 1;</script><style>p{}</style></head><body>
<nav>Startseite Rezepte Kontakt</nav>
<h1>Omas Apfelkuchen</h1>
<p>Zutaten: 500 g Äpfel, 200 g Mehl, 100 g Zucker, 100 g Butter, 2 Eier.</p>
<p>Äpfel schälen und schneiden. Teig aus Mehl, Zucker, Butter und Eiern kneten, Äpfel darauf verteilen
und bei 180 Grad etwa 45 Minuten backen. Dazu passt Sahne. Guten Appetit!</p>
<footer>Impressum Datenschutz</footer></body></html>"""


# --- URL handling ---------------------------------------------------------------

@pytest.mark.parametrize("url,expected", [
    ("https://www.instagram.com/reel/abc/", True),
    ("https://instagram.com/p/abc/", True),
    ("https://www.chefkoch.de/rezepte/1/x.html", False),
    ("https://notinstagram.com/p/abc/", False),
])
def test_is_instagram(url, expected):
    assert importer.is_instagram(url) is expected


@pytest.mark.parametrize("url,code", [
    ("https://www.instagram.com/reel/C1a-B2/?igsh=x", "C1a-B2"),
    ("https://www.instagram.com/someuser/p/XYZ/", "XYZ"),
    ("https://www.instagram.com/someuser/", None),
])
def test_shortcode(url, code):
    assert importer.shortcode(url) == code


def test_fetch_page_rejects_non_http():
    with pytest.raises(RuntimeError, match="http"):
        importer.fetch_page("file:///etc/passwd")


# --- Web pages ------------------------------------------------------------------

def test_web_page_with_schema_org(monkeypatch):
    monkeypatch.setattr(importer, "fetch_page", lambda url: LD_JSON_PAGE)
    res = importer.fetch_web("https://rezepte.example.org/linsensuppe")
    assert res["method"] == "schema.org"
    assert "Titel: Linsensuppe" in res["caption"]
    assert "- 200 g rote Linsen" in res["caption"]
    assert "2. Alles kochen." in res["caption"]
    assert res["thumbnail"] == "https://rezepte.example.org/img/suppe.jpg"  # relative URL resolved


def test_web_page_without_schema_uses_visible_text(monkeypatch):
    monkeypatch.setattr(importer, "fetch_page", lambda url: PLAIN_PAGE)
    res = importer.fetch_web("https://blog.example.org/kuchen")
    assert res["method"] == "seitentext"
    assert "Omas Apfelkuchen" in res["caption"] and "500 g Äpfel" in res["caption"]
    for noise in ("tracking", "Startseite", "Impressum"):
        assert noise not in res["caption"]
    assert res["thumbnail"] == "https://cdn.example.org/bild.jpg"


def test_web_page_without_text_fails(monkeypatch):
    monkeypatch.setattr(importer, "fetch_page", lambda url: "<html><body><div id='app'></div></body></html>")
    with pytest.raises(RuntimeError, match="kaum Text"):
        importer.fetch_web("https://spa.example.org/")


def test_page_text_is_truncated(monkeypatch):
    monkeypatch.setattr(importer, "fetch_page", lambda url: "<p>" + "Wort " * 10000 + "</p>")
    assert len(importer.fetch_web("https://x.example.org/")["caption"]) == importer.PAGE_TEXT_LIMIT


# --- import_one routing and validation -----------------------------------------

GOOD = {"recipe_found": True, "title": "T", "servings": 2, "steps": [],
        "ingredients": [{"name": n, "amount": None, "unit": None, "category": "Sonstiges"} for n in "ABC"]}


@pytest.fixture
def seen(monkeypatch):
    calls = {}
    monkeypatch.setattr(importer, "extract_recipe", lambda text, author="": calls.update(text=text) or dict(GOOD))
    monkeypatch.setattr(importer, "fetch_caption", lambda url, cookies=None: calls.update(route="instagram", cookies=cookies)
                        or {"caption": "IG", "author": "", "thumbnail": None, "method": "yt-dlp"})
    monkeypatch.setattr(importer, "fetch_web", lambda url: calls.update(route="web")
                        or {"caption": "WEB", "author": "", "thumbnail": None, "method": "schema.org"})
    monkeypatch.setattr(importer, "via_html", lambda url, cookies=None: {"thumbnail": "https://img/x.jpg"})
    return calls


def test_instagram_url_uses_caption_fetch(seen):
    r = importer.import_one("https://www.instagram.com/reel/abc/", cookies="c.txt")
    assert (seen["route"], seen["cookies"], seen["text"], r["fetch_method"]) == ("instagram", "c.txt", "IG", "yt-dlp")


def test_other_url_uses_web_import(seen):
    r = importer.import_one("https://www.chefkoch.de/rezepte/1/x.html")
    assert (seen["route"], seen["text"], r["source_url"]) == ("web", "WEB", "https://www.chefkoch.de/rezepte/1/x.html")


def test_pasted_text_wins_over_link(seen):
    r = importer.import_one("https://www.instagram.com/reel/abc/", "Eingefügter Text")
    assert "route" not in seen
    assert (seen["text"], r["thumbnail"], r["fetch_method"]) == ("Eingefügter Text", "https://img/x.jpg", "text")


def test_no_input_fails():
    with pytest.raises(RuntimeError):
        importer.import_one()


@pytest.mark.parametrize("result,message", [
    ({"recipe_found": False, "missing_reason": "steht in den Kommentaren"}, "steht in den Kommentaren"),
    ({"recipe_found": False, "missing_reason": None}, r"kein Rezept im Text: \?"),
    ({**GOOD, "ingredients": GOOD["ingredients"][:2]}, "nur 2 Zutaten"),
])
def test_rejects_unusable_results(monkeypatch, result, message):
    monkeypatch.setattr(importer, "extract_recipe", lambda text, author="": dict(result))
    with pytest.raises(RuntimeError, match=message):
        importer.import_one(caption="irgendwas")


# --- extract_recipe response handling (fake Anthropic SDK) ----------------------

def fake_anthropic(monkeypatch, stop_reason="tool_use", blocks=()):
    msg = types.SimpleNamespace(stop_reason=stop_reason, content=list(blocks))
    client = types.SimpleNamespace(messages=types.SimpleNamespace(create=lambda **kw: msg))
    monkeypatch.setitem(sys.modules, "anthropic", types.SimpleNamespace(Anthropic=lambda: client))


@pytest.fixture
def real_extract(monkeypatch):
    """Undo the conftest stub: these tests exercise extract_recipe itself."""
    monkeypatch.setattr(importer, "extract_recipe", ORIGINAL_EXTRACT)


ORIGINAL_EXTRACT = importer.extract_recipe


def test_extract_returns_tool_input(monkeypatch, real_extract):
    fake_anthropic(monkeypatch, blocks=[types.SimpleNamespace(type="text"), types.SimpleNamespace(type="tool_use", input={"x": 1})])
    assert importer.extract_recipe("text") == {"x": 1}


def test_extract_without_tool_call_fails_clearly(monkeypatch, real_extract):
    fake_anthropic(monkeypatch, blocks=[types.SimpleNamespace(type="text")])
    with pytest.raises(RuntimeError, match="kein Rezept geliefert"):
        importer.extract_recipe("text")


def test_extract_truncated_answer_fails(monkeypatch, real_extract):
    fake_anthropic(monkeypatch, stop_reason="max_tokens", blocks=[types.SimpleNamespace(type="tool_use", input={})])
    with pytest.raises(RuntimeError, match="abgeschnitten"):
        importer.extract_recipe("text")


# --- Live (opt-in: pytest -m live) ----------------------------------------------

@pytest.mark.live
@pytest.mark.skipif(not os.environ.get("ANTHROPIC_API_KEY"), reason="needs ANTHROPIC_API_KEY")
def test_live_english_caption_comes_back_german(real_extract):
    caption = ("Creamy tomato pasta 🍝 Serves 2. You need: 200 g pasta, 1 onion, 2 cloves of garlic, "
               "400 g canned tomatoes, 100 ml cream, salt. Fry onion and garlic, add tomatoes, simmer, "
               "stir in cream and toss with the pasta. #pasta #dinner")
    r = importer.extract_recipe(caption)
    names = " ".join(i["name"] for i in r["ingredients"]).lower()
    assert r["recipe_found"] and r["servings"] == 2
    assert "zwiebel" in names and "knoblauch" in names
    assert all(i["unit"] in importer.UNITS + [None] for i in r["ingredients"])
