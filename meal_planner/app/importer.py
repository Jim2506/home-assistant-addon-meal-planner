#!/usr/bin/env python3
"""Instagram recipe import: link -> structured recipe JSON in German.

Used by the add-on (app.main) and runnable standalone for testing.
Error messages raised here are shown in the UI, so they are German.

Setup:
  pip install anthropic requests yt-dlp instaloader
  export ANTHROPIC_API_KEY=sk-ant-...

Usage (from the add-on folder):
  python -m app.importer "https://www.instagram.com/reel/XXXX/"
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
from pathlib import Path

import requests

MODEL = os.environ.get("ANTHROPIC_MODEL", "claude-sonnet-5-5")

# Shopping categories in store-walk order; the shopping list is sorted by this.
# User-facing, therefore German.
CATEGORIES = [
    "Obst & Gemüse", "Milch, Käse & Eier", "Fleisch & Fisch", "Brot & Backwaren",
    "Nudeln, Reis & Getreide", "Konserven & Vorräte", "Gewürze, Öle & Soßen",
    "Tiefkühl", "Getränke", "Sonstiges",
]
UNITS = ["g", "kg", "ml", "l", "EL", "TL", "Stk.", "Prise", "Bund", "Dose", "Packung"]

# Tool schema and system prompt are intentionally German: it steers the model
# towards German output. See .docs/decisions/0002-language.md.
RECIPE_TOOL = {
    "name": "save_recipe",
    "description": "Speichert das aus dem Instagram-Text extrahierte Rezept.",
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
                        "name": {"type": "string", "description": "Grundform ohne Mengen-/Zubereitungshinweise, z. B. 'Zwiebel'."},
                        "amount": {"type": ["number", "null"]},
                        "unit": {"type": ["string", "null"], "enum": UNITS + [None]},
                        "note": {"type": ["string", "null"], "description": "z. B. 'gewürfelt', 'nach Belieben'."},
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

SYSTEM = f"""Du extrahierst Kochrezepte aus Instagram-Beschreibungstexten und gibst sie auf Deutsch strukturiert zurück.
Regeln:
- Erfinde nichts. Nur Zutaten und Schritte, die im Text stehen oder sich eindeutig daraus ergeben. Fehlt eine Menge, ist amount null.
- Ist der Text auf einer anderen Sprache, übersetze ins Deutsche.
- Ignoriere Hashtags, @-Erwähnungen, Werbung, Kalorien-Marketing und Aufforderungen wie 'Folge mir'.
- Stehen keine Zutaten im Text (z. B. 'Rezept in den Kommentaren', 'Kommentiere REZEPT'), setze recipe_found auf false.
- Mengen metrisch. Stückware als 'Stk.' mit dem Zählwort im Namen (z. B. 3 Stk. 'Knoblauchzehen').
- Mengen beziehen sich auf die im Text genannte Portionszahl.
- Kategorie je Zutat aus: {', '.join(CATEGORIES)}."""

UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/124.0 Safari/537.36")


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
    post = instaloader.Post.from_shortcode(instaloader.Instaloader(quiet=True).context, sc)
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


def fetch_caption(url, cookies=None):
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
    raise RuntimeError(" | ".join(errors))


# --- Step 2: caption -> structured German recipe -----------------------------

def extract_recipe(caption, author=""):
    import anthropic
    msg = anthropic.Anthropic().messages.create(
        model=MODEL,
        max_tokens=4000,
        system=SYSTEM,
        tools=[RECIPE_TOOL],
        tool_choice={"type": "tool", "name": "save_recipe"},
        messages=[{"role": "user", "content": f"Autor: {author or 'unbekannt'}\n\nBeschreibungstext:\n{caption}"}],
    )
    return next(b.input for b in msg.content if b.type == "tool_use")


def import_one(url=None, caption=None, cookies=None):
    if caption and caption.strip():
        # A pasted caption wins (typically the link fetch failed before).
        # The link is then only kept as source and, if possible, for the thumbnail.
        meta = {"caption": caption, "author": "", "thumbnail": None, "method": "text"}
        if url:
            try:
                meta["thumbnail"] = via_html(url).get("thumbnail")
            except Exception:
                pass
    elif url:
        meta = fetch_caption(url, cookies)
    else:
        raise RuntimeError("Link oder Beschreibungstext nötig")
    recipe = extract_recipe(meta["caption"], meta["author"])
    recipe.update(source_url=url, thumbnail=meta["thumbnail"], fetch_method=meta["method"])
    if not recipe.get("recipe_found"):
        raise RuntimeError("kein Rezept im Text: " + recipe.get("missing_reason", "?"))
    if len(recipe["ingredients"]) < 3:
        raise RuntimeError(f"nur {len(recipe['ingredients'])} Zutaten erkannt")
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
