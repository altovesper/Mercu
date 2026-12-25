/* The harbour scene: an Indonesian fishing harbour seen from the sea.
   - swell height follows hs_p50; a lighter crest band reaches to hs_p90
   - crest steepness and whitecaps follow the chance of crossing the limit
   - wind streaks follow wind speed and the east-west part of its direction
   - the lantern glows warm white (amber or red with the level); the sky
     follows local time, with glinting and shooting stars after dark
   - the glow round the lantern pulses in the light characteristic
   - jukung with cadik outriggers: out at sea in a safe working hour,
     moored by the breakwater otherwise, hauled up onto it in bahaya
   One requestAnimationFrame loop, paused off-screen and under reduced motion.
   Every fill is a solid colour: light and haze are mixed in, never layered. */
(function () {
  "use strict";
  var M = window.Mercu;

  function hex(c) { var n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function rgb(c, a) { return "rgba(" + Math.round(c[0]) + "," + Math.round(c[1]) + "," + Math.round(c[2]) + "," + (a == null ? 1 : a) + ")"; }
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }

  // Sky colours by local hour: [hour, top, horizon].
  var SKY = [
    [0, "#061A33", "#11305A"],
    [4.6, "#0A2242", "#1C3D69"],
    [5.6, "#25467A", "#D9A57C"],
    [6.6, "#6F9AC6", "#F1D3A6"],
    [8.5, "#8DB8DE", "#E4EEF5"],
    [15.5, "#8DB8DE", "#E4EEF5"],
    [17.2, "#7FA3CB", "#F0CF9C"],
    [18.2, "#2D4774", "#D9925E"],
    [19.2, "#0E2848", "#1D3A63"],
    [24, "#061A33", "#11305A"]
  ].map(function (k) { return [k[0], hex(k[1]), hex(k[2])]; });

  function skyAt(h) {
    h = ((h % 24) + 24) % 24;
    for (var i = 0; i < SKY.length - 1; i++) {
      var a = SKY[i], b = SKY[i + 1];
      if (h >= a[0] && h <= b[0]) {
        var t = (h - a[0]) / (b[0] - a[0] || 1);
        return { top: mix(a[1], b[1], t), hor: mix(a[2], b[2], t) };
      }
    }
    return { top: SKY[0][1], hor: SKY[0][2] };
  }
  // 0 at night, 1 in full day, ramps around dawn and dusk.
  function daylight(h) {
    h = ((h % 24) + 24) % 24;
    if (h < 5) return 0;
    if (h < 7.5) return (h - 5) / 2.5;
    if (h < 16.8) return 1;
    if (h < 19) return 1 - (h - 16.8) / 2.2;
    return 0;
  }

  function seeded(n, seed) {
    var out = [], s = seed;
    for (var i = 0; i < n; i++) {
      s = (s * 16807) % 2147483647; var a = s / 2147483647;
      s = (s * 16807) % 2147483647; var b = s / 2147483647;
      s = (s * 16807) % 2147483647; var c = s / 2147483647;
      out.push([a, b, c]);
    }
    return out;
  }
  // Chart light notation to a flash schedule: [[start, duration], ...] in
  // seconds within one period. Flashes 0.5 s, long flashes 2 s, 1 s apart
  // inside a group, the rest of the period dark.
  function parseLight(text) {
    var m = /^(LFl|Fl|Oc|Iso|Q)(?:\(([\d+]+)\))?\s+\w+\s+([\d.]+)s/.exec(text || "");
    if (!m) return { period: 10, on: [[0, 0.6], [1.6, 0.6]] };
    var kind = m[1], period = parseFloat(m[3]) || 10, on = [];
    if (kind === "Oc") return { period: period, on: [[0, period - 1.5]] };
    if (kind === "Iso") return { period: period, on: [[0, period / 2]] };
    var groups = (m[2] || "1").split("+").map(Number);
    var flash = kind === "LFl" ? 2 : 0.5, t = 0;
    groups.forEach(function (g, gi) {
      for (var i = 0; i < g; i++) { on.push([t, flash]); t += flash + 1; }
      if (gi < groups.length - 1) t += 1.5;
    });
    return { period: period, on: on };
  }
  // Light intensity 0..1 at time t, with 120 ms ramps so flashes read softly.
  function lightAt(sched, t) {
    var x = ((t % sched.period) + sched.period) % sched.period, best = 0;
    for (var i = 0; i < sched.on.length; i++) {
      var a = sched.on[i][0], d = sched.on[i][1], r = 0.12;
      if (x >= a - r && x <= a + d + r) {
        var v = x < a ? 1 - (a - x) / r : x > a + d ? 1 - (x - a - d) / r : 1;
        if (v > best) best = v;
      }
    }
    return best;
  }
  // Progress through the current flash, for the beam's sweep (0..1, or -1).
  function flashPhase(sched, t) {
    var x = ((t % sched.period) + sched.period) % sched.period;
    for (var i = 0; i < sched.on.length; i++) {
      var a = sched.on[i][0], d = sched.on[i][1];
      if (x >= a - 0.12 && x <= a + d + 0.12) return clamp((x - a + 0.12) / (d + 0.24), 0, 1);
    }
    return -1;
  }
  var HARBOUR = parseLight("Fl W 3s");

  var STARS = seeded(56, 7);
  var STREAKS = seeded(44, 19);
  var VILLAGE = seeded(26, 31);

  function Scene(canvas, opts) {
    opts = opts || {};
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.still = !!opts.still || M.reducedMotion();
    // Mirrored: the headland and lighthouse stand on the right, so the beam
    // sweeps back across the band towards the words.
    this.mirror = !!opts.mirror;
    this.cur = null;
    this.target = null;
    this.t = 0;
    this.visible = true;
    this.running = false;
    this.last = 0;
    this.w = 0; this.h = 0; this.dpr = 1;
    this.streaks = STREAKS.map(function (s) { return { x: s[0], y: s[1], k: s[2] }; });
    this.sched = parseLight(opts.light);
    // One page-load moment: the sky runs from half a day earlier to the hour
    // shown, so the harbour passes through dusk or dawn once.
    this.sweepOnStart = !!opts.sweep && !this.still;
    var self = this;
    this._frame = function (ts) { self.frame(ts); };
    this.resize();
    if (window.ResizeObserver) {
      this.ro = new ResizeObserver(function () { self.resize(); self.drawIfStill(); });
      this.ro.observe(canvas);
    }
    if (window.IntersectionObserver) {
      this.io = new IntersectionObserver(function (entries) {
        self.visible = entries[0].isIntersecting;
        self.visible ? self.start() : self.stop();
      }, { threshold: 0.01 });
      this.io.observe(canvas);
    }
    document.addEventListener("visibilitychange", function () {
      document.hidden ? self.stop() : self.start();
    });
  }

  Scene.prototype.resize = function () {
    var r = this.canvas.getBoundingClientRect();
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
    if (w === this.w && h === this.h && dpr === this.dpr) return;
    this.w = w; this.h = h; this.dpr = dpr;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
  };

  Scene.prototype.setLight = function (text) {
    this.sched = parseLight(text);
    this.drawIfStill();
  };

  // hour: one snapshot hour; limit: boat wave limit (m).
  Scene.prototype.set = function (hour, limit) {
    var p = M.parts(hour.at);
    var tgt = {
      hs50: hour.hs_p50, hs90: Math.max(hour.hs_p90, hour.hs_p50),
      wind: hour.wind_p50, dir: hour.wind_dir_deg, period: hour.wave_period_s || 8,
      p: hour.p_danger, clock: p ? p.h + p.mi / 60 : 12, level: hour.level, limit: limit,
      col: hex(M.beams[hour.level] || M.beams.aman)
    };
    // Where the jukung are: at sea in a safe working hour, pulled up on the
    // breakwater when it is dangerous, otherwise moored beside it.
    var clock = tgt.clock, working = clock >= 3 && clock < 17;
    tgt.sea = hour.level === "aman" && working ? 1 : 0;
    tgt.beach = hour.level === "bahaya" ? 1 : 0;
    tgt.moor = 1 - tgt.sea - tgt.beach;
    this.target = tgt;
    if (!this.cur || this.still) {
      this.cur = Object.assign({}, tgt);
      this.cur.col = tgt.col.slice();
      if (this.sweepOnStart) { this.sweepOnStart = false; this.sweep = { back: 12, t: 0, dur: 3.2 }; this.cur.clock = (tgt.clock + 12) % 24; }
    }
    this.drawIfStill();
    if (!this.still) this.start();
  };

  Scene.prototype.drawIfStill = function () {
    if (this.cur && (this.still || !this.running)) this.draw();
  };

  Scene.prototype.start = function () {
    if (this.still || this.running || !this.visible || document.hidden || !this.cur) return;
    this.running = true;
    this.last = 0;
    requestAnimationFrame(this._frame);
  };
  Scene.prototype.stop = function () { this.running = false; };

  Scene.prototype.frame = function (ts) {
    if (!this.running) return;
    var dt = this.last ? Math.min(0.05, (ts - this.last) / 1000) : 0.016;
    this.last = ts;
    this.t += dt;
    this.ease(dt);
    this.draw(dt);
    requestAnimationFrame(this._frame);
  };

  Scene.prototype.ease = function (dt) {
    var c = this.cur, g = this.target, k = 1 - Math.exp(-dt * 5);
    ["hs50", "hs90", "wind", "period", "p", "sea", "moor", "beach"].forEach(function (key) { c[key] += (g[key] - c[key]) * k; });
    // shortest way round the clock and the compass
    if (this.sweep) {
      var sw = this.sweep; sw.t += dt;
      var q = clamp(sw.t / sw.dur, 0, 1), e = q < 0.5 ? 2 * q * q : 1 - Math.pow(-2 * q + 2, 2) / 2;
      c.clock = (g.clock - sw.back * (1 - e) + 48) % 24;
      if (q >= 1) this.sweep = null;
    } else {
      var dh = ((g.clock - c.clock + 36) % 24) - 12; c.clock = (c.clock + dh * k * 0.6 + 24) % 24;
    }
    var dd = ((g.dir - c.dir + 540) % 360) - 180; c.dir = (c.dir + dd * k + 360) % 360;
    c.col = mix(c.col, g.col, k);
    c.level = g.level; c.limit = g.limit;
  };

  Scene.prototype.draw = function (dt) {
    var ctx = this.ctx, W = this.w, H = this.h, c = this.cur, t = this.t;
    if (!c) return;
    if (this.mirror) ctx.setTransform(-this.dpr, 0, 0, this.dpr, W * this.dpr, 0);
    else ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    var y0 = H * 0.6;
    var dl = daylight(c.clock);
    var sky = skyAt(c.clock);

    // sky
    var g = ctx.createLinearGradient(0, 0, 0, y0);
    g.addColorStop(0, rgb(sky.top)); g.addColorStop(1, rgb(sky.hor));
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, y0 + 1);

    // stars
    if (dl < 1) {
      for (var i = 0; i < STARS.length; i++) {
        var s = STARS[i];
        var tw = this.still ? 1 : 0.75 + 0.25 * Math.sin(t * (0.6 + s[2]) + i);
        var k = (1 - dl) * (0.3 + 0.6 * s[2]) * tw * (1 - s[1] * 0.5);
        var here = mix(sky.top, sky.hor, s[1] * 0.85);
        ctx.fillStyle = rgb(mix(here, hex("#F7F5EF"), clamp(k, 0, 1)));
        var sx = s[0] * W, sy = s[1] * y0 * 0.85;
        ctx.fillRect(sx, sy, s[2] > 0.8 ? 2 : 1.4, s[2] > 0.8 ? 2 : 1.4);
        // the brightest stars glint: a small cross that grows as they peak
        if (s[2] > 0.9 && dl < 0.3) {
          var arm = (this.still ? 2 : 1 + 3.5 * Math.max(0, Math.sin(t * 0.9 + i * 2.1))) * (1 - dl / 0.3);
          ctx.fillRect(sx + 1 - arm, sy + 0.5, arm * 2, 1);
          ctx.fillRect(sx + 0.5, sy + 1 - arm, 1, arm * 2);
        }
      }
      // A shooting star every few seconds after dark, a short solid streak
      // that brightens and dies as it falls.
      if (!this.still && dl < 0.25) {
        var cyc = 6, n = Math.floor(t / cyc), ph = (t - n * cyc) / 1.1;
        if (ph < 1) {
          var r1 = Math.abs(Math.sin(n * 12.9898) * 43758.5453) % 1, r2 = Math.abs(Math.sin(n * 78.233) * 12543.123) % 1;
          var hx = W * (0.15 + 0.55 * r1) + ph * W * 0.12, hy = y0 * (0.08 + 0.3 * r2) + ph * y0 * 0.1;
          var life = Math.sin(Math.PI * ph) * (1 - dl / 0.25);
          var len = 40 + 44 * ph;
          var tail = mix(sky.top, hex("#F7F5EF"), 0.5 * life), head = mix(sky.top, hex("#FFFFFF"), 0.95 * life);
          ctx.lineCap = "round";
          ctx.strokeStyle = rgb(tail); ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.moveTo(hx - len, hy - len * 0.42); ctx.lineTo(hx, hy); ctx.stroke();
          ctx.strokeStyle = rgb(head); ctx.lineWidth = 1.8;
          ctx.beginPath(); ctx.moveTo(hx - len * 0.3, hy - len * 0.126); ctx.lineTo(hx, hy); ctx.stroke();
          ctx.lineCap = "butt";
        }
      }
    }

    // sun by day, moon by night, on a low arc
    var hh = c.clock, body, frac;
    if (hh >= 5.5 && hh <= 18.5) { frac = (hh - 5.5) / 13; body = "sun"; }
    else { frac = ((hh + 24 - 18.5) % 24) / 11; body = "moon"; }
    var bx = W * (0.08 + 0.84 * frac), by = y0 - Math.sin(Math.PI * clamp(frac, 0, 1)) * y0 * 0.72;
    ctx.beginPath(); ctx.arc(bx, by, Math.max(6, H * 0.028), 0, Math.PI * 2);
    var bodyCol = body === "sun" ? mix(sky.hor, hex("#FFF1CC"), 0.6 + 0.4 * dl) : mix(sky.top, hex("#F1EEE4"), 0.85 * (1 - dl));
    ctx.fillStyle = rgb(bodyCol);
    ctx.fill();
    if (body === "moon" && dl < 0.6) {
      // a crescent: cut the disc with the sky colour
      ctx.beginPath(); ctx.arc(bx + Math.max(6, H * 0.028) * 0.45, by - Math.max(6, H * 0.028) * 0.2, Math.max(6, H * 0.028) * 0.9, 0, Math.PI * 2);
      ctx.fillStyle = rgb(mix(sky.top, sky.hor, clamp(by / y0, 0, 1))); ctx.fill();
    }
    this.drawBirds(ctx, W, y0, dl, sky);

    // sea base
    var seaTop = mix(hex("#12345C"), hex("#5D8DB5"), dl), seaDeep = mix(hex("#05162B"), hex("#21507A"), dl);
    g = ctx.createLinearGradient(0, y0, 0, H);
    g.addColorStop(0, rgb(seaTop)); g.addColorStop(1, rgb(seaDeep));
    ctx.fillStyle = g; ctx.fillRect(0, y0, W, H - y0);
    // the sun or moon's path on the water: short solid dashes under it
    if (by < y0) {
      var glint = body === "sun" ? mix(seaTop, hex("#FFF1CC"), 0.35 + 0.35 * (1 - Math.sin(Math.PI * clamp(frac, 0, 1)))) : mix(seaTop, hex("#F1EEE4"), 0.45 * (1 - dl));
      ctx.fillStyle = rgb(glint);
      for (var gi = 0; gi < 9; gi++) {
        var gy = y0 + 3 + gi * (H - y0) * 0.012, gw = (6 + gi * 3.2) * (0.7 + 0.3 * Math.sin((this.still ? 0 : t) * 2 + gi * 1.7));
        ctx.fillRect(bx - gw / 2 + Math.sin(gi * 2.3) * 4, gy, gw, 1.6);
      }
    }

    // waves
    var pxm = (H - y0) * 0.06;
    var steep = clamp((c.p - 0.15) / 0.6, 0, 1);
    var chop = clamp(c.wind / 18, 0, 1.4);
    var lam = W * (0.16 + 0.42 * clamp((c.period - 4) / 13, 0, 1));
    var omega = (2 * Math.PI / Math.max(4, c.period)) * 1.8;
    var still = this.still;
    var self = this;
    function waveY(k, x, amp) {
      var depth = k / 3;
      var base = y0 + (H - y0) * (0.1 + 0.28 * k);
      var l = lam * (0.55 + 0.45 * depth);
      var u = (2 * Math.PI / l) * x - omega * (still ? 0 : t) + k * 1.7;
      var y = Math.cos(u) + steep * 0.32 * Math.cos(2 * u);
      y += chop * 0.18 * Math.sin(3.3 * u + 0.9 * k + (still ? 0 : t * 1.3));
      return base - amp * (0.35 + 0.65 * depth) * y;
    }
    function layer(k, amp, fill, edge) {
      ctx.beginPath();
      ctx.moveTo(0, H);
      for (var x = 0; x <= W + 6; x += 6) ctx.lineTo(x, waveY(k, x, amp));
      ctx.lineTo(W, H); ctx.closePath();
      ctx.fillStyle = fill; ctx.fill();
      if (edge) {
        ctx.beginPath();
        for (var x2 = 0; x2 <= W + 6; x2 += 6) {
          var yy = waveY(k, x2, amp);
          x2 === 0 ? ctx.moveTo(x2, yy) : ctx.lineTo(x2, yy);
        }
        ctx.strokeStyle = edge; ctx.lineWidth = 1; ctx.stroke();
      }
    }
    var A50 = clamp(c.hs50, 0.05, 4.5) * pxm, A90 = clamp(c.hs90, 0.05, 5) * pxm;
    var edgeCol = rgb(mix(seaTop, hex("#F7F5EF"), 0.22 + 0.14 * dl));
    var haze = mix(seaTop, hex("#F7F5EF"), 0.12 + 0.1 * dl);
    for (var k = 0; k < 2; k++) {
      layer(k, A50, rgb(mix(haze, seaDeep, 0.2 + 0.22 * k)), edgeCol);
    }

    this.drawHills(ctx, W, H, y0, dl);
    this.drawHeadland(ctx, W, H, y0, dl, sky);
    this.drawBreakwater(ctx, W, H, y0, dl, t);

    var boatCol = rgb(mix(hex("#06152A"), hex("#1A3A62"), dl));
    var sailCol = rgb(mix(hex("#56657A"), hex("#E9E4D6"), dl));
    // jukung are painted: white hull, red and blue bands, seen as silhouettes at night
    this.paint = { hull: rgb(mix(hex("#0A1B33"), hex("#F1EEE6"), dl)), a: rgb(mix(hex("#0A1B33"), hex("#C62828"), dl)), b: rgb(mix(hex("#0A1B33"), hex("#1E5AA8"), dl)) };
    // a far boat near the horizon and a near one, both out when safe
    if (c.sea > 0.02) {
      ctx.globalAlpha = c.sea;
      var fx = W * 0.44, fy = waveY(0, fx, A50 * 0.6);
      this.jukung(ctx, fx, fy, Math.max(0.35, H / 900), 0, true, boatCol, sailCol);
      var nx = W * 0.57, ny = waveY(2, nx, A50), ny2 = waveY(2, nx + 4, A50);
      this.jukung(ctx, nx, ny - 1, Math.max(0.7, H / 300), Math.atan2(ny2 - ny, 4) * 0.8, true, boatCol, sailCol);
      ctx.globalAlpha = 1;
    }
    // moored in the lee of the breakwater, bobbing on the inner swell
    if (c.moor > 0.02) {
      ctx.globalAlpha = c.moor;
      var mxs = [0.74, 0.83, 0.92], bw = y0 + (H - y0) * 0.39;
      for (var mi = 0; mi < mxs.length; mi++) {
        var bob = this.still ? 0 : Math.sin(t * 1.3 + mi * 2.1) * (1 + c.hs50 * 0.6);
        this.jukung(ctx, W * mxs[mi], bw + bob, Math.max(0.6, H / 330), bob * 0.02, false, boatCol, sailCol);
      }
      ctx.globalAlpha = 1;
    }

    // crest band to p90, then the front swell at p50
    for (k = 2; k < 4; k++) {
      if (k === 3) layer(k, A90, rgb(mix(seaTop, hex("#F7F5EF"), 0.16 + 0.08 * dl)), null);
      layer(k, A50, rgb(mix(haze, seaDeep, 0.62 + 0.25 * (k - 2))), edgeCol);
    }

    // foam on the crests where the sea is steep or the wind is strong: a
    // thin sliver that follows the wave, thickest at the crest
    var caps = Math.max(steep, clamp((c.wind - 12) / 10, 0, 1));
    if (caps > 0.05) {
      ctx.fillStyle = rgb(mix(seaTop, hex("#F7F5EF"), 0.55 + 0.4 * caps));
      for (k = 1; k < 4; k++) {
        var half = (10 + 26 * caps) * (0.5 + 0.5 * k / 3);
        var thick = (1 + 2.2 * caps) * (0.6 + 0.4 * k / 3);
        var prev = waveY(k, 0, A50), cur2 = waveY(k, 3, A50);
        for (var x3 = 6; x3 <= W + 3; x3 += 3) {
          var nxt = waveY(k, x3, A50);
          if (cur2 < prev && cur2 <= nxt) {
            var cx = x3 - 3, x0f = cx - half, x1f = cx + half * 0.5, fx;
            ctx.beginPath();
            ctx.moveTo(x0f, waveY(k, x0f, A50));
            for (fx = x0f; fx <= x1f; fx += 3) ctx.lineTo(fx, waveY(k, fx, A50) - 0.5);
            for (fx = x1f; fx >= x0f; fx -= 3) {
              var f = 1 - Math.abs((fx - cx) / half);
              ctx.lineTo(fx, waveY(k, fx, A50) + thick * Math.max(0, f));
            }
            ctx.closePath(); ctx.fill();
          }
          prev = cur2; cur2 = nxt;
        }
      }
    }

    this.drawBeach(ctx, W, H, y0, dl, c, boatCol);
    this.drawLight(ctx, W, H, y0, dl, c, t);
    this.drawWind(ctx, W, H, y0, dl, c, dt || 0);
  };

  // Hills behind the bay, faint in the haze, so the harbour sits in a bay.
  Scene.prototype.drawHills = function (ctx, W, H, y0, dl) {
    var sky = skyAt(this.cur.clock);
    var far = mix(sky.hor, mix(hex("#0E2442"), hex("#6F8FAE"), dl), 0.55);
    var near = mix(hex("#0B1F3A"), hex("#4F7196"), dl);
    var ridges = [
      [far, [[0.3, 0.012], [0.38, 0.05], [0.47, 0.04], [0.55, 0.074], [0.63, 0.09], [0.72, 0.066], [0.81, 0.1], [0.9, 0.084], [1.0, 0.11]]],
      [near, [[0.36, 0.008], [0.44, 0.024], [0.52, 0.018], [0.6, 0.036], [0.68, 0.046], [0.76, 0.03], [0.84, 0.052], [0.92, 0.04], [1.0, 0.058]]]
    ];
    for (var r = 0; r < ridges.length; r++) {
      var pts = ridges[r][1];
      ctx.fillStyle = rgb(ridges[r][0]);
      ctx.beginPath();
      ctx.moveTo(W * pts[0][0], y0 + 1);
      for (var i = 0; i < pts.length; i++) {
        var px = W * pts[i][0], py = y0 - H * pts[i][1];
        if (i === 0) ctx.lineTo(px, py);
        else { var qx = W * (pts[i - 1][0] + pts[i][0]) / 2; ctx.quadraticCurveTo(qx, py - H * 0.012, px, py); }
      }
      ctx.lineTo(W, y0 + 1); ctx.closePath(); ctx.fill();
    }
    // a village along the shore: windows lit after dusk
    var night = 1 - daylight(this.cur.clock);
    if (night > 0.15) {
      ctx.fillStyle = rgb(mix(near, hex("#F6D88A"), 0.35 + 0.6 * night));
      for (var v = 0; v < VILLAGE.length; v++) {
        var vv = VILLAGE[v];
        if (vv[2] > night + 0.15) continue;
        ctx.fillRect(W * (0.4 + vv[0] * 0.55), y0 - H * (0.004 + vv[1] * 0.02), 1.8, 1.8);
      }
    }
  };

  // A rubble breakwater running in from the right, with a small harbour
  // light at its head.
  Scene.prototype.drawBreakwater = function (ctx, W, H, y0, dl, t) {
    var top = y0 + (H - y0) * 0.13, bot = y0 + (H - y0) * 0.27, x0 = W * 0.7;
    var col = mix(hex("#040F1F"), hex("#2B4466"), dl);
    ctx.fillStyle = rgb(col);
    ctx.beginPath();
    ctx.moveTo(x0 - (bot - top) * 0.9, bot);
    ctx.lineTo(x0, top + 2);
    var step = Math.max(6, W * 0.012);
    for (var x = x0; x <= W + step; x += step) {
      var bump = ((Math.sin(x * 0.37) + Math.sin(x * 0.11)) * 0.5 + 1) * 1.4;
      ctx.lineTo(x, top - bump);
    }
    ctx.lineTo(W, bot); ctx.closePath(); ctx.fill();
    // harbour light: a short post, lamp flashing white every 3 s
    var u = (H - y0) / 120, px = x0 + 10 * u;
    // the post stands on a concrete block set on the rubble at this point
    var ground = top - ((Math.sin(px * 0.37) + Math.sin(px * 0.11)) * 0.5 + 1) * 1.4;
    top = ground + 2 * u;
    ctx.fillStyle = rgb(mix(hex("#1C2532"), hex("#7E868F"), dl));
    ctx.fillRect(px - 4 * u, ground - 2.5 * u, 8 * u, 4 * u);
    ctx.fillStyle = rgb(mix(hex("#C9CED6"), hex("#F2F0EA"), dl));
    ctx.fillRect(px - 1.5 * u, top - 14 * u, 3 * u, 12 * u);
    ctx.fillStyle = rgb(col);
    ctx.fillRect(px - 1.5 * u, top - 10 * u, 3 * u, 2 * u);
    var on = this.still ? 1 : lightAt(HARBOUR, t + 0.8);
    if (on > 0.5 && dl < 0.7) {
      ctx.fillStyle = rgb(mix(skyAt(this.cur.clock).hor, hex("#F4B400"), 0.4));
      ctx.beginPath(); ctx.arc(px, top - 15.5 * u, 5 * u, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = on > 0.5 ? "#F4B400" : rgb(mix(hex("#5A4A1A"), hex("#8C7A3A"), dl));
    ctx.fillRect(px - 1.2 * u, top - 17 * u, 2.4 * u, 3 * u);
  };

  // In bahaya the jukung are hauled up out of the water onto the breakwater.
  Scene.prototype.drawBeach = function (ctx, W, H, y0, dl, c, boatCol) {
    if (c.beach <= 0.02) return;
    var top = y0 + (H - y0) * 0.13, s = Math.max(0.5, H / 420);
    ctx.globalAlpha = c.beach;
    [0.8, 0.9].forEach(function (f, k) {
      var x = W * f, bump = ((Math.sin(x * 0.37) + Math.sin(x * 0.11)) * 0.5 + 1) * 1.4;
      this.jukung(ctx, x, top - bump - 1.5 * s, s * (1 - k * 0.08), k ? 0.04 : -0.03, false, boatCol, null);
    }, this);
    ctx.globalAlpha = 1;
  };

  // A jukung from the side: slender hull with upswept ends, a cadik float in
  // front of it on two curved bamboo arms, and a triangular sail when out.
  Scene.prototype.jukung = function (ctx, x, y, s, ang, sail, col, sailCol) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.fillStyle = col; ctx.strokeStyle = col;
    // hull
    ctx.beginPath();
    ctx.moveTo(-19 * s, -7 * s);
    ctx.quadraticCurveTo(-15 * s, -1 * s, -9 * s, 0);
    ctx.lineTo(9 * s, 0);
    ctx.quadraticCurveTo(15 * s, -1 * s, 20 * s, -8 * s);
    ctx.lineTo(18 * s, -3 * s);
    ctx.lineTo(-17 * s, -3 * s);
    ctx.closePath();
    var pt = this.paint;
    if (pt) { ctx.fillStyle = pt.hull; ctx.fill(); ctx.fillStyle = pt.a; ctx.fillRect(-15 * s, -4.4 * s, 30 * s, 1.3 * s); ctx.fillStyle = pt.b; ctx.fillRect(-13 * s, -2.6 * s, 26 * s, 1.1 * s); ctx.fillStyle = col; }
    else { ctx.fill(); ctx.fillRect(-15 * s, -4 * s, 30 * s, 2 * s); }
    // cadik: two arched arms and the float, nearer and slightly lower
    ctx.lineWidth = Math.max(0.8, 1.1 * s);
    ctx.beginPath();
    ctx.moveTo(-9 * s, -3.5 * s); ctx.quadraticCurveTo(-11 * s, -7 * s, -12 * s, 2.5 * s);
    ctx.moveTo(8 * s, -3.5 * s); ctx.quadraticCurveTo(10 * s, -7 * s, 11 * s, 2.5 * s);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-16 * s, 2.6 * s); ctx.lineTo(15 * s, 2.6 * s);
    ctx.lineWidth = Math.max(1, 1.6 * s);
    ctx.stroke();
    if (sail && sailCol) {
      ctx.fillRect(-0.5 * s, -21 * s, 1.1 * s, 18 * s);
      ctx.fillStyle = sailCol;
      ctx.beginPath();
      ctx.moveTo(0.6 * s, -22 * s);
      ctx.quadraticCurveTo(9 * s, -14 * s, 13 * s, -4.5 * s);
      ctx.lineTo(0.6 * s, -4.5 * s);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  };

  // Where the tower stands and how wide the clifftop must be to hold it and
  // the keeper's house: the flat top always reaches past the house.
  Scene.prototype.site = function (W, H, y0) {
    var u = (H * 0.34) / 100;
    var lx = Math.max(W * 0.1, 12 * u + 8);
    var edge = Math.max(W * 0.19, lx + 40 * u);
    return { u: u, lx: lx, top: y0 - H * 0.128, edge: edge, foot: edge + W * 0.075 };
  };

  Scene.prototype.drawHeadland = function (ctx, W, H, y0, dl) {
    var s = this.site(W, H, y0), P = s.top, e = s.edge;
    var col = mix(hex("#030D1C"), hex("#22385A"), dl);
    var face = [[e, P], [e + W * 0.012, y0 - H * 0.1], [e + W * 0.024, y0 - H * 0.062], [e + W * 0.037, y0 - H * 0.026],
      [e + W * 0.055, y0 + H * 0.05], [e + W * 0.075, y0 + H * 0.14], [e + W * 0.075, H]];
    ctx.beginPath();
    ctx.moveTo(0, H); ctx.lineTo(0, P);
    for (var i = 0; i < face.length; i++) ctx.lineTo(face[i][0], face[i][1]);
    ctx.closePath();
    ctx.fillStyle = rgb(col); ctx.fill();
    // the seaward face catches the light
    ctx.fillStyle = rgb(mix(col, hex("#5E7CA0"), 0.28 + 0.22 * dl));
    ctx.beginPath();
    ctx.moveTo(face[0][0], face[0][1]);
    for (i = 1; i < 6; i++) ctx.lineTo(face[i][0], face[i][1]);
    ctx.lineTo(e + W * 0.05, y0 + H * 0.14); ctx.lineTo(e + W * 0.03, y0 + H * 0.02); ctx.lineTo(e + W * 0.012, y0 - H * 0.07);
    ctx.closePath(); ctx.fill();
    // rock strata
    ctx.strokeStyle = rgb(mix(col, hex("#000814"), 0.18)); ctx.lineWidth = 1.2;
    ctx.beginPath();
    var strata = [0.0, 0.05, 0.1, 0.16];
    for (var k = 0; k < strata.length; k++) {
      var yy = y0 + H * strata[k] - H * 0.06;
      ctx.moveTo(W * 0.03, yy + H * 0.01 * k); ctx.quadraticCurveTo(e * 0.6, yy - H * 0.01, e + W * 0.012 * (k + 1), yy + H * 0.006);
    }
    ctx.stroke();
    // turf over the whole clifftop, rolling over the edge
    ctx.fillStyle = rgb(mix(hex("#0C2420"), hex("#4F7A48"), dl));
    ctx.beginPath();
    ctx.moveTo(0, P - 1); ctx.lineTo(e, P - 1); ctx.quadraticCurveTo(e + W * 0.008, P, e + W * 0.01, P + H * 0.012);
    ctx.quadraticCurveTo(e * 0.5, P + H * 0.016, 0, P + H * 0.012);
    ctx.closePath(); ctx.fill();
  };

  // Three gulls by day, drifting slowly over the bay.
  Scene.prototype.drawBirds = function (ctx, W, y0, dl, sky) {
    if (dl < 0.35) return;
    ctx.strokeStyle = rgb(mix(sky.top, hex("#1B2C44"), 0.75 * dl)); ctx.lineWidth = 1.4;
    var t = this.still ? 0 : this.t;
    var g = [[0.38, 0.22, 7], [0.44, 0.27, 5.5], [0.52, 0.19, 6]];
    ctx.beginPath();
    for (var i = 0; i < g.length; i++) {
      var x = ((g[i][0] + t * 0.004 * (1 + i * 0.3)) % 0.8 + 0.25) * W, y = g[i][1] * y0 + Math.sin(t * 0.8 + i) * 3, s = g[i][2], f = Math.sin(t * 3 + i * 2) * 0.35;
      ctx.moveTo(x - s, y - s * (0.35 + f)); ctx.quadraticCurveTo(x - s * 0.4, y - s * 0.6, x, y);
      ctx.quadraticCurveTo(x + s * 0.4, y - s * 0.6, x + s, y - s * (0.35 + f));
    }
    ctx.stroke();
  };

  // A classic tapered lighthouse: tower with two dark bands, gallery deck,
  // glazed lantern room lit in the level colour, domed cap.
  Scene.prototype.drawLight = function (ctx, W, H, y0, dl, c, t) {
    var st = this.site(W, H, y0);
    var plateau = st.top, u = st.u, lx = st.lx; // the tower is 100 units tall
    function X(x) { return lx + x * u; }
    function Y(y) { return plateau - y * u; }
    var white = rgb(mix(hex("#D9DDE3"), hex("#F7F5EF"), dl));
    var dark = rgb(mix(hex("#0A1F3B"), hex("#0B2545"), dl));
    var col = c.col;
    var night = 1 - dl;
    var lc = [X(0), Y(79)];

    // The beam shows while the lantern flashes, sweeping slightly as it
    // passes the viewer; between flashes only a faint ghost stays at night.
    // A rotating lens: one panel per flash in the chart characteristic. A
    // panel's beam faces the viewer exactly when the chart says it flashes,
    // so the lantern brightens as a beam swings round towards us.
    var sk = skyAt(c.clock);
    var sched = this.sched, P = sched.period;
    var beams = [], I = 0;
    for (var bi = 0; bi < sched.on.length; bi++) {
      var mid = sched.on[bi][0] + sched.on[bi][1] / 2;
      var th = Math.PI / 2 + 2 * Math.PI * ((this.still ? mid - 0.9 : t) - mid) / P;
      var dx = Math.cos(th), f = Math.sin(th);
      var off = Math.abs(Math.atan2(Math.sin(th - Math.PI / 2), Math.cos(th - Math.PI / 2)));
      var half = Math.PI * sched.on[bi][1] / P + 0.04;
      I = Math.max(I, clamp(1 - (off - half) / 0.08, 0, 1) * (off < half + 0.08 ? 1 : 0));
      beams.push({ dx: dx, f: f });
    }
    if (this.still) I = 0.6;
    this.intensity = I;
    // A real lamp burns warm white; only waspada and bahaya tint it amber or
    // red, the way a lighthouse shows a coloured sector over danger.
    var warmth = clamp((col[0] - col[1]) / 120, 0, 1) * 0.85;
    var lamp = mix(hex("#FFF1C2"), col, warmth);
    var skyHere = mix(sk.top, sk.hor, clamp(lc[1] / y0, 0, 1));
    function quad(x1, y1, x2, y2, fill) {
      // a horizontal slice of the tapered tower between heights y1 and y2
      var w1 = 9 - y1 * 0.035, w2 = 9 - y2 * 0.035;
      ctx.beginPath();
      ctx.moveTo(X(-w1), Y(y1)); ctx.lineTo(X(w1), Y(y1)); ctx.lineTo(X(w2), Y(y2)); ctx.lineTo(X(-w2), Y(y2));
      ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
    }
    // a solid halo behind the lantern while it flashes after dusk
    // The light shows only as a glow round the lantern that swells with each
    // flash of the chart characteristic.
    var gl = clamp((night - 0.15) / 0.5, 0, 1);
    if (gl > 0) {
      var pulse = 0.5 + 0.5 * I;
      ctx.fillStyle = rgb(mix(skyHere, lamp, 0.2 * gl * pulse));
      ctx.beginPath(); ctx.arc(lc[0], lc[1], (9 + 11 * I) * u, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = rgb(mix(skyHere, lamp, 0.38 * gl * pulse));
      ctx.beginPath(); ctx.arc(lc[0], lc[1], (6.5 + 6 * I) * u, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = rgb(mix(skyHere, lamp, 0.62 * gl * pulse));
      ctx.beginPath(); ctx.arc(lc[0], lc[1], (5 + 4 * I) * u, 0, Math.PI * 2); ctx.fill();
    }
    // keeper's house beside the tower, for scale
    ctx.fillStyle = white;
    ctx.fillRect(X(11), Y(14), 22 * u, 14 * u);
    ctx.fillStyle = dark;
    ctx.beginPath(); ctx.moveTo(X(9.5), Y(14)); ctx.lineTo(X(22), Y(23)); ctx.lineTo(X(34.5), Y(14)); ctx.closePath(); ctx.fill();
    ctx.fillRect(X(15), Y(9), 4 * u, 5 * u);
    ctx.fillStyle = rgb(mix(hex("#8FA3BA"), hex("#F6D88A"), 0.3 + 0.7 * night));
    ctx.fillRect(X(25), Y(10), 4 * u, 4 * u);
    // stone plinth the tower stands on, set into the ground
    ctx.fillStyle = rgb(mix(hex("#2A3442"), hex("#8C939C"), dl));
    ctx.fillRect(X(-11), Y(4), 22 * u, 7 * u);
    ctx.fillStyle = rgb(mix(hex("#1C2532"), hex("#6E7781"), dl));
    ctx.fillRect(X(-11), Y(4), 22 * u, 1.2 * u);
    // tower with two bands
    quad(0, 3.5, 0, 66, white);
    quad(0, 16, 0, 26, dark);
    quad(0, 40, 0, 50, dark);
    // the shaded side of the tower, away from the sun
    var shade = rgb(mix(mix(hex("#D9DDE3"), hex("#F7F5EF"), dl), hex("#5E6E86"), 0.32));
    ctx.fillStyle = shade;
    ctx.beginPath(); ctx.moveTo(X(3), Y(3.5)); ctx.lineTo(X(9 - 3.5 * 0.035), Y(3.5)); ctx.lineTo(X(9 - 66 * 0.035), Y(66)); ctx.lineTo(X(2.2), Y(66)); ctx.closePath(); ctx.fill();
    ctx.fillStyle = rgb(mix(hex("#0A1F3B"), hex("#22406A"), dl));
    ctx.beginPath(); ctx.moveTo(X(3 - 16 * 0.012), Y(16)); ctx.lineTo(X(9 - 16 * 0.035), Y(16)); ctx.lineTo(X(9 - 26 * 0.035), Y(26)); ctx.lineTo(X(3 - 26 * 0.012), Y(26)); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(X(3 - 40 * 0.012), Y(40)); ctx.lineTo(X(9 - 40 * 0.035), Y(40)); ctx.lineTo(X(9 - 50 * 0.035), Y(50)); ctx.lineTo(X(3 - 50 * 0.012), Y(50)); ctx.closePath(); ctx.fill();
    // a small door
    ctx.fillStyle = dark; ctx.fillRect(X(-1.6), Y(10), 3.2 * u, 6 * u);
    // grass grows over the feet of the plinth and the house
    ctx.fillStyle = rgb(mix(hex("#0C2420"), hex("#4F7A48"), dl));
    ctx.beginPath();
    ctx.moveTo(X(-16), Y(-4));
    for (var gx = -16; gx <= 38; gx += 2) ctx.lineTo(X(gx), Y(gx % 4 === 0 ? 1.6 : 0.6));
    ctx.lineTo(X(38), Y(-4)); ctx.closePath(); ctx.fill();
    // gallery deck and rail
    ctx.fillStyle = dark;
    ctx.fillRect(X(-9), Y(69), 18 * u, 3 * u);
    ctx.fillRect(X(-9), Y(73), 18 * u, 1 * u);
    for (var rp = -9; rp <= 8; rp += 3.4) ctx.fillRect(X(rp), Y(73), 0.8 * u, 4 * u);
    ctx.fillRect(X(8), Y(73), 1 * u, 4 * u);
    // lantern room: dark glass by day; the lamp glows after dusk and is
    // brightest while a beam faces the viewer
    var glass = mix(hex("#2B4466"), hex("#5B7896"), dl);
    ctx.fillStyle = rgb(mix(glass, lamp, clamp(night * (0.72 + 0.28 * I), 0, 1)));
    ctx.fillRect(X(-5), Y(85), 10 * u, 12 * u);
    ctx.fillStyle = dark;
    ctx.fillRect(X(-5.5), Y(85), 1.2 * u, 12 * u);
    ctx.fillRect(X(4.3), Y(85), 1.2 * u, 12 * u);
    ctx.fillRect(X(-0.5), Y(85), 1 * u, 12 * u);
    // domed cap and vent
    ctx.beginPath();
    ctx.moveTo(X(-6.5), Y(85));
    ctx.quadraticCurveTo(X(-6), Y(93), X(0), Y(94));
    ctx.quadraticCurveTo(X(6), Y(93), X(6.5), Y(85));
    ctx.closePath(); ctx.fill();
    ctx.fillRect(X(-0.8), Y(98), 1.6 * u, 4 * u);

    // glow around the lantern, stronger at night and when the beam faces us

  };

  Scene.prototype.drawWind = function (ctx, W, H, y0, dl, c, dt) {
    var kt = Math.max(0, c.wind);
    var n = Math.min(this.streaks.length, Math.round(3 + kt * 1.6));
    var rad = (c.dir * Math.PI) / 180;
    // wind is named by where it comes from: from the east it blows west (left)
    var ew = -Math.sin(rad);
    var sign = (ew >= 0 ? 1 : -1) * (this.mirror ? -1 : 1);
    var fore = Math.max(0.3, Math.abs(ew));
    var speed = (12 + kt * 9) * fore;
    var len = (8 + kt * 2.4) * fore;
    var skw = skyAt(c.clock);
    ctx.strokeStyle = rgb(mix(skw.top, dl > 0.5 ? hex("#0B2545") : hex("#F7F5EF"), dl > 0.5 ? 0.22 : 0.3));
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (var i = 0; i < n; i++) {
      var s = this.streaks[i];
      if (!this.still) {
        s.x += (sign * speed * (0.7 + 0.6 * s.k) * dt) / W;
        if (s.x > 1.1) s.x -= 1.2;
        if (s.x < -0.1) s.x += 1.2;
      }
      var x = s.x * W, y = H * 0.06 + s.y * (y0 * 0.95);
      var l = len * (0.6 + 0.8 * s.k);
      ctx.moveTo(x, y); ctx.lineTo(x - sign * l, y);
    }
    ctx.stroke();
  };

  window.MercuScene = Scene;
})();
