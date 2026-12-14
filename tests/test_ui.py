#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Two Sides UI tests — the real page in a real browser at phone and desktop widths.

These check the things unit tests cannot: that the layout does not overflow at
320–1440px, that the whole flow works from the keyboard, that a diagnosis is
visible on screen, that the hint leads to a step the app accepts, and that the
report carries the chain.

    python3 -m pytest tests/test_ui.py -q
"""
from __future__ import annotations

import json
import os
from pathlib import Path

import pytest

os.environ.setdefault("PLAYWRIGHT_BROWSERS_PATH", "/workspace/.pw-browsers")
_libs = "/workspace/syslibs/usr/lib/x86_64-linux-gnu"
if Path(_libs).is_dir():
    os.environ["LD_LIBRARY_PATH"] = ":".join(filter(None, [_libs, os.environ.get("LD_LIBRARY_PATH", "")]))

sync_playwright = pytest.importorskip("playwright.sync_api").sync_playwright

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist" / "twosides.html"

# This sandbox has no fontconfig default, so its generic sans-serif is a serif
# face. Real browsers show the page's own sans stack; this only restores that.
FONT_FIX = """
body, h1, h2, h3, p, li, dt, dd, label, button, .meta, .band, .pos, .note, .small {
  font-family: "Liberation Sans", Arial, Helvetica, sans-serif !important;
}
.equation, input, textarea, .log .eq, .picker button, .diff td, .report, .option .key {
  font-family: "Liberation Mono", "DejaVu Sans Mono", monospace !important;
}
"""


@pytest.fixture(scope="module")
def browser():
    with sync_playwright() as p:
        b = p.chromium.launch()
        yield b
        b.close()


def open_page(browser, width: int, height: int):
    page = browser.new_page(viewport={"width": width, "height": height})
    errors: list[str] = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.goto(DIST.as_uri())
    page.add_style_tag(content=FONT_FIX)
    page.wait_for_selector("#stepform")
    return page, errors


def submit(page, lhs: str, rhs: str) -> None:
    page.fill("#lhs", lhs)
    page.fill("#rhs", rhs)
    page.click("button[type=submit]")


def name_move(page, last: bool = False) -> None:
    page.wait_for_selector(".options")
    label = page.evaluate("TwoSidesApp.state().pending.label")
    page.click(f'button.option[data-c="{label}"]')
    page.wait_for_selector(".card.solved" if last else "#stepform")


def name_move_any(page) -> None:
    """Name the move whatever comes next: another step or the end of the chain."""
    page.wait_for_selector(".options")
    label = page.evaluate("TwoSidesApp.state().pending.label")
    page.click(f'button.option[data-c="{label}"]')
    page.wait_for_selector("#stepform, .card.solved")


@pytest.mark.parametrize("width,height", [(320, 720), (390, 844), (768, 1024), (1024, 800), (1440, 900)])
def test_no_horizontal_overflow_and_the_first_screen_has_the_task(browser, width, height) -> None:
    page, errors = open_page(browser, width, height)
    overflow = page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
    assert overflow <= 1, f"{width}px: content is {overflow}px wider than the screen"
    # the equation, both inputs and the check button are inside the first screen
    for sel in ("#current", "#lhs", "#rhs", "button[type=submit]"):
        box = page.eval_on_selector(sel, "e => e.getBoundingClientRect().top")
        assert box < height, f"{width}px: {sel} starts below the first screen ({box}px)"
    assert errors == []
    page.close()


def test_the_flow_works_from_the_keyboard_alone(browser) -> None:
    page, errors = open_page(browser, 390, 844)
    page.focus("#lhs")
    page.keyboard.press("Control+a")
    page.keyboard.type("3x")
    page.keyboard.press("Tab")
    page.keyboard.press("Control+a")
    page.keyboard.type("x+12")
    page.keyboard.press("Enter")
    page.wait_for_selector(".options")
    focused = page.evaluate("document.activeElement.className")
    assert "option" in focused, "the first name option should take focus"
    # the key hint on screen matches the keys that work
    label = page.evaluate("TwoSidesApp.state().pending.label")
    index = page.evaluate("TwoSidesApp.state().pending.choices.indexOf(TwoSidesApp.state().pending.label)")
    page.keyboard.press(str(index + 1))
    page.wait_for_selector("#stepform")
    assert page.evaluate("TwoSidesApp.state().steps[0].move") == label
    assert errors == []
    page.close()


def test_a_broken_step_shows_the_mistake_name_and_both_sides(browser) -> None:
    page, errors = open_page(browser, 1440, 900)
    submit(page, "3x", "x + 12")
    name_move(page)
    submit(page, "3x", "x + 7")
    page.wait_for_selector(".feedback.bad")
    title = page.inner_text(".feedback b")
    diff = page.inner_text(".diff")
    assert title == "Only the right side changed"
    assert "did not change" in diff and "changed by -5" in diff
    assert page.inner_text(".advice")
    assert errors == []
    page.close()


def test_the_hint_offers_a_move_the_app_then_accepts(browser) -> None:
    page, errors = open_page(browser, 390, 844)
    page.click('[data-act="hint"]')                       # band hint
    assert "first" in page.inner_text(".hintbox").lower()
    page.click('[data-act="hint"]')                       # concrete next move
    text = page.inner_text(".hintbox")
    assert "legal from here" in text
    step_text = page.evaluate("TwoSides.suggestMove(TwoSidesApp.state().equation).text")
    lhs, rhs = [s.strip() for s in step_text.split("=")]
    submit(page, lhs, rhs)
    page.wait_for_selector(".options")
    assert page.evaluate("TwoSidesApp.state().phase") == "choose"
    assert errors == []
    page.close()


def test_second_mistake_brings_the_concrete_hint_by_itself(browser) -> None:
    page, errors = open_page(browser, 390, 844)
    submit(page, "3x", "x + 7")
    page.wait_for_selector(".feedback.bad")
    assert not page.query_selector(".hintbox")
    submit(page, "3x", "x + 9")
    page.wait_for_selector(".feedback.bad")
    assert "legal from here" in page.inner_text(".hintbox")
    assert errors == []
    page.close()


def test_solving_and_the_teacher_report(browser) -> None:
    page, errors = open_page(browser, 910, 900)
    submit(page, "3x", "x + 12")
    name_move(page)
    submit(page, "2x", "12")
    name_move(page)
    submit(page, "x", "6")
    name_move(page, last=True)
    assert page.inner_text(".card.solved .equation.big").strip() == "x = 6"
    page.click('[data-act="report"]')
    page.wait_for_selector("#reportbox")
    report = page.eval_on_selector("#reportbox", "e => e.value")
    assert "Two Sides — 3x - 5 = x + 7" in report
    assert "divide both sides by 2" in report
    assert "Solution: x = 6" in report
    assert "nothing was sent anywhere" in report
    assert errors == []
    page.close()


def test_a_cancelling_out_problem_reaches_its_end(browser) -> None:
    page, errors = open_page(browser, 390, 844)
    bands = page.evaluate("TwoSidesApp.state().deck.map(function (d) { return d.band; })")
    index = bands.index("E")
    page.click(f'.picker button[data-i="{index}"]')
    page.wait_for_selector("#stepform")
    for _ in range(4):
        if page.query_selector(".card.solved"):
            break
        move = page.evaluate("TwoSides.suggestMove(TwoSidesApp.state().equation)")
        lhs, rhs = [part.strip() for part in move["text"].split("=")]
        submit(page, lhs, rhs)
        name_move_any(page)
    solved = page.inner_text(".card.solved")
    assert "No solution" in solved or "Every number works" in solved, solved
    assert errors == []
    page.close()


def test_the_state_survives_a_reload(browser) -> None:
    page, errors = open_page(browser, 390, 844)
    submit(page, "3x", "x + 12")
    name_move(page)
    page.reload()
    page.wait_for_selector("#stepform")
    assert page.evaluate("TwoSidesApp.state().steps.length") == 1
    assert page.evaluate("TwoSidesApp.state().equation") == "3x = x + 12"
    assert errors == []
    page.close()


def test_nothing_is_requested_from_the_network(browser) -> None:
    page = browser.new_page()
    requests: list[str] = []
    page.on("request", lambda r: requests.append(r.url))
    page.goto(DIST.as_uri())
    page.wait_for_selector("#stepform")
    page.wait_for_timeout(400)
    external = [u for u in requests if not u.startswith("file:")]
    assert external == [], external
    page.close()


def test_a_bracket_problem_is_shown_as_written(browser) -> None:
    """The learner has to see the bracket to be able to multiply it out."""
    page, errors = open_page(browser, 390, 844)
    chips = page.evaluate("TwoSidesApp.state().deck.map(function (d) { return d.eq; })")
    index = chips.index("2(x + 3) = 14")
    page.click(f'.picker button[data-i="{index}"]')
    page.wait_for_selector("#stepform")
    assert page.inner_text("#current").replace("\n", "").strip().startswith("2(x + 3)")
    assert page.eval_on_selector("#lhs", "e => e.value") == "2(x + 3)"
    submit(page, "2x + 6", "14")
    page.wait_for_selector(".options")
    assert page.evaluate("TwoSidesApp.state().pending.label") == "rewrite one side without changing its value"
    assert errors == []
    page.close()
