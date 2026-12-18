#!/usr/bin/env python3
"""Recipe import: Instagram link, recipe web page or pasted text -> structured recipe JSON in German.

Used by the add-on (app.main) and runnable standalone for testing.
Error messages raised here are shown in the UI, so they are German.

Setup:
  pip install anthropic requests yt-dlp instaloader
  export ANTHROPIC_API_KEY=sk-ant-...

Usage (from the add-on folder):
  python -m app.importer "https://www.instagram.com/reel/XXXX/"
  python -m app.importer "https://www.chefkoch.de/rezepte/..."  # any recipe web page
  python -m app.importer URL --cookies cookies.txt     # if Instagram blocks
  python -m app.importer --caption-file caption.txt    # test only the LLM step
  python -m app.importer --batch links.txt             # reliability test
"""
import argparse
import html
import json
import os
import re
import subprocess
import sys
import time
from http.cookiejar import MozillaCookieJar
from pathlib import Path
from urllib.parse import urljoin, urlparse

import requests

MODEL = os.environ.get("ANTHROPIC_MODEL", "claude-sonnet-5-5")

# Shopping categories in store-walk order; the shopping list is sorted by this.
# User-facing, therefore German.
# In the order of a typical German supermarket walk (the shopping list sorts by it): fresh
# produce and bakery at the entrance, dry goods and drinks in the middle, chilled goods near
# the checkout, frozen last so it stays cold.
CATEGORIES = [
    "Obst & Gemüse", "Brot & Backwaren", "Nudeln, Reis & Getreide", "Konserven & Vorräte",
    "Gewürze, Öle & Soßen", "Getränke", "Fleisch & Fisch", "Milch, Käse & Eier",
    "Tiefkühl", "Sonstiges",
]
UNITS = ["g", "kg", "ml", "l", "EL", "TL", "Stk.", "Prise", "Bund", "Dose", "Packung"]

# Tool schema and system prompt are intentionally German: it steers the model
# towards German output. See .docs/decisions/0002-language.md.
RECIPE_TOOL = {
    "name": "save_recipe",
    "description": "Speichert das aus dem Text extrahierte Rezept. Immer genau einmal aufrufen, auch wenn kein Rezept gefunden wurde.",
    "input_schema": {
        "type": "object",
        "properties": {
            "recipe_found": {
                "type": "boolean",
                "description": "true nur, wenn der Text eine Zutatenliste oder genug Angaben zum Nachkochen enthält.",
            },
            "missing_reason": {
                "type": "string",
                "description": "Falls recipe_found false: kurzer Grund (z. B. 'Rezept steht laut Text in den Kommentaren').",
            },
            "title": {"type": "string"},
            "servings": {"type": ["integer", "null"], "description": "Portionen laut Text, sonst null."},
            "ingredients": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {
                        "name": {"type": "string", "description": "Grundprodukt ohne Mengen-, Zubereitungs- und Variantenhinweise, z. B. 'Zwiebel', 'Schmelzkäse'."},
                        "amount": {"type": ["number", "null"]},
                        "unit": {"type": ["string", "null"], "enum": UNITS + [None]},
                        "note": {"type": ["string", "null"], "description": "Variante oder Sorte, auf die es beim Einkauf ankommt, z. B. 'light', 'Bio', 'mehligkochend'; sonst null."},
                        "prep": {"type": ["string", "null"], "description": "Zubereitungs- oder Mengenhinweis, z. B. 'gewürfelt', 'zimmerwarm', 'nach Belieben'; sonst null."},
                        "category": {"type": "string", "enum": CATEGORIES},
                    },
                    "required": ["name", "amount", "unit", "category"],
                },
            },
            "steps": {"type": "array", "items": {"type": "string"}},
        },
        "required": ["recipe_found", "title", "servings", "ingredients", "steps"],
    },
}

