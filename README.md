# Two Sides

**An equation checker that grades the move, not the answer.**

ConstructEd 2026 entry · solo · Understand and Diagnose / Support and Empower.

Two Sides is a small web app where a learner solves a linear equation **one legal move at a
time**. They type the next line of the working, the app checks that both sides still have the same
solution, and then it asks them to *name the move* they just made. A correct final answer written
without a legal chain does not get through.

Live: <https://jin010511.github.io/twosides/> · Source: this repository.

---

## The problem it takes seriously

ConstructEd's premise is that grades reward the right answer while understanding lags behind.
That shows up sharply in algebra. A learner can copy a worked example, or guess `x = 6` from the
answer key, and still be unable to say *why* subtracting `x` from both sides is allowed while
subtracting `x` from one side is not. Most practice tools mark the final line right or wrong; the
line that actually carries the reasoning is never checked.

Two Sides puts the check where the reasoning is: on the step, and on the learner's name for it.

## What the learner does

1. Pick one of five equations (both sides with `x`, brackets, a minus in front of `x`, `x` divided
   by a number, and `x` on both sides in small numbers).
2. Type the next line — left side and right side in two fields.
3. The app answers one of four things:
   * **Both sides still equal** — the solution did not change; now choose the name of the move from
     four options.
   * **Not a legal step** — with the actual arithmetic: "the left side did not change but the right
     side changed by −5. A legal step changes both sides by the same amount."
   * **I cannot read that step** — a parse problem, worded for a learner.
   * **Same equation** — no move was made.
4. After the name is confirmed, the step joins the visible chain. When `x` stands alone on one side
   and a number on the other, the equation is solved and the whole chain is shown as the answer —
   not just `x = 6`.

## How the checking works

* **Exact arithmetic.** Expressions are parsed into linear polynomials with rational coefficients
  (numerator/denominator integers, reduced). No floating point anywhere, so `1/3` stays `1/3` and
  two lines are compared exactly.
* **Equivalence by solution.** For a linear equation `ax + b = cx + d` the solution set is fully
  determined, so two lines are equivalent exactly when they have the same solution set — including
  the "no solution" and "all x" cases. A learned tolerance or a numeric sample of x values would get
  both of those wrong.
* **Naming the move.** The app works out what changed on each side and derives the move: add or
  subtract a term on both sides, multiply or divide both sides by a number, rewrite one side, or
  swap sides. It then offers four names — the true one plus three that would break a step ("subtract
  the same term from the left side only"). The order is fixed, so a class sees the same quiz.
* **One move at a time.** A line that reaches the same solution by two moves at once (`5 − 2x = 11`
  → `2x = −6`) is refused as "not one move" rather than silently accepted.

## What it catches (reproducible)

`python3 study/simulate.py` builds steps from the five equations with scripted error models and runs
each through the real core. Result in `study/results.json`:

| Steps | Count | Refused |
| --- | --- | --- |
| Correct chain (must pass) | 12 | 0 |
| Legal alternatives (swap sides, rewrite, reorder) | 3 | 0 |
| Did the move to one side only | 7 | 7 |
| Arithmetic slip (constant off by one) | 12 | 12 |
| Guessed the final answer | 5 | 5 |

Detection 24/24, false alarms 0/15. The name channel was exercised on 12 legal-but-different steps
(all 12 got a different name than the original, so the name question is doing work), and all 12
steps offered four options with exactly one correct name.

**Read this honestly:** the learners are simulated and the error models are deliberately the ones
the checker is designed around, so 100% detection says the logic behaves as specified — it is *not*
a claim about real students. A real cohort will produce errors these five models do not contain
(misreading `2x` as `2 + x`, dropping a negative sign while copying, and so on). The next study is a
classroom one; it is not done yet.

## Run it

```bash
python3 build.py                # dist/twosides.html and docs/index.html (one file, ~31 KB)
python3 -m pytest tests -q      # 14 tests
python3 study/simulate.py       # the error-model table above
```

The app is one self-contained HTML file: no framework, no network requests, no account. It runs from
a downloaded file and keeps the current chain in `localStorage`, so a closed tab does not lose the
working.

## Tests (14)

* Build: single file, under budget, no external reference, no `fetch`.
* Parser: `2x`, `3(x+1)`, `x/3`, `5 − 2x` (unicode minus), `-(x−4)`, `1/2x`; and refusals for `x*x`,
  an unclosed bracket, an unknown letter, an empty side.
* Solver: unique / no solution / all x.
* One step: legal moves and their names across all five equations; one-side-only and arithmetic
  errors get a specific reason; repeating a line is refused; guessing `x = 6` is refused; two moves
  at once is refused.
* Full chains: every equation is solved from start to `x` in legal steps, and the last step alone is
  marked solved.
* Choices: four options, all distinct, exactly one true.
* Markup: `aria-live` feedback, labelled inputs, visible focus, reduced motion, no inline `onclick`.

## Limitations

* **Linear equations in one variable only.** `x·x`, `x` in a denominator, two variables and systems
  are outside the parser on purpose; it says so rather than guessing.
* **Five starting equations.** The engine is content-driven but the bank is small.
* **The checker judges steps, not thinking.** A learner can make legal moves without understanding
  them; the name question is a partial guard, not proof.
* **No teacher view and no accounts.** The step chain lives in the browser; there is no class
  dashboard and no sync.
* **English only**, and no audio.
* **Evaluation is synthetic** (see above). No claim of measured learning gains is made.

## Credits and AI disclosure

* No third-party libraries, fonts or datasets. The parser, the rational arithmetic and the move
  detector are hand-written.
* Built for ConstructEd 2026. The equation design and the error models were chosen with the author;
  an AI coding assistant (Pickle, running Claude) wrote the code and tests alongside. The study
  numbers in this README come from `study/simulate.py` in this repository and can be re-run.

MIT licensed.
