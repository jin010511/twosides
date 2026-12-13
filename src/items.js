/* Two Sides — the five starting equations. Each one needs a different first move. */
var ITEMS = [
  { id: "e1", eq: "3x - 5 = x + 7", title: "x on both sides", hint: "Take 5 off both sides first." },
  { id: "e2", eq: "2(x + 3) = 14", title: "Brackets in the way", hint: "Rewrite the left side first: 2(x + 3) is 2x + 6. That is a rewrite, not a move of the whole equation." },
  { id: "e3", eq: "5 - 2x = 11", title: "x with a minus", hint: "Subtract 5 from both sides." },
  { id: "e4", eq: "x/3 + 4 = 9", title: "x divided by 3", hint: "Subtract 4 from both sides." },
  { id: "e5", eq: "4x + 3 = 3x + 8", title: "x on both sides, again", hint: "Subtract 3x from both sides." }
];

var COPY = {
  title: "Two Sides",
  tagline: "A checker that grades the move, not the answer.",
  lead: "Solving an equation is a chain of moves that keep both sides equal. Type the next equation, then name the move you made. A right answer with an illegal step does not get through.",
  checkButton: "Check this step",
  moveQuestion: "What did you just do?",
  solvedLead: "x stands alone on one side. Every step in the chain was legal.",
  nextButton: "Next equation",
  resetButton: "Start this equation again"
};