SYSTEM = f"""Du extrahierst Kochrezepte aus Instagram-Beschreibungstexten, aus Rezeptdaten von Webseiten oder aus dem Text von Rezept-Webseiten und gibst sie auf Deutsch strukturiert zurück.
Antworte ausschließlich mit genau einem Aufruf des Werkzeugs save_recipe, ohne weiteren Text.
Regeln:
- Erfinde nichts. Nur Zutaten und Schritte, die im Text stehen oder sich eindeutig daraus ergeben. Fehlt eine Menge, ist amount null.
- Ist der Text auf einer anderen Sprache, übersetze ins Deutsche.
- Ignoriere Hashtags, @-Erwähnungen, Werbung, Kalorien-Marketing und Aufforderungen wie 'Folge mir'.
- Stehen keine Zutaten im Text (z. B. 'Rezept in den Kommentaren', 'Kommentiere REZEPT'), setze recipe_found auf false.
- Mengen metrisch. Stückware als 'Stk.' mit dem Zählwort im Namen (z. B. 3 Stk. 'Knoblauchzehen').
- Mengen beziehen sich auf die im Text genannte Portionszahl.
- Bei Seitentext von Webseiten: nur das Hauptrezept übernehmen; Navigation, Kommentare, Werbung und weitere Rezeptvorschläge ignorieren.
- Zutatennamen sind das Grundprodukt im Singular oder in der üblichen Einkaufsform (z. B. 'Zwiebel', 'Knoblauch', 'Haferflocken').
- Produktvarianten wie light, fettarm, laktosefrei, Bio oder Markennamen gehören in note, nicht in den Namen (z. B. Name 'Schmelzkäse', note 'light'). Zubereitungshinweise wie gewürfelt, gehackt, zimmerwarm oder nach Belieben gehören in prep, nicht in note.
- Steht eine Liste bereits verwendeter Zutatennamen dabei und ist eine Zutat dieselbe wie dort, übernimm diesen Namen exakt (z. B. 'Knoblauch' statt 'Knoblauchzehen', 'Frühlingszwiebel' statt 'Lauchzwiebeln'). Bei Stückangaben wie Zehen gilt dann Stk. mit diesem Namen.
- Kategorie je Zutat aus: {', '.join(CATEGORIES)}."""

UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/124.0 Safari/537.36")


MIN_INGREDIENTS = 3  # fewer: imported with a warning
PAGE_TEXT_LIMIT = 20000  # chars of visible page text sent to the model in the fallback


def is_instagram(url):
    host = (urlparse(url).hostname or "").lower()
    return host == "instagram.com" or host.endswith(".instagram.com")


def shortcode(url):
    m = re.search(r"instagram\.com/(?:[^/?#]+/)?(?:p|reel|reels|tv)/([\w-]+)", url)
    return m.group(1) if m else None


# --- Step 1: fetch the post caption (several methods, first good one wins) ---

def via_ytdlp(url, cookies=None):
    cmd = ["yt-dlp", "--dump-single-json", "--skip-download", "--no-warnings"]
    if cookies:
        cmd += ["--cookies", cookies]
    r = subprocess.run(cmd + [url], capture_output=True, text=True, timeout=90)
    if r.returncode:
        lines = r.stderr.strip().splitlines()
        raise RuntimeError(lines[-1] if lines else "yt-dlp Fehler")
    d = json.loads(r.stdout)
    first = (d.get("entries") or [{}])[0] if d.get("_type") == "playlist" else d
    return {
        "caption": d.get("description") or first.get("description") or "",
        "author": d.get("uploader") or first.get("uploader") or "",
        "thumbnail": d.get("thumbnail") or first.get("thumbnail"),
    }


def via_instaloader(url, cookies=None):
    import instaloader
    sc = shortcode(url)
    if not sc:
        raise RuntimeError("kein Shortcode in der URL")
    # One attempt with a timeout: by default instaloader retries rate limits for minutes.
    loader = instaloader.Instaloader(quiet=True, max_connection_attempts=1, request_timeout=20)
    post = instaloader.Post.from_shortcode(loader.context, sc)
    return {"caption": post.caption or "", "author": post.owner_username, "thumbnail": post.url}


def via_html(url, cookies=None):
    r = requests.get(url, headers={"User-Agent": UA, "Accept-Language": "de-DE,de;q=0.9"}, timeout=30)
    r.raise_for_status()

    def og(name):
        m = re.search(r'<meta[^>]+property="og:%s"[^>]+content="([^"]*)"' % name, r.text)
        return html.unescape(m.group(1)) if m else ""

    desc = og("description")
    m = re.search(r':\s*["“](.*)["”]\.?\s*$', desc, re.S)
    return {"caption": m.group(1) if m else desc, "author": "", "thumbnail": og("image") or None}


