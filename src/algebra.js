/* Two Sides — algebra core.
 *
 * A step is legal when it keeps both sides equal. This module parses linear
 * expressions exactly (rational coefficients, no floating point), decides
 * whether two equations have the same solution, and names the move a learner
 * actually made — which is the part a final answer cannot show.
 */
var TwoSides = (function () {
  "use strict";

  /* ---------- exact rationals ---------- */
  function gcd(a, b) { a = Math.abs(a); b = Math.abs(b); while (b) { var t = a % b; a = b; b = t; } return a || 1; }
  function F(n, d) {
    if (d === undefined) d = 1;
    if (d === 0) throw new Error("division by zero");
    if (d < 0) { n = -n; d = -d; }
    var g = gcd(n, d);
    return { n: n / g, d: d / g };
  }
  function fadd(a, b) { return F(a.n * b.d + b.n * a.d, a.d * b.d); }
  function fsub(a, b) { return F(a.n * b.d - b.n * a.d, a.d * b.d); }
  function fmul(a, b) { return F(a.n * b.n, a.d * b.d); }
  function fdiv(a, b) { if (b.n === 0) throw new Error("division by zero"); return F(a.n * b.d, a.d * b.n); }
  function fisZero(a) { return a.n === 0; }
  function feq(a, b) { return a.n === b.n && a.d === b.d; }
  function fstr(a) {
    if (a.d === 1) return String(a.n);
    return a.n + "/" + a.d;
  }
  var ZERO = F(0), ONE = F(1);

  /* ---------- linear polynomials: a*x + b ---------- */
  function P(a, b) { return { a: a || ZERO, b: b || ZERO }; }
  function pconst(v) { return P(ZERO, v); }
  function pvar() { return P(ONE, ZERO); }
  function padd(p, q) { return P(fadd(p.a, q.a), fadd(p.b, q.b)); }
  function psub(p, q) { return P(fsub(p.a, q.a), fsub(p.b, q.b)); }
  function pscale(p, k) { return P(fmul(p.a, k), fmul(p.b, k)); }
  function pisConst(p) { return fisZero(p.a); }
  function peq(p, q) { return feq(p.a, q.a) && feq(p.b, q.b); }
  function pstr(p) {
    var parts = [];
    if (!fisZero(p.a)) {
      if (feq(p.a, ONE)) parts.push("x");
      else if (feq(p.a, F(-1))) parts.push("-x");
      else if (p.a.d !== 1 && Math.abs(p.a.n) === 1) parts.push((p.a.n < 0 ? "-" : "") + "x/" + p.a.d);
      else if (p.a.d !== 1) parts.push("(" + fstr(p.a) + ")x");
      else parts.push(fstr(p.a) + "x");
    }
    if (!fisZero(p.b)) {
      var b = fstr(p.b);
      if (parts.length === 0) parts.push(b);
      else parts.push((p.b.n > 0 ? " + " : " - ") + fstr(F(Math.abs(p.b.n), p.b.d)));
    }
    return parts.length ? parts.join("") : "0";
  }

  /* ---------- parser ---------- */
  function lex(text) {
    var src = String(text || "")
      .replace(/[−–—]/g, "-").replace(/×/g, "*").replace(/÷/g, "/")
      .replace(/\s+/g, "");
    var toks = [], i = 0, m;
    while (i < src.length) {
      var c = src.charAt(i);
      if (/[0-9.]/.test(c)) {
        m = /^[0-9]*\.?[0-9]+/.exec(src.slice(i));
        if (!m) throw new Error("I cannot read the number near “" + src.slice(i, i + 6) + "”.");
        toks.push({ t: "num", v: m[0] });
        i += m[0].length;
      } else if (c === "x" || c === "X") {
        toks.push({ t: "x" }); i++;
      } else if ("+-*/()".indexOf(c) >= 0) {
        toks.push({ t: c }); i++;
      } else {
        throw new Error("I do not understand “" + c + "”. Use numbers, x, + - * / and brackets.");
      }
    }
    return toks;
  }

  function parseExpr(toks, pos) {
    var node = parseTerm(toks, pos);
    while (node.pos < toks.length && (toks[node.pos].t === "+" || toks[node.pos].t === "-")) {
      var op = toks[node.pos].t;
      var rhs = parseTerm(toks, node.pos + 1);
      node = { p: op === "+" ? padd(node.p, rhs.p) : psub(node.p, rhs.p), pos: rhs.pos };
    }
    return node;
  }

  function parseTerm(toks, pos) {
    var node = parseFactor(toks, pos);
    while (node.pos < toks.length && (toks[node.pos].t === "*" || toks[node.pos].t === "/")) {
      var op = toks[node.pos].t;
      var rhs = parseFactor(toks, node.pos + 1);
      node = { p: op === "*" ? pmul(node.p, rhs.p) : pdivBy(node.p, rhs.p), pos: rhs.pos };
    }
    return node;
  }

  function parseFactor(toks, pos) {
    var t = toks[pos];
    if (!t) throw new Error("The expression ends too early.");
    if (t.t === "+") return parseFactor(toks, pos + 1);
    if (t.t === "-") {
      var inner = parseFactor(toks, pos + 1);
      return { p: pscale(inner.p, F(-1)), pos: inner.pos };
    }
    if (t.t === "num") {
      var v = Number(t.v);
      if (!isFinite(v)) throw new Error("“" + t.v + "” is not a number I can use.");
      var frac = /^\d+$/.test(t.v) ? F(v) : decimalToFrac(t.v);
      return { p: pconst(frac), pos: pos + 1 };
    }
    if (t.t === "x") {
      /* implicit coefficient: 2x already parsed as num then x -> handled below */
      return { p: pvar(), pos: pos + 1 };
    }
    if (t.t === "(") {
      var inner2 = parseExpr(toks, pos + 1);
      if (!toks[inner2.pos] || toks[inner2.pos].t !== ")") throw new Error("A bracket is not closed.");
      return { p: inner2.p, pos: inner2.pos + 1 };
    }
    throw new Error("I did not expect “" + t.t + "” there.");
  }

  /* implicit multiplication: 2x, 3(x+1), x(x+1) rejected as non-linear */
  function pmul(p, q) {
    if (pisConst(p)) return pscale(q, p.b);
    if (pisConst(q)) return pscale(p, q.b);
    throw new Error("That multiplies x by x, which is not a linear step. Keep both sides linear.");
  }
  function pdivBy(p, q) {
    if (!pisConst(q)) throw new Error("You can only divide by a number, not by something with x in it.");
    if (fisZero(q.b)) throw new Error("You cannot divide by zero.");
    return pscale(p, fdiv(ONE, q.b));
  }
  function decimalToFrac(s) {
    var parts = s.split(".");
    var dens = Math.pow(10, (parts[1] || "").length);
    return F(Number(parts[0] + (parts[1] || "")), dens);
  }

  /* Insert the implicit multiplication sign: 2x -> 2*x, 3(x+1) -> 3*(x+1), x2 -> error later */
  function tokenize(text) {
    var raw = lex(text), out = [];
    for (var i = 0; i < raw.length; i++) {
      var t = raw[i], prev = out[out.length - 1];
      var prevEnds = prev && (prev.t === "num" || prev.t === "x" || prev.t === ")");
      var starts = t.t === "num" || t.t === "x" || t.t === "(";
      if (prevEnds && starts) out.push({ t: "*" });
      out.push(t);
    }
    return out;
  }

  function parse(text) {
    var toks = tokenize(text);
    if (!toks.length) throw new Error("That side is empty.");
    var res = parseExpr(toks, 0);
    if (res.pos !== toks.length) throw new Error("There is something extra near “" + text + "”.");
    return res.p;
  }

  /* ---------- equations ---------- */
  /* "3x - 5 = x + 7" -> {left, right} with polynomials */
  function parseEquation(text) {
    var s = String(text || "");
    var eq = s.split("=");
    if (eq.length !== 2) throw new Error("Write the step as two sides with one = between them.");
    return { left: parse(eq[0]), right: parse(eq[1]) };
  }

  /* solution of a*x + b = c*x + d */
  function solve(eq) {
    var a = fsub(eq.left.a, eq.right.a);
    var b = fsub(eq.right.b, eq.left.b);
    if (fisZero(a)) return fisZero(b) ? { kind: "all" } : { kind: "none" };
    return { kind: "unique", x: fdiv(b, a) };
  }

  function sameSolution(e1, e2) {
    var s1 = solve(e1), s2 = solve(e2);
    if (s1.kind !== s2.kind) return false;
    if (s1.kind === "unique") return feq(s1.x, s2.x);
    return true;
  }

  /* Solved means x stands alone on one side and a plain number on the other. */
  function isBareX(p) { return feq(p.a, ONE) && fisZero(p.b); }
  function isSolved(eq) {
    return (isBareX(eq.left) && pisConst(eq.right)) || (isBareX(eq.right) && pisConst(eq.left));
  }

  function solutionValue(eq) {
    var s = solve(eq);
    return s.kind === "unique" ? s.x : null;
  }

  function eqString(eq) { return pstr(eq.left) + " = " + pstr(eq.right); }

  /* ---------- what move did the learner make? ---------- */
  /* Returns a move object, or null when the change is not one legal move. */
  function detectMove(prev, next) {
    var L = prev.left, R = prev.right, L2 = next.left, R2 = next.right;

    if (peq(L2, R) && peq(R2, L)) return { op: "swap", k: null };

    if (peq(L2, L) && peq(R2, R)) return { op: "rewrite", k: null };

    /* the same term added to (or taken from) both sides: 3x = x + 12 -> 2x = 12 */
    var dL = psub(L2, L), dR = psub(R2, R);
    if (peq(dL, dR) && !(fisZero(dL.a) && fisZero(dL.b))) {
      var neg = leadingNegative(dL);
      return { op: neg ? "subtract" : "add", k: neg ? pscale(dL, F(-1)) : dL, term: true };
    }

    /* scaling: prefer the direction whose multiplier is a whole number */
    var kMul = ratio(L, L2);   /* L2 = kMul * L  */
    var kDiv = ratio(L2, L);   /* L  = kDiv * L2 */
    var mulOk = kMul && !feq(kMul, ONE) && peq(R2, pscale(R, kMul));
    var divOk = kDiv && !feq(kDiv, ONE) && peq(R, pscale(R2, kDiv));
    if (mulOk && divOk) {
      if (kMul.d === 1) return { op: "multiply", k: kMul };
      if (kDiv.d === 1) return { op: "divide", k: kDiv };
      return { op: "multiply", k: kMul };
    }
    if (divOk) return { op: "divide", k: kDiv };
    if (mulOk) return { op: "multiply", k: kMul };
    return null;
  }

  function leadingNegative(p) {
    if (!fisZero(p.a)) return p.a.n < 0;
    return p.b.n < 0;
  }

  /* p2 = k * p1 for a single k, or null */
  function ratio(p1, p2) {
    var k = null;
    if (!fisZero(p1.a)) k = fdiv(p2.a, p1.a);
    else if (!fisZero(p1.b)) k = fdiv(p2.b, p1.b);
    else return null;
    if (feq(k, ZERO)) return null;
    if (!peq(p2, pscale(p1, k))) return null;
    return k;
  }

  /* A precise reason when the step is not equivalent: what actually happened. */
  function explainBroken(prev, next) {
    var dL = psub(next.left, prev.left), dR = psub(next.right, prev.right);
    if (pisConst(dL) && pisConst(dR) && !feq(dL.b, dR.b)) {
      var l = fisZero(dL.b) ? "did not change" : "changed by " + signed(dL.b);
      var r = fisZero(dR.b) ? "did not change" : "changed by " + signed(dR.b);
      return "The left side " + l + " but the right side " + r +
        ". A legal step changes both sides by the same amount.";
    }
    if (!pisConst(dL) && pisConst(dR)) {
      return "The left side gained or lost an x term while the right side did not. That changes the solution.";
    }
    if (pisConst(dL) && !pisConst(dR)) {
      return "The right side gained or lost an x term while the left side did not. That changes the solution.";
    }
    return "These two equations do not have the same solution, so this is not a legal step.";
  }

  function signed(f) {
    return (f.n >= 0 ? "+" : "-") + fstr(F(Math.abs(f.n), f.d));
  }

  function moveLabel(move) {
    if (!move) return "";
    var what = move.term ? pstr(move.k) : (move.k ? fstr(move.k) : "");
    switch (move.op) {
      case "add": return "add " + what + " to both sides";
      case "subtract": return "subtract " + what + " from both sides";
      case "multiply": return "multiply both sides by " + fstr(move.k);
      case "divide": return "divide both sides by " + fstr(move.k);
      case "rewrite": return "rewrite one side without changing its value";
      case "swap": return "swap the two sides";
      default: return "";
    }
  }

  /* Four choices: the move made, plus three that would break a step. */
  function moveChoices(move) {
    var right = moveLabel(move);
    var what = move.term ? pstr(move.k) : (move.k ? fstr(move.k) : "");
    var pool;
    if (move.op === "add") {
      pool = ["subtract " + what + " from both sides",
              "add " + what + " to the left side only",
              "multiply both sides by " + (move.term ? "the same term" : what)];
    } else if (move.op === "subtract") {
      pool = ["add " + what + " to both sides",
              "subtract " + what + " from the left side only",
              "divide both sides by " + (move.term ? "the same term" : what)];
    } else if (move.op === "multiply") {
      pool = ["divide both sides by " + what,
              "multiply the left side only by " + what,
              "add " + what + " to both sides"];
    } else if (move.op === "divide") {
      pool = ["multiply both sides by " + what,
              "divide the left side only by " + what,
              "subtract " + what + " from both sides"];
    } else if (move.op === "rewrite") {
      pool = ["change both sides in the same way",
              "add a number to both sides",
              "swap the two sides"];
    } else {
      pool = ["rewrite one side without changing its value",
              "subtract a number from both sides",
              "multiply both sides by 2"];
    }
    var choices = [right].concat(pool);
    var order = [2, 0, 3, 1];
    return order.map(function (i) { return choices[i]; });
  }

  /* ---------- one step, end to end ---------- */
  function flatten(text) {
    return String(text || "").replace(/[\s−–—]/g, "").replace(/×/g, "*").replace(/÷/g, "/").toLowerCase();
  }

  function checkStep(prevEquationText, nextEquationText) {
    var prev, next;
    try { prev = parseEquation(prevEquationText); }
    catch (e) { return { ok: false, kind: "parse", message: "The first equation does not read: " + e.message }; }
    try { next = parseEquation(nextEquationText); }
    catch (e) { return { ok: false, kind: "parse", message: e.message }; }

    /* The learner typed the same line again (spacing and − do not count).
       A rewrite that means the same thing is allowed: the text differs. */
    if (flatten(prevEquationText) === flatten(nextEquationText)) {
      return { ok: false, kind: "same", message: "That is the same equation you already have. Make a move first." };
    }
    if (!sameSolution(prev, next)) {
      return { ok: false, kind: "broken", message: explainBroken(prev, next), next: next };
    }
    var move = detectMove(prev, next);
    if (!move) {
      return { ok: false, kind: "unclear", message: "That keeps the same solution, but I cannot name the move. Use one move at a time.", next: next };
    }
    move.label = moveLabel(move);
    return {
      ok: true, kind: "legal", move: move, next: next,
      done: isSolved(next), x: solutionValue(next),
      equation: eqString(next), choices: moveChoices(move)
    };
  }

  return {
    parse: parse, parseEquation: parseEquation, eqString: eqString,
    solve: solve, sameSolution: sameSolution, isSolved: isSolved,
    solutionValue: solutionValue, checkStep: checkStep,
    detectMove: detectMove, moveLabel: moveLabel, moveChoices: moveChoices,
    explainBroken: explainBroken, fstr: fstr, pstr: pstr,
    /* exposed for tests */
    _F: F, _peq: peq, _ZERO: ZERO
  };
})();
