/* The sea chart: Java's coasts from Natural Earth and the hourly wave field
   from Open-Meteo, painted in solid bands like a printed wave chart.
   - four blues below the chosen boat's limit, two reds above it
   - one white line where the sea crosses the limit, labelled
   - the focused port's light flashes in its real characteristic
   One requestAnimationFrame loop, paused off-screen; one still frame under
   reduced motion. Pure canvas, no map library. */
(function () {
  "use strict";

  function hex(c) { var n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function rgba(c, a) { return "rgba(" + Math.round(c[0]) + "," + Math.round(c[1]) + "," + Math.round(c[2]) + "," + a + ")"; }
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function b64(s) { var bin = atob(s), out = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out; }

  // Sea floor, shallow to deep: the shelf is the lightest water.
  var FLOOR = { shelf: "#173C63", 200: "#13355A", 1000: "#102E51", 2000: "#0D2848", 3000: "#0B2340", 4000: "#091E39", 5000: "#081A33", 6000: "#06162C", 7000: "#051327" };
  var LAND = "#0A1424";
  var COAST = [201, 214, 230];

  // Light characteristic, e.g. "Fl(2) W 10s": flashes per period.
  function flashes(code) {
    var m = /Fl\((\d)\)/.exec(code || ""), p = /(\d+)s/.exec(code || "");
    return { n: m ? +m[1] : /Fl/.test(code || "") ? 1 : 0, period: p ? +p[1] : 10 };
  }
  function lit(code, t) {
    var f = flashes(code); if (!f.n) return 1;
    var x = t % f.period;
    for (var k = 0; k < f.n; k++) if (x >= k * 1.2 && x < k * 1.2 + 0.5) return 1;
    return 0.18;
  }

  function SeaMap(canvas, opts) {
    this.c = canvas;
    this.o = opts || {};
    this.limit = this.o.limit || 2.5;
    this.hour = 0;
    this.ports = this.o.ports || [];
    this.focus = this.o.focus || null;
    this.reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.ready = false;
    this.parts = [];
    var self = this;
    Promise.all([fetch(this.o.base).then(function (r) { return r.json(); }), fetch(this.o.waves).then(function (r) { return r.json(); })])
      .then(function (res) { self.load(res[0], res[1]); })
      .catch(function () { self.c.setAttribute("data-failed", "1"); });
  }

  SeaMap.prototype.load = function (base, w) {
    this.base = base;
    this.w = w;
    var n = w.nx * w.ny, hs = b64(w.hs), dr = b64(w.dir);
    // Fill cells the wave model leaves empty (inside bays) from their
    // neighbours, so the field meets the coast instead of stopping short.
    this.hs = new Float32Array(hs.length);
    this.dir = new Float32Array(dr.length);
    for (var f = 0; f < w.hours; f++) {
      var o = f * n, valid = new Uint8Array(n);
      for (var i = 0; i < n; i++) {
        if (hs[o + i] !== w.no_data) { valid[i] = 1; this.hs[o + i] = hs[o + i] * w.hs_unit; this.dir[o + i] = dr[o + i] * w.dir_unit; }
      }
      for (var pass = 0; pass < 60; pass++) {
        var missing = 0;
        var next = valid.slice();
        for (var j = 0; j < w.ny; j++) for (var k = 0; k < w.nx; k++) {
          var c = j * w.nx + k; if (valid[c]) continue;
          var s = 0, sx = 0, sy = 0, m = 0;
          for (var dj = -1; dj <= 1; dj++) for (var dk = -1; dk <= 1; dk++) {
            var jj = j + dj, kk = k + dk; if (jj < 0 || kk < 0 || jj >= w.ny || kk >= w.nx) continue;
            var q = jj * w.nx + kk; if (!valid[q]) continue;
            s += this.hs[o + q]; var a = this.dir[o + q] * Math.PI / 180; sx += Math.sin(a); sy += Math.cos(a); m++;
          }
          if (m >= (pass < 3 ? 2 : 1)) { this.hs[o + c] = s / m; this.dir[o + c] = (Math.atan2(sx, sy) * 180 / Math.PI + 360) % 360; next[c] = 1; }
          else missing++;
        }
        valid = next;
        if (!missing) break;
      }
      // Two light box-blur passes: the global model is stitched from several
      // grids, and its seams would otherwise draw square contours.
      for (var b = 0; b < 2; b++) {
        var src = this.hs.slice(o, o + n);
        for (var y = 0; y < w.ny; y++) for (var x = 0; x < w.nx; x++) {
          var acc = 0, cnt = 0;
          for (var yy = Math.max(0, y - 1); yy <= Math.min(w.ny - 1, y + 1); yy++)
            for (var xx = Math.max(0, x - 1); xx <= Math.min(w.nx - 1, x + 1); xx++) { acc += src[yy * w.nx + xx]; cnt++; }
          this.hs[o + y * w.nx + x] = acc / cnt;
        }
      }
    }
    this.grid = document.createElement("canvas");
    this.grid.width = w.nx; this.grid.height = w.ny;
    this.gctx = this.grid.getContext("2d");
    this.img = this.gctx.createImageData(w.nx, w.ny);
    this.ready = true;
    this.resize();
    var self = this;
    window.addEventListener("resize", function () { clearTimeout(self._rt); self._rt = setTimeout(function () { self.resize(); }, 120); });
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (e) { self.visible = e[0].isIntersecting; if (self.visible) self.loop(); }).observe(this.c);
    } else { this.visible = true; }
    this.visible = true;
    this.loop();
    if (this.o.onReady) this.o.onReady(this);
  };

  // ---------------------------------------------------------- projection

  SeaMap.prototype.resize = function () {
    var r = this.c.getBoundingClientRect();
    var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.W = Math.max(1, Math.round(r.width)); this.H = Math.max(1, Math.round(r.height));
    this.c.width = Math.round(this.W * dpr); this.c.height = Math.round(this.H * dpr);
    this.dpr = dpr;
    var bb = this.base.bbox, view = this.o.view ? this.o.view(this.W, this.H) : { lon: [bb[0], bb[2]], top: bb[3] };
    this.k = this.W / (view.lon[1] - view.lon[0]);
    this.lonL = view.lon[0];
    this.latT = view.top;
    // Static layers: sea floor, land and coast, drawn once per size.
    this.floor = document.createElement("canvas");
    this.floor.width = this.c.width; this.floor.height = this.c.height;
    this.land = document.createElement("canvas");
    this.land.width = this.c.width; this.land.height = this.c.height;
    this.lines = document.createElement("canvas");
    this.lines.width = this.c.width; this.lines.height = this.c.height;
    this.drawFloor();
    this.drawLand();
    this.frame(performance.now());
  };
  SeaMap.prototype.x = function (lon) { return (lon - this.lonL) * this.k; };
  SeaMap.prototype.y = function (lat) { return (this.latT - lat) * this.k; };
  SeaMap.prototype.lon = function (x) { return this.lonL + x / this.k; };
  SeaMap.prototype.lat = function (y) { return this.latT - y / this.k; };

  SeaMap.prototype.path = function (ctx, poly) {
    var u = this.base.unit;
    for (var r = 0; r < poly.length; r++) {
      var ring = poly[r];
      ctx.moveTo(this.x(ring[0] * u), this.y(ring[1] * u));
      for (var i = 2; i < ring.length; i += 2) ctx.lineTo(this.x(ring[i] * u), this.y(ring[i + 1] * u));
      ctx.closePath();
    }
  };

  SeaMap.prototype.drawFloor = function () {
    var ctx = this.floor.getContext("2d"), self = this;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = FLOOR.shelf; ctx.fillRect(0, 0, this.W, this.H);
    var keys = Object.keys(this.base.depth).map(Number).sort(function (a, b) { return a - b; });
    keys.forEach(function (d) {
      ctx.beginPath();
      self.base.depth[d].forEach(function (p) { self.path(ctx, p); });
      ctx.fillStyle = FLOOR[d] || FLOOR[7000]; ctx.fill("evenodd");
    });
    // Depth lines sit over the wave colour, like soundings on a chart.
    var lc = this.lines.getContext("2d");
    lc.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    lc.clearRect(0, 0, this.W, this.H);
    lc.lineWidth = 0.8;
    // Only the shelf edge and the trench: the bands between are too busy to line.

  };

  SeaMap.prototype.drawLand = function () {
    var ctx = this.land.getContext("2d"), self = this;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.W, this.H);
    ctx.beginPath();
    this.base.land.forEach(function (p) { self.path(ctx, p); });
    ctx.fillStyle = LAND; ctx.fill("evenodd");
    // A soft halo just off the coast, then the coastline itself.
    ctx.save(); ctx.lineJoin = "round";
    ctx.strokeStyle = "#7F96B0"; ctx.lineWidth = 1; ctx.stroke();
    ctx.restore();
    this.landPath = new Path2D();
    this.base.land.forEach(function (p) { self.path(self.landPath, p); });
  };

  // ---------------------------------------------------------- the field

  SeaMap.prototype.at = function (lon, lat, t) {
    var w = this.w, fx = (lon - w.lon0) / w.step, fy = (w.lat0 - lat) / w.step;
    if (fx < 0 || fy < 0 || fx > w.nx - 1 || fy > w.ny - 1) return null;
    var f0 = Math.floor(t), f1 = Math.min(w.hours - 1, f0 + 1), ft = t - f0;
    var i = Math.floor(fx), j = Math.floor(fy), di = fx - i, dj = fy - j;
    var i1 = Math.min(i + 1, w.nx - 1), j1 = Math.min(j + 1, w.ny - 1), n = w.nx * w.ny, hs = this.hs, dr = this.dir;
    function v(arr, f) {
      var o = f * n;
      return (arr[o + j * w.nx + i] * (1 - di) + arr[o + j * w.nx + i1] * di) * (1 - dj) +
             (arr[o + j1 * w.nx + i] * (1 - di) + arr[o + j1 * w.nx + i1] * di) * dj;
    }
    var h = v(hs, f0) * (1 - ft) + v(hs, f1) * ft;
    var d = dr[f0 * n + j * w.nx + i];
    return { hs: h, dir: d };
  };

  SeaMap.prototype.cell = function (k, t) {
    var w = this.w, n = w.nx * w.ny, f0 = Math.floor(t), f1 = Math.min(w.hours - 1, f0 + 1), ft = t - f0;
    return this.hs[f0 * n + k] * (1 - ft) + this.hs[f1 * n + k] * ft;
  };

  // The field, upsampled 4x by bilinear interpolation so contours curve
  // instead of stepping across the 0.25 degree cells.
  var UP = 4;
  SeaMap.prototype.fine = function (t) {
    var w = this.w, NX = (w.nx - 1) * UP + 1, NY = (w.ny - 1) * UP + 1;
    if (!this.F || this.F.length !== NX * NY) { this.F = new Float32Array(NX * NY); this.coarse = new Float32Array(w.nx * w.ny); }
    for (var k = 0; k < w.nx * w.ny; k++) this.coarse[k] = this.cell(k, t);
    var C = this.coarse, F = this.F;
    for (var J = 0; J < NY; J++) {
      var fy = J / UP, j = Math.min(Math.floor(fy), w.ny - 2), dj = fy - j;
      for (var I = 0; I < NX; I++) {
        var fx = I / UP, i = Math.min(Math.floor(fx), w.nx - 2), di = fx - i;
        F[J * NX + I] = (C[j * w.nx + i] * (1 - di) + C[j * w.nx + i + 1] * di) * (1 - dj) +
                        (C[(j + 1) * w.nx + i] * (1 - di) + C[(j + 1) * w.nx + i + 1] * di) * dj;
      }
    }
    this.NX = NX; this.NY = NY;
    return F;
  };

  // Solid bands: the sea is never washed or faded. Below the limit the blues
  // step up as the sea gets closer to it; above, it turns red.
  var BLUES = ["#173E66", "#1E5184", "#2A66A0", "#4682B8"], REDS = ["#C62828", "#8E1B1B"];
  function m1(x) { return x.toFixed(1).replace(".", ","); }
  SeaMap.prototype.bands = function (L) {
    L = L || this.limit;
    var cuts = [0.4 * L, 0.6 * L, 0.8 * L, L, L + 0.75];
    return [
      { hi: cuts[0], colour: BLUES[0], label: "di bawah " + m1(cuts[0]) + " m" },
      { hi: cuts[1], colour: BLUES[1], label: m1(cuts[0]) + "–" + m1(cuts[1]) },
      { hi: cuts[2], colour: BLUES[2], label: m1(cuts[1]) + "–" + m1(cuts[2]) },
      { hi: cuts[3], colour: BLUES[3], label: m1(cuts[2]) + "–" + m1(cuts[3]) },
      { hi: cuts[4], colour: REDS[0], label: "di atas batas" },
      { hi: Infinity, colour: REDS[1], label: "lebih dari " + m1(cuts[4]) + " m" }
    ];
  };
  var S = 3;   // one sample every 3 CSS pixels, scaled up when drawn
  SeaMap.prototype.tint = function (ctx, F) {
    var NX = this.NX, NY = this.NY, w = this.w, bw = Math.ceil(this.W / S), bh = Math.ceil(this.H / S);
    if (!this.tc || this.tc.width !== bw || this.tc.height !== bh) {
      this.tc = document.createElement("canvas"); this.tc.width = bw; this.tc.height = bh;
      this.timg = this.tc.getContext("2d").createImageData(bw, bh);
    }
    var bands = this.bands(this.limit).map(function (b) { return { hi: b.hi, c: hex(b.colour) }; });
    var d = this.timg.data, gx = UP / w.step;
    for (var py = 0; py < bh; py++) {
      var FY = (w.lat0 - this.lat(py * S + S / 2)) * gx, j = Math.floor(FY), dj = FY - j;
      for (var px = 0; px < bw; px++) {
        var o = (py * bw + px) * 4, FX = (this.lon(px * S + S / 2) - w.lon0) * gx, i = Math.floor(FX), di = FX - i;
        if (i < 0 || j < 0 || i >= NX - 1 || j >= NY - 1) { d[o + 3] = 0; continue; }
        var v = (F[j * NX + i] * (1 - di) + F[j * NX + i + 1] * di) * (1 - dj) + (F[(j + 1) * NX + i] * (1 - di) + F[(j + 1) * NX + i + 1] * di) * dj;
        var b = 0; while (v >= bands[b].hi) b++;
        var c = bands[b].c;
        d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255;
      }
    }
    this.tc.getContext("2d").putImageData(this.timg, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.tc, 0, 0, bw * S, bh * S);
  };

  var CASES = { 1: ["l", "b"], 2: ["b", "r"], 3: ["l", "r"], 4: ["t", "r"], 5: ["l", "t", "b", "r"], 6: ["t", "b"], 7: ["l", "t"],
    8: ["l", "t"], 9: ["t", "b"], 10: ["t", "r", "l", "b"], 11: ["t", "r"], 12: ["l", "r"], 13: ["b", "r"], 14: ["l", "b"] };
  SeaMap.prototype.contour = function (F, L) {
    var NX = this.NX, NY = this.NY, w = this.w, sx = w.step / UP * this.k, ox = this.x(w.lon0), oy = this.y(w.lat0), segs = [];
    for (var j = 0; j < NY - 1; j++) for (var i = 0; i < NX - 1; i++) {
      var a = F[j * NX + i], b = F[j * NX + i + 1], c = F[(j + 1) * NX + i + 1], d = F[(j + 1) * NX + i];
      var idx = (a > L ? 8 : 0) | (b > L ? 4 : 0) | (c > L ? 2 : 0) | (d > L ? 1 : 0);
      if (idx === 0 || idx === 15) continue;
      var e = { t: [i + (L - a) / (b - a), j], r: [i + 1, j + (L - b) / (c - b)], b: [i + (L - d) / (c - d), j + 1], l: [i, j + (L - a) / (d - a)] };
      var m = CASES[idx];
      for (var s = 0; s < m.length; s += 2) {
        var p = e[m[s]], q = e[m[s + 1]];
        segs.push(ox + p[0] * sx, oy + p[1] * sx, ox + q[0] * sx, oy + q[1] * sx);
      }
    }
    return segs;
  };
  function stroke(ctx, segs) {
    ctx.beginPath();
    for (var z = 0; z < segs.length; z += 4) { ctx.moveTo(segs[z], segs[z + 1]); ctx.lineTo(segs[z + 2], segs[z + 3]); }
    ctx.stroke();
  }
  // Label a contour at the segment nearest an anchor, with a halo cut out.
  SeaMap.prototype.label = function (ctx, segs, text, ax, ay, colour) {
    var best = -1, bd = 1e12;
    for (var z = 0; z < segs.length; z += 4) {
      var mx = (segs[z] + segs[z + 2]) / 2, my = (segs[z + 1] + segs[z + 3]) / 2;
      if (mx < 30 || my < 30 || mx > this.W - 30 || my > this.H - 30) continue;
      var dd = (mx - ax) * (mx - ax) + (my - ay) * (my - ay);
      if (dd < bd) { bd = dd; best = z; }
    }
    if (best < 0) return;
    var x = (segs[best] + segs[best + 2]) / 2, y = (segs[best + 1] + segs[best + 3]) / 2;
    var ang = Math.atan2(segs[best + 3] - segs[best + 1], segs[best + 2] - segs[best]);
    if (ang > Math.PI / 2) ang -= Math.PI; if (ang < -Math.PI / 2) ang += Math.PI;
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    var tw = ctx.measureText(text).width;
    ctx.fillStyle = "#0B2545"; ctx.fillRect(-tw / 2 - 6, -10, tw + 12, 19);
    ctx.fillStyle = colour; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(text, 0, 0);
    ctx.restore();
  };

  // Thin edges between the bands so they read crisply, and the limit as the
  // one white line, labelled with the boat's limit.
  SeaMap.prototype.isolines = function (ctx, F) {
    var L = this.limit, self = this, bands = this.bands(L);
    ctx.save();
    ctx.lineJoin = "round"; ctx.lineCap = "round";
    ctx.strokeStyle = "#102F52"; ctx.lineWidth = 1;
    bands.slice(0, 3).forEach(function (b) { stroke(ctx, self.contour(F, b.hi)); });
    ctx.strokeStyle = "#5C0F0F"; stroke(ctx, this.contour(F, bands[4].hi));
    var lim = this.contour(F, L);
    if (lim.length) {
      ctx.strokeStyle = "#FFFFFF"; ctx.lineWidth = 2.2; stroke(ctx, lim);
      ctx.font = "600 12px 'Hanken Grotesk', system-ui, sans-serif";
      this.label(ctx, lim, "batas " + m1(L) + " m", this.W * 0.66, this.H * 0.55, "#FFFFFF");
    }
    ctx.restore();
  };

  // ---------------------------------------------------------- ports and light

  SeaMap.prototype.marks = function (ctx, now) {
    var self = this;
    ctx.save();
    ctx.font = "600 13px 'Hanken Grotesk', system-ui, sans-serif";
    this.ports.forEach(function (p) {
      var x = self.x(p.lon), y = self.y(p.lat);
      if (x < -40 || x > self.W + 40 || y < -40 || y > self.H + 40) return;
      var hot = self.focus && p.code === self.focus.code;
      if (hot) {
        // The light itself, flashing in its characteristic: solid, no glow.
        var on = lit(p.light, now / 1000) > 0.5;
        ctx.fillStyle = "#0B2545"; ctx.beginPath(); ctx.arc(x, y, 8, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = on ? "#FFE9A8" : "#F4B400"; ctx.beginPath(); ctx.arc(x, y, on ? 6 : 4.5, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = "#0A1424"; ctx.strokeStyle = "#C9D6E6"; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(x, y, 3.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      if (p.label !== false) {
        var tx = x + (p.dx || 9), ty = y + (p.dy || -8);
        ctx.textAlign = (p.dx || 9) < 0 ? "right" : "left";
        ctx.fillStyle = hot ? "#F6D88A" : "#C9D6E6";
        ctx.fillText(p.short, tx, ty);
      }
    });
    ctx.restore();
  };

  // ---------------------------------------------------------- loop

  SeaMap.prototype.set = function (hour) { this.hour = clamp(hour, 0, this.w ? this.w.hours - 1 : 0); if (this.reduced || !this.running) this.frame(performance.now()); };
  SeaMap.prototype.setLimit = function (L) { this.limit = L; this.frame(performance.now()); };

  SeaMap.prototype.frame = function (now) {
    if (!this.ready) return;
    var ctx = this.c.getContext("2d");
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.floor, 0, 0);
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    // The field only changes with the hour; cache it between frames.
    if (this._fh !== this.hour || this._fl !== this.limit || !this.fieldLayer || this.fieldLayer.width !== this.c.width) {
      if (!this.fieldLayer || this.fieldLayer.width !== this.c.width) {
        this.fieldLayer = document.createElement("canvas");
        this.fieldLayer.width = this.c.width; this.fieldLayer.height = this.c.height;
      }
      var fc = this.fieldLayer.getContext("2d");
      fc.setTransform(1, 0, 0, 1, 0, 0); fc.clearRect(0, 0, this.c.width, this.c.height);
      fc.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      var F = this.fine(this.hour);
      this.tint(fc, F);
      fc.setTransform(1, 0, 0, 1, 0, 0); fc.drawImage(this.lines, 0, 0); fc.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      this.isolines(fc, F);
      fc.setTransform(1, 0, 0, 1, 0, 0); fc.drawImage(this.land, 0, 0);
      this._fh = this.hour; this._fl = this.limit;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.fieldLayer, 0, 0);
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.marks(ctx, now);
    if (this.o.onFrame) this.o.onFrame(ctx, this);
  };

  SeaMap.prototype.loop = function () {
    if (this.reduced || this.running) return;
    var self = this;
    this.running = true;
    (function tick(now) {
      if (!self.visible || document.hidden) { self.running = false; return; }
      self.frame(now);
      requestAnimationFrame(tick);
    })(performance.now());
  };
  document.addEventListener("visibilitychange", function () {
    (window.__seamaps || []).forEach(function (m) { if (!document.hidden && m.ready) m.loop(); });
  });

  window.MercuSeaMap = function (canvas, opts) {
    var m = new SeaMap(canvas, opts);
    (window.__seamaps = window.__seamaps || []).push(m);
    return m;
  };
})();