def fetch_caption(url, cookies=None, cookie_note=None):
    """cookies: Netscape cookie file or None. cookie_note: German note why a configured login is not used."""
    errors = []
    for name, fn in (("yt-dlp", via_ytdlp), ("instaloader", via_instaloader), ("html", via_html)):
        try:
            res = fn(url, cookies)
            if len(res["caption"].strip()) >= 40:
                res["method"] = name
                return res
            errors.append(f"{name}: Text leer/zu kurz")
        except Exception as e:  # deliberately broad: any method may fail
            errors.append(f"{name}: {e}")
    raise RuntimeError(caption_error(errors, cookies, cookie_note))


# --- Instagram login (session cookie) -----------------------------------------

LOGIN_EXPIRED = ("Instagram-Login abgelaufen: Session-ID bzw. Cookies in der Add-on-Konfiguration erneuern "
                 "(siehe Dokumentation) oder den Beschreibungstext einfügen.")
LOGIN_HINT = ("In der Add-on-Konfiguration eine Instagram-Session-ID eintragen (siehe Dokumentation) "
              "oder den Beschreibungstext einfügen.")
LOGIN_WORDS = ("login", "log in", "logged-in", "cookies")  # how yt-dlp/instaloader report a login wall


def caption_error(errors, cookies, cookie_note):
    """German error for a failed Instagram fetch, naming login problems where they are the likely cause."""
    detail = " | ".join(errors)
    if cookies and session_valid(cookies) is False:
        return LOGIN_EXPIRED
    if cookie_note:
        return f"{cookie_note}. Abruf ohne Login fehlgeschlagen: {detail}"
    if not cookies and any(w in detail.lower() for w in LOGIN_WORDS):
        return f"Instagram verlangt einen Login. {LOGIN_HINT} ({detail})"
    return detail


def write_session_cookies(sessionid, path):
    """Write Instagram's sessionid cookie as a Netscape cookies.txt (the format yt-dlp reads); returns path."""
    sid = sessionid.strip().strip('"').strip()
    if sid.lower().startswith("sessionid="):  # pasted as name=value
        sid = sid[len("sessionid="):]
    if not sid or any(ch.isspace() or ch in ';,"' for ch in sid):
        raise ValueError("Instagram-Session-ID ungültig")
    expires = int(time.time()) + 365 * 24 * 3600  # Instagram decides validity; the file just must not expire it
    line = "\t".join([".instagram.com", "TRUE", "/", "TRUE", str(expires), "sessionid", sid])
    Path(path).write_text(f"# Netscape HTTP Cookie File\n{line}\n", encoding="utf-8")
    os.chmod(path, 0o600)
    return path


def session_valid(cookies):
    """Whether Instagram still accepts the login in a cookie file: True, False, or None if it can't be told."""
    try:
        jar = MozillaCookieJar(cookies)
        jar.load(ignore_discard=True, ignore_expires=True)
        cookies = {c.name: c.value for c in jar if "instagram.com" in c.domain}
        r = requests.get("https://www.instagram.com/accounts/edit/", cookies=cookies, headers={"User-Agent": UA},
                         allow_redirects=False, timeout=20)
    except Exception:  # unreadable file, network error: no verdict
        return None
    if r.is_redirect:  # logged out: Instagram sends to the login page (or home), like yt-dlp checks
        path = urlparse(urljoin("https://www.instagram.com/", r.headers.get("Location", ""))).path
        return False if path.startswith("/accounts/login") or path == "/" else None
    return True if r.status_code == 200 else None


# --- Step 1b: recipe web pages -------------------------------------------------

def normalize_url(url):
    """Comparable form of a recipe link: host without www, no scheme, query, fragment or trailing
    slash; Instagram /reel/, /reels/, /tv/ and /p/ links of one post are the same."""
    if not url:
        return ""
    p = urlparse(url.strip())
    host = (p.hostname or "").lower().removeprefix("www.")
    if host.endswith("instagram.com") and (sc := shortcode(url)):
        return f"instagram.com/p/{sc}"
    return host + p.path.rstrip("/")


