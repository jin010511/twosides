#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Two Sides 검증 — 실제 앱 JS 를 quickjs 로 실행해 수학 코어와 화면 규칙을 확인한다.

1) 빌드: 단일 파일·외부 요청 0·바이트 예산
2) 파서: 암시적 곱셈 2x·3(x+1), 분수, 유니코드 마이너스, 오류 처리
3) 해: 유일해/해없음/항등식
4) 한 단계 검사: 합법/위법(양변 불일치)/동일 식/한 번에 여러 동작
5) 5개 문항의 정답 체인을 끝까지 걸어 해에 도달하는지
6) '정답만 적은' 경우(추측)는 통과하지 못하는지
7) 이동 이름 4지선다 구성
"""
from __future__ import annotations

import json
import re
from pathlib import Path

import pytest
import quickjs

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
DIST = ROOT / "dist" / "twosides.html"


@pytest.fixture(scope="module")
def js():
    ctx = quickjs.Context()
    ctx.eval((SRC / "items.js").read_text(encoding="utf-8"))
    ctx.eval((SRC / "algebra.js").read_text(encoding="utf-8"))
    return ctx


@pytest.fixture(scope="module")
def html() -> str:
    return DIST.read_text(encoding="utf-8")


def call(js, js_expr: str):
    js.eval("var _out = " + js_expr + ";")
    return json.loads(js.eval("JSON.stringify(_out)"))


# ------------------------------------------------------------------- build
def test_build_is_one_offline_file(html: str) -> None:
    assert html.startswith("<!doctype html>")
    assert 'lang="en"' in html
    assert not re.search(r'(?:src|href)\s*=\s*["\'](?:https?:|//)', html)
    assert "fetch(" not in html and "XMLHttpRequest" not in html
    assert len(html.encode("utf-8")) < 140 * 1024


# ------------------------------------------------------------------ parser
def test_parser_reads_what_students_type(js) -> None:
    out = call(js, """[
      TwoSides.pstr(TwoSides.parse("2x")),
      TwoSides.pstr(TwoSides.parse("3(x+1)")),
      TwoSides.pstr(TwoSides.parse("x/3")),
      TwoSides.pstr(TwoSides.parse("5 − 2x")),
      TwoSides.pstr(TwoSides.parse("-(x - 4)")),
      TwoSides.pstr(TwoSides.parse("1/2x + 1"))
    ]""")
    assert out[0] == "2x"
    assert out[1] == "3x + 3"
    assert out[2] == "x/3"
    assert out[3] == "-2x + 5"
    assert out[4] == "-x + 4"
    assert out[5] == "x/2 + 1"


def test_parser_rejects_non_linear_and_broken_input(js) -> None:
    out = call(js, """["x*x", "2x = ", "2(x + 1", "3y + 1", "2 = 3"].map(function (s) {
      try { TwoSides.parseEquation(s); return "accepted"; } catch (e) { return "error"; }
    })""")
    assert out[0] == "error"  # x times x is not a linear step
    assert out[1] == "error"  # missing side
    assert out[2] == "error"  # unclosed bracket
    assert out[3] == "error"  # unknown letter
    assert out[4] == "accepted"


def test_solve_kinds(js) -> None:
    out = call(js, """[
      TwoSides.solve(TwoSides.parseEquation("2x = 12")).kind,
      TwoSides.fstr(TwoSides.solve(TwoSides.parseEquation("2x = 12")).x),
      TwoSides.solve(TwoSides.parseEquation("x + 1 = x + 2")).kind,
      TwoSides.solve(TwoSides.parseEquation("2(x + 1) = 2x + 2")).kind,
      TwoSides.fstr(TwoSides.solve(TwoSides.parseEquation("x/3 = 5")).x)
    ]""")
    assert out == ["unique", "6", "none", "all", "15"]


# --------------------------------------------------------------- one step
def test_legal_steps_and_their_names(js) -> None:
    cases = [
        ("3x - 5 = x + 7", "3x = x + 12", "add 5 to both sides", False),
        ("3x = x + 12", "2x = 12", "subtract x from both sides", False),
        ("2x = 12", "x = 6", "divide both sides by 2", True),
        ("2(x + 3) = 14", "2x + 6 = 14", "rewrite one side without changing its value", False),
        ("5 - 2x = 11", "-2x = 6", "subtract 5 from both sides", False),
        ("-2x = 6", "x = -3", "divide both sides by -2", True),
        ("x/3 = 5", "x = 15", "multiply both sides by 3", True),
        ("4x + 3 = 3x + 8", "x + 3 = 8", "subtract 3x from both sides", False),
    ]
    for prev, nxt, label, done in cases:
        out = call(js, f'TwoSides.checkStep({json.dumps(prev)}, {json.dumps(nxt)})')
        assert out["ok"] is True, (prev, nxt, out)
        assert TwoSides_label(out) == label, (prev, nxt, TwoSides_label(out))
        assert out["done"] is done, (prev, nxt, out)


def TwoSides_label(out: dict) -> str:
    """The human label of the move in a checkStep result ('' when there is none)."""
    move = out.get("move")
    if not move:
        return ""
    return move["label"]


def test_move_label_matches(js) -> None:
    out = call(js, """[
      TwoSides.moveLabel(TwoSides.detectMove(
        TwoSides.parseEquation("3x - 5 = x + 7"), TwoSides.parseEquation("3x = x + 12"))),
      TwoSides.moveLabel(TwoSides.detectMove(
        TwoSides.parseEquation("2x = 12"), TwoSides.parseEquation("x = 6")))
    ]""")
    assert out == ["add 5 to both sides", "divide both sides by 2"]


def test_wrong_step_is_caught_with_a_reason(js) -> None:
    # the classic mistake: doing it to one side only
    out = call(js, 'TwoSides.checkStep("3x - 5 = x + 7", "3x = x + 7")')
    assert out["ok"] is False and out["kind"] == "broken"
    assert "did not change" in out["message"]
    assert "same amount" in out["message"]

    # arithmetic slip that changes the solution
    out2 = call(js, 'TwoSides.checkStep("2x = 12", "x = 7")')
    assert out2["ok"] is False and out2["kind"] == "broken"


def test_repeated_equation_is_refused(js) -> None:
    out = call(js, 'TwoSides.checkStep("2x = 12", "2x = 12")')
    assert out["ok"] is False and out["kind"] == "same"


def test_guessing_the_answer_does_not_pass(js) -> None:
    """The whole point: writing x = 6 without legal moves is not a solution path."""
    out = call(js, 'TwoSides.checkStep("3x - 5 = x + 7", "x = 6")')
    assert out["ok"] is False
    assert out["kind"] in ("broken", "unclear")


def test_two_moves_at_once_is_not_a_step(js) -> None:
    out = call(js, 'TwoSides.checkStep("5 - 2x = 11", "2x = -6")')
    assert out["ok"] is False and out["kind"] == "unclear"


# ------------------------------------------------------------- full chains
CHAINS = {
    "3x - 5 = x + 7": (["3x = x + 12", "2x = 12", "x = 6"], "6"),
    "2(x + 3) = 14": (["2x + 6 = 14", "2x = 8", "x = 4"], "4"),
    "5 - 2x = 11": (["-2x = 6", "x = -3"], "-3"),
    "x/3 + 4 = 9": (["x/3 = 5", "x = 15"], "15"),
    "4x + 3 = 3x + 8": (["x + 3 = 8", "x = 5"], "5"),
}


def test_every_item_solves_in_legal_steps(js) -> None:
    for start, (steps, answer) in CHAINS.items():
        prev = start
        for i, nxt in enumerate(steps):
            out = call(js, f"TwoSides.checkStep({json.dumps(prev)}, {json.dumps(nxt)})")
            assert out["ok"] is True, (start, nxt, out)
            last = i == len(steps) - 1
            assert out["done"] is last, (start, nxt, out)
            prev = out["equation"]
        assert out["x"] is not None
        assert out["x"]["n"] / out["x"]["d"] == float(answer), (start, out["x"])


def test_items_cover_different_first_moves(js) -> None:
    firsts = []
    for start, (steps, _) in CHAINS.items():
        out = call(js, f"TwoSides.checkStep({json.dumps(start)}, {json.dumps(steps[0])})")
        firsts.append(TwoSides_label(out))
    assert len(set(firsts)) == len(firsts)  # five different first moves


# ---------------------------------------------------------------- choices
def test_move_choices_are_four_and_include_the_truth(js) -> None:
    out = call(js, """(function () {
      var r = TwoSides.checkStep("2x = 12", "x = 6");
      var label = TwoSides.moveLabel(r.move);
      return {n: r.choices.length, has: r.choices.indexOf(label), uniq: new Set(r.choices).size};
    })()""")
    assert out["n"] == 4
    assert out["has"] >= 0
    assert out["uniq"] == 4


# ------------------------------------------------------------ accessibility
def test_accessibility_markup(html: str) -> None:
    app = (SRC / "app.js").read_text(encoding="utf-8")
    assert 'aria-live="polite"' in app
    assert 'role="group"' in app
    assert ":focus-visible" in html
    assert "prefers-reduced-motion" in html
    assert "onclick=" not in html
    assert 'label class="side"' in app
    assert "press 1–4" not in app  # choices use digits but the hint is not needed twice
