#!/usr/bin/env python3
"""Build Two Sides into one self-contained HTML file.

Same rules as the rest of this workspace: one file, no external references,
under a byte budget the build enforces.
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "src"
DIST = ROOT / "dist"
OUT = DIST / "twosides.html"
PAGES = ROOT / "docs" / "index.html"
MAX_BYTES = 140 * 1024

PARTS = [("styles.css", "STYLES"), ("items.js", "ITEMS"), ("problems.js", "PROBLEMS"),
         ("algebra.js", "ALGEBRA"), ("app.js", "APP")]


def render() -> str:
    html = (SRC / "index.html").read_text(encoding="utf-8")
    for name, key in PARTS:
        html = html.replace(f"%%{key}%%", (SRC / name).read_text(encoding="utf-8"))
    return html


def main() -> int:
    html = render()
    n = len(html.encode("utf-8"))
    if "%%" in html:
        print("FAIL: unsubstituted placeholder")
        return 1
    if n > MAX_BYTES:
        print(f"FAIL: {n} bytes is over the {MAX_BYTES} byte budget")
        return 1
    if re.search(r'(?:src|href)\s*=\s*["\'](?:https?:|//)', html):
        print("FAIL: external reference would hit the network")
        return 1
    for path in (OUT, PAGES):
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(html, encoding="utf-8")
    print(f"built {OUT.relative_to(ROOT)} + {PAGES.relative_to(ROOT)} — {n:,} bytes ({n/1024:.0f} KB)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
