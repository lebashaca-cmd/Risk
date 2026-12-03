"""Turns the generated docs in website/web/docs into site/data/docs.json for the Next site.

    cd website && python3 tools/export_bot_data.py ../discord-bot-python && python3 tools/build_docs.py
    python3 ../site/scripts/import_docs.py

Re-run both whenever the bot's commands or docs-src change."""
import html
import json
import re
from pathlib import Path

HERE = Path(__file__).resolve().parent
SRC = HERE.parent.parent / "website" / "web" / "docs"
OUT = HERE.parent / "data"

groups = {}
pages = []
nav_html = (SRC / "index.html").read_text()
side = re.search(r'<aside class="side"[^>]*>(.*?)</aside>', nav_html, re.S).group(1)
for g in re.finditer(r'<p class="nav-title">(.*?)</p><ul>(.*?)</ul>', side, re.S):
    groups[html.unescape(g.group(1))] = [
        (a.group(1), html.unescape(a.group(2))) for a in re.finditer(r'<a href="([^"]*)"[^>]*>(.*?)</a>', g.group(2))
    ]
nav = [{"group": g, "items": [{"slug": "" if s in ("./", "") else s, "title": t} for s, t in items]} for g, items in groups.items()]

def fix(body):
    body = re.sub(r'href="(\./|)"', 'href="/docs"', body)
    body = re.sub(r'href="(?!https?:|/|#|mailto:)([^"#]+)(#[^"]*)?"', lambda m: f'href="/docs/{m.group(1)}{m.group(2) or ""}"', body)
    body = re.sub(r'href="/docs/\./?"', 'href="/docs"', body)
    return body

for f in sorted(SRC.glob("*.html")):
    text = f.read_text()
    art = re.search(r"<article>(.*?)</article>", text, re.S)
    if not art:
        continue
    title = html.unescape(re.search(r"<title>(.*?) · Risk docs</title>", text).group(1)) if " · Risk docs" in text else "Risk documentation"
    desc = html.unescape(re.search(r'<meta name="description" content="(.*?)">', text, re.S).group(1))
    body = art.group(1)
    toc = []
    for m in re.finditer(r'<h([23]) id="([^"]+)">(.*?)</h\1>', body, re.S):
        label = html.unescape(re.sub(r'<a class="anchor".*?</a>', "", m.group(3)))
        label = html.unescape(re.sub(r"<[^>]+>", "", label)).strip()
        if m.group(1) == "2":
            toc.append({"id": m.group(2), "title": label})
    pages.append({"slug": "" if f.stem == "index" else f.stem, "title": title, "description": desc, "html": fix(body), "toc": toc})

search = json.loads((SRC / "search.json").read_text())
for s in search:
    u = s["u"]
    s["u"] = "/docs" if u in ("./", "") else "/docs/" + u.lstrip("./")
OUT.mkdir(exist_ok=True)
(OUT / "docs.json").write_text(json.dumps({"nav": nav, "pages": pages}, separators=(",", ":")))
(OUT / "docs-search.json").write_text(json.dumps(search, separators=(",", ":")))
print(len(pages), "pages", len(search), "search entries")

# ---- commands for /commands and /api/commands, in the shape the page expects
bot = json.loads((HERE.parent.parent / "website" / "data" / "bot.json").read_text())
cats = {}
for c in bot["commands"]:
    if c.get("kind") != "prefix":
        continue
    key = re.sub(r"[^a-z0-9]+", "-", c["category"].lower())
    cat = cats.setdefault(key, {"name": c["category"], "commands": [], "count": 0})
    ex = [e for e in c.get("examples", []) if e]
    cat["commands"].append({
        "name": c["name"], "description": c.get("description") or "",
        "usage": "!" + (ex[0] if ex and ex[0].startswith(c["name"]) else c["name"]),
        "aliases": c.get("aliases", []), "permissions": [c["permission"]] if c.get("permission") else [],
    })
for cat in cats.values():
    cat["commands"].sort(key=lambda x: x["name"])
    cat["count"] = len(cat["commands"])
(OUT / "risk-commands.json").write_text(json.dumps({"prefixes": bot.get("prefixes", ["!"]), "categories": cats}, separators=(",", ":")))
print(sum(c["count"] for c in cats.values()), "commands")
