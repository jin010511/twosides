/* Two Sides — the problem deck.
 *
 * The five starter equations are hand-written, one per first move. The practice
 * problems are generated: each one is built backwards from an integer solution,
 * so it is guaranteed to have a clean answer, and the app still checks every
 * step with the same core (raw detection is not trusted).
 */
var PROBLEMS = (function () {
  "use strict";

  var BANDS = [
    { id: "A", name: "x on both sides", short: "both sides", hint: "Get rid of the x term on one side first: take the same x term off both sides." },
    { id: "B", name: "brackets", short: "brackets", hint: "Multiply the bracket out first — that is a rewrite, not a move of the whole equation." },
    { id: "C", name: "x with a minus", short: "negative x", hint: "Take the number off both sides first, then divide both sides by the number in front of x." },
    { id: "D", name: "x divided by a number", short: "division", hint: "Take the number off both sides first, then multiply both sides by the number under x." },
    { id: "E", name: "x cancels out", short: "cancels out", hint: "Carry on with legal moves. When x disappears from both sides, read what is left: a true statement or a false one." }
  ];

  function bandName(id) {
    for (var i = 0; i < BANDS.length; i++) if (BANDS[i].id === id) return BANDS[i].name;
    return "";
  }
  function bandShort(id) {
    for (var i = 0; i < BANDS.length; i++) if (BANDS[i].id === id) return BANDS[i].short || BANDS[i].name;
    return "";
  }
  function bandHint(id) {
    for (var i = 0; i < BANDS.length; i++) if (BANDS[i].id === id) return BANDS[i].hint;
    return "";
  }

  /* deterministic random so a session can be reproduced from its seed */
  function rand(seed) {
    var s = (seed >>> 0) || 1;
    return function () {
      s = (s + 0x6d2b79f5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function pick(r, arr) { return arr[Math.floor(r() * arr.length) % arr.length]; }
  function nz(r, lo, hi) { var v = lo + Math.floor(r() * (hi - lo)); return v === 0 ? 1 : v; }

  function xterm(a) {
    if (a === 1) return "x";
    if (a === -1) return "-x";
    return a + "x";
  }
  function side(a, b) {
    var out = a ? xterm(a) : "";
    if (b) {
      if (!out) return String(b);
      out += b > 0 ? " + " + b : " - " + Math.abs(b);
    }
    return out || "0";
  }
  function equation(a, b, c, d) { return side(a, b) + " = " + side(c, d); }

  /* A — x on both sides, built from the answer */
  function bandA(r) {
    var x0 = pick(r, [-6, -5, -4, -3, -2, 2, 3, 4, 5, 6]);
    var a = nz(r, 2, 7);
    var c = nz(r, -4, 6);
    if (c === a) c = a - 1 === 0 ? a + 2 : a - 1;
    var b = nz(r, -9, 10);
    var d = b + (a - c) * x0;
    if (Math.abs(d) > 30 || d === b) return bandA(r);
    return { eq: equation(a, b, c, d), band: "A" };
  }

  /* B — brackets: k(x + m) = n */
  function bandB(r) {
    var x0 = pick(r, [-4, -3, -2, 2, 3, 4, 5]);
    var k = nz(r, 2, 6);
    var m = nz(r, -6, 7);
    var n = k * (x0 + m);
    if (Math.abs(n) > 60) return bandB(r);
    var left = k + "(x " + (m > 0 ? "+ " + m : "- " + Math.abs(m)) + ")";
    return r() < 0.5
      ? { eq: left + " = " + n, band: "B" }
      : { eq: n + " = " + left, band: "B" };
  }

  /* C — x with a minus: p - qx = r */
  function bandC(r) {
    var x0 = pick(r, [-4, -3, -2, -1, 2, 3, 4]);
    var q = nz(r, 2, 6);
    var p = nz(r, 1, 12);
    var rr = p - q * x0;
    if (rr === 0 || Math.abs(rr) > 40) return bandC(r);
    return { eq: side(-q, p) + " = " + rr, band: "C" };
  }

  /* D — x divided by a number: x/q + m = n */
  function bandD(r) {
    var q = nz(r, 2, 7);
    var m = nz(r, 1, 9);
    var n = m + pick(r, [-3, -2, -1, 1, 2, 3, 4]);
    var x0 = q * (n - m);
    if (Math.abs(x0) > 60) return bandD(r);
    return { eq: "x/" + q + " " + (m > 0 ? "+ " + m : "- " + Math.abs(m)) + " = " + n, band: "D", x0: x0 };
  }

  /* E — x cancels out: no solution, or every number */
  var SPECIAL = [
    { eq: "2x + 3 = 2x + 7", band: "E", title: "x disappears", kind: "none" },
    { eq: "3(x + 2) = 3x + 6", band: "E", title: "x disappears", kind: "all" },
    { eq: "5x - 4 = 5x + 6", band: "E", title: "x disappears", kind: "none" },
    { eq: "4(x - 1) = 4x - 4", band: "E", title: "x disappears", kind: "all" }
  ];

  function make(bandId, seed) {
    var r = rand(seed);
    var p;
    if (bandId === "A") p = bandA(r);
    else if (bandId === "B") p = bandB(r);
    else if (bandId === "C") p = bandC(r);
    else if (bandId === "D") p = bandD(r);
    else {
      var s = SPECIAL[Math.floor(r() * SPECIAL.length) % SPECIAL.length];
      return { eq: s.eq, band: "E", title: s.title, hint: bandHint("E"), special: s.kind };
    }
    p.title = bandName(p.band);
    p.hint = bandHint(p.band);
    return p;
  }

  /* One problem per band, then repeats, so a practice run covers every shape. */
  function set(seed, n) {
    var order = ["A", "B", "C", "D", "E", "A", "B", "C", "D", "A", "B", "C"];
    var out = [];
    for (var i = 0; i < n; i++) {
      var bandId = order[i % order.length];
      out.push(make(bandId, (seed + i * 7919) >>> 0));
    }
    return out;
  }

  return { BANDS: BANDS, make: make, set: set, bandName: bandName, bandShort: bandShort, bandHint: bandHint, equation: equation, side: side, rand: rand };
})();
