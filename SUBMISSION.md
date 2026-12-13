# Devpost submission draft — ConstructEd 2026

Event: <https://constructed-2026.devpost.com/> · Challenge ID 32228 · registered 2026-12-13 18:56 KST (Working solo)
Deadline: 2026-12-28 23:45 CST = **2026-12-29 14:45 KST**

## Project fields

**Project name:** Two Sides

**Track:** App/Software Development · theme: Understand and Diagnose (+ Support and Empower)

**Tagline:** An equation checker that grades the move, not the answer.

## About the project

### The educational problem

Grades reward the right answer; understanding lags behind. In algebra this is easy to see: a learner
can copy a worked example, or write `x = 6` from the answer key, and still be unable to explain why
subtracting `x` from both sides is allowed while subtracting `x` from one side is not. Practice tools
mark the final line right or wrong and never look at the line where the reasoning lives — the step.

### What Two Sides does

Two Sides is a web app where a learner solves a linear equation one legal move at a time. They type
the next line (left side and right side), the app checks that the equation is still equivalent, and
then it asks them to **name the move** they just made. The chain of steps becomes the answer, not the
single number at the end.

The app answers in four specific ways:

* *Both sides still equal* — accepted; now choose the name of the move from four options, exactly one
  of which is true.
* *Not a legal step* — with the reason: "the left side did not change but the right side changed by
  −5. A legal step changes both sides by the same amount."
* *I cannot read that step* — parse errors worded for a learner.
* *Same equation* — no move was made.

Five starting equations cover different first moves: `x` on both sides, brackets, a minus in front of
`x`, `x` divided by a number, and `x` on both sides again with small numbers.

### How it was built

* **Exact rational arithmetic.** Expressions become linear polynomials with reduced numerator and
  denominator integers. No floating point, so `1/3` stays `1/3`.
* **Equivalence by solution set.** For `ax + b = cx + d` the solution set is fully determined, so two
  lines are equivalent exactly when the solution sets match — including "no solution" and "all x",
  which a numeric sample of x values would get wrong.
* **Move detection.** The app derives what changed on each side and names it (add/subtract a term on
  both sides, multiply/divide both sides, rewrite one side, swap sides), then builds four choices with
  three that would break a step.
* **One move at a time.** A line that reaches the same solution in two moves is refused as "not one
  move" instead of being silently accepted.
* Single self-contained HTML file (~31 KB), no framework, no account, no network, keeps the working
  in `localStorage`, keyboard-friendly.

### Challenges

* The interesting mistake is not arithmetic, it is a *legal-looking* line that changes the solution.
  Comparing only the final answer misses it; comparing only text misses rewrites. Checking the
  solution set catches both, and then the move detector has to explain the difference in words a
  learner can use.
* Writing that explanation meant separating "what changed on each side" from "was that change the
  same on both sides", which is also what makes the feedback useful.

### What is measured, and what is not

`study/simulate.py` builds steps from the five equations with scripted error models and runs them
through the real core:

| Steps | Count | Refused |
| --- | --- | --- |
| Correct chain | 12 | 0 |
| Legal alternatives (swap, rewrite, reorder) | 3 | 0 |
| Move applied to one side only | 7 | 7 |
| Arithmetic slip | 12 | 12 |
| Guessed the final answer | 5 | 5 |

Detection 24/24, false alarms 0/15. The learners are **simulated** and the error models are the ones
the checker was designed around: this measures the logic, not real learning. A classroom study is the
next step and is not claimed here.

### What's next

A misconception library that suggests *which* move a learner is missing; a teacher view of the step
chains; equations with brackets on both sides; and a classroom study with a real class.

### Built with

Vanilla JavaScript, HTML, CSS, Python (build + tests), QuickJS (headless logic tests), localStorage.

## Links

* Try it out: <https://jin010511.github.io/twosides/>
* Public repository: <https://github.com/jin010511/twosides>
* Single file: <https://github.com/jin010511/twosides/blob/main/dist/twosides.html>
* Study: <https://github.com/jin010511/twosides/blob/main/study/results.json>

## Screenshots

`screens/` — the equation view, a refused one-sided move, the move-name question, a solved chain.

## Rubric mapping (their four criteria)

| Criterion (weight) | Where it is answered |
| --- | --- |
| Clarity of educational problem (30%) | "The educational problem" above; the step is where reasoning lives |
| Creativity / originality (25%) | Grading the move plus demanding its name; exact rational checker that explains the broken step |
| Quality of the solution (25%) | Live app, 14 tests, reproducible error-model study, working offline |
| Depth of evaluation and planning (20%) | `study/results.json`, stated limits (synthetic cohort, linear only), next steps |
