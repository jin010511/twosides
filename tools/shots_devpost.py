#!/usr/bin/env python3
"""Devpost upload images: 1200x800 (3:2) at 2x, five states of the live app.

    python3 tools/shots_devpost.py
"""
from __future__ import annotations

import os
import sys
from pathlib import Path

os.environ.setdefault("PLAYWRIGHT_BROWSERS_PATH", "/workspace/.pw-browsers")
_libs = "/workspace/syslibs/usr/lib/x86_64-linux-gnu"
if Path(_libs).is_dir():
    os.environ["LD_LIBRARY_PATH"] = ":".join(filter(None, [_libs, os.environ.get("LD_LIBRARY_PATH", "")]))

from playwright.sync_api import sync_playwright  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist" / "twosides.html"
OUT = ROOT / "screens" / "upload"

FONT_FIX = """
body, h1, h2, h3, p, li, dt, dd, label, button, .meta, .band, .pos, .note, .small {
  font-family: "Liberation Sans", Arial, Helvetica, sans-serif !important;
}
.equation, input, textarea, .log .eq, .picker button, .diff td, .report, .option .key {
  font-family: "Liberation Mono", "DejaVu Sans Mono", monospace !important;
}
"""


def shot(page, name: str) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    page.wait_for_timeout(200)
    page.mouse.move(1180, 20)
    page.screenshot(path=str(OUT / name))
    print("wrote", (OUT / name).relative_to(ROOT))


def submit(page, lhs: str, rhs: str) -> None:
    page.fill("#lhs", lhs)
    page.fill("#rhs", rhs)
    page.click("button[type=submit]")


def name_move(page, last: bool = False) -> None:
    page.wait_for_selector(".options")
    label = page.evaluate("TwoSidesApp.state().pending.label")
    page.click(f'button.option[data-c="{label}"]')
    page.wait_for_selector(".card.solved" if last else "#stepform")


def main() -> int:
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": 1200, "height": 800}, device_scale_factor=2)
        page.goto(DIST.as_uri())
        page.add_style_tag(content=FONT_FIX)
        page.wait_for_selector("#stepform")
        shot(page, "1-start.png")

        submit(page, "3x", "x + 12")
        page.wait_for_selector(".options")
        shot(page, "2-name-the-move.png")
        name_move(page)

        submit(page, "3x", "x + 7")
        page.wait_for_selector(".feedback.bad")
        page.evaluate("window.scrollTo(0, 210)")
        shot(page, "3-one-sided.png")
        page.evaluate("window.scrollTo(0, 0)")

        page.click('.picker button[data-i="1"]')
        page.wait_for_selector("#stepform")
        submit(page, "2x + 3", "14")
        page.wait_for_selector(".feedback.bad")
        page.evaluate("window.scrollTo(0, 210)")
        shot(page, "4-bracket.png")
        page.evaluate("window.scrollTo(0, 0)")

        page.click('.picker button[data-i="0"]')
        page.wait_for_selector("#stepform")
        submit(page, "3x", "x + 12")
        name_move(page)
        submit(page, "2x", "12")
        name_move(page)
        submit(page, "x", "6")
        name_move(page, last=True)
        page.evaluate("window.scrollTo(0, 0)")
        shot(page, "5-solved.png")
        browser.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