def fetch_page(url):
    """Returns (html, final URL after redirects)."""
    if urlparse(url).scheme not in ("http", "https"):
        raise RuntimeError("Nur http(s)-Links werden unterstützt")
    try:
        r = requests.get(url, headers={"User-Agent": UA, "Accept-Language": "de-DE,de;q=0.9"}, timeout=30)
        r.raise_for_status()
    except requests.RequestException as e:
        raise RuntimeError(f"Seite nicht abrufbar: {e}") from e
    if "charset" not in r.headers.get("Content-Type", "").lower():
        r.encoding = r.apparent_encoding  # requests would assume ISO-8859-1 for text/html
    return r.text, r.url or url


def via_schema(html_text, url):
    """schema.org Recipe data (JSON-LD/microdata) via recipe-scrapers, rendered as plain text for the model."""
    from recipe_scrapers import scrape_html
    s = scrape_html(html_text, org_url=url, supported_only=False)

    def get(field):
        try:
            return getattr(s, field)()
        except Exception:  # recipe-scrapers raises per missing field
            return None

    ingredients = get("ingredients") or []
    if not ingredients:
        raise RuntimeError("keine Zutaten in den Rezeptdaten")
    lines = [f"Titel: {get('title') or ''}", f"Portionen: {get('yields') or 'unbekannt'}", "", "Zutaten:"]
    lines += [f"- {i}" for i in ingredients]
    lines += ["", "Zubereitung:"] + [f"{n}. {x}" for n, x in enumerate(get("instructions_list") or [], 1)]
    image = get("image")
    return {"caption": "\n".join(lines), "author": get("site_name") or urlparse(url).hostname or "",
            "thumbnail": urljoin(url, image) if image else None}


def via_page_text(html_text, url):
    """Fallback without structured data: the page's visible text."""
    from bs4 import BeautifulSoup
    soup = BeautifulSoup(html_text, "html.parser")
    og = soup.find("meta", attrs={"property": "og:image"})
    for tag in soup(["script", "style", "noscript", "svg", "nav", "footer", "aside", "form"]):
        tag.decompose()
    lines = (ln.strip() for ln in soup.get_text("\n").splitlines())
    text = "\n".join(ln for ln in lines if ln)
    if len(text) < 200:
        raise RuntimeError("Seite enthält kaum Text (evtl. nur per JavaScript geladen)")
    return {"caption": text[:PAGE_TEXT_LIMIT], "author": urlparse(url).hostname or "",
            "thumbnail": urljoin(url, og["content"]) if og and og.get("content") else None}


def fetch_web(url):
    html_text, final_url = fetch_page(url)
    try:
        res, method = via_schema(html_text, final_url), "schema.org"
    except Exception:  # no or unusable structured data
        res, method = via_page_text(html_text, final_url), "seitentext"
    res["method"] = method
    res["final_url"] = final_url
    return res


# --- Step 2: text -> structured German recipe ---------------------------------

KNOWN_NAMES_LIMIT = 500  # most frequent names sent along; keeps the prompt small


def extract_recipe(caption, author="", known_names=(), images=()):
    """known_names: ingredient names already used in the app; the model reuses them for the same ingredient.
    images: base64 JPEGs (photo of a cookbook page, screenshot), read together with the text."""
    import anthropic
    content = [{"type": "image", "source": {"type": "base64", "media_type": "image/jpeg", "data": data}} for data in images]
    content.append({"type": "text", "text": prompt_text(caption, author, known_names, bool(images))})
    msg = anthropic.Anthropic().messages.create(
        model=MODEL,
        max_tokens=16000,  # room for thinking, which newer models do by default
        system=SYSTEM,
        tools=[RECIPE_TOOL],
        # Forcing the tool ({"type": "tool"}) is rejected by models that think; the prompt asks for the call instead.
        tool_choice={"type": "auto", "disable_parallel_tool_use": True},
        messages=[{"role": "user", "content": content}],
    )
    if msg.stop_reason == "max_tokens":
        raise RuntimeError("Antwort des Modells abgeschnitten (Rezept zu lang)")
    tool = next((b for b in msg.content if b.type == "tool_use"), None)
    if tool is None:
        text = " ".join(getattr(b, "text", "") for b in msg.content if b.type == "text").strip()
        raise RuntimeError("Modell hat kein Rezept geliefert" + (f": {text[:200]}" if text else ""))
    return tool.input


