"use strict";
// Queens solver: read a board from a screenshot (grid.js) or paint it by hand, then give one logical hint at a time.
(function () {
  var $ = function (s) { return document.querySelector(s); };
  var PALETTE = ["#C6B3F0", "#FFC58F", "#9CC4FF", "#B5E3A3", "#E3E0DA", "#FF8E7A", "#F0F290", "#C8B79C", "#F3A9CC", "#9FDCDD", "#7FE0C2", "#D6D2FF"];
  var N = 8, region = [], colors = [], mark = [], sol = null, solCount = 0, paint = 0, focus = [], painting = false;
  var board = $("#board"), status = $("#status"), hintBox = $("#hint");

  // ---------- colours
  function lab(rgb) {
    var c = rgb.map(function (v) { v /= 255; return v > 0.04045 ? Math.pow((v + 0.055) / 1.055, 2.4) : v / 12.92; });
    var x = (c[0] * 0.4124 + c[1] * 0.3576 + c[2] * 0.1805) / 0.95047, y = c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722,
      z = (c[0] * 0.0193 + c[1] * 0.1192 + c[2] * 0.9505) / 1.08883;
    var f = function (t) { return t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116; };
    return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
  }
  function dist(a, b) { return (a[0] - b[0]) * (a[0] - b[0]) + (a[1] - b[1]) * (a[1] - b[1]) + (a[2] - b[2]) * (a[2] - b[2]); }
  function hex(rgb) { return "#" + rgb.map(function (v) { return ("0" + Math.round(v).toString(16)).slice(-2); }).join(""); }
  function rgbOf(h) { return [1, 3, 5].map(function (i) { return parseInt(h.substr(i, 2), 16); }); }
  function colorName(h) {
    var rgb = rgbOf(h), v = OddGrid.hsv(rgb[0], rgb[1], rgb[2]), hue = v[0];
    if (v[1] < 0.13) return v[2] > 0.75 ? "light gray" : "gray";
    if (hue < 15 || hue >= 345) return "red";
    if (hue < 40) return v[2] < 0.7 ? "brown" : "orange";
    if (hue < 68) return v[2] < 0.7 ? "olive" : "yellow";
    if (hue < 160) return "green";
    if (hue < 195) return "teal";
    if (hue < 250) return "blue";
    if (hue < 290) return "purple";
    return "pink";
  }
  var names = [];
  function nameRegions() {
    names = colors.map(colorName);
    names.forEach(function (n, i) {
      var same = names.map(function (m, j) { return m === n ? j : -1; }).filter(function (j) { return j >= 0; });
      if (same.length > 1 && same[0] === i) {
        same.sort(function (a, b) { return lab(rgbOf(colors[b]))[0] - lab(rgbOf(colors[a]))[0]; });
        same.forEach(function (j, k) { names[j] = (k === 0 ? "light " : k === same.length - 1 ? "dark " : "mid ") + n; });
      }
    });
  }
  function regionLabel(r) { return "the " + names[r] + " region"; }

  // ---------- screenshot import
  function kmeans(pts, k) {
    var cent = [pts[0]], i, j;
    while (cent.length < k) { // farthest-point start
      var bi = 0, bd = -1;
      for (i = 0; i < pts.length; i++) {
        var dmin = Infinity;
        for (j = 0; j < cent.length; j++) dmin = Math.min(dmin, dist(pts[i], cent[j]));
        if (dmin > bd) { bd = dmin; bi = i; }
      }
      cent.push(pts[bi]);
    }
    var asg = new Array(pts.length).fill(0);
    for (var it = 0; it < 25; it++) {
      for (i = 0; i < pts.length; i++) {
        var b = 0, bdist = Infinity;
        for (j = 0; j < k; j++) { var dd = dist(pts[i], cent[j]); if (dd < bdist) { bdist = dd; b = j; } }
        asg[i] = b;
      }
      for (j = 0; j < k; j++) {
        var s = [0, 0, 0], n = 0;
        for (i = 0; i < pts.length; i++) if (asg[i] === j) { s[0] += pts[i][0]; s[1] += pts[i][1]; s[2] += pts[i][2]; n++; }
        if (n) cent[j] = [s[0] / n, s[1] / n, s[2] / n];
      }
    }
    return asg;
  }
  function median(a) { a = a.slice().sort(function (x, y) { return x - y; }); return a[a.length >> 1]; }

  function importImage(file) {
    status.textContent = "Reading the screenshot…";
    OddGrid.loadFile(file).then(function (img) {
      setTimeout(function () {
        var px = OddGrid.pixels(img), g = OddGrid.find(px, [5, 6, 7, 8, 9, 10, 11, 12]);
        if (!g) { status.textContent = "I couldn't find a board in that image. Crop it to the board, or enter the colors by hand below."; return; }
        var rgbs = [], pts = [];
        for (var r = 0; r < g.N; r++) for (var c = 0; c < g.N; c++) {
          var p = OddGrid.patch(px, g.x0 + (c + 0.5) * g.s, g.y0 + (r + 0.5) * g.s, g.s * 0.26);
          var rgb = [0, 1, 2].map(function (ch) { return median(p.map(function (q) { return q[ch]; })); });
          rgbs.push(rgb); pts.push(lab(rgb));
        }
        var asg = kmeans(pts, g.N), order = [], map = {};
        asg.forEach(function (a) { if (!(a in map)) { map[a] = order.length; order.push(a); } });
        N = g.N;
        region = asg.map(function (a) { return map[a]; });
        colors = order.map(function (a) {
          var s = [0, 0, 0], n = 0;
          asg.forEach(function (b, i) { if (b === a) { s[0] += rgbs[i][0]; s[1] += rgbs[i][1]; s[2] += rgbs[i][2]; n++; } });
          return hex([s[0] / n, s[1] / n, s[2] / n]);
        });
        while (colors.length < N) colors.push(PALETTE[colors.length]);
        $("#size").value = String(N);
        newBoard(true);
      }, 20);
    }).catch(function (e) { status.textContent = e.message; });
  }

  // ---------- solver
  function solve(limit) {
    var sols = [], colUsed = [], regUsed = [], pos = [];
    (function rec(r) {
      if (sols.length >= limit) return;
      if (r === N) { sols.push(pos.slice()); return; }
      for (var c = 0; c < N; c++) {
        var g = region[r * N + c];
        if (colUsed[c] || regUsed[g] || (r > 0 && Math.abs(pos[r - 1] - c) <= 1)) continue;
        colUsed[c] = regUsed[g] = true; pos[r] = c;
        rec(r + 1);
        colUsed[c] = regUsed[g] = false;
      }
    })(0);
    return sols;
  }

  // ---------- hints
  function units() {
    var u = [], i, k;
    for (i = 0; i < N; i++) {
      var row = [], col = [];
      for (k = 0; k < N; k++) { row.push(i * N + k); col.push(k * N + i); }
      u.push({ kind: "row", i: i, cells: row, label: "row " + (i + 1) });
      u.push({ kind: "col", i: i, cells: col, label: "column " + (i + 1) });
    }
    for (i = 0; i < N; i++) {
      var cells = [];
      for (k = 0; k < N * N; k++) if (region[k] === i) cells.push(k);
      u.push({ kind: "region", i: i, cells: cells, label: regionLabel(i) });
    }
    return u;
  }
  function free(cells) { return cells.filter(function (k) { return mark[k] === 0; }); }
  function hasQ(cells) { return cells.some(function (k) { return mark[k] === 2; }); }
  function attacks(k) {
    var r = (k / N) | 0, c = k % N, out = [];
    for (var j = 0; j < N * N; j++) {
      if (j === k) continue;
      var rj = (j / N) | 0, cj = j % N;
      if (rj === r || cj === c || region[j] === region[k] || (Math.abs(rj - r) <= 1 && Math.abs(cj - c) <= 1)) out.push(j);
    }
    return out;
  }
  function rowOf(k) { return (k / N) | 0; }
  function colOf(k) { return k % N; }
  function uniq(a) { return a.filter(function (v, i) { return a.indexOf(v) === i; }); }
  function combos(arr, k, cb) {
    (function rec(start, pick) {
      if (pick.length === k) { cb(pick); return; }
      for (var i = start; i < arr.length; i++) { pick.push(arr[i]); rec(i + 1, pick); pick.pop(); }
    })(0, []);
  }
  function plural(n, a, b) { return n === 1 ? a : b; }

  function nextHint() {
    var U = units(), i, h = null;
    // 1. a unit with one free cell
    for (i = 0; i < U.length; i++) {
      var u = U[i];
      if (hasQ(u.cells)) continue;
      var f = free(u.cells);
      if (f.length === 0) return { text: "Something doesn't fit: " + u.label + " has no free cell left. Check the colors of the board." };
      if (f.length === 1) {
        return { place: f[0], focus: u.cells,
          text: cap(u.label) + " has only one free cell left, so its crown goes there. Every cell in the same row, column and region, and every cell touching it, can be crossed out." };
      }
    }
    // 2. k regions squeezed into k rows (or columns), and k rows (columns) squeezed into k regions
    var regions = U.filter(function (u) { return u.kind === "region" && !hasQ(u.cells); });
    var lines = { row: U.filter(function (u) { return u.kind === "row" && !hasQ(u.cells); }),
                  col: U.filter(function (u) { return u.kind === "col" && !hasQ(u.cells); }) };
    for (var k = 1; k <= Math.min(4, regions.length - 1) && !h; k++) {
      ["row", "col"].forEach(function (kind) {
        if (h) return;
        var at = kind === "row" ? rowOf : colOf;
        combos(regions, k, function (pick) {
          if (h) return;
          var cells = [].concat.apply([], pick.map(function (u) { return free(u.cells); }));
          var ls = uniq(cells.map(at));
          if (ls.length !== k) return;
          var cross = [];
          for (var j = 0; j < N * N; j++) if (mark[j] === 0 && ls.indexOf(at(j)) >= 0 && cells.indexOf(j) < 0) cross.push(j);
          if (!cross.length) return;
          var lname = ls.map(function (x) { return x + 1; }).sort(function (a, b) { return a - b; });
          var word = kind === "row" ? plural(k, "row ", "rows ") : plural(k, "column ", "columns ");
          h = { cross: cross, focus: cells, text: k === 1
            ? cap(pick[0].label) + " fits only in " + word + lname[0] + ", so its crown is somewhere there. No other cell of " + word + lname[0] + " can hold a crown."
            : "Together, " + pick.map(function (u) { return u.label; }).join(" and ") + " fit only in " + word + lname.join(" and ") +
              ". Those " + k + " regions need all " + k + " crowns of these " + word.trim() + ", so the other cells there are crossed out." };
        });
        if (h) return;
        combos(lines[kind], k, function (pick) {
          if (h) return;
          var cells = [].concat.apply([], pick.map(function (u) { return free(u.cells); }));
          var rs = uniq(cells.map(function (j) { return region[j]; }));
          if (rs.length !== k) return;
          var cross = [];
          for (var j = 0; j < N * N; j++) if (mark[j] === 0 && rs.indexOf(region[j]) >= 0 && cells.indexOf(j) < 0) cross.push(j);
          if (!cross.length) return;
          h = { cross: cross, focus: cells, text: k === 1
            ? "Every free cell of " + pick[0].label + " is in " + regionLabel(rs[0]) + ", so that region's crown is in " + pick[0].label + ". The rest of the region is crossed out."
            : cap(pick.map(function (u) { return u.label; }).join(" and ")) + " only have free cells in " + rs.map(regionLabel).join(" and ") +
              ", so those regions' crowns are used up there. The rest of those regions is crossed out." };
        });
      });
    }
    if (h) return h;
    // 3. a cell whose crown would empty some unit
    for (var c = 0; c < N * N; c++) {
      if (mark[c] !== 0) continue;
      var gone = attacks(c).concat([c]);
      for (i = 0; i < U.length; i++) {
        var uu = U[i];
        if (hasQ(uu.cells) || uu.cells.indexOf(c) >= 0) continue;
        var ff = free(uu.cells);
        if (ff.length && ff.every(function (j) { return gone.indexOf(j) >= 0; })) {
          return { cross: [c], focus: [c].concat(ff),
            text: "A crown in the highlighted cell would cross out every free cell of " + uu.label + ", so that cell can't hold a crown." };
        }
      }
    }
    // 4. nothing simple left: reveal a crown
    return reveal("No simple step is left here, so here is one crown of the answer.");
  }
  function reveal(text) {
    if (!sol) return { text: "This board has no answer yet: check the colors." };
    for (var r = 0; r < N; r++) {
      var k = r * N + sol[r];
      if (mark[k] !== 2) return { place: k, focus: [k], text: text || "Here is one crown of the answer." };
    }
    return { text: "The board is solved." };
  }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  function apply(h) {
    focus = h.focus || [];
    if (h.place != null) {
      mark[h.place] = 2;
      attacks(h.place).forEach(function (j) { if (mark[j] === 0) mark[j] = 1; });
      focus = focus.concat([h.place]);
    }
    (h.cross || []).forEach(function (j) { if (mark[j] === 0) mark[j] = 1; });
    hintBox.textContent = h.text;
    hintBox.hidden = false;
    render();
    if (mark.filter(function (m) { return m === 2; }).length === N) solved();
  }
  function solved() {
    hintBox.textContent = "Solved! " + hintBox.textContent;
    $("#more").hidden = false;
    $("#more").scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  // ---------- board
  function newBoard(fromImage) {
    if (!fromImage) {
      N = +$("#size").value;
      region = []; colors = PALETTE.slice(0, N);
      for (var r = 0; r < N; r++) for (var c = 0; c < N; c++) region.push(r);
    }
    paint = 0;
    reset();
    swatches();
    $("#work").hidden = false;
    if (fromImage) status.textContent = status.textContent; // set by check()
    $("#work").scrollIntoView({ behavior: "smooth", block: "start" });
  }
  function reset() {
    mark = new Array(N * N).fill(0); focus = [];
    hintBox.hidden = true;
    check();
    render();
  }
  function check() {
    nameRegions();
    var used = uniq(region).length, sols = used === N ? solve(2) : [];
    sol = sols[0] || null; solCount = sols.length;
    status.className = "status " + (solCount === 1 ? "ok" : "bad");
    status.textContent = used !== N ? "The board needs " + N + " colors; it has " + used + ". Pick a color below and tap cells to fix it."
      : solCount === 0 ? "This board has no solution. A cell's color is probably misread: pick a color below and tap to fix it."
      : solCount > 1 ? "This board has more than one solution, so a color is probably misread. Fix it below, or ask for hints anyway."
      : "Board ready: " + N + "×" + N + ", exactly one solution. Ask for a hint.";
  }
  function render() {
    board.style.setProperty("--n", N);
    var html = "";
    for (var k = 0; k < N * N; k++) {
      var r = rowOf(k), c = colOf(k), g = region[k];
      var bt = r === 0 || region[k - N] !== g, bb = r === N - 1 || region[k + N] !== g,
        bl = c === 0 || region[k - 1] !== g, br = c === N - 1 || region[k + 1] !== g;
      var cls = "cell" + (bt ? " bt" : "") + (bb ? " bb" : "") + (bl ? " bl" : "") + (br ? " br" : "") +
        (focus.indexOf(k) >= 0 ? " focus" : "") + (mark[k] === 1 ? " x" : mark[k] === 2 ? " q" : "");
      html += '<div class="' + cls + '" data-k="' + k + '" style="background:' + colors[g] + '"></div>';
    }
    board.innerHTML = html;
  }
  function swatches() {
    var h = "";
    for (var i = 0; i < N; i++) h += '<button type="button" class="sw' + (i === paint ? " on" : "") + '" data-i="' + i + '" style="background:' + colors[i] + '" aria-label="Paint ' + colorName(colors[i]) + '"></button>';
    $("#swatches").innerHTML = h;
  }
  function paintAt(e) {
    var t = document.elementFromPoint(e.clientX, e.clientY);
    if (!t || !t.dataset || t.dataset.k == null) return;
    var k = +t.dataset.k;
    if (region[k] === paint) return;
    region[k] = paint;
    reset();
  }

  board.addEventListener("pointerdown", function (e) { painting = true; board.setPointerCapture(e.pointerId); paintAt(e); });
  board.addEventListener("pointermove", function (e) { if (painting) paintAt(e); });
  board.addEventListener("pointerup", function () { painting = false; });
  board.addEventListener("pointercancel", function () { painting = false; });
  $("#swatches").addEventListener("click", function (e) {
    var b = e.target.closest(".sw");
    if (!b) return;
    paint = +b.dataset.i; swatches();
  });
  $("#manual").addEventListener("click", function () { status.className = "status"; newBoard(false); status.textContent = "Pick a color, then tap or drag over the cells of that region. Repeat for every color."; });
  $("#hintBtn").addEventListener("click", function () { apply(nextHint()); });
  $("#revealBtn").addEventListener("click", function () { apply(reveal()); });
  $("#answerBtn").addEventListener("click", function () {
    if (!sol) { apply({ text: "This board has no answer yet: check the colors." }); return; }
    for (var r = 0; r < N; r++) { mark[r * N + sol[r]] = 2; }
    for (var k = 0; k < N * N; k++) if (mark[k] !== 2) mark[k] = 1;
    apply({ text: solCount > 1 ? "Here is one answer (this board has more than one: a color may be misread)." : "Here is the full answer." });
  });
  $("#resetBtn").addEventListener("click", reset);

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

  // test hook: load a board given as rows of region letters
  window.__queens = { load: function (rows) {
    N = rows.length; var letters = [];
    region = [];
    rows.forEach(function (row) { row.split("").forEach(function (ch) { if (letters.indexOf(ch) < 0) letters.push(ch); region.push(letters.indexOf(ch)); }); });
    colors = PALETTE.slice(0, N); newBoard(true);
  }, importImage: importImage, state: function () { return { N: N, region: region.slice(), sol: sol, solCount: solCount, mark: mark.slice() }; } };
})();
