/* Two Sides — UI. All checking happens in algebra.js. */
(function () {
  "use strict";

  var S = {
    item: 0,
    equation: ITEMS[0].eq,
    steps: [],
    phase: "input",     /* input | choose | done */
    pending: null,
    feedback: null,
    broken: 0,
    showHint: false
  };

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }

  function sides(text) {
    var parts = String(text).split("=");
    return { left: parts[0], right: parts[1] };
  }

  function canonical(text) {
    var eq = TwoSides.parseEquation(text);
    return { left: TwoSides.pstr(eq.left), right: TwoSides.pstr(eq.right) };
  }

  function feedbackHtml() {
    if (!S.feedback) return '<div class="feedback" id="feedback" role="status" aria-live="polite"></div>';
    return '<div class="feedback ' + (S.feedback.ok ? "good" : "bad") + '" id="feedback" role="status" aria-live="polite">' +
      "<b>" + esc(S.feedback.title) + "</b>" + esc(S.feedback.text) + "</div>";
  }

  function logHtml() {
    if (!S.steps.length) return "";
    var out = '<ol class="log" aria-label="Your steps">';
    for (var i = 0; i < S.steps.length; i++) {
      out += '<li><span class="eq">' + esc(S.steps[i].equation) + '</span>' +
        '<span class="why">' + esc(S.steps[i].move) + "</span></li>";
    }
    return out + "</ol>";
  }

  function itemPicker() {
    var out = '<div class="picker" role="group" aria-label="Choose an equation">';
    for (var i = 0; i < ITEMS.length; i++) {
      out += '<button data-act="pick" data-i="' + i + '"' +
        (i === S.item ? ' aria-pressed="true"' : "") + ">" + esc(ITEMS[i].eq) + "</button>";
    }
    return out + "</div>";
  }

  function inputView() {
    var c = canonical(S.equation);
    var item = ITEMS[S.item];
    return '<h1>' + esc(COPY.title) + "</h1>" +
      '<p class="lead">' + esc(COPY.tagline) + "</p>" +
      '<div class="card">' +
      '<p class="small">Equation ' + (S.item + 1) + " of " + ITEMS.length + " · " + esc(item.title) + "</p>" +
      '<div class="equation" id="current">' + esc(c.left) + " = " + esc(c.right) + "</div>" +
      '<form id="stepform" autocomplete="off">' +
      '<div class="row">' +
      '<label class="side"><span>Left side</span>' +
      '<input id="lhs" name="lhs" value="' + esc(c.left) + '" aria-describedby="formhint" inputmode="text"></label>' +
      '<span class="equals" aria-hidden="true">=</span>' +
      '<label class="side"><span>Right side</span>' +
      '<input id="rhs" name="rhs" value="' + esc(c.right) + '" aria-describedby="formhint" inputmode="text"></label>' +
      "</div>" +
      '<p class="note" id="formhint">One move at a time. Example: subtract 3 from both sides by taking 3 off each side.</p>' +
      '<button class="primary" type="submit">' + esc(COPY.checkButton) + "</button>" +
      "</form>" + feedbackHtml() +
      '<div class="tools">' +
      '<button data-act="hint" aria-pressed="' + (S.showHint ? "true" : "false") + '">Hint</button>' +
      '<button data-act="reset">' + esc(COPY.resetButton) + "</button>" +
      "</div>" +
      (S.showHint ? '<p class="note hinttext">' + esc(item.hint) + "</p>" : "") +
      "</div>" +
      (S.steps.length ? '<div class="card"><h2>Your chain</h2>' + logHtml() + "</div>" : "") +
      '<div class="card muted"><h2>Why the move matters</h2>' +
      "<p>A final answer can be guessed. A chain of legal moves cannot: each line has to keep both sides equal, and you have to know which move got you there.</p></div>";
  }

  function chooseView() {
    var res = S.pending;
    var out = '<h1>' + esc(COPY.title) + "</h1>" +
      '<p class="lead">' + esc(COPY.tagline) + "</p>" +
      '<div class="card">' +
      '<p class="small">Step accepted — the solution did not change.</p>' +
      '<div class="equation">' + esc(res.equation) + "</div>" +
      '<h2>' + esc(COPY.moveQuestion) + "</h2>" +
      '<div class="options" role="group" aria-labelledby="moveq">' +
      '<span class="sr-only" id="moveq">What did you just do?</span>';
    for (var i = 0; i < res.choices.length; i++) {
      out += '<button class="option" data-act="move" data-c="' + esc(res.choices[i]) + '">' +
        '<span class="key" aria-hidden="true">' + (i + 1) + "</span>" +
        '<span class="label">' + esc(res.choices[i]) + "</span></button>";
    }
    out += "</div>" + feedbackHtml() + "</div>" +
      (S.steps.length ? '<div class="card"><h2>Your chain</h2>' + logHtml() + "</div>" : "");
    return out;
  }

  function doneView() {
    var x = S.pending && S.pending.x ? TwoSides.fstr(S.pending.x) : "";
    return '<h1>' + esc(COPY.title) + "</h1>" +
      '<p class="lead">' + esc(COPY.tagline) + "</p>" +
      '<div class="card solved">' +
      '<p class="small">Solved</p>' +
      '<div class="equation big">x = ' + esc(x) + "</div>" +
      "<p>" + esc(COPY.solvedLead) + "</p>" +
      "<p class=\"note\">" + S.steps.length + " legal steps" +
      (S.broken ? " · " + S.broken + " step" + (S.broken === 1 ? "" : "s") + " did not keep both sides equal" : "") +
      "</p></div>" +
      '<div class="card"><h2>The chain you built</h2>' + logHtml() + "</div>" +
      '<div class="tools">' +
      '<button class="primary" data-act="next">' + esc(COPY.nextButton) + "</button>" +
      '<button data-act="reset">' + esc(COPY.resetButton) + "</button>" +
      "</div>";
  }

  function render() {
    var body;
    if (S.phase === "choose") body = chooseView();
    else if (S.phase === "done") body = doneView();
    else body = inputView();
    document.getElementById("main").innerHTML = body + itemPicker();
    var f = document.getElementById("feedback");
    if (f && S.feedback) { f.setAttribute("tabindex", "-1"); f.focus({ preventScroll: true }); }
  }

  function load() {
    var raw = window.localStorage.getItem("twosides.v1");
    if (!raw) return;
    try {
      var s = JSON.parse(raw);
      if (typeof s.item === "number" && ITEMS[s.item]) {
        S.item = s.item;
        S.steps = Array.isArray(s.steps) ? s.steps.slice(0, 12) : [];
        S.equation = s.equation || ITEMS[s.item].eq;
        S.phase = s.phase === "done" || s.phase === "choose" ? s.phase : "input";
        S.pending = s.pending || null;
        S.broken = s.broken || 0;
        if (S.phase === "choose" && !S.pending) S.phase = "input";
        if (S.phase === "done" && !S.pending) S.phase = "input";
      }
    } catch (e) {}
  }

  function save() {
    try {
      window.localStorage.setItem("twosides.v1", JSON.stringify({
        item: S.item, equation: S.equation, steps: S.steps,
        phase: S.phase, pending: S.pending, broken: S.broken
      }));
    } catch (e) {}
  }

  function startItem(i) {
    S.item = i;
    S.equation = ITEMS[i].eq;
    S.steps = [];
    S.phase = "input";
    S.pending = null;
    S.feedback = null;
    S.broken = 0;
    S.showHint = false;
    save();
    render();
  }

  function splitInput() {
    var lhs = document.getElementById("lhs");
    var rhs = document.getElementById("rhs");
    return (lhs ? lhs.value : "") + " = " + (rhs ? rhs.value : "");
  }

  function checkStep() {
    var res = TwoSides.checkStep(S.equation, splitInput());
    if (!res.ok) {
      if (res.kind === "broken") S.broken += 1;
      S.feedback = { ok: false, title: res.kind === "broken" ? "Not a legal step" : "I cannot read that step", text: res.message };
      save();
      render();
      return;
    }
    S.pending = { equation: res.equation, move: res.move, label: TwoSides.moveLabel(res.move), choices: res.choices, done: res.done, x: res.x };
    S.phase = "choose";
    S.feedback = { ok: true, title: "Both sides still equal", text: "The solution did not change. Now name the move you made." };
    save();
    render();
  }

  function confirmMove(choice) {
    if (choice === S.pending.label) {
      S.steps.push({ equation: S.pending.equation, move: S.pending.label });
      S.equation = S.pending.equation;
      if (S.pending.done) {
        S.phase = "done";
        S.feedback = null;
      } else {
        S.phase = "input";
        S.feedback = { ok: true, title: "Right — " + S.pending.label, text: "Both sides kept the same value. Write the next step." };
      }
    } else {
      S.feedback = {
        ok: false, title: "Look again at what changed",
        text: "That name does not describe this step. Compare each side before and after: what exactly was done to both of them?"
      };
    }
    save();
    render();
  }

  function canvasReset() {
    S.equation = ITEMS[S.item].eq;
    S.steps = [];
    S.phase = "input";
    S.pending = null;
    S.feedback = null;
    S.showHint = false;
    save();
    render();
  }

  document.addEventListener("submit", function (ev) {
    ev.preventDefault();
    checkStep();
  });

  document.addEventListener("click", function (ev) {
    var el = ev.target.closest ? ev.target.closest("[data-act]") : null;
    if (!el) return;
    var act = el.getAttribute("data-act");
    if (act === "move") confirmMove(el.getAttribute("data-c"));
    else if (act === "next") startItem((S.item + 1) % ITEMS.length);
    else if (act === "reset") canvasReset();
    else if (act === "hint") { S.showHint = !S.showHint; render(); }
    else if (act === "pick") startItem(Number(el.getAttribute("data-i")));
  });

  document.addEventListener("keydown", function (ev) {
    var tag = (ev.target && ev.target.tagName) || "";
    if (tag === "INPUT" || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    if (S.phase === "choose" && ev.key >= "1" && ev.key <= "4") {
      var idx = Number(ev.key) - 1;
      if (S.pending && S.pending.choices[idx]) { ev.preventDefault(); confirmMove(S.pending.choices[idx]); }
    }
  });

  load();
  render();
  window.TwoSidesApp = { state: function () { return S; } };
})();
