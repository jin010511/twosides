#!/usr/bin/env python3
"""Screenshot Two Sides at phone (390) and desktop (1440).

Walks the real interface: start screen, the move-name question, two kinds of
diagnosis (one side only, bracket multiplied out wrongly), a finished chain and
the report. Writes PNGs into screens/<tag>/.

    python3 tools/shoot.py --tag r2
"""
from __future__ import annotations

import argparse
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

# This headless sandbox has no fontconfig default, so its "sans-serif" lands on a
# serif face. Every real browser (Windows, macOS, Android) shows the page's own
# sans stack; this only restores that for the screenshots.
FONT_FIX = """
body, h1, h2, h3, p, li, dt, dd, label, button, .meta, .band, .pos, .note, .small {
  font-family: "Liberation Sans", Arial, Helvetica, sans-serif !important;
}
.equation, input, textarea, .log .eq, .picker button, .diff td, .report, .option .key {
  font-family: "Liberation Mono", "DejaVu Sans Mono", monospace !important;
}
"""
VIEWPORTS = {"390": (390, 844), "1440": (1440, 900)}


def shot(page, tag: str, name: str) -> None:
    out = ROOT / "screens" / tag
    out.mkdir(parents=True, exist_ok=True)
    page.wait_for_timeout(150)
    page.screenshot(path=str(out / name), full_page=False)
    print("wrote", (out / name).relative_to(ROOT))


def step(page, lhs: str, rhs: str) -> None:  # style tag lives in <head>, so it survives renders
    page.fill("#lhs", lhs)
    page.fill("#rhs", rhs)
    page.click("button[type=submit]")


def name_the_move(page, last: bool = False) -> None:
    page.wait_for_selector(".options")
    label = page.evaluate("TwoSidesApp.state().pending.label")
    page.click(f'button.option[data-c="{label}"]')
    page.wait_for_selector(".card.solved" if last else "#stepform")


def walk(page, vp: str, tag: str) -> None:
    page.goto(DIST.as_uri())
    page.add_style_tag(content=FONT_FIX)
    page.wait_for_selector("#stepform")
    shot(page, tag, f"01-start-{vp}.png")

    step(page, "3x", "x + 12")
    page.wait_for_selector(".options")
    shot(page, tag, f"02-name-the-move-{vp}.png")
    name_the_move(page)

    # the classic mistake: the move went to one side only
    step(page, "3x", "x + 7")
    page.wait_for_selector(".feedback.bad")
    shot(page, tag, f"03-one-side-{vp}.png")

    # the bracket mistake, on problem 2
    page.click('.picker button[data-i="1"]')
    page.wait_for_selector("#stepform")
    step(page, "2x + 3", "14")
    page.wait_for_selector(".feedback.bad")
    shot(page, tag, f"04-bracket-{vp}.png")

    # back to problem 1 and finish a chain
    page.click('.picker button[data-i="0"]')
    page.wait_for_selector("#stepform")
    step(page, "3x", "x + 12")
    name_the_move(page)
    step(page, "2x", "12")
    name_the_move(page)
    step(page, "x", "6")
    name_the_move(page, last=True)
    shot(page, tag, f"05-solved-{vp}.png")

    page.click('[data-act="report"]')
    page.wait_for_selector("#reportbox")
    shot(page, tag, f"06-report-{vp}.png")

    # the second hint: a concrete legal move, computed from the line on screen
    page.click('.picker button[data-i="2"]')
    page.wait_for_selector("#stepform")
    page.click('[data-act="hint"]')
    page.click('[data-act="hint"]')
    page.wait_for_selector(".hintbox .nextmove")
    shot(page, tag, f"07-next-move-{vp}.png")


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--tag", default="r2")
    args = ap.parse_args()
    with sync_playwright() as p:
        browser = p.chromium.launch()
        narrow = browser.new_page(viewport={"width": 320, "height": 640}, device_scale_factor=2)
        narrow.goto(DIST.as_uri())
        narrow.add_style_tag(content=FONT_FIX)
        narrow.wait_for_selector("#stepform")
        shot(narrow, args.tag, "08-narrow-320.png")
        narrow.close()
        for vp, (w, h) in VIEWPORTS.items():
            page = browser.new_page(viewport={"width": w, "height": h}, device_scale_factor=2)
            page.on("pageerror", lambda e: print("  PAGE ERROR:", e))
            page.on("console", lambda m: print("  console:", m.type, m.text) if m.type == "error" else None)
            walk(page, vp, args.tag)
            page.close()
        browser.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
