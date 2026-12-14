/* Two Sides — algebra core.
 *
 * A step is legal when it keeps both sides equal. This module parses linear
 * expressions exactly (rational coefficients, no floating point), decides
 * whether two equations have the same solution, names the move a learner
 * actually made, and — when a step breaks the equality — names the mistake
 * that produces it.
 *
 * Design rule: one move at a time means ONE term or ONE factor. A line that
 * changes both a term and a constant in one go is two moves, and is refused.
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
  function fneg(a) { return F(-a.n, a.d); }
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
  function pneg(p) { return P(fneg(p.a), fneg(p.b)); }
  function pisConst(p) { return fisZero(p.a); }
  function pisZero(p) { return fisZero(p.a) && fisZero(p.b); }
  function peq(p, q) { return feq(p.a, q.a) && feq(p.b, q.b); }
  /* one term: either an x term or a constant, never both */
  function pisSingleTerm(p) {
    return (fisZero(p.a) && !fisZero(p.b)) || (!fisZero(p.a) && fisZero(p.b));
  }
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
      return { p: pvar(), pos: pos + 1 };
    }
    if (t.t === "(") {
      var inner2 = parseExpr(toks, pos + 1);
      if (!toks[inner2.pos] || toks[inner2.pos].t !== ")") throw new Error("A bracket is not closed.");
      return { p: inner2.p, pos: inner2.pos + 1 };
    }
    throw new Error("I did not expect “" + t.t + "” there.");
  }

  /* implicit multiplication: 2x, 3(x+1); x*x is refused as non-linear */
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
  function parseEquation(text) {
    var s = String(text || "");
    var eq = s.split("=");
    if (eq.length !== 2) throw new Error("Write the step as two sides with one = between them.");
    return { left: parse(eq[0]), right: parse(eq[1]) };
  }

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

  function isBareX(p) { return feq(p.a, ONE) && fisZero(p.b); }
  function isSolved(eq) {
    return (isBareX(eq.left) && pisConst(eq.right)) || (isBareX(eq.right) && pisConst(eq.left));
  }
  function solutionValue(eq) {
    var s = solve(eq);
    return s.kind === "unique" ? s.x : null;
  }
  function eqString(eq) { return pstr(eq.left) + " = " + pstr(eq.right); }

  /* Where the chain ends: a solved line, a false statement, or an identity. */
  function terminalOf(eq) {
    if (isSolved(eq)) return { kind: "solved", x: solutionValue(eq) };
    if (pisConst(eq.left) && pisConst(eq.right)) {
      return feq(eq.left.b, eq.right.b) ? { kind: "all" } : { kind: "none" };
    }
    return null;
  }

  /* ---------- what move did the learner make? ---------- */
  function detectMove(prev, next) {
    var L = prev.left, R = prev.right, L2 = next.left, R2 = next.right;

    /* a rewrite is checked first: with both sides already equal, 3x + 6 = 3x + 6
       would also look like a swap, and rewriting is what happened. */
    if (peq(L2, L) && peq(R2, R)) return { op: "rewrite", k: null };

    if (peq(L2, R) && peq(R2, L)) return { op: "swap", k: null };

    /* the same single term added to (or taken from) both sides:
       3x = x + 12 -> 2x = 12 is ONE term (x); 3x - 5 = x + 7 -> 2x = 12 is two. */
    var dL = psub(L2, L), dR = psub(R2, R);
    if (peq(dL, dR) && pisSingleTerm(dL)) {
      var neg = leadingNegative(dL);
      return { op: neg ? "subtract" : "add", k: neg ? pneg(dL) : dL, term: true };
    }

    /* scaling: prefer the direction whose multiplier is a whole number */
    var kMul = ratio(L, L2);
    var kDiv = ratio(L2, L);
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

  function ratio(p1, p2) {
    var k = null;
    if (!fisZero(p1.a)) k = fdiv(p2.a, p1.a);
    else if (!fisZero(p1.b)) k = fdiv(p2.b, p1.b);
    else return null;
    if (feq(k, ZERO)) return null;
    if (!peq(p2, pscale(p1, k))) return null;
    return k;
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

  /* ---------- diagnosis of a broken step ---------- */
  /* What changed on each side, as a reader can check it. */
  function changeLine(d) {
    if (pisZero(d)) return "did not change";
    if (pisConst(d)) return "changed by " + signed(d.b);
    return "changed by " + pstr(d);
  }

  function diffOf(prev, next) {
    var dL = psub(next.left, prev.left), dR = psub(next.right, prev.right);
    return {
      left: { line: changeLine(dL), a: fstr(dL.a), b: fstr(dL.b) },
      right: { line: changeLine(dR), a: fstr(dR.a), b: fstr(dR.b) }
    };
  }

  /* Multiplied only the x term inside a bracket: 2(x + 3) -> 2x + 3. */
  function bracketPartial(sideText, sidePoly) {
    var s = String(sideText || "").replace(/[\s−–—]/g, function (m) { return m === " " ? "" : "-"; });
    var m = /^(-?)(\d+(?:\.\d+)?)?\*?\(([^()]+)\)$/.exec(s);
    if (!m) return null;
    var k = m[2] ? decimalToFrac(m[2]) : ONE;
    if (m[1] === "-") k = fneg(k);
    var inner;
    try { inner = parse(m[3]); } catch (e) { return null; }
    if (fisZero(inner.a)) return null;
    var partial = P(fmul(inner.a, k), inner.b);
    return peq(sidePoly, partial) ? { k: k, inner: inner } : null;
  }

  function diagnose(prev, next, texts) {
    texts = texts || {};
    var dL = psub(next.left, prev.left), dR = psub(next.right, prev.right);
    var lx = !fisZero(dL.a), rx = !fisZero(dR.a);
    var lc = !fisZero(dL.b), rc = !fisZero(dR.b);
    var diff = diffOf(prev, next);

    /* 1. the bracket was only partly multiplied out */
    var bl = bracketPartial(texts.prevLeft, next.left);
    if (bl) {
      return {
        id: "partial_bracket", diff: diff,
        title: "Only the x term was multiplied",
        detail: "The " + fstr(bl.k) + " multiplies everything inside the bracket, not just the x. " +
          "It is " + fstr(bl.k) + " × " + fstr(bl.inner.a) + "x = " + fstr(fmul(bl.inner.a, bl.k)) + "x and " +
          fstr(bl.k) + " × " + fstr(bl.inner.b) + " = " + fstr(fmul(bl.inner.b, bl.k)) + "."
      };
    }
    var br = bracketPartial(texts.prevRight, next.right);
    if (br) {
      return {
        id: "partial_bracket", diff: diff,
        title: "Only the x term was multiplied",
        detail: "The " + fstr(br.k) + " multiplies everything inside the bracket, not just the x."
      };
    }

    /* 2. one side did not change at all */
    if (!lx && !lc && (rx || rc)) {
      return {
        id: "one_side", diff: diff,
        title: "Only the right side changed",
        detail: "The left side is still " + pstr(prev.left) + ". Whatever you do to one side has to happen to the other side too, or the two sides are no longer equal."
      };
    }
    if (!rx && !rc && (lx || lc)) {
      return {
        id: "one_side", diff: diff,
        title: "Only the left side changed",
        detail: "The right side is still " + pstr(prev.right) + ". Whatever you do to one side has to happen to the other side too, or the two sides are no longer equal."
      };
    }

    /* 3. both sides changed, but in opposite directions (the sign mistake) */
    if (peq(dL, pneg(dR))) {
      return {
        id: "sign_transfer", diff: diff,
        title: "The two sides went in opposite directions",
        detail: "The left side " + changeLine(dL) + " and the right side " + changeLine(dR) +
          ". That is the sign mistake: a term that moves to the other side is added with its opposite sign to both sides, so both sides change in the same direction, not opposite ones."
      };
    }

    /* 4. the x term moved on one side only */
    if (lx !== rx) {
      return {
        id: "x_one_side", diff: diff,
        title: "The x terms changed on one side only",
        detail: "Left side " + changeLine(dL) + ", right side " + changeLine(dR) +
          ". An x term can only change if the same change happens to the x on both sides."
      };
    }

    /* 5. both sides changed, same kind, different amounts */
    if (lc && rc) {
      return {
        id: "different_amount", diff: diff,
        title: "Both sides changed, but not by the same amount",
        detail: "The left side " + changeLine(dL) + ", the right side " + changeLine(dR) + ". A legal step changes both sides by the same amount."
      };
    }

    return {
      id: "different", diff: diff,
      title: "These two equations are not the same equation",
      detail: "The two lines have different solutions, so one of them is not the equation you started with. " +
        "Check what changed on each side — left " + changeLine(dL) + ", right " + changeLine(dR) + "."
    };
  }

  function signed(f) {
    return (f.n >= 0 ? "+" : "-") + fstr(F(Math.abs(f.n), f.d));
  }

  /* ---------- the four names, with what each wrong one would do ---------- */
  function moveChoices(move) {
    var right = moveLabel(move);
    var what = move.term ? pstr(move.k) : (move.k ? fstr(move.k) : "");
    var items;
    if (move.op === "add") {
      items = [
        { label: right, note: "Yes: the same term was added to both sides." },
        { label: "subtract " + what + " from both sides", note: "That is a legal move, but it is not the one you wrote: your sides grew, they did not shrink." },
        { label: "add " + what + " to the left side only", note: "That would change only one side, so the two sides would no longer be equal." },
        { label: "add " + what + " to the right side only", note: "That would change only one side, so the two sides would no longer be equal." }
      ];
    } else if (move.op === "subtract") {
      items = [
        { label: right, note: "Yes: the same term was taken off both sides." },
        { label: "add " + what + " to both sides", note: "That is a legal move, but it is not the one you wrote: your sides shrank." },
        { label: "subtract " + what + " from the left side only", note: "That would change only one side, so the two sides would no longer be equal." },
        { label: "subtract " + what + " from the right side only", note: "That would change only one side, so the two sides would no longer be equal." }
      ];
    } else if (move.op === "multiply") {
      items = [
        { label: right, note: "Yes: both sides were multiplied by the same number." },
        { label: "divide both sides by " + what, note: "That is the inverse move. It is not what you wrote: your sides got bigger." },
        { label: "multiply the left side only by " + what, note: "That would change only one side, so the two sides would no longer be equal." },
        { label: "add " + what + " to both sides", note: "That is a different move: adding leaves the size of each side changed by a fixed amount, not multiplied." }
      ];
    } else if (move.op === "divide") {
      items = [
        { label: right, note: "Yes: both sides were divided by the same number." },
        { label: "multiply both sides by " + what, note: "That is the inverse move, and it is not what you wrote: your sides got smaller." },
        { label: "divide the left side only by " + what, note: "That would change only one side, so the two sides would no longer be equal." },
        { label: "subtract " + what + " from both sides", note: "That is a different move: it changes each side by a fixed amount, not by a factor." }
      ];
    } else if (move.op === "rewrite") {
      items = [
        { label: right, note: "Yes: the side was rewritten without changing its value, so both sides still match." },
        { label: "change both sides in the same way", note: "Both sides did not change — only the writing of one side did." },
        { label: "add a number to both sides", note: "That would move both sides, not just rewrite one of them." },
        { label: "swap the two sides", note: "The sides are in the same order as before." }
      ];
    } else {
      items = [
        { label: right, note: "Yes: the two sides changed places, and the equation still says the same thing." },
        { label: "rewrite one side without changing its value", note: "Nothing was rewritten — the whole sides traded places." },
        { label: "subtract a number from both sides", note: "Both sides kept their value, so nothing was subtracted." },
        { label: "multiply both sides by 2", note: "Both sides kept their value, so nothing was multiplied." }
      ];
    }
    var order = [2, 0, 3, 1];
    return order.map(function (i) { return items[i]; });
  }

  /* ---------- what a stuck learner could do next ---------- */
  /* One legal move from here, named and written out — the same rules the
     checker uses, so the suggestion can never be a step the app would refuse. */
  function suggestMove(eqText) {
    var eq;
    try { eq = parseEquation(eqText); } catch (e) { return null; }
    if (terminalOf(eq)) return null;
    var L = eq.left, R = eq.right;

    /* a bracket that is still written as a bracket: multiplying it out is the move */
    if (String(eqText).indexOf("(") >= 0) {
      var expanded = pstr(L) + " = " + pstr(R);
      if (String(eqText).replace(/[\s]/g, "") !== expanded.replace(/[\s]/g, "")) {
        return { op: "rewrite", label: "rewrite one side without changing its value", text: expanded };
      }
    }
    if (!fisZero(R.a)) {
      var term = P(R.a, ZERO);
      var neg = leadingNegative(term);
      var L2 = psub(L, term), R2 = psub(R, term);
      var termText = pstr(neg ? pneg(term) : term);
      return {
        op: neg ? "add" : "subtract",
        label: neg ? "add " + termText + " to both sides" : "subtract " + termText + " from both sides",
        text: pstr(L2) + " = " + pstr(R2)
      };
    }
    if (!fisZero(L.b)) {
      var c = P(ZERO, L.b);
      var negC = leadingNegative(c);
      var L3 = psub(L, c), R3 = psub(R, c);
      return {
        op: negC ? "add" : "subtract",
        label: (negC ? "add " : "subtract ") + pstr(negC ? pneg(c) : c) + (negC ? " to both sides" : " from both sides"),
        text: pstr(L3) + " = " + pstr(R3)
      };
    }
    if (!feq(L.a, ONE)) {
      var k = L.a;
      return {
        op: "divide",
        label: "divide both sides by " + fstr(k),
        text: "x = " + fstr(fdiv(R.b, k))
      };
    }
    return null;
  }

  /* ---------- one step, end to end ---------- */
  function flatten(text) {
    return String(text || "").replace(/[\s−–—]/g, function (m) { return m === " " ? "" : "-"; })
      .replace(/×/g, "*").replace(/÷/g, "/").toLowerCase();
  }

  function checkStep(prevEquationText, nextEquationText) {
    var prev, next;
    try { prev = parseEquation(prevEquationText); }
    catch (e) { return { ok: false, kind: "parse", message: "The first equation does not read: " + e.message }; }
    try { next = parseEquation(nextEquationText); }
    catch (e) { return { ok: false, kind: "parse", message: e.message }; }

    if (flatten(prevEquationText) === flatten(nextEquationText)) {
      return { ok: false, kind: "same", message: "That is the same equation you already have. Make a move first." };
    }

    var prevParts = String(prevEquationText).split("=");
    var nextParts = String(nextEquationText).split("=");
    var texts = { prevLeft: prevParts[0], prevRight: prevParts[1] };

    if (!sameSolution(prev, next)) {
      var diag = diagnose(prev, next, texts);
      return {
        ok: false, kind: "broken", message: diag.detail, diagnosis: diag,
        diff: diag.diff, next: next
      };
    }

    var move = detectMove(prev, next);
    if (!move) {
      var term = terminalOf(next);
      if (term) {
        return {
          ok: false, kind: "answer",
          message: term.kind === "solved"
            ? "That is the answer, not a step. The line above has to be turned into it by one move you can name."
            : "That is the end of the equation, not a step. Show the move that gets there."
        };
      }
      /* same solution, but more than one thing changed */
      var dL = psub(next.left, prev.left), dR = psub(next.right, prev.right);
      return {
        ok: false, kind: "many",
        message: "That is more than one move at once: the left side " + changeLine(dL) +
          " and the right side " + changeLine(dR) + ". Do one of them, write the line, then the next.",
        diff: diffOf(prev, next)
      };
    }

    move.label = moveLabel(move);
    var choices = moveChoices(move);
    var terminal = terminalOf(next);
    return {
      ok: true, kind: "legal", move: move, next: next,
      done: isSolved(next), x: solutionValue(next),
      terminal: terminal,
      equation: eqString(next), choices: choices.map(function (c) { return c.label; }),
      notes: choices.map(function (c) { return c.note; }),
      changes: diffOf(prev, next)
    };
  }

  return {
    parse: parse, parseEquation: parseEquation, eqString: eqString,
    solve: solve, sameSolution: sameSolution, isSolved: isSolved,
    solutionValue: solutionValue, terminalOf: terminalOf,
    checkStep: checkStep, detectMove: detectMove, moveLabel: moveLabel,
    moveChoices: moveChoices, diagnose: diagnose, diffOf: diffOf, suggestMove: suggestMove,
    changeLine: changeLine, fstr: fstr, pstr: pstr, P: P,
    /* exposed for tests */
    _F: F, _peq: peq, _ZERO: ZERO, _pisSingleTerm: pisSingleTerm
  };
})();
