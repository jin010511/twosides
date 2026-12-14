# What Two Sides catches, and what it names

Two experiments. Both are reproducible from this folder:

```bash
python3 study/evaluate.py     # labelled corpus, three checkers side by side
python3 study/simulate.py     # scripted error models over the five starter equations
python3 -m pytest tests -q    # 36 tests: core, build, browser
```

## 1. Labelled corpus

`study/corpus.json` — 45 hand-written steps (18 legal, 27 illegal), each labelled with the
mistake a teacher would name. It was written by hand, not generated from the app's own error
models, so agreement between the app and the labels is a measurement rather than a tautology.

`study/corpus-holdout.json` — 23 more steps (10 legal, 13 illegal) with different equations and
numbers, written **after the checker's code was frozen for this round** and run once.

Three checkers are run over the same lines:

| Checker | What it looks at | Illegal caught | Legal wrongly refused | Named the mistake |
|---|---|---:|---:|---:|
| A. final-answer only (what a practice tool does) | the last line | **0 / 27** | 0 / 18 | — |
| B. equation only (same-solution test, no one-move rule, no name question) | that the line keeps the same solution | **22 / 27** | 0 / 18 | — |
| C. Two Sides | solution test + one-move rule + the name question | **27 / 27** | **0 / 18** | **27 / 27** |

On the held-out set:

| Checker | Illegal caught | Legal wrongly refused | Named the mistake |
|---|---:|---:|---:|
| A. final-answer only | 0 / 13 | 0 / 10 | — |
| B. equation only | 11 / 13 | 0 / 10 | — |
| C. Two Sides | **13 / 13** | **0 / 10** | **13 / 13** |

B is the interesting comparison: it is a correct equivalence test, and it still lets five of the
27 illegal lines through, because those lines *do* keep the same solution. They are exactly the
mistakes a final-answer tool cannot see:

* `3x - 5 = x + 7 → 2x = 12` — two moves in one line (subtract x, add 5),
* `3x - 5 = x + 7 → x = 6` — the answer, written without the moves that earn it.

C refuses both: the first because one line changed by a term *and* a constant, the second because
the line is already the answer. The name question is what makes the refusal teachable — the learner
has to say which single move they made.

### Per-mistake breakdown (development set)

| Mistake | Meaning | Caught | Named |
|---|---|---:|---:|
| `one_side` | only one side changed | 7 / 7 | 7 / 7 |
| `sign_transfer` | moved a term across without changing its sign | 4 / 4 | 4 / 4 |
| `partial_bracket` | multiplied only the x term inside a bracket | 5 / 5 | 5 / 5 |
| `x_one_side` | the x term changed on one side only | 3 / 3 | 3 / 3 |
| `different_amount` | both sides changed, by different amounts | 3 / 3 | 3 / 3 |
| `answer` | wrote the answer instead of a step | 3 / 3 | 3 / 3 |
| `many` | two moves in one line | 2 / 2 | 2 / 2 |

### What these numbers do not say

* **Not learning gains.** No student used this. The corpus measures the checker's decisions on
  lines a teacher would grade the same way; it says nothing about whether a learner improves.
* **The development set was used while building.** Misfires found there (one bracket written as
  `-(x - 4)`, which was first reported as a one-sided change) were fixed. That makes 27/27 on that
  set optimistic; the held-out set exists for that reason, and it was run once, after the freeze.
* **The window is linear equations in one variable.** Systems, quadratics, x in a denominator and
  inequalities are refused as unreadable or non-linear rather than checked.
* **The corpus is small.** 68 lines in total. It is enough to show the three checkers differ in the
  way described, not enough to bound an error rate.

## 2. Scripted error models

`study/simulate.py` builds steps from the five starter equations with five error models and runs
them through the same core:

| Model | Steps | Refused |
|---|---:|---:|
| Correct chain | 12 | 0 |
| Legal alternatives (swap, rewrite, reorder) | 3 | 0 |
| Move applied to one side only | 7 | 7 |
| Arithmetic slip that changes the solution | 12 | 12 |
| Guessed final answer | 5 | 5 |

Detection 24/24, false alarms 0/15. These learners are simulated and the error models are the ones
the checker was designed around: this measures that the logic behaves as specified.

The name channel is measured on the same run: in all 12 legal steps that had a name, the app offers
four options with exactly one true name, and every alternative phrasing of a step (`(left) + 2 =
(right) + 2`, i.e. the same move on both sides again) keeps the true name among the four.

## 3. Browser checks

`tests/test_ui.py` — 14 checks in a real Chromium at 320, 360, 390, 768, 910, 1024 and 1440 px:

* no horizontal overflow at any of those widths, and the equation, both inputs and the check
  button are inside the first screen;
* the whole flow runs from the keyboard (Tab, type, Enter, `1`–`4`), and the option that takes
  focus is the first name;
* a broken step shows its mistake name plus what changed on each side;
* the second hint offers a specific legal move, and submitting that move is accepted;
* two mistakes in a row bring that hint up without pressing anything;
* solving shows `x = 6`, and the report contains the chain, the solution and the note that nothing
  left the device;
* a problem where x cancels out ends in "No solution" or "Every number works";
* the state survives a reload;
* the page makes **zero** non-`file://` requests.
