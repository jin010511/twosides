# Devpost submission — ConstructEd 2026

Event: <https://constructed-2026.devpost.com/> · Challenge ID 32228 · registered 2026-12-13 18:56 KST
(Working solo) · deadline **2026-12-29 14:45 KST** (12-28 23:45 CST)
Track: App/Software Development · theme: Understand and Diagnose

## Project fields

**Project name:** Two Sides

**Tagline (elevator pitch):** An equation checker that grades the move, not the answer.

**Try it out:** <https://jin010511.github.io/twosides/> · **GitHub:** <https://github.com/jin010511/twosides>

---

## Story (paste into the Devpost sections)

### Inspiration

Every algebra class has a learner who can copy the steps and still not know why they work. A right
answer can be guessed, remembered, or read off an answer key. The reasoning lives in the line in
between: the step where both sides are changed in a legal way, by a move the learner can name.

Practice tools mark the last line. That is the one line that carries the least information. Two
Sides puts the check where the reasoning is — on the step, on the learner's name for it, and on the
moment it goes wrong.

### What it does

Two Sides is a web app where a learner solves a linear equation one legal move at a time. They type
the next line (left side and right side), the app checks that both sides still have the same
solution, and then it asks them to name the move they just made from four options.

The app answers in five specific ways:

- **Both sides still equal** — accepted; now choose the name of the move.
- **Not a legal step** — with the mistake named: "Only the right side changed. The left side is still 3x." A table underneath shows what changed on each side: left *did not change*, right *changed by −5*.
- **That is two moves at once** — one line may change one term or one factor, not both.
- **That is the answer, not a step** — `x = 6` written straight from `3x − 5 = x + 7`.
- **I cannot read that step** — a parse problem, worded for a learner.

Seven mistakes have their own diagnosis: only one side changed; the sign went the wrong way when a
term was moved; only the x term inside a bracket was multiplied; the x term changed on one side
only; both sides changed by different amounts; the line stopped being the same equation; the answer
was written instead of a step. Each one comes with the arithmetic, not just a verdict —
for `2(x + 3) = 14 → 2x + 3 = 14` the app says the 2 multiplies everything inside the bracket, "it is
2 × 1x = 2x and 2 × 3 = 6".

Problems come from a deck: five hand-written starters (one per first move) and generated practice
problems with integer answers in five shapes — x on both sides, brackets, a negative x, x divided by
a number, and the case where x cancels out. When x cancels out the chain ends in "No solution" or
"Every number works", which is an answer too.

A hint helps a learner who is stuck: first press says what to do in this kind of problem, second
press offers **one legal move from the line on screen**, computed with the same rules the checker
uses. Two mistakes in a row bring it up on their own.

The session keeps a tally of what went wrong. **Make a report for my teacher** copies the chain, the
solution and the mistake tally as plain text for a notebook, a message or a printed sheet. Nothing
leaves the browser.

### How we built it

- **Exact rational arithmetic.** Expressions parse into linear polynomials with integer numerator
  and denominator, reduced. No floating point, so `1/3` stays `1/3`.
- **Equivalence by solution set.** For `ax + b = cx + d` the solution set is fully determined, so two
  lines are equivalent exactly when their solution sets match — including *no solution* and *every
  number*, which a numeric sample of x values gets wrong.
- **One move at a time, enforced in code.** A step is legal only if it changes one term (the same term
  added or subtracted on both sides) or one factor (both sides multiplied or divided by the same
  number), or rewrites one side, or swaps the sides. A line that changes a term *and* a constant is
  two moves, and is refused with that sentence.
- **The move has to be named.** Four options: the true name plus three that would break a step, each
  with a note saying what it would have done.
- **One file, no network.** The build inlines everything into one HTML document, fails on a
  placeholder left behind, fails on any external reference, and fails above its byte budget. The page
  makes zero requests after it opens; progress lives in `localStorage`.
- **35 automated tests**: 22 for the core and the build, 13 in a real Chromium at 320, 390, 768, 1024
  and 1440 px covering overflow, keyboard-only operation, the diagnosis on screen, the hint, the
  report, the reload and the zero-request rule.