def prompt_text(caption, author, known_names, with_images=False):
    if with_images:
        text = "Das Rezept steht auf den Bildern (Foto einer Buchseite oder Screenshot)."
        if caption and caption.strip():
            text += f"\n\nZusätzlicher Text:\n{caption}"
    else:
        text = f"Quelle: {author or 'unbekannt'}\n\nText:\n{caption}"
    names = list(known_names)[:KNOWN_NAMES_LIMIT]
    if names:
        text += "\n\nBereits verwendete Zutatennamen:\n" + ", ".join(names)
    return text


MAX_IMAGES = 4


def import_one(url=None, caption=None, cookies=None, cookie_note=None, known_names=(), images=()):
    if images:
        # Photos/screenshots: the model reads them; a link is only kept as source.
        if len(images) > MAX_IMAGES:
            raise RuntimeError(f"Höchstens {MAX_IMAGES} Bilder auf einmal")
        meta = {"caption": caption or "", "author": "", "thumbnail": None, "method": "image"}
    elif caption and caption.strip():
        # A pasted caption wins (typically the link fetch failed before).
        # The link is then only kept as source and, if possible, for the thumbnail.
        meta = {"caption": caption, "author": "", "thumbnail": None, "method": "text"}
        if url:
            try:
                meta["thumbnail"] = via_html(url).get("thumbnail")
            except Exception:
                pass
    elif url and is_instagram(url):
        meta = fetch_caption(url, cookies, cookie_note)
    elif url:
        meta = fetch_web(url)
    else:
        raise RuntimeError("Link oder Beschreibungstext nötig")
    recipe = extract_recipe(meta["caption"], meta["author"], known_names, **({"images": list(images)} if images else {}))
    recipe.update(source_url=url, thumbnail=meta["thumbnail"], fetch_method=meta["method"], warnings=[])
    if not recipe.get("recipe_found"):
        raise RuntimeError("kein Rezept im Text: " + (recipe.get("missing_reason") or "?"))
    if not recipe["ingredients"]:
        raise RuntimeError("keine Zutaten erkannt")
    if len(recipe["ingredients"]) < MIN_INGREDIENTS:  # e.g. a teaser text; kept, but worth a look
        recipe["warnings"].append(f"Nur {len(recipe['ingredients'])} Zutaten erkannt, bitte prüfen.")
    final = meta.get("final_url")
    if final and normalize_url(final) != normalize_url(url):
        # A dead link redirected to another page may be another recipe.
        recipe["source_url"] = final
        recipe["warnings"].append(f"Der Link wurde weitergeleitet zu {final}, bitte prüfen, ob es das gewünschte Rezept ist.")
    return recipe


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("url", nargs="?")
    ap.add_argument("--caption-file")
    ap.add_argument("--batch", help="file with one link per line")
    ap.add_argument("--cookies", help="cookies.txt (Netscape format) from a browser logged in to Instagram")
    ap.add_argument("--out", default="recipes")
    a = ap.parse_args()

    if a.batch:
        urls = [u.strip() for u in Path(a.batch).read_text().splitlines() if u.strip()]
        Path(a.out).mkdir(exist_ok=True)
        ok = 0
        for i, u in enumerate(urls, 1):
            try:
                r = import_one(u, cookies=a.cookies)
                (Path(a.out) / f"{shortcode(u) or i}.json").write_text(json.dumps(r, ensure_ascii=False, indent=2))
                print(f"[{i}/{len(urls)}] OK    {r['fetch_method']:<11} {len(r['ingredients']):>2} ingredients  {r['title']}")
                ok += 1
            except Exception as e:
                print(f"[{i}/{len(urls)}] FAIL  {u}\n          {e}")
            time.sleep(3)  # be gentle with Instagram
        print(f"\nResult: {ok}/{len(urls)} succeeded ({100 * ok // max(len(urls), 1)} %)")
        return

    if not (a.url or a.caption_file):
        ap.error("give a URL, --caption-file or --batch")
    try:
        caption = Path(a.caption_file).read_text() if a.caption_file else None
        r = import_one(a.url, caption, a.cookies)
    except Exception as e:
        sys.exit(f"Import failed: {e}")
    print(json.dumps(r, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
