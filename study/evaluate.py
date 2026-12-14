#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Two Sides — what does the checker catch, and what does it name?

Three checkers are run over the same labelled corpus (study/corpus.json):

  A. final-answer only      what a practice tool does when it marks the last
                            line: it never looks at a middle line
  B. equation only          the same equivalence test the app uses, without the
                            one-move rule and without the name question
  C. Two Sides              equation test + one-move rule + name question, and
                            the misconception it reports

The corpus is written by hand, not generated from the app's own error models,
so agreement between the app and the labels is a measurement, not a tautology.

Numbers written here are the ones the app's story quotes.
Run: python3 study/evaluate.py
"""
from __future__ import annotations

import json
from collections import Counter, defaultdict
from pathlib import Path

import quickjs

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
OUT = HERE / "results.json"
CORPUS = HERE / "corpus.json"
HOLDOUT = HERE / "corpus-holdout.json"

LABELS = {
    "one_side": "only one side changed",
    "sign_transfer": "sign moved without changing",
    "partial_bracket": "only the x term in the bracket",
    "x_one_side": "x term changed on one side only",
    "different_amount": "both sides changed, different amounts",
    "answer": "wrote the answer instead of a step",
    "many": "two moves in one line",
}


def load_core():
    js = quickjs.Context()
    for name in ("items.js", "problems.js", "algebra.js"):
        js.eval((ROOT / "src" / name).read_text(encoding="utf-8"))
    return js


def check(js, prev: str, nxt: str) -> dict:
    js.eval(f"var _r = TwoSides.checkStep({json.dumps(prev)}, {json.dumps(nxt)});")
    return json.loads(js.eval(
        "JSON.stringify({ok: _r.ok, kind: _r.kind, id: _r.diagnosis ? _r.diagnosis.id : null,"
        "label: _r.ok ? _r.move.label : null})"))


def same_solution(js, prev: str, nxt: str) -> bool:
    """Checker B: does the line keep the same solution? Nothing else is looked at."""
    ok = js.eval(
        " (function () { try { var a = TwoSides.parseEquation(" + json.dumps(prev) + ");"
        " var b = TwoSides.parseEquation(" + json.dumps(nxt) + ");"
        " return TwoSides.sameSolution(a, b); } catch (e) { return false; } })()")
    return bool(ok)


def run_set(name: str, path: Path, js) -> dict:
    corpus = json.loads(path.read_text(encoding="utf-8"))
    rows = []
    for case in corpus["cases"]:
        res = check(js, case["prev"], case["next"])
        rows.append({
            "id": case["id"], "prev": case["prev"], "next": case["next"],
            "truth": case["label"],
            "A_final_answer_only": "accepted",
            "B_equation_only": "accepted" if same_solution(js, case["prev"], case["next"]) else "refused",
            "C_two_sides": "accepted" if res["ok"] else "refused",
            "C_name": res["id"] or res["kind"],
            "C_move": res["label"],
        })

    legal = [r for r in rows if r["truth"] == "legal"]
    illegal = [r for r in rows if r["truth"] != "legal"]

    def caught(key, bucket):
        return sum(1 for r in bucket if r[key] == "refused")

    def wrongly_refused(key):
        return sum(1 for r in legal if r[key] == "refused")

    summary = {
        "corpus": {"legal": len(legal), "illegal": len(illegal), "total": len(rows)},
        "checkers": {
            "A_final_answer_only": {
                "illegal_caught": caught("A_final_answer_only", illegal),
                "legal_wrongly_refused": wrongly_refused("A_final_answer_only"),
                "named_the_mistake": 0,
            },
            "B_equation_only": {
                "illegal_caught": caught("B_equation_only", illegal),
                "legal_wrongly_refused": wrongly_refused("B_equation_only"),
                "named_the_mistake": 0,
            },
            "C_two_sides": {
                "illegal_caught": caught("C_two_sides", illegal),
                "legal_wrongly_refused": wrongly_refused("C_two_sides"),
                "named_the_mistake": sum(1 for r in illegal if r["C_name"] == r["truth"]),
            },
        },
        "by_mistake": {},
        "misnamed": [],
        "note": "Hand-written corpus. Measures the checker's decisions on lines a teacher would grade the same way. "
                "It says nothing about learning gains.",
    }

    per = defaultdict(lambda: {"n": 0, "caught": 0, "named": 0})
    for r in illegal:
        row = per[r["truth"]]
        row["n"] += 1
        row["caught"] += 1 if r["C_two_sides"] == "refused" else 0
        row["named"] += 1 if r["C_name"] == r["truth"] else 0
        if r["C_name"] != r["truth"]:
            summary["misnamed"].append({"id": r["id"], "truth": r["truth"], "said": r["C_name"], "step": f"{r['prev']} -> {r['next']}"})
    for key, row in per.items():
        summary["by_mistake"][key] = dict(row, meaning=LABELS.get(key, key))

    n_i = len(illegal)
    n_l = len(legal)
    summary["rates"] = {
        "A_illegal_caught": round(caught("A_final_answer_only", illegal) / n_i, 3),
        "B_illegal_caught": round(caught("B_equation_only", illegal) / n_i, 3),
        "C_illegal_caught": round(caught("C_two_sides", illegal) / n_i, 3),
        "C_legal_accepted": round((n_l - wrongly_refused("C_two_sides")) / n_l, 3),
        "C_named_exactly": round(sum(1 for r in illegal if r["C_name"] == r["truth"]) / n_i, 3),
    }
    summary["label_counts"] = dict(Counter(r["truth"] for r in rows))
    summary["rows"] = rows
    summary["set"] = name
    return summary


def main() -> int:
    js = load_core()
    dev = run_set("development", CORPUS, js)
    hold = run_set("held-out", HOLDOUT, js)
    OUT.write_text(json.dumps({"development": dev, "held_out": hold}, indent=2, ensure_ascii=False), encoding="utf-8")
    for summary in (dev, hold):
        report(summary)
    return 0


def report(summary: dict) -> None:
    n_i = summary["corpus"]["illegal"]
    n_l = summary["corpus"]["legal"]
    print(f"[{summary['set']}] {n_l} legal, {n_i} illegal")
    print(f"  A final-answer only : caught {summary['checkers']['A_final_answer_only']['illegal_caught']}/{n_i}")
    print(f"  B equation only     : caught {summary['checkers']['B_equation_only']['illegal_caught']}/{n_i}, "
          f"legal refused {summary['checkers']['B_equation_only']['legal_wrongly_refused']}/{n_l}")
    print(f"  C Two Sides         : caught {summary['checkers']['C_two_sides']['illegal_caught']}/{n_i}, "
          f"legal refused {summary['checkers']['C_two_sides']['legal_wrongly_refused']}/{n_l}, "
          f"named {summary['checkers']['C_two_sides']['named_the_mistake']}/{n_i}")
    for key, row in sorted(summary["by_mistake"].items()):
        print(f"    {key:16s} {row['caught']}/{row['n']} caught, {row['named']}/{row['n']} named")
    if summary["misnamed"]:
        print("  named differently:")
        for m in summary["misnamed"]:
            print(f"    {m['id']} truth={m['truth']} said={m['said']}")


if __name__ == "__main__":
    raise SystemExit(main())
