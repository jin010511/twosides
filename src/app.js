/* Two Sides — UI. All checking happens in algebra.js; the problem deck is
 * problems.js. This file keeps state, renders the two columns and writes the
 * chain report a teacher can keep. */
(function () {
  "use strict";

  var START_ITEM = 0;
  var PRACTICE = 6;

  var S = {
    seed: 0,
    deck: [],
    item: 0,
    equation: "",
    display: "",          /* what the learner sees: the problem as written (brackets stay) */
    steps: [],
    phase: "input",       /* input | choose | done */
    pending: null,
    terminal: null,       /* solved | none | all */
    feedback: null,
    lastInput: null,
    broken: 0,
    legalTotal: 0,       /* session totals, shown in the Session card */
    refusedTotal: 0,
    streak: 0,            /* refusals since the last accepted step */
    mistakes: {},         /* misconception id -> count */
    moveNames: {},        /* move label -> count */
    showHint: false,
    hintLevel: 0,
    report: false
  };

  var MISTAKE_NAMES = {
    one_side: "only one side changed",
    sign_transfer: "sign moved the wrong way",
    partial_bracket: "only the x term in the bracket",
    x_one_side: "x changed on one side",
    different_amount: "both sides changed by different amounts",
    different: "the line stopped being the same equation",
    answer: "wrote the answer, not a step",
    many: "two moves at once"
  };

  var MISTAKE_ADVICE = {
    one_side: "Try it again: write the same operation on the other side too, then check.",
    sign_transfer: "Redo the step by adding that term to both sides — the sign travels with the term.",
    partial_bracket: "Multiply each term inside the bracket separately, then add the results.",
    x_one_side: "Do the same thing to the x term on the other side.",
    different_amount: "Write both sides after the same single operation.",
    different: "Copy the line above exactly, then change one thing in it.",
    answer: "Start from the line above and take one step towards the answer.",
    many: "Undo, then do only the first of the two moves.",
    name_mismatch: "Compare the two lines: which single thing happened to both sides?"
  };

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }

  /* ---------------------------------------------------------------- deck */
  function buildDeck(seed) {
    var deck = [];
    for (var i = 0; i < ITEMS.length; i++) {
      deck.push({ eq: ITEMS[i].eq, band: ITEMS[i].band, title: ITEMS[i].title, hint: ITEMS[i].hint, curated: true });
    }
    return deck.concat(PROBLEMS.set(seed, PRACTICE));
  }

  function current() { return S.deck[S.item] || S.deck[0]; }

  /* -------------------------------------------------------------- render */
  function feedbackHtml() {
    if (!S.feedback) return "";
    var f = S.feedback;
    var out = '<div class="feedback ' + (f.ok ? "good" : "bad") + '" id="feedback" role="status" aria-live="polite">' +
      '<b>' + esc(f.title) + "</b>" + esc(f.text);
    if (f.diff) {
      out += '<table class="diff"><caption>What changed</caption>' +
        "<tr><th>left side</th><td>" + esc(f.diff.left.line) + "</td></tr>" +
        "<tr><th>right side</th><td>" + esc(f.diff.right.line) + "</td></tr></table>";
    }
    if (f.advice) out += '<p class="advice">' + esc(f.advice) + "</p>";
    return out + "</div>";
  }

  function chainHtml() {
    var rows = S.steps.slice();
    var pending = S.phase === "choose" && S.pending ? S.pending : null;
    if (!rows.length && !pending) {
      return '<p class="empty">Each legal step you name lands here. The chain — not the last number — is the answer you hand in.</p>';
    }
    var out = '<ol class="log" aria-label="Your steps">';
    for (var i = 0; i < rows.length; i++) {
      out += "<li><span class=\"num\">" + (i + 1) + '</span><span class="eq">' + esc(rows[i].equation) +
        '</span><span class="why">' + esc(rows[i].move) + "</span></li>";
    }
    if (pending) {
      out += "<li class=\"pending\"><span class=\"num\">" + (rows.length + 1) + '</span><span class="eq">' +
        esc(pending.equation) + '</span><span class="why">naming the move…</span></li>';
    }
    return out + "</ol>";
  }

  function summaryHtml() {
    var keys = Object.keys(S.mistakes);
    var out = '<dl class="tally"><div><dt>legal steps</dt><dd>' + S.legalTotal + "</dd></div>" +
      "<div><dt>steps refused</dt><dd>" + S.refusedTotal + "</dd></div></dl>";
    if (keys.length) {
      out += '<h3>What the checker saw</h3><ul class="mistakes">';
      for (var i = 0; i < keys.length; i++) {
        out += "<li><b>" + esc(S.mistakes[keys[i]]) + "×</b> " + esc(MISTAKE_NAMES[keys[i]] || keys[i]) + "</li>";
      }
      out += "</ul>";
    }
    return out;
  }

  function reportHtml() {
    if (!S.report) {
      return '<button class="link" data-act="report">Make a report for my teacher</button>';
    }
    return '<h3>Report</h3>' +
      '<p class="note">Copy this into a notebook, a message or a printed sheet. It is only what happened here — nothing is sent anywhere.</p>' +
      '<textarea id="reportbox" class="report" rows="9" readonly>' + esc(reportText()) + "</textarea>" +
      '<div class="tools"><button data-act="copy">Copy</button><button data-act="report">Close</button></div>';
  }

  function pickerHtml() {
    var out = '<div class="picker" role="group" aria-label="Choose a problem">';
    for (var i = 0; i < S.deck.length; i++) {
      out += '<button data-act="pick" data-i="' + i + '"' + (i === S.item ? ' aria-pressed="true"' : "") + ">" +
        esc(S.deck[i].eq) + "</button>";
    }
    out += "</div>";
    return '<p class="small">Problems you can work on · ' + S.deck.length + " in this set · " +
      '<button class="link" data-act="newset">new set</button></p>' + out;
  }

  function headerHtml() {
    var p = current();
    var band = PROBLEMS.bandShort(p.band) || p.title || "";
    var progress = S.steps.length
      ? S.steps.length + " step" + (S.steps.length === 1 ? "" : "s") +
        (S.broken ? " · " + S.broken + " broke the equality" : "")
      : "";
    return '<div class="workhead"><span class="band">' + esc(band) + "</span>" +
      (progress ? '<span class="progress">' + esc(progress) + "</span>" : "") +
      '<span class="pos">Problem ' + (S.item + 1) + " of " + S.deck.length + "</span></div>";
  }

  function inputCard() {
    var shown = S.display || S.equation;
    var parts = String(shown).split("=");
    var left = parts[0].trim(), right = (parts[1] || "").trim();
    var val = S.lastInput || { lhs: left, rhs: right };
    var p = current();
    return headerHtml() +
      '<div class="equation" id="current"><span>' + esc(left) + '</span><span class="eqsign" aria-hidden="true">=</span><span>' + esc(right) + "</span></div>" +
      '<form id="stepform" autocomplete="off">' +
      '<div class="row">' +
      '<label class="side"><span>Left side</span>' +
      '<input id="lhs" name="lhs" value="' + esc(val.lhs) + '" aria-describedby="formhint" inputmode="text" spellcheck="false"></label>' +
      '<span class="equals" aria-hidden="true">=</span>' +
      '<label class="side"><span>Right side</span>' +
      '<input id="rhs" name="rhs" value="' + esc(val.rhs) + '" aria-describedby="formhint" inputmode="text" spellcheck="false"></label>' +
      "</div>" +
      '<p class="note" id="formhint">Write the next line: one move, then the whole equation. Numbers, x, + - * / and brackets.</p>' +
      '<div class="tools"><button class="primary" type="submit">Check this step</button>' +
      '<button type="button" data-act="hint" aria-pressed="' + (S.hintLevel ? "true" : "false") + '">' +
        (S.hintLevel === 0 ? "Hint" : S.hintLevel === 1 ? "Another hint" : "Hide hints") + "</button>" +
      (S.steps.length ? '<button type="button" data-act="undo">Undo last step</button>' : "") +
      '<button type="button" data-act="reset">Start again</button></div>' +
      "</form>" + feedbackHtml() + hintHtml();
  }

  function hintHtml() {
    if (!S.hintLevel) return "";
    var p = current();
    var out = '<div class="hintbox" role="note">';
    out += '<p class="note">' + esc(p.hint || PROBLEMS.bandHint(p.band) || "") + "</p>";
    if (S.hintLevel > 1) {
      var move = TwoSides.suggestMove(S.equation);
      out += move
        ? '<p class="note nextmove">One move that is legal from here: <b>' + esc(move.label) + "</b> — that gives <span class=\"mono\">" + esc(move.text) + "</span>. Try writing it yourself, or check it to see the name question.</p>"
        : '<p class="note">This line cannot go further: it is already an answer.</p>';
    }
    return out + "</div>";
  }

  function chooseCard() {
    var res = S.pending;
    var out = headerHtml() +
      '<div class="equation accepted"><span>' + esc(res.equation.split(" = ")[0]) + '</span><span class="eqsign" aria-hidden="true">=</span><span>' + esc((res.equation.split(" = ")[1] || "")) + "</span></div>" +
      '<p class="note">Both sides still match. One thing left: name the move.</p>' +
      '<h2 id="moveq">What did you just do?</h2>' +
      '<div class="options" role="group" aria-labelledby="moveq">';
    for (var i = 0; i < res.choices.length; i++) {
      out += '<button class="option" data-act="move" data-c="' + esc(res.choices[i]) + '" data-i="' + i + '">' +
        '<span class="key" aria-hidden="true">' + (i + 1) + "</span>" +
        '<span class="label">' + esc(res.choices[i]) + "</span></button>";
    }
    out += "</div>" +
      '<p class="note keys">Or press 1–4.</p>' +
      feedbackHtml() +
      '<div class="tools"><button data-act="back">Back to the line</button></div>';
    return out;
  }

  function doneCard() {
    var t = S.terminal || { kind: "solved", x: S.pending && S.pending.x };
    var head, lead;
    if (t.kind === "solved") {
      head = "x = " + TwoSides.fstr(t.x);
      lead = "Every step in the chain kept both sides equal, so the answer is earned, not guessed.";
    } else if (t.kind === "none") {
      head = "No solution";
      lead = "x cancelled out on both sides and what is left is false. No value of x can make the equation true — and that is an answer too.";
    } else {
      head = "Every number works";
      lead = "x cancelled out and both sides ended the same. The equation is true whatever x is.";
    }
    return '<div class="card solved">' +
      '<p class="small">' + (t.kind === "solved" ? "Solved" : "End of the chain") + "</p>" +
      '<div class="equation big">' + esc(head) + "</div>" +
      "<p>" + esc(lead) + "</p>" +
      '<p class="note">' + S.steps.length + " legal step" + (S.steps.length === 1 ? "" : "s") +
      (S.broken ? " · " + S.broken + " step" + (S.broken === 1 ? "" : "s") + " did not keep both sides equal" : "") +
      "</p>" +
      '<div class="tools"><button class="primary" data-act="next">Next problem</button>' +
      '<button data-act="reset">Try this one again</button>' +
      '<button data-act="report">Report for a teacher</button></div></div>' +
      '<div class="card"><h2>The chain you built</h2>' + chainHtml() + "</div>" +
      (S.report ? '<div class="card">' + reportHtml() + "</div>" : "");
  }

  function render() {
    var work, side;
    if (S.phase === "choose") work = chooseCard();
    else if (S.phase === "done") work = doneCard();
    else work = inputCard();

    if (S.phase === "done") {
      document.getElementById("main").innerHTML = '<div class="done-wrap">' + work + "</div>" + pickerHtml();
    } else {
      side = '<div class="card chain"><h2>Your chain</h2>' + chainHtml() + "</div>" +
        '<div class="card diag"><h2>Session</h2>' + summaryHtml() + reportHtml() + "</div>";
      document.getElementById("main").innerHTML = '<div class="grid"><div class="work">' + work +
        "</div><aside class=\"side\">" + side + "</aside></div>" + pickerHtml();
    }
    focusAfterRender();
  }

  function focusAfterRender() {
    var f = document.getElementById("feedback");
    if (f && S.feedback) { f.setAttribute("tabindex", "-1"); f.focus({ preventScroll: true }); return; }
    if (S.phase === "choose") {
      var first = document.querySelector(".option");
      if (first) first.focus({ preventScroll: true });
      return;
    }
    var lhs = document.getElementById("lhs");
    if (lhs) { lhs.focus({ preventScroll: true }); lhs.setSelectionRange(lhs.value.length, lhs.value.length); }
  }

  /* --------------------------------------------------------------- state */
  function persist() {
    try {
      window.localStorage.setItem("twosides.v2", JSON.stringify({
        seed: S.seed, item: S.item, equation: S.equation, display: S.display, steps: S.steps,
        phase: S.phase, pending: S.pending, terminal: S.terminal,
        broken: S.broken, streak: S.streak, legalTotal: S.legalTotal, refusedTotal: S.refusedTotal,
        mistakes: S.mistakes, moveNames: S.moveNames, hintLevel: S.hintLevel
      }));
    } catch (e) {}
  }

  function restore() {
    var raw;
    try { raw = window.localStorage.getItem("twosides.v2"); } catch (e) { return false; }
    if (!raw) return false;
    try {
      var s = JSON.parse(raw);
      if (typeof s.seed !== "number") return false;
      S.seed = s.seed;
      S.deck = buildDeck(S.seed);
      if (typeof s.item !== "number" || !S.deck[s.item]) return false;
      S.item = s.item;
      S.equation = s.equation || S.deck[s.item].eq;
      S.display = s.display || (S.steps.length ? S.equation : S.deck[s.item].eq);
      if (!S.steps.length) S.equation = S.display;
      S.steps = Array.isArray(s.steps) ? s.steps.slice(0, 20) : [];
      S.phase = s.phase === "done" || s.phase === "choose" ? s.phase : "input";
      S.pending = s.pending || null;
      S.terminal = s.terminal || null;
      S.broken = s.broken || 0;
      S.streak = s.streak || 0;
      S.legalTotal = s.legalTotal || 0;
      S.refusedTotal = s.refusedTotal || 0;
      S.mistakes = s.mistakes || {};
      S.moveNames = s.moveNames || {};
      S.hintLevel = s.hintLevel || 0;
      if (S.phase !== "input" && !S.pending) S.phase = "input";
      if (S.phase === "done" && !S.terminal) S.phase = "input";
      return true;
    } catch (e) { return false; }
  }

  function startProblem(i) {
    S.item = i;
    S.equation = S.deck[i].eq;
    S.display = S.deck[i].eq;
    S.steps = [];
    S.phase = "input";
    S.pending = null;
    S.terminal = null;
    S.feedback = null;
    S.lastInput = null;
    S.hintLevel = 0;
    S.broken = 0;
    S.streak = 0;
    S.report = false;
    persist();
    render();
  }

  function newSet() {
    S.seed = (Math.floor(Math.random() * 2147483646) + 1) >>> 0;
    S.deck = buildDeck(S.seed);
    startProblem(0);
  }

  function splitInput() {
    var lhs = document.getElementById("lhs");
    var rhs = document.getElementById("rhs");
    return (lhs ? lhs.value : "") + " = " + (rhs ? rhs.value : "");
  }

  function checkStep() {
    var typed = splitInput();
    var res = TwoSides.checkStep(S.equation, typed);
    if (!res.ok) {
      S.lastInput = { lhs: (document.getElementById("lhs") || {}).value, rhs: (document.getElementById("rhs") || {}).value };
      var id = res.kind === "broken" ? res.diagnosis.id : res.kind;
      S.mistakes[id] = (S.mistakes[id] || 0) + 1;
      if (res.kind === "broken") S.broken += 1;
      if (res.kind !== "parse" && res.kind !== "same") { S.streak += 1; S.refusedTotal += 1; }
      S.feedback = {
        ok: false,
        title: res.kind === "broken" ? res.diagnosis.title
          : res.kind === "answer" ? "That is the finish line, not a step"
          : res.kind === "many" ? "That is two moves at once"
          : res.kind === "same" ? "Same line" : "I cannot read that step",
        text: res.message,
        diff: res.diff || null,
        advice: MISTAKE_ADVICE[id] || null
      };
      if (S.streak >= 2 && !S.hintLevel) S.hintLevel = 2;
      persist();
      render();
      return;
    }
    S.pending = {
      equation: res.equation, move: res.move, label: res.move.label,
      choices: res.choices, notes: res.notes, terminal: res.terminal, x: res.x
    };
    S.phase = "choose";
    S.feedback = null;
    S.lastInput = null;
    persist();
    render();
  }

  function confirmMove(choice) {
    var idx = S.pending.choices.indexOf(choice);
    if (choice === S.pending.label) {
      S.steps.push({ equation: S.pending.equation, move: S.pending.label });
      S.streak = 0;
      S.legalTotal += 1;
      S.moveNames[S.pending.label] = (S.moveNames[S.pending.label] || 0) + 1;
      S.equation = S.pending.equation;
      S.display = S.pending.equation;
      S.terminal = S.pending.terminal;
      if (S.terminal) {
        S.phase = "done";
        S.feedback = null;
      } else {
        S.phase = "input";
        S.feedback = { ok: true, title: "Right — " + S.pending.label, text: "Both sides kept the same value. Write the next line." };
      }
    } else {
      var note = (idx >= 0 && S.pending.notes[idx]) || "";
      S.feedback = {
        ok: false,
        title: "Not that one",
        text: note || "That name does not describe this step.",
        advice: "Look at the two lines again: which single thing happened to both sides?"
      };
      S.mistakes.name_mismatch = (S.mistakes.name_mismatch || 0) + 1;
    }
    persist();
    render();
  }

  function undo() {
    if (!S.steps.length) return;
    S.steps.pop();
    var last = S.steps.length ? S.steps[S.steps.length - 1].equation : current().eq;
    S.equation = last;
    S.display = last;
    S.phase = "input";
    S.pending = null;
    S.terminal = null;
    S.feedback = null;
    S.lastInput = null;
    persist();
    render();
  }

  function canvasReset() {
    S.equation = current().eq;
    S.display = current().eq;
    S.steps = [];
    S.phase = "input";
    S.pending = null;
    S.terminal = null;
    S.feedback = null;
    S.lastInput = null;
    S.hintLevel = 0;
    persist();
    render();
  }

  function reportText() {
    var p = current();
    var out = ["Two Sides — " + p.eq, ""];
    for (var i = 0; i < S.steps.length; i++) {
      out.push((i + 1) + ". " + S.steps[i].equation);
      out.push("     " + S.steps[i].move);
    }
    if (S.terminal && S.terminal.kind === "solved") out.push("", "Solution: x = " + TwoSides.fstr(S.terminal.x));
    else if (S.terminal && S.terminal.kind === "none") out.push("", "Solution: none — the two sides cannot be equal.");
    else if (S.terminal && S.terminal.kind === "all") out.push("", "Solution: every number.");
    out.push("", S.steps.length + " legal step" + (S.steps.length === 1 ? "" : "s") + " · " + S.broken + " step" + (S.broken === 1 ? "" : "s") + " that broke the equality");
    var keys = Object.keys(S.mistakes);
    if (keys.length) {
      out.push("What went wrong on the way:");
      for (var k = 0; k < keys.length; k++) {
        out.push("  - " + (MISTAKE_NAMES[keys[k]] || keys[k]) + " (" + S.mistakes[keys[k]] + ")");
      }
    }
    out.push("", "Checked with Two Sides · no account · nothing was sent anywhere");
    return out.join("\n");
  }

  function copyReport() {
    var box = document.getElementById("reportbox");
    if (!box) return;
    box.removeAttribute("readonly");
    box.select();
    var done = false;
    try { done = document.execCommand("copy"); } catch (e) { done = false; }
    box.setAttribute("readonly", "readonly");
    var btn = document.querySelector('[data-act="copy"]');
    if (btn) btn.textContent = done ? "Copied" : "Select all — copy it";
  }

  /* ------------------------------------------------------------- events */
  document.addEventListener("submit", function (ev) {
    ev.preventDefault();
    checkStep();
  });

  document.addEventListener("click", function (ev) {
    var el = ev.target.closest ? ev.target.closest("[data-act]") : null;
    if (!el) return;
    var act = el.getAttribute("data-act");
    if (act === "move") confirmMove(el.getAttribute("data-c"));
    else if (act === "next") startProblem((S.item + 1) % S.deck.length);
    else if (act === "reset") canvasReset();
    else if (act === "undo") undo();
    else if (act === "back") { S.phase = "input"; S.feedback = null; S.pending = null; persist(); render(); }
    else if (act === "hint") { S.hintLevel = (S.hintLevel + 1) % 3; render(); }
    else if (act === "pick") startProblem(Number(el.getAttribute("data-i")));
    else if (act === "newset") newSet();
    else if (act === "report") { S.report = !S.report; render(); }
    else if (act === "copy") copyReport();
  });

  document.addEventListener("keydown", function (ev) {
    var tag = (ev.target && ev.target.tagName) || "";
    if (tag === "INPUT" || tag === "TEXTAREA" || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    if (S.phase === "choose" && ev.key === "Escape") {
      ev.preventDefault();
      S.phase = "input"; S.feedback = null; S.pending = null; persist(); render();
      return;
    }
    if (S.phase === "choose" && ev.key >= "1" && ev.key <= "4") {
      var idx = Number(ev.key) - 1;
      if (S.pending && S.pending.choices[idx]) { ev.preventDefault(); confirmMove(S.pending.choices[idx]); }
    }
  });

  S.seed = (Math.floor(Math.random() * 2147483646) + 1) >>> 0;
  S.deck = buildDeck(S.seed);
  if (!restore()) {
    S.equation = S.deck[START_ITEM].eq;
    S.display = S.equation;
  }
  render();
  window.TwoSidesApp = { state: function () { return S; }, report: reportText };
})();
