#!/usr/bin/env python3
"""Refresh curriculum.json from the public Google Drive curriculum folders.

Run this whenever files in the Drive folders change, then redeploy the site:

    python3 tools/sync_curriculum.py

It reads Google's public folder pages (no login, no API key), so the folders
must stay shared as "Anyone with the link can view". If a fetch fails the old
curriculum.json is left untouched.
"""
import html
import json
import re
import subprocess
import sys
import time
from datetime import date
from pathlib import Path

SECTIONS = [
    {"id": "ela", "title": "ELA", "folder": "1HGKOf1kEcZhVu0rJKFU48c-rGwidifZf"},
    {"id": "stem", "title": "STEM", "folder": "1e_lZFZYpJA1RFK4P51Z5Uyq3O6vRwrXf"},
]
ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "private" / "curriculum.json"
THUMBS = ROOT / "thumbs"
MAX_DEPTH = 4
UA = "Mozilla/5.0 (compatible; UpSTREAM curriculum sync)"


def fetch(folder_id):
    # curl is used because some Python installs ship without SSL certificates
    url = f"https://drive.google.com/embeddedfolderview?id={folder_id}"
    out = subprocess.run(["curl", "-sSL", "--fail", "--max-time", "30", "-A", UA, url],
                         capture_output=True, text=True)
    if out.returncode != 0:
        sys.exit(f"Could not read folder {folder_id}: {out.stderr.strip()}")
    time.sleep(0.25)  # be polite
    return out.stdout


ENTRY = re.compile(r'<div class="flip-entry" id="entry-([^"]+)"(.*?)(?=<div class="flip-entry" id="entry-|</div></div></body>|$)', re.S)


def kind_of(href, mime):
    if "/drive/folders/" in href:
        return "folder"
    if "/document/" in href:
        return "doc"
    if "/presentation/" in href:
        return "slides"
    if "/spreadsheets/" in href:
        return "sheet"
    if "pdf" in mime:
        return "pdf"
    if "image" in mime:
        return "image"
    if "video" in mime:
        return "video"
    return "file"


def links(kind, fid, href):
    if kind == "doc":
        base = f"https://docs.google.com/document/d/{fid}"
        return base + "/preview", base + "/export?format=pdf"
    if kind == "slides":
        base = f"https://docs.google.com/presentation/d/{fid}"
        return base + "/embed", base + "/export/pdf"
    if kind == "sheet":
        base = f"https://docs.google.com/spreadsheets/d/{fid}"
        return base + "/preview", base + "/export?format=xlsx"
    return (f"https://drive.google.com/file/d/{fid}/preview",
            f"https://drive.google.com/uc?export=download&id={fid}")


def save_thumb(fid, url):
    """Google's preview links expire within hours, so keep our own copy of each image."""
    THUMBS.mkdir(exist_ok=True)
    dest = THUMBS / f"{fid}.jpg"
    out = subprocess.run(["curl", "-sSL", "--fail", "--max-time", "30", "-A", UA, "-o", str(dest), url],
                         capture_output=True, text=True)
    if out.returncode != 0 or not dest.exists() or dest.stat().st_size < 500:
        dest.unlink(missing_ok=True)
        return None
    return f"thumbs/{fid}.jpg"


def parse(page):
    items = []
    for m in ENTRY.finditer(page):
        fid, body = m.group(1), m.group(2)
        href = re.search(r'<a href="([^"]+)"', body)
        title = re.search(r'flip-entry-title">([^<]*)', body)
        if not (href and title):
            continue
        href = html.unescape(href.group(1))
        mime = re.search(r'/type/([^"]+)"', body)
        mime = html.unescape(mime.group(1)) if mime else ""
        thumb = re.search(r'flip-entry-thumb"><img src="([^"]+)"', body)
        mod = re.search(r'flip-entry-last-modified"><div>([^<]*)', body)
        kind = kind_of(href, mime)
        item = {"id": fid, "type": kind, "title": html.unescape(title.group(1)).strip(),
                "modified": html.unescape(mod.group(1)).strip() if mod else ""}
        if kind != "folder":
            preview, download = links(kind, fid, href)
            # open view-only for Google files so visitors never land on an edit screen
            opened = re.sub(r"/edit.*$", "/view", href) if kind in ("doc", "slides", "sheet") else href
            item.update(open=opened, preview=preview, download=download)
            if thumb:
                saved = save_thumb(fid, re.sub(r"=s\d+$", "=s480", html.unescape(thumb.group(1))))
                if saved:
                    item["thumb"] = saved
        items.append(item)
    return items


def crawl(folder_id, depth=0):
    items = parse(fetch(folder_id))
    if depth < MAX_DEPTH:
        for it in items:
            if it["type"] == "folder":
                it["children"] = crawl(it["id"], depth + 1)
    return items


def count_files(items):
    return sum(count_files(i["children"]) if i["type"] == "folder" else 1 for i in items)


def main():
    data = {"generated": date.today().isoformat(), "sections": []}
    for s in SECTIONS:
        print(f"Reading {s['title']} ...")
        children = crawl(s["folder"])
        if not children:
            sys.exit(f"No items found for {s['title']}; keeping the old curriculum.json.")
        data["sections"].append({"id": s["id"], "title": s["title"], "folder": s["folder"],
                                 "items": children})
        print(f"  {len(children)} units, {count_files(children)} files")
    OUT.write_text(json.dumps(data, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"Wrote {OUT.name}")


if __name__ == "__main__":
    main()
