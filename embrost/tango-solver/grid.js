"use strict";
// Finds a square grid of N×N cells in a screenshot, all in the browser (nothing is uploaded).
// 1. Edge masks: pixels where the colour changes across x (vertical lines) or across y (horizontal lines).
// 2. The board is the largest square whose left edge and top edge are long unbroken lines meeting at a corner.
// 3. N is the cell count whose evenly spaced lines are strong and whose cell centres are quiet.
var OddGrid = (function () {
  function loadFile(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error("That file is not an image.")); };
      img.src = url;
    });
  }

  function pixels(img, maxSide) {
    var sc = Math.min(1, (maxSide || 2000) / Math.max(img.naturalWidth, img.naturalHeight));
    var w = Math.max(1, Math.round(img.naturalWidth * sc)), h = Math.max(1, Math.round(img.naturalHeight * sc));
    var cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    var ctx = cv.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, w, h);
    return { d: ctx.getImageData(0, 0, w, h).data, w: w, h: h };
  }

  var T = 16, DIL = 3, GAP = 3;

  // ev: edge across x (part of a vertical line), eh: edge across y; both dilated by DIL px across the line
  function edges(px) {
    var d = px.d, w = px.w, h = px.h, ev = new Uint8Array(w * h), eh = new Uint8Array(w * h), x, y, i;
    for (y = 1; y < h - 1; y++) for (x = 1; x < w - 1; x++) {
      i = (y * w + x) * 4;
      var lf = i - 4, rt = i + 4, up = i - 4 * w, dn = i + 4 * w;
      if (Math.max(Math.abs(d[rt] - d[lf]), Math.abs(d[rt + 1] - d[lf + 1]), Math.abs(d[rt + 2] - d[lf + 2])) > T) ev[y * w + x] = 1;
      if (Math.max(Math.abs(d[dn] - d[up]), Math.abs(d[dn + 1] - d[up + 1]), Math.abs(d[dn + 2] - d[up + 2])) > T) eh[y * w + x] = 1;
    }
    var v2 = new Uint8Array(w * h), h2 = new Uint8Array(w * h), k;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      if (ev[y * w + x]) for (k = Math.max(0, x - DIL); k <= Math.min(w - 1, x + DIL); k++) v2[y * w + k] = 1;
      if (eh[y * w + x]) for (k = Math.max(0, y - DIL); k <= Math.min(h - 1, y + DIL); k++) h2[k * w + x] = 1;
    }
    return { v: v2, h: h2, rv: ev, rh: eh, w: w, h_: h };
  }

  // longest run (small gaps allowed) per column of v and per row of h: [length, start, end]
  function runs(mask, w, h, vertical) {
    var n = vertical ? w : h, len = vertical ? h : w, out = [];
    for (var a = 0; a < n; a++) {
      var best = [0, 0, 0], start = -1, last = -1;
      for (var b = 0; b < len; b++) {
        var on = vertical ? mask[b * w + a] : mask[a * w + b];
        if (!on) continue;
        if (start < 0 || b - last > GAP + 1) start = b;
        last = b;
        if (last - start > best[0]) best = [last - start, start, last];
      }
      out.push(best);
    }
    return out;
  }

  // fraction of edge pixels on the line at position p (best of p-2..p+2) between a and b
  function cover(mask, w, vertical, p, a, b) {
    var best = 0;
    for (var q = Math.round(p) - 2; q <= Math.round(p) + 2; q++) {
      var n = 0, t = 0;
      for (var r = Math.round(a); r <= Math.round(b); r++) {
        t++;
        if (vertical ? mask[r * w + q] : mask[q * w + r]) n++;
      }
      if (t && n / t > best) best = n / t;
    }
    return best;
  }

  // sizes: list of N to try. Returns {N, s, x0, y0, score} in the pixel space of px, or null.
  function find(px, sizes) {
    var E = edges(px), w = px.w, h = px.h;
    var vr = runs(E.v, w, h, true), hr = runs(E.h, w, h, false), minSide = Math.min(w, h) * 0.2;
    // the board's top-left corner: the left edge is a long vertical run at x, the top edge a long horizontal run at y.
    // With rounded corners both runs start one radius later (y + R, x + R), so their ends are measured back to x and y.
    var box = null;
    for (var x = 0; x < w; x++) {
      var v = vr[x];
      if (v[0] < minSide) continue;
      var R = Math.round(0.08 * v[0]);
      for (var y = v[1] - R; y <= v[1] + 3; y++) {
        if (y < 0 || y >= h) continue;
        var r = hr[y];
        if (r[0] < minSide || r[1] < x - 4 - DIL || r[1] > x + R + DIL) continue;
        var rad = Math.max(0, v[1] - y), sv = v[2] + rad - y, sh = r[2] + Math.max(0, r[1] - x) - x;
        if (Math.abs(sv - sh) > 0.05 * Math.max(sv, sh) || Math.abs(rad - Math.max(0, r[1] - x)) > 4 + DIL) continue;
        var side = (sv + sh) / 2;
        if (!box || side > box.side + 2) box = { x0: x, y0: y, side: side };
      }
    }
    if (!box) return null;
    var best = null;
    sizes.forEach(function (N) {
      var s = box.side / N, lines = 0, mids = 0, k, a = box.y0, b = box.y0 + box.side, a2 = box.x0, b2 = box.x0 + box.side;
      for (k = 1; k < N; k++) {
        lines += cover(E.v, w, true, box.x0 + k * s, a, b) + cover(E.h, w, false, box.y0 + k * s, a2, b2);
      }
      for (k = 0; k < N; k++) {
        mids = Math.max(mids, cover(E.v, w, true, box.x0 + (k + 0.5) * s, a, b), cover(E.h, w, false, box.y0 + (k + 0.5) * s, a2, b2));
      }
      var sc = lines / (2 * (N - 1)) - 1.5 * mids;
      if (!best || sc > best.score) best = { N: N, s: s, x0: box.x0, y0: box.y0, score: sc };
    });
    if (!best || best.score <= 0.15) return null;
    // refine: measure where each line really is (centre of its raw edges) and fit start + step by least squares
    function fit(mask, vertical, o, a, b) {
      var ks = [], ps = [];
      for (var k = 0; k <= best.N; k++) {
        var p0 = o + k * best.s, num = 0, den = 0;
        for (var q = Math.round(p0 - 0.12 * best.s); q <= Math.round(p0 + 0.12 * best.s); q++) {
          if (q < 0 || q >= (vertical ? w : h)) continue;
          var c = cover1(mask, w, vertical, q, a, b);
          num += q * c * c; den += c * c;
        }
        if (den > 0.05) { ks.push(k); ps.push(num / den); }
      }
      if (ks.length < 3) return [o, best.s];
      var n = ks.length, sk = 0, sp = 0, skk = 0, skp = 0;
      for (var i = 0; i < n; i++) { sk += ks[i]; sp += ps[i]; skk += ks[i] * ks[i]; skp += ks[i] * ps[i]; }
      var step = (n * skp - sk * sp) / (n * skk - sk * sk);
      return [(sp - step * sk) / n, step];
    }
    var fx = fit(E.rv, true, best.x0, best.y0, best.y0 + box.side), fy = fit(E.rh, false, best.y0, best.x0, best.x0 + box.side);
    best.x0 = fx[0]; best.y0 = fy[0]; best.s = (fx[1] + fy[1]) / 2;
    return best;
  }

  function cover1(mask, w, vertical, q, a, b) {
    var n = 0, t = 0;
    for (var r = Math.round(a); r <= Math.round(b); r++) { t++; if (vertical ? mask[r * w + q] : mask[q * w + r]) n++; }
    return t ? n / t : 0;
  }

  // the pixels of a square patch (half-size `half`) around a point: [r, g, b, dx, dy]
  function patch(px, cx, cy, half) {
    var out = [], x0 = Math.max(0, Math.round(cx - half)), x1 = Math.min(px.w - 1, Math.round(cx + half));
    var y0 = Math.max(0, Math.round(cy - half)), y1 = Math.min(px.h - 1, Math.round(cy + half));
    for (var y = y0; y <= y1; y++) for (var x = x0; x <= x1; x++) {
      var i = (y * px.w + x) * 4;
      out.push([px.d[i], px.d[i + 1], px.d[i + 2], x - cx, y - cy]);
    }
    return out;
  }

  function hsv(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, h = 0;
    if (d) {
      if (mx === r) h = ((g - b) / d) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4;
      h *= 60; if (h < 0) h += 360;
    }
    return [h, mx ? d / mx : 0, mx];
  }

  return { loadFile: loadFile, pixels: pixels, find: find, patch: patch, hsv: hsv };
})();
