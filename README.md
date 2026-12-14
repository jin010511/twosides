# Two Sides

**An equation checker that grades the move, not the answer.**

ConstructEd 2026 entry · solo · Understand and Diagnose / Support and Empower.

Two Sides is a small web app where a learner solves a linear equation **one legal move at a
time**. They type the next line of the working, the app checks that both sides still have the same
solution, and then it asks them to *name the move* they just made. A correct final answer written
without a legal chain does not get through — and when a step breaks the equality, the app says
**which mistake** did it, in the terms a teacher would use.

Live: <https://jin010511.github.io/twosides/> · Source: this repository · one 62 KB HTML file,
no account, no network.

---

## The problem it takes seriously

ConstructEd's premise is that grades reward the right answer while understanding lags behind.
That shows up sharply in algebra. A learner can copy a worked example, or guess `x = 6` from the
answer key, and still be unable to say *why* subtracting `x` from both sides is allowed while
subtracting `x` from one side is not. Most practice tools mark the final line right or wrong; the
line that carries the reasoning is never checked.

Two Sides puts the check where the reasoning is: on the step, on the learner's name for it, and on
the moment it goes wrong.

## What the learner does

1. Work a problem from the deck (five hand-written starters + generated practice problems with
   integer answers, in five shapes: x on both sides, brackets, a negative x, x divided by a
   number, and the case where x cancels out).
2. Type the next line — left side and right side in two fields.
3. The app answers one of five things:
   * **Both sides still equal** — the solution did not change; now name the move from four options.
   * **Not a legal step** — with the mistake named: *"Only the right side changed. The left side is
     still 3x."*, plus a table of what changed on each side.
   * **That is two moves at once** — one line may change one term or one factor, not both.
   * **That is the answer, not a step** — `x = 6` written straight from `3x - 5 = x + 7`.
   * **I cannot read that step** — a parse problem, worded for a learner.
4. After the name is confirmed, the step joins the visible chain. When `x` stands alone, or x
   cancels out, the chain ends: *solved*, *no solution*, or *every number works*.
5. The session keeps a tally of what went wrong, and **Make a report for my teacher** copies the
   chain, the solution and the mistake tally as plain text. Nothing leaves the browser.

## How the checking works

* **Exact arithmetic.** Expressions parse into linear polynomials with rational coefficients
  (integer numerator and denominator, reduced). No floating point, so `1/3` stays `1/3` and two
  lines can be compared exactly.
* **Equivalence by solution set.** For `ax + b = cx + d` the solution set is fully determined, so
  two lines are equivalent exactly when their solution sets match — including *no solution* and
  *every number*, which a numeric sample of x values gets wrong.
* **One move at a time, enforced.** `detectMove` accepts only a change that is **one term** (the
  same term added or subtracted on both sides) or **one factor** (both sides multiplied or divided
  by the same number), plus a rewrite of one side or a swap. A line that changes a term *and* a
  constant is refused as two moves — a rule the earlier version of this app got wrong, and that
  `tests/test_twosides.py::test_one_move_rule_refuses_two_moves_in_one_line` now pins down.
* **The mistake gets a name.** Seven diagnoses, each computed from what changed on each side:
  only one side changed · the sign went the wrong way · only the x term inside a bracket was
  multiplied · the x term changed on one side only · both sides changed by different amounts ·
  the line stopped being the same equation · the answer was written instead of a step.
  Each comes with a plain-language sentence and, where it applies, the arithmetic (`2 × 3 = 6`).
* **The name question.** Four options: the true name plus three that would break a step, each with
  a note saying what it would have done ("that would change only one side, so the two sides would
  no longer be equal"). The order is fixed, so a class sees the same quiz.
* **Hints that help a stuck learner.** First press: what to do in this kind of problem. Second
  press: one legal move from the line on screen, computed with the same rules the checker uses, so
  the suggestion can never be a step the app would refuse (`tests/test_twosides.py::
  test_suggested_next_move_is_always_legal`). Two mistakes in a row bring it up on their own.

## What is measured (see `docs/EVALUATION.md`)

68 hand-labelled steps (45 development, 23 held-out), three checkers, same lines:

| Checker | Illegal caught | Legal wrongly refused | Named the mistake |
|---|---:|---:|---:|
| final-answer only | 0 / 27 | 0 / 18 | — |
| equation only (no one-move rule, no name question) | 22 / 27 | 0 / 18 | — |
| **Two Sides** | **27 / 27** | **0 / 18** | **27 / 27** |
| **Two Sides, held-out set** | **13 / 13** | **0 / 10** | **13 / 13** |

The equation-only checker is correct and still lets five illegal lines through: they keep the same
solution, so nothing but the one-move rule and the name question can catch them.

Plus: 35 automated tests (22 core/build, 13 in a real browser at 320–1440 px), and zero network
requests after the page opens.

## What this is not

Linear equations in one variable only: `x·x`, x in a denominator, two variables and systems are
refused rather than guessed. The corpus is small and hand-written, the learners in it are
simulated lines, and **no measured learning gain is claimed** — a classroom pilot is the next step.
There is no teacher account and no class dashboard: the report is a text the learner can hand over.

## Run it, test it, rebuild it

```bash
python3 -m http.server 8080 -d dist     # http://localhost:8080
python3 -m pytest tests -q              # 35 tests (browser tests need Playwright)
python3 study/evaluate.py               # corpus evaluation
python3 study/simulate.py               # scripted error models
python3 build.py                        # rebuild dist/twosides.html from src/
python3 tools/shoot.py --tag review     # screenshots at 390 and 1440
```

The build is one file and it enforces its own budget: it fails on a placeholder left behind, on any
external `src`/`href` (the page must work with no network), and above 140 KB.

## Files

```
src/index.html    page shell (hero, main, footer)
src/styles.css    the whole visual system, two columns ≥861px, one column below
src/items.js      the five hand-written starter equations
src/problems.js   problem generator: five shapes, integer answers built backwards
src/algebra.js    rational arithmetic, parser, solution sets, move detection, diagnosis
src/app.js        state, rendering, keyboard, report
tests/            core + build tests, and browser tests (Playwright)
study/            labelled corpus, held-out set, evaluation, scripted error models
docs/             evaluation write-up, review rounds
screens/          phone and desktop screenshots
```
