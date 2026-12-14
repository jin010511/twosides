## Inspiration

Every algebra class has a learner who can copy the steps and still not know why they work. A right answer can be guessed, remembered, or read off an answer key. The reasoning lives in the line in between: the step where both sides are changed in a legal way, by a move the learner can name.

Practice tools mark the last line. That is the one line that carries the least information. Two Sides puts the check where the reasoning is — on the step, on the learner's name for it, and on the moment it goes wrong.

## What it does

Two Sides is a web app where a learner solves a linear equation one legal move at a time. They type the next line (left side and right side), the app checks that both sides still have the same solution, and then it asks them to name the move they just made from four options.

The app answers in five specific ways:

* **Both sides still equal** — accepted; now choose the name of the move.
* **Not a legal step** — with the mistake named: "Only the right side changed. The left side is still 3x." A table underneath shows what changed on each side: left *did not change*, right *changed by -5*.
* **That is two moves at once** — one line may change one term or one factor, not both.
* **That is the answer, not a step** — `x = 6` written straight from `3x - 5 = x + 7`.
* **I cannot read that step** — a parse problem, worded for a learner.

Seven mistakes have their own diagnosis: only one side changed; the sign went the wrong way when a term was moved; only the x term inside a bracket was multiplied; the x term changed on one side only; both sides changed by different amounts; the line stopped being the same equation; the answer was written instead of a step. Each one comes with the arithmetic, not just a verdict — for `2(x + 3) = 14 -> 2x + 3 = 14` the app says the 2 multiplies everything inside the bracket, "it is 2 x 1x = 2x and 2 x 3 = 6".

Problems come from a deck: five hand-written starters (one per first move) plus generated practice problems with integer answers in five shapes — x on both sides, brackets, a negative x, x divided by a number, and the case where x cancels out. When x cancels out the chain ends in "No solution" or "Every number works", which is an answer too.

A hint helps a learner who is stuck: the first press says what to do in this kind of problem, the second press offers **one legal move from the line on screen**, computed with the same rules the checker uses, so the app never proposes a step it would refuse. Two mistakes in a row bring that up on their own.

The session keeps a tally of what went wrong, and **Make a report for my teacher** copies the chain, the solution and the mistake tally as plain text for a notebook, a message or a printed sheet. Nothing leaves the browser.

## How it works

* **Exact rational arithmetic.** Expressions parse into linear polynomials with integer numerator and denominator, reduced. No floating point, so 1/3 stays 1/3.
* **Equivalence by solution set.** For ax + b = cx + d the solution set is fully determined, so two lines are equivalent exactly when their solution sets match — including "no solution" and "every number", which a numeric sample of x values gets wrong.
* **One move at a time, enforced in code.** A step is legal only if it changes one term (the same term added or subtracted on both sides) or one factor (both sides multiplied or divided by the same number), or rewrites one side, or swaps the sides. A line that changes a term *and* a constant is two moves, and is refused with that sentence.
* **The move has to be named.** Four options: the true name plus three that would break a step, each with a note saying what it would have done.
* **One file, no network.** The build inlines everything into one HTML document, fails on a placeholder left behind, fails on any external reference, and fails above its byte budget. The page makes zero requests after it opens; progress lives in localStorage.
* **36 automated tests**: 22 for the core and the build, 14 in a real Chromium at 320, 360, 390, 768, 1024, 1200 and 1440 px covering overflow, keyboard-only operation, the diagnosis on screen, the hint, the report, the reload and the zero-request rule.

## What it catches, and what that does not prove

68 hand-written steps (45 development, 23 held-out), three checkers, same lines:

| Checker | Illegal caught | Legal wrongly refused | Named the mistake |
| --- | --- | --- | --- |
| final-answer only | 0 / 27 | 0 / 18 | — |
| equation only (no one-move rule, no name question) | 22 / 27 | 0 / 18 | — |
| **Two Sides** | **27 / 27** | **0 / 18** | **27 / 27** |
| **Two Sides, held-out set** | **13 / 13** | **0 / 10** | **13 / 13** |

The equation-only checker is correct and still lets five illegal lines through: they keep the same solution, so nothing but the one-move rule and the name question can catch them. The held-out set was written after the code was frozen and run once, so the headline numbers are not only measured on the lines used while building.

What this does not prove: no student used it. The corpus measures the checker's decisions on lines a teacher would grade the same way; it says nothing about learning gains. A classroom pilot is the next step.

## Challenges

* The interesting mistake is not arithmetic, it is a legal-looking line that quietly changes the solution. Comparing the final answer misses it; comparing text misses rewrites. Checking the solution set catches both, and then the move detector has to explain the difference in words a learner can use.
* The first version of the one-move rule was wrong: `3x - 5 = x + 7 -> 2x = 12` (subtract x *and* add 5) was accepted as "subtract x - 5 from both sides". Looking for that turned into the rule the app now enforces, plus the test that keeps it.
* Diagnosing without a model: a 63 KB offline file cannot call a language model, so the diagnosis had to be arithmetic — what changed in the x coefficient and in the constant, on each side, and which of seven patterns that matches.
* Writing a hint that cannot be wrong: the suggestion is computed with the same functions the checker uses, and a test walks every starter and generated problem to prove the app never suggests a step it would refuse.

## What I learned

A checker that only marks the last line teaches learners to hide their working. Asking for the move changes what the tool is for: it stops being an answer machine and becomes a place where reasoning is visible. The second lesson was mechanical: "one move at a time" is a property you have to implement and test, not a sentence you can write in a README.

## What's next

* A classroom pilot with real students; the current evaluation is a hand-made corpus, not learners.
* Equations with brackets on both sides, and a misconception library that suggests which move a learner keeps missing.
* A printable teacher sheet built from several students' reports.

## Limitations

Linear equations in one variable only: x times x, x in a denominator, two variables and systems are refused rather than guessed. The evaluation corpus is small and hand-written; the learners in it are lines, not people, and no measured learning gain is claimed. The report is a text the learner hands over — there is no teacher account, no class dashboard, and no data leaves the device. English only.

## Credits and AI disclosure

No third-party libraries, fonts or datasets; the parser, the rational arithmetic, the move detector and the diagnoses are hand-written for this project. An AI coding assistant (Pickle, running Claude) wrote code and tests with the author, who set the design, the rules and the review rounds. Every number in this story comes from the scripts and tests in the repository, and can be re-run.

Try it: https://jin010511.github.io/twosides/ · Source: https://github.com/jin010511/twosides
