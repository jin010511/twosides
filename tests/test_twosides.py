#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Two Sides tests — run the real app core (algebra.js) and the real page.

1) build: one file, no network, byte budget
2) parser: implicit multiplication, fractions, decimals, unicode minus, errors
3) solving: unique / none / all
4) one step: legal moves and their names; the one-move rule; the answer-only refusal
5) diagnosis: each misconception gets its own name, not a generic sentence
6) choices: four names, one true, and a note explaining what each wrong one would do
7) every curated and generated problem is solvable with legal, nameable moves
8) terminal states: solved, no solution, every number
9) accessibility and markup rules
"""
from __future__ import annotations

import json
import re
from fractions import Fraction
from pathlib import Path

import pytest
import quickjs

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
DIST = ROOT / "dist" / "twosides.html"


@pytest.fixture(scope="module")
def js():
    ctx = quickjs.Context()
    for name in ("items.js", "problems.js", "algebra.js"):
        ctx.eval((SRC / name).read_text(encoding="utf-8"))
    return ctx


@pytest.fixture(scope="module")
def html() -> str:
    return DIST.read_text(encoding="utf-8")


def call(js, expr: str):
    js.eval("var _out = " + expr + ";")
    return json.loads(js.eval("JSON.stringify(_out)"))


def step(js, prev: str, nxt: str) -> dict:
    js.eval(f"var _r = TwoSides.checkStep({json.dumps(prev)}, {json.dumps(nxt)});")
    return json.loads(js.eval(
        "JSON.stringify({ok: _r.ok, kind: _r.kind, message: _r.message || null,"
        "label: _r.ok ? _r.move.label : null, done: _r.done || false,"
        "diagnosis: _r.diagnosis || null, diff: _r.diff || null,"
        "choices: _r.choices || null, notes: _r.notes || null,"
        "terminal: _r.terminal || null})"))


# --------------------------------------------------------------- 1. build
def test_build_is_one_offline_file(html: str) -> None:
    assert html.startswith("<!doctype html>")
    assert 'lang="en"' in html
    assert not re.search(r'(?:src|href)\s*=\s*["\'](?:https?:|//)', html)
    assert "fetch(" not in html and "XMLHttpRequest" not in html
    assert len(html.encode("utf-8")) < 140 * 1024
    assert "PROBLEMS" in html and "TwoSides" in html


# -------------------------------------------------------------- 2. parser
def test_parser_reads_what_students_type(js) -> None:
    out = call(js, """[
      TwoSides.pstr(TwoSides.parse("2x")),
      TwoSides.pstr(TwoSides.parse("3(x+1)")),
      TwoSides.pstr(TwoSides.parse("x/3")),
      TwoSides.pstr(TwoSides.parse("5 − 2x")),
      TwoSides.pstr(TwoSides.parse("-(x - 4)")),
      TwoSides.pstr(TwoSides.parse("1/2x + 1")),
      TwoSides.pstr(TwoSides.parse("0.5x")),
      TwoSides.pstr(TwoSides.parse("2 × x"))
    ]""")
    assert out[0] == "2x"
    assert out[1] == "3x + 3"
    assert out[2] == "x/3"
    assert out[3] == "-2x + 5"
    assert out[4] == "-x + 4"
    assert out[5] == "x/2 + 1"
    assert out[6] == "x/2"
    assert out[7] == "2x"


def test_parser_rejects_non_linear_and_broken_input(js) -> None:
    sides = call(js, """["x*x", "2(x + 1", "3y + 1", "x/0", ""].map(function (s) {
      try { TwoSides.parse(s); return "accepted"; } catch (e) { return e.message; }
    })""")
    assert "x by x" in sides[0]                   # not a linear step
    assert "bracket" in sides[1]
    assert "do not understand" in sides[2]
    assert "divide by zero" in sides[3]
    assert "empty" in sides[4]

    eqs = call(js, """["2x = ", "1 = 2 = 3", "2 = 3", "x"].map(function (s) {
      try { TwoSides.parseEquation(s); return "accepted"; } catch (e) { return e.message; }
    })""")
    assert "early" in eqs[0] or "empty" in eqs[0]
    assert "two sides with one =" in eqs[1]
    assert eqs[2] == "accepted"                   # readable: a constant equation, terminal
    assert "two sides with one =" in eqs[3]


def test_parse_errors_are_worded_for_a_learner(js) -> None:
    out = call(js, 'TwoSides.checkStep("2x + 1 = 9", "2x + = 9")')
    assert out["ok"] is False and out["kind"] == "parse"
    assert out["message"].endswith(".") and len(out["message"]) < 160


# -------------------------------------------------------------- 3. solving
def test_solve_kinds(js) -> None:
    out = call(js, """[
      TwoSides.solve(TwoSides.parseEquation("2x = 12")).kind,
      TwoSides.fstr(TwoSides.solve(TwoSides.parseEquation("2x = 12")).x),
      TwoSides.solve(TwoSides.parseEquation("x + 1 = x + 2")).kind,
      TwoSides.solve(TwoSides.parseEquation("2(x + 1) = 2x + 2")).kind,
      TwoSides.fstr(TwoSides.solve(TwoSides.parseEquation("x/3 = 5")).x),
      TwoSides.fstr(TwoSides.solve(TwoSides.parseEquation("3x = 1")).x)
    ]""")
    assert out == ["unique", "6", "none", "all", "15", "1/3"]


# ------------------------------------------------------------- 4. one step
LEGAL = [
    ("3x - 5 = x + 7", "3x = x + 12", "add 5 to both sides", False),
    ("3x = x + 12", "2x = 12", "subtract x from both sides", False),
    ("2x = 12", "x = 6", "divide both sides by 2", True),
    ("2(x + 3) = 14", "2x + 6 = 14", "rewrite one side without changing its value", False),
    ("5 - 2x = 11", "-2x = 6", "subtract 5 from both sides", False),
    ("-2x = 6", "x = -3", "divide both sides by -2", True),
    ("x/3 = 5", "x = 15", "multiply both sides by 3", True),
    ("4x + 3 = 3x + 8", "x + 3 = 8", "subtract 3x from both sides", False),
    ("2x = 12", "12 = 2x", "swap the two sides", False),
    ("2x = 12", "4x = 24", "multiply both sides by 2", False),
    ("3x = x + 12", "3x - x = 12", "subtract x from both sides", False),
    ("5 - 2x = 11", "-2x + 5 = 11", "rewrite one side without changing its value", False),
    ("x/2 = 3", "x = 6", "multiply both sides by 2", True),
]


def test_legal_steps_and_their_names(js) -> None:
    for prev, nxt, label, done in LEGAL:
        out = step(js, prev, nxt)
        assert out["ok"] is True, (prev, nxt, out)
        assert out["label"] == label, (prev, nxt, out["label"])
        assert out["done"] is done, (prev, nxt, out)


def test_one_move_rule_refuses_two_moves_in_one_line(js) -> None:
    """3x - 5 = x + 7 -> 2x = 12 subtracts x AND adds 5: two moves, one line."""
    out = step(js, "3x - 5 = x + 7", "2x = 12")
    assert out["ok"] is False and out["kind"] == "many"
    assert "more than one move" in out["message"]
    assert out["diff"]["left"]["line"].startswith("changed by")
    assert out["diff"]["left"]["line"] == out["diff"]["right"]["line"]   # one compound change on both sides


def test_writing_the_answer_is_not_a_step(js) -> None:
    for prev, answer in [("3x - 5 = x + 7", "x = 6"), ("2(x + 3) = 14", "x = 4"), ("x/3 + 4 = 9", "x = 15")]:
        out = step(js, prev, answer)
        assert out["ok"] is False and out["kind"] == "answer", (prev, out)
        assert "not a step" in out["message"]


def test_repeated_equation_is_refused(js) -> None:
    out = step(js, "2x = 12", "2x = 12")
    assert out["ok"] is False and out["kind"] == "same"


def test_guessing_the_answer_does_not_pass(js) -> None:
    out = step(js, "3x - 5 = x + 7", "x = 6")
    assert out["ok"] is False


# ------------------------------------------------------------- 5. diagnosis
DIAGNOSED = [
    # (prev, next, expected misconception id, a word from the title)
    ("3x - 5 = x + 7", "3x = x + 7", "one_side", "right side"),
    ("2x = 12", "2x = 13", "one_side", "right side"),
    ("3x - 5 = x + 7", "3x = x + 2", "sign_transfer", "opposite"),
    ("2x + 3 = 9", "2x = 9 + 3", "sign_transfer", "opposite"),
    ("2(x + 3) = 14", "2x + 3 = 14", "partial_bracket", "x term"),
    ("3(x - 2) = 9", "3x - 2 = 9", "partial_bracket", "x term"),
    ("2x + 1 = x + 4", "3x + 2 = x + 5", "x_one_side", "x terms"),
    ("5 - 2x = 11", "5 - 4x = 13", "x_one_side", "x terms"),
    ("2x = 12", "2x + 2 = 13", "different_amount", "same amount"),
    ("x + 5 = 9", "x = 9 - 3", "different_amount", "same amount"),
]


def test_each_mistake_is_named(js) -> None:
    for prev, nxt, want, word in DIAGNOSED:
        out = step(js, prev, nxt)
        assert out["ok"] is False and out["kind"] == "broken", (prev, nxt, out)
        diag = out["diagnosis"]
        assert diag["id"] == want, (prev, nxt, diag)
        assert word.lower() in (diag["title"] + " " + diag["detail"]).lower(), (prev, nxt, diag)
        # every diagnosis carries the per-side change, so the learner can check it
        assert out["diff"]["left"]["line"] and out["diff"]["right"]["line"]


def test_diagnosis_is_specific_not_generic(js) -> None:
    """The three headline mistakes must produce three different sentences."""
    texts = set()
    for prev, nxt in [("3x - 5 = x + 7", "3x = x + 7"), ("3x - 5 = x + 7", "3x = x + 2"), ("2(x + 3) = 14", "2x + 3 = 14")]:
        texts.add(step(js, prev, nxt)["diagnosis"]["detail"])
    assert len(texts) == 3


# --------------------------------------------------------------- 6. choices
def test_move_choices_are_four_with_one_truth_and_notes(js) -> None:
    out = call(js, """(function () {
      var r = TwoSides.checkStep("2x = 12", "x = 6");
      var label = TwoSides.moveLabel(r.move);
      return {n: r.choices.length, at: r.choices.indexOf(label), uniq: new Set(r.choices).size,
              notes: r.notes, ok: r.notes.every(function (s) { return s && s.length > 10; })};
    })()""")
    assert out["n"] == 4 and out["uniq"] == 4
    assert 0 <= out["at"] < 4
    assert out["ok"] is True


def test_wrong_choice_notes_say_what_would_break(js) -> None:
    notes = call(js, 'TwoSides.checkStep("3x - 5 = x + 7", "3x = x + 12").notes')
    assert any("only one side" in n for n in notes)
    assert any("not what you wrote" in n or "not the one you wrote" in n for n in notes)


# ---------------------------------------------- 7. every problem is solvable
def _fmt(a: Fraction, b: Fraction) -> str:
    def xterm(v: Fraction) -> str:
        if v == 1:
            return "x"
        if v == -1:
            return "-x"
        if v.denominator == 1:
            return f"{v.numerator}x"
        return f"({v.numerator}/{v.denominator})x"

    out = xterm(a) if a else ""
    if b:
        if not out:
            return str(b)
        out += f" + {b}" if b > 0 else f" - {abs(b)}"
    return out or "0"


def _coeffs(js, text: str):
    js.eval(f"var _e = TwoSides.parseEquation({json.dumps(text)});")
    raw = json.loads(js.eval(
        "JSON.stringify([_e.left.a, _e.left.b, _e.right.a, _e.right.b])"))
    return [Fraction(v["n"], v["d"]) for v in raw]


def _walk(js, text: str, limit: int = 8) -> list[str]:
    """Solve with single legal moves only, the way the app demands."""
    steps: list[str] = []
    for _ in range(limit):
        js.eval(f"var _e = TwoSides.parseEquation({json.dumps(text)});")
        if json.loads(js.eval("JSON.stringify(TwoSides.terminalOf(_e) !== null)")):
            return steps
        a, b, c, d = _coeffs(js, text)
        if c != 0:
            nxt = f"{_fmt(a - c, b)} = {_fmt(Fraction(0), d)}"
        elif b != 0:
            nxt = f"{_fmt(a, Fraction(0))} = {_fmt(Fraction(0), d - b)}"
        elif a != 1:
            nxt = f"x = {_fmt(Fraction(0), (d) / a)}"
        else:
            return steps
        res = step(js, text, nxt)
        assert res["ok"] is True, (text, nxt, res)
        assert res["label"], (text, nxt)
        steps.append(nxt)
        text = json.loads(js.eval("JSON.stringify(_r.equation)"))
    raise AssertionError(f"did not finish: {text}")


def test_every_curated_item_solves_in_legal_named_steps(js) -> None:
    items = call(js, "ITEMS.map(function (i) { return i.eq; })")
    assert len(items) == 5
    for eq in items:
        steps = _walk(js, eq)
        assert 1 <= len(steps) <= 4, (eq, steps)


def test_generated_problems_cover_every_band_and_solve(js) -> None:
    deck = call(js, "PROBLEMS.set(20261215, 12)")
    assert {p["band"] for p in deck} == {"A", "B", "C", "D", "E"}
    seen = set()
    for p in deck:
        assert p["eq"] not in seen, p["eq"]
        seen.add(p["eq"])
        a, b, c, d = _coeffs(js, p["eq"])
        if p["band"] != "E":
            assert a != c, p["eq"]                    # a generated practice problem has one answer
        steps = _walk(js, p["eq"])
        assert steps, p["eq"]


def test_generated_problems_are_integer_solutions(js) -> None:
    deck = call(js, "PROBLEMS.set(777, 9)")
    for p in deck:
        if p["band"] == "E":
            continue
        js.eval(f"var _s = TwoSides.solve(TwoSides.parseEquation({json.dumps(p['eq'])}));")
        sol = json.loads(js.eval("JSON.stringify(_s.kind === 'unique' ? [_s.x.n, _s.x.d] : null)"))
        assert sol and sol[1] == 1, (p["eq"], sol)


def test_suggested_next_move_is_always_legal(js) -> None:
    """The hint that offers a move must never propose a step the app would refuse."""
    deck = call(js, "PROBLEMS.set(99, 10).concat(ITEMS)")
    for p in deck:
        move = call(js, f"TwoSides.suggestMove({json.dumps(p['eq'])})")
        if move is None:
            assert json.loads(js.eval(f"JSON.stringify(TwoSides.terminalOf(TwoSides.parseEquation({json.dumps(p['eq'])})) !== null)")), p["eq"]
            continue
        if p["eq"].find("(") >= 0:
            assert move["op"] == "rewrite", (p["eq"], move)
        res = step(js, p["eq"], move["text"])
        assert res["ok"] is True, (p["eq"], move, res)
        assert res["label"] == move["label"], (p["eq"], move, res["label"])


# ------------------------------------------------------- 8. terminal states
def test_no_solution_and_every_number(js) -> None:
    out = call(js, """[
      TwoSides.terminalOf(TwoSides.parseEquation("2 = 5")),
      TwoSides.terminalOf(TwoSides.parseEquation("2 = 2")),
      TwoSides.terminalOf(TwoSides.parseEquation("x = 6")),
      TwoSides.terminalOf(TwoSides.parseEquation("2x = 12"))
    ]""")
    assert out[0] == {"kind": "none"}
    assert out[1] == {"kind": "all"}
    assert out[2]["kind"] == "solved" and out[2]["x"] == {"n": 6, "d": 1}
    assert out[3] is None


def test_cancelling_out_reaches_a_terminal_state(js) -> None:
    out = step(js, "2x + 3 = 2x + 7", "3 = 7")
    assert out["ok"] is True and out["terminal"] == {"kind": "none"}
    out2 = step(js, "3(x + 2) = 3x + 6", "3x + 6 = 3x + 6")
    assert out2["ok"] is True and out2["label"].startswith("rewrite")


# --------------------------------------------------------- 9. accessibility
def test_accessibility_markup(html: str) -> None:
    app = (SRC / "app.js").read_text(encoding="utf-8")
    assert 'aria-live="polite"' in app
    assert 'role="group"' in app
    assert ":focus-visible" in html
    assert "prefers-reduced-motion" in html
    assert "onclick=" not in html
    assert 'class="skip"' in html                       # skip link
    assert 'aria-labelledby="moveq"' in app
    assert "press 1–4" in app                           # keyboard hint is on screen
    assert 'aria-describedby="formhint"' in app
    assert "aria-pressed" in app


def test_no_database_or_network_in_the_page(html: str) -> None:
    assert "localStorage" in html
    assert not re.search(r"https?://(?!www\.w3\.org)", html)