### Challenges we ran into

- **The interesting mistake is not arithmetic.** It is a legal-looking line that quietly changes the
  solution. Comparing only the final answer misses it; comparing only text misses rewrites. Checking
  the solution set catches both — and then the move detector has to explain the difference in words a
  learner can use.
- **The first version of the one-move rule was wrong.** `3x − 5 = x + 7 → 2x = 12` (subtract x *and*
  add 5) was accepted as "subtract x − 5 from both sides". Looking for that turned into the rule the
  app now enforces, plus the test that keeps it.
- **Diagnosing without a model.** A 62 KB offline file cannot call a language model. The diagnosis
  had to be arithmetic: what changed in the x coefficient and in the constant, on each side, and
  which of seven patterns that matches.
- **Writing a hint that cannot be wrong.** The suggestion is computed with the same functions the
  checker uses, so the app never proposes a step it would refuse; a test walks every starter and
  generated problem to prove it.

### Accomplishments that we're proud of

- A checker that a teacher would agree with: on 68 hand-labelled steps it caught **27/27** and
  **13/13** illegal lines, refused **0/18** and **0/10** legal ones, and named the mistake
  **27/27** and **13/13** times. The corpus was written by hand; the second set was written after the
  code was frozen and run once.
- An honest comparison: the same app **without** the one-move rule and the name question (a correct
  equation checker) lets five of those 27 illegal lines through, because they keep the same solution.
  That is the part of the design doing the work.
- The whole lesson is one 62 KB file that opens with no connection, on an old phone, in a class where
  nothing is installed.

### What we learned

A checker that only marks the last line teaches learners to hide their working. Asking for the move
changes what the tool is for: it stops being an answer machine and becomes a place where reasoning is
visible. The second lesson was mechanical: "one move at a time" is a property you have to implement
and test, not a sentence you can write in a README.

### What's next

- A classroom pilot with real students; the current evaluation is a hand-made corpus, not learners.
- Equations with brackets on both sides, and a misconception library that suggests *which* move a
  learner keeps missing.
- A printable teacher sheet built from several students' reports.

### Limitations (stated, not hidden)

Linear equations in one variable only: `x·x`, x in a denominator, two variables and systems are
refused rather than guessed. The evaluation corpus is small and hand-written; the learners in it are
lines, not people, and no measured learning gain is claimed. The report is a text the learner hands
over — there is no teacher account, no class dashboard, and no data leaves the device.

### Built with

Vanilla JavaScript, HTML, CSS, Python (build, tests, evaluation), QuickJS (headless core tests),
Playwright/Chromium (browser tests), localStorage.

### AI disclosure

No third-party libraries, fonts or datasets; the parser, the rational arithmetic, the move detector
and the diagnoses are hand-written for this project. An AI coding assistant (Pickle, running Claude)
wrote code and tests with the author, who set the design, the rules and the review rounds. Every
number in this story comes from the scripts and tests in the repository, and can be re-run.

---

## Screenshots to upload (3:2, from `screens/r3/`)

1. `01-start-1440.png` — the deck, the two-sided input, the chain panel.
2. `02-name-the-move-390.png` — the four names after a legal step.
3. `03-one-side-390.png` — a broken step, with the mistake named and the per-side change table.
4. `04-bracket-390.png` — "only the x term inside the bracket was multiplied".
5. `05-solved-390.png` — the chain that earned the answer.
6. `07-next-move-390.png` — the hint that offers one legal move.

## Rubric mapping

| Criterion (weight) | Where it is answered |
|---|---|
| Clarity of educational problem (30%) | "Inspiration" above; the first screen states the problem and the three-step loop |
| Creativity / originality (25%) | Grading the move *and* demanding its name; seven named diagnoses; a hint computed from the same rules |
| Quality of solution (25%) | Live app, 35 tests, browser checks at five widths, generated deck, offline single file, teacher report |
| Depth of evaluation and planning (20%) | `docs/EVALUATION.md`: 68 labelled steps, three checkers, held-out set, stated limits, next steps |
