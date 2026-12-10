"use strict";
// Tango solver: a 6×6 board of suns and moons. Read it from a screenshot (grid.js) or tap it in, then get one
// logical hint at a time. Rules: 3 suns and 3 moons in every row and column, never three of a kind in a row,
// "=" joins two equal cells, "×" two opposite cells.
(function () {
  var $ = function (s) { return document.querySelector(s); };
  var N = 6, SUN = 1, MOON = 2;
  var val, given, hE, vE, sol = null, solCount = 0, focus = [];
  var board = $("#board"), status = $("#status"), hintBox = $("#hint");

  function blank() {
    val = new Array(N * N).fill(0); given = new Array(N * N).fill(false);
    hE = new Array(N * N).fill(0); vE = new Array(N * N).fill(0); // hE[k]: between k and k+1; vE[k]: between k and k+N
  }
  function opp(v) { return v === SUN ? MOON : SUN; }
  function word(v, many) { return v === SUN ? (many ? "suns" : "sun") : (many ? "moons" : "moon"); }

  var LINES = [];
  for (var i = 0; i < N; i++) {
    var row = [], col = [];
    for (var j = 0; j < N; j++) { row.push(i * N + j); col.push(j * N + i); }
    LINES.push({ cells: row, label: "row " + (i + 1) }, { cells: col, label: "column " + (i + 1) });
  }
  function edgeList() {
    var out = [];
    for (var k = 0; k < N * N; k++) {
      if (k % N < N - 1 && hE[k]) out.push([k, k + 1, hE[k]]);
      if (k < N * (N - 1) && vE[k]) out.push([k, k + N, vE[k]]);
    }
    return out;
  }

  // ---------- rules
  function valid(v) {
    for (var l = 0; l < LINES.length; l++) {
      var c = LINES[l].cells, s = 0, m = 0;
      for (var i = 0; i < N; i++) {
        if (v[c[i]] === SUN) s++; else if (v[c[i]] === MOON) m++;
        if (i >= 2 && v[c[i]] && v[c[i]] === v[c[i - 1]] && v[c[i]] === v[c[i - 2]]) return false;
      }
      if (s > N / 2 || m > N / 2) return false;
    }
    var E = edgeList();
    for (var e = 0; e < E.length; e++) {
      var a = v[E[e][0]], b = v[E[e][1]];
      if (a && b && ((E[e][2] === 1) !== (a === b))) return false;
    }
    return true;
  }
  function solve(limit) {
    var v = val.slice(), sols = [];
    (function rec(k) {
      if (sols.length >= limit) return;
      while (k < N * N && v[k]) k++;
      if (k === N * N) { sols.push(v.slice()); return; }
      for (var x = SUN; x <= MOON; x++) {
        v[k] = x;
        if (valid(v)) rec(k + 1);
        v[k] = 0;
      }
    })(0);
    return sols;
  }

  // each rule looks at a board v and returns the first step it finds: {set:[[cell, value]...], focus:[...], text}
  function ruleEdges(v) {
    var E = edgeList();
    for (var e = 0; e < E.length; e++) {
      var a = E[e][0], b = E[e][1], t = E[e][2];
      if (v[a] && !v[b]) { var x = a; a = b; b = x; }
      if (!v[a] && v[b]) {
        var nv = t === 1 ? v[b] : opp(v[b]);
        return { set: [[a, nv]], focus: [a, b], text: t === 1
          ? "The = sign joins two equal cells. One of them is a " + word(v[b]) + ", so the other is a " + word(nv) + " too."
          : "The × sign joins two opposite cells. One of them is a " + word(v[b]) + ", so the other is a " + word(nv) + "." };
      }
    }
    return null;
  }
  function ruleThree(v) {
    for (var l = 0; l < LINES.length; l++) {
      var c = LINES[l].cells;
      for (var i = 0; i + 1 < N; i++) {
        var a = v[c[i]];
        if (a && a === v[c[i + 1]]) {
          var set = [];
          if (i > 0 && !v[c[i - 1]]) set.push([c[i - 1], opp(a)]);
          if (i + 2 < N && !v[c[i + 2]]) set.push([c[i + 2], opp(a)]);
          if (set.length) return { set: set, focus: [c[i], c[i + 1]], text: "Two " + word(a, true) + " sit side by side in " + LINES[l].label +
            ". A third would make three in a row, so the cell" + (set.length > 1 ? "s on both ends are " + word(opp(a), true) : " next to them is a " + word(opp(a))) + "." };
        }
        if (i + 2 < N && a && a === v[c[i + 2]] && !v[c[i + 1]]) {
          return { set: [[c[i + 1], opp(a)]], focus: [c[i], c[i + 2]], text: "A gap between two " + word(a, true) + " in " + LINES[l].label +
            " can't be a " + word(a) + " (that would be three in a row), so it's a " + word(opp(a)) + "." };
        }
      }
    }
    return null;
  }
  function ruleCount(v) {
    for (var l = 0; l < LINES.length; l++) {
      var c = LINES[l].cells, cnt = [0, 0, 0], empty = [], pairs = [];
      c.forEach(function (k) { cnt[v[k]]++; if (!v[k]) empty.push(k); });
      if (!empty.length) continue;
      // two free neighbours joined by × hold exactly one sun and one moon
      for (var i = 0; i + 1 < N; i++) {
        var a = c[i], b = c[i + 1], t = b === a + 1 ? hE[a] : vE[a];
        if (t === 2 && !v[a] && !v[b] && pairs.every(function (p) { return p.indexOf(a) < 0; })) pairs.push([a, b]);
      }
      var inPair = [].concat.apply([], pairs);
      for (var x = SUN; x <= MOON; x++) {
        var full = cnt[x] + pairs.length;
        var rest = empty.filter(function (k) { return inPair.indexOf(k) < 0; });
        if (full === N / 2 && rest.length) {
          var why = pairs.length
            ? LINES[l].label + " has " + cnt[x] + " " + word(x, cnt[x] !== 1) + " plus a free × pair, which holds one " + word(x) + " more. That makes three"
            : cap(LINES[l].label) + " already has three " + word(x, true);
          return { set: rest.map(function (k) { return [k, opp(x)]; }), focus: c.slice(), text: cap(why) + ", so the other free cells are " + word(opp(x), true) + "." };
        }
      }
    }
    return null;
  }
  var RULES = [ruleEdges, ruleThree, ruleCount];
  function simple(v) {
    for (var r = 0; r < RULES.length; r++) { var h = RULES[r](v); if (h) return h; }
    return null;
  }
  // try a value, follow the simple rules; if that breaks a rule, the cell holds the other value
  function ruleTry(v) {
    for (var k = 0; k < N * N; k++) {
      if (v[k]) continue;
      for (var x = SUN; x <= MOON; x++) {
        var t = v.slice(), h, steps = 0;
        t[k] = x;
        while (valid(t) && (h = simple(t)) && steps++ < 60) h.set.forEach(function (s) { t[s[0]] = s[1]; });
        if (!valid(t)) {
          return { set: [[k, opp(x)]], focus: [k], text: "Try a " + word(x) + " in the highlighted cell: following the rules from there soon breaks a row or column. So it must be a " + word(opp(x)) + "." };
        }
      }
    }
    return null;
  }
  function nextHint() {
    if (!valid(val)) return { text: "Something doesn't fit: a rule is already broken. Check the board." };
    return simple(val) || ruleTry(val) || reveal("No simple step is left, so here is one cell of the answer.");
  }
  function reveal(text) {
    if (!sol) return { text: "This board has no answer yet: check the symbols and signs." };
    for (var k = 0; k < N * N; k++) if (!val[k]) return { set: [[k, sol[k]]], focus: [k], text: text || "Here is one cell of the answer." };
    return { text: "The board is solved." };
  }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  function apply(h) {
    focus = (h.focus || []).slice();
    (h.set || []).forEach(function (s) { val[s[0]] = s[1]; focus.push(s[0]); });
    hintBox.textContent = h.text; hintBox.hidden = false;
    render();
    if (val.every(function (x) { return x; }) && valid(val)) {
      hintBox.textContent = "Solved! " + hintBox.textContent;
      $("#more").hidden = false;
      $("#more").scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }

  // ---------- board
  function check() {
    var gv = val.map(function (x, k) { return given[k] ? x : 0; });
    val = gv;
    var sols = valid(val) ? solve(2) : [];
    sol = sols[0] || null; solCount = sols.length;
    status.className = "status " + (solCount === 1 ? "ok" : "bad");
    status.textContent = !valid(val) ? "This board breaks a rule already. A symbol or sign is probably misread: tap it to fix it."
      : solCount === 0 ? "This board has no solution. A symbol or sign is probably misread: tap it to fix it."
      : solCount > 1 ? "This board has more than one solution, so a symbol or sign is probably missing. Tap to add it, or ask for hints anyway."
      : "Board ready: exactly one solution. Ask for a hint.";
  }
  function reset() { focus = []; hintBox.hidden = true; check(); render(); }
  function sym(v) { return v === SUN ? '<span class="sun"></span>' : v === MOON ? '<span class="moon"></span>' : ""; }
  function render() {
    var h = "", k, p = 100 / N;
    for (k = 0; k < N * N; k++) {
      var r = (k / N) | 0, c = k % N;
      h += '<div class="cell' + (given[k] ? " given" : "") + (focus.indexOf(k) >= 0 ? " focus" : "") + '" data-k="' + k + '" style="left:' + c * p + "%;top:" + r * p + "%;width:" + p + "%;height:" + p + '%">' + sym(val[k]) + "</div>";
    }
    for (k = 0; k < N * N; k++) {
      var rr = (k / N) | 0, cc = k % N;
      if (cc < N - 1) h += '<button type="button" class="edge' + (hE[k] ? " on" : "") + '" data-h="' + k + '" style="left:' + (cc + 1) * p + "%;top:" + (rr + 0.5) * p + '%" aria-label="Sign">' + ["", "=", "×"][hE[k]] + "</button>";
      if (rr < N - 1) h += '<button type="button" class="edge' + (vE[k] ? " on" : "") + '" data-v="' + k + '" style="left:' + (cc + 0.5) * p + "%;top:" + (rr + 1) * p + '%" aria-label="Sign">' + ["", "=", "×"][vE[k]] + "</button>";
    }
    board.innerHTML = h;
  }
  board.addEventListener("click", function (e) {
    var t = e.target.closest("[data-k],[data-h],[data-v]");
    if (!t) return;
    if (t.dataset.h != null) { var a = +t.dataset.h; hE[a] = (hE[a] + 1) % 3; }
    else if (t.dataset.v != null) { var b = +t.dataset.v; vE[b] = (vE[b] + 1) % 3; }
    else {
      var k = +t.dataset.k, nv = given[k] ? (val[k] === SUN ? MOON : 0) : SUN;
      val = val.map(function (x, j) { return given[j] ? x : 0; });
      val[k] = nv; given[k] = nv !== 0;
    }
    reset();
  });

  // ---------- screenshot import
  function importImage(file) {
    status.className = "status"; status.textContent = "Reading the screenshot…";
    $("#work").hidden = false;
    OddGrid.loadFile(file).then(function (img) {
      setTimeout(function () {
        var px = OddGrid.pixels(img), g = OddGrid.find(px, [6]);
        if (!g) { status.textContent = "I couldn't find a board in that image. Crop it to the board, or tap the puzzle in by hand."; return; }
        blank();
        var s = g.s, k, p, n;
        for (k = 0; k < N * N; k++) {
          var r = (k / N) | 0, c = k % N;
          p = OddGrid.patch(px, g.x0 + (c + 0.5) * s, g.y0 + (r + 0.5) * s, s * 0.3);
          var sun = 0, moon = 0;
          p.forEach(function (q) {
            var hv = OddGrid.hsv(q[0], q[1], q[2]);
            if (hv[0] >= 12 && hv[0] <= 65 && hv[1] > 0.45 && hv[2] > 0.5) sun++;
            else if (hv[0] >= 185 && hv[0] <= 255 && hv[1] > 0.3 && hv[2] > 0.3) moon++;
          });
          n = p.length;
          if (Math.max(sun, moon) > 0.06 * n) { val[k] = sun > moon ? SUN : MOON; given[k] = true; }
        }
        // signs sit on the line between two cells: dark, unsaturated ink. A × crosses both the horizontal and the
        // vertical line through its centre; the two bars of an = leave a gap on one of them.
        function sign(cx, cy) {
          var q = OddGrid.patch(px, cx, cy, s * 0.16), ink = 0, hb = 0, vb = 0, band = Math.max(0.6, s * 0.008);
          q.forEach(function (t) {
            var hv = OddGrid.hsv(t[0], t[1], t[2]);
            if (hv[2] < 0.6 && hv[1] < 0.4) {
              ink++;
              if (Math.abs(t[4]) <= band) hb++;
              if (Math.abs(t[3]) <= band) vb++;
            }
          });
          if (ink < Math.max(4, 0.03 * q.length)) return 0;
          return hb >= 2 && vb >= 2 ? 2 : 1;
        }
        for (k = 0; k < N * N; k++) {
          var rr = (k / N) | 0, cc = k % N;
          if (cc < N - 1) hE[k] = sign(g.x0 + (cc + 1) * s, g.y0 + (rr + 0.5) * s);
          if (rr < N - 1) vE[k] = sign(g.x0 + (cc + 0.5) * s, g.y0 + (rr + 1) * s);
        }
        reset();
        $("#work").scrollIntoView({ behavior: "smooth", block: "start" });
      }, 20);
    }).catch(function (e) { status.textContent = e.message; });
  }

  $("#hintBtn").addEventListener("click", function () { apply(nextHint()); });
  $("#revealBtn").addEventListener("click", function () { apply(reveal()); });
  $("#answerBtn").addEventListener("click", function () {
    if (!sol) { apply({ text: "This board has no answer yet: check the symbols and signs." }); return; }
    val = sol.slice();
    apply({ text: solCount > 1 ? "Here is one answer (this board has more than one: a sign may be missing)." : "Here is the full answer." });
  });
  $("#resetBtn").addEventListener("click", reset);
  $("#manual").addEventListener("click", function () {
    blank(); $("#work").hidden = false; reset();
    status.className = "status";
    status.textContent = "Tap a cell for a sun, again for a moon, again to clear. Tap the small dots between cells for = and ×.";
    $("#work").scrollIntoView({ behavior: "smooth", block: "start" });
  });
  var fileIn = $("#file");
  $("#pick").addEventListener("click", function () { fileIn.click(); });
  fileIn.addEventListener("change", function () { if (fileIn.files[0]) importImage(fileIn.files[0]); fileIn.value = ""; });
  document.addEventListener("paste", function (e) {
    var items = (e.clipboardData || {}).items || [];
    for (var i = 0; i < items.length; i++) if (items[i].type.indexOf("image") === 0) { importImage(items[i].getAsFile()); e.preventDefault(); return; }
  });
  var drop = $("#drop");
  ["dragenter", "dragover"].forEach(function (t) { drop.addEventListener(t, function (e) { e.preventDefault(); drop.classList.add("over"); }); });
  ["dragleave", "drop"].forEach(function (t) { drop.addEventListener(t, function (e) { e.preventDefault(); drop.classList.remove("over"); }); });
  drop.addEventListener("drop", function (e) { var f = e.dataTransfer.files[0]; if (f) importImage(f); });

  blank();
  // test hook
  window.__tango = {
    load: function (cells, h, v) { blank(); cells.forEach(function (x, k) { val[k] = x; given[k] = !!x; }); hE = h.slice(); vE = v.slice(); $("#work").hidden = false; reset(); },
    importImage: importImage,
    state: function () { return { val: val.slice(), given: given.slice(), hE: hE.slice(), vE: vE.slice(), sol: sol, solCount: solCount }; }
  };
})();
