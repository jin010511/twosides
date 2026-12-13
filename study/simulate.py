#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Two Sides — what does the checker actually catch?

A checker that flags everything is useless, and one that flags nothing is worse.
This script builds synthetic steps from the five lesson equations with five error
models, runs each through the real app core (algebra.js in QuickJS), and reports:

  detection rate  — share of illegal steps that were refused
  false-alarm rate — share of legal steps that were refused

The learners are simulated on purpose: this measures the checker's logic, not
real students. Numbers here are reproducible with `python3 study/simulate.py`.
"""
from __future__ import annotations

import json
from pathlib import Path

import quickjs

ROOT = Path(__file__).resolve().parent.parent
OUT = Path(__file__).resolve().parent / "results.json"

CHAINS = {
    "3x - 5 = x + 7": ["3x = x + 12", "2x = 12", "x = 6"],
    "2(x + 3) = 14": ["2x + 6 = 14", "2x = 8", "x = 4"],
    "5 - 2x = 11": ["-2x = 6", "x = -3"],
    "x/3 + 4 = 9": ["x/3 = 5", "x = 15"],
    "4x + 3 = 3x + 8": ["x + 3 = 8", "x = 5"],
}


def split(eq: str) -> tuple[str, str]:
    left, right = eq.split("=")
    return left.strip(), right.strip()


_CTX = None


def _ctx() -> quickjs.Context:
    global _CTX
    if _CTX is None:
        _CTX = quickjs.Context()
        _CTX.eval((ROOT / "src" / "algebra.js").read_text(encoding="utf-8"))
    return _CTX


def one_side_wrong(prev: str, nxt: str) -> str | None:
    """Apply the move only to the left side, leaving the right side as it was."""
    js = _ctx()
    js.eval(f"var _r = TwoSides.checkStep({json.dumps(prev)}, {json.dumps(nxt)});")
    raw = js.eval(
        "JSON.stringify(_r.ok && _r.move.term && _r.move.k ? "
        "{d: TwoSides.pstr(_r.move.k), op: _r.move.op} : null)")
    move = json.loads(raw)
    if not move:
        return None
    left, right = split(prev)
    new_left = split(nxt)[0]
    return f"{new_left} = {right}"


def variants(prev: str, nxt: str) -> dict[str, str | None]:
    left, right = split(prev)
    nleft, nright = split(nxt)
    final = nleft.strip().lstrip("-") == "x" or nright.strip().lstrip("-") == "x"
    return {
        "correct": nxt,
        "left_only": one_side_wrong(prev, nxt),
        "sign_flipped": f"{left} = {right}" if final else None,
        "arith_slip": f"{nleft} = {nright} + 1",
        "jump_to_answer": None,
    }


def main() -> int:
    js = quickjs.Context()
    js.eval((ROOT / "src" / "algebra.js").read_text(encoding="utf-8"))

    def check(prev: str, nxt: str) -> dict:
        js.eval(f"var _r = TwoSides.checkStep({json.dumps(prev)}, {json.dumps(nxt)});")
        return json.loads(js.eval(
            "JSON.stringify({ok: _r.ok, kind: _r.kind, "
            "label: _r.ok ? TwoSides.moveLabel(_r.move) : null})"))

    counts = {
        "legal": {"total": 0, "refused": 0},
        "illegal": {"total": 0, "refused": 0},
    }
    by_model: dict[str, dict[str, int]] = {}

    def record(model: str, illegal: bool, refused: bool) -> None:
        bucket = "illegal" if illegal else "legal"
        counts[bucket]["total"] += 1
        counts[bucket]["refused"] += 1 if refused else 0
        row = by_model.setdefault(model, {"total": 0, "refused": 0, "illegal": illegal})
        row["total"] += 1
        row["refused"] += 1 if refused else 0

    # 1. the correct chain — must always pass
    for start, steps in CHAINS.items():
        prev = start
        for nxt in steps:
            res = check(prev, nxt)
            record("correct_step", False, not res["ok"])
            prev = nxt

    # 2. legal alternatives a learner may prefer
    alternatives = [
        ("3x = x + 12", "2x = 12 + 0", "arithmetic no-op"),
        ("x/3 = 5", "5 = x/3", "swap sides"),
        ("5 - 2x = 11", "-2x + 5 = 11", "rewrite (reorder terms)"),
    ]
    for prev, nxt, _name in alternatives:
        res = check(prev, nxt)
        record("legal_alternative", False, not res["ok"])

    # 3. error models
    for start, steps in CHAINS.items():
        prev = start
        answer = None
        for nxt in steps:
            left, right = split(prev)
            # a) did it to one side only
            broken = one_side_wrong(prev, nxt)
            if broken and broken != nxt:
                res = check(prev, broken)
                record("one_side_only", True, not res["ok"])
            # b) arithmetic slip: constant off by one on one side
            res = check(prev, f"{split(nxt)[0]} = {split(nxt)[1]} + 1")
            record("arith_slip", True, not res["ok"])
            prev = nxt
        # c) guessed the final answer instead of solving
        left, right = split(prev)
        val = check(prev, f"x = 0")
        record("guess_answer", True, not val["ok"])

    # d) a legal step with a different name: the equation check passes, so the
    #    name question is the part that catches a learner who cannot say what
    #    they did. Count how often the true name differs from the step's name,
    #    and confirm every step offers exactly one correct name among four.
    renamed = 0
    renamed_cases = 0
    single_correct = 0
    for start, steps in CHAINS.items():
        prev = start
        for nxt in steps:
            a = check(prev, nxt)
            js.eval(f"var _r = TwoSides.checkStep({json.dumps(prev)}, {json.dumps(nxt)});")
            choices = json.loads(js.eval("JSON.stringify(_r.ok ? _r.choices : [])"))
            label = json.loads(js.eval("JSON.stringify(_r.ok ? TwoSides.moveLabel(_r.move) : null)"))
            if choices:
                if sum(1 for c in choices if c == label) == 1 and len(set(choices)) == 4:
                    single_correct += 1
            left, right = split(prev)
            alt = f"({left}) + 2 = ({right}) + 2"
            b = check(prev, alt)
            if b["ok"] and label:
                renamed_cases += 1
                if b["label"] != label:
                    renamed += 1
            prev = nxt

    detection = counts["illegal"]["refused"] / max(1, counts["illegal"]["total"])
    false_alarm = counts["legal"]["refused"] / max(1, counts["legal"]["total"])
    result = {
        "legal_steps": counts["legal"],
        "illegal_steps": counts["illegal"],
        "detection_rate": round(detection, 4),
        "false_alarm_rate": round(false_alarm, 4),
        "by_model": by_model,
        "name_channel": {
            "legal_alternative_steps_tested": renamed_cases,
            "steps_where_the_name_changed": renamed,
            "steps_with_four_options_and_one_correct_name": single_correct,
        },
        "note": "Synthetic learners. Measures the checker's logic, not learning gains.",
    }
    OUT.write_text(json.dumps(result, indent=2), encoding="utf-8")
    print(json.dumps(result, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
