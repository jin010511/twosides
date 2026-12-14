/* Two Sides — the five starter equations, one per first move, plus the class
 * a problem belongs to. Practice problems are generated in problems.js. */
var ITEMS = [
  { id: "e1", eq: "3x - 5 = x + 7", band: "A", title: "x on both sides", hint: "Take 5 off both sides first — the same single term on each side." },
  { id: "e2", eq: "2(x + 3) = 14", band: "B", title: "Brackets in the way", hint: "Rewrite the left side first: 2(x + 3) is 2x + 6. A rewrite keeps one side's value the same." },
  { id: "e3", eq: "5 - 2x = 11", band: "C", title: "x with a minus", hint: "Subtract 5 from both sides. The -2x stays -2x." },
  { id: "e4", eq: "x/3 + 4 = 9", band: "D", title: "x divided by 3", hint: "Subtract 4 from both sides, then multiply both sides by 3." },
  { id: "e5", eq: "4x + 3 = 3x + 8", band: "A", title: "x on both sides, again", hint: "Subtract 3x from both sides — one x term, both sides." }
];

var COPY = {
  title: "Two Sides",
  tagline: "A checker that grades the move, not the answer.",
  checkButton: "Check this step",
  moveQuestion: "What did you just do?",
  solvedLead: "x stands alone on one side. Every step in the chain was legal.",
  nextButton: "Next problem",
  resetButton: "Start again"
};
