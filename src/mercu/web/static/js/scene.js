/* The harbour scene: a lighthouse on a headland over a sea driven by data.
   - swell height follows hs_p50; a lighter crest band reaches to hs_p90
   - crest steepness and whitecaps follow the chance of crossing the limit
   - wind streaks follow wind speed and the east-west part of its direction
   - lantern and beam colour follow the level; the sky follows local time
   One requestAnimationFrame loop, paused off-screen and under reduced motion. */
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
  var STARS = seeded(56, 7);
  var STREAKS = seeded(44, 19);

  function Scene(canvas, opts) {
    opts = opts || {};
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.still = !!opts.still || M.reducedMotion();
    this.cur = null;
    this.target = null;
    this.t = 0;
    this.visible = true;
    this.running = false;
    this.last = 0;
    this.w = 0; this.h = 0; this.dpr = 1;
    this.streaks = STREAKS.map(function (s) { return { x: s[0], y: s[1], k: s[2] }; });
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

  // hour: one snapshot hour; limit: boat wave limit (m).
  Scene.prototype.set = function (hour, limit) {
    var p = M.parts(hour.at);
    var tgt = {
      hs50: hour.hs_p50, hs90: Math.max(hour.hs_p90, hour.hs_p50),
      wind: hour.wind_p50, dir: hour.wind_dir_deg, period: hour.wave_period_s || 8,
      p: hour.p_danger, clock: p ? p.h + p.mi / 60 : 12, level: hour.level, limit: limit,
      col: hex(M.beams[hour.level] || M.beams.aman), boat: hour.level === "aman" ? 1 : 0
    };
    this.target = tgt;
    if (!this.cur || this.still) {
      this.cur = Object.assign({}, tgt);
      this.cur.col = tgt.col.slice();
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
    ["hs50", "hs90", "wind", "period", "p", "boat"].forEach(function (key) { c[key] += (g[key] - c[key]) * k; });
    // shortest way round the clock and the compass
    var dh = ((g.clock - c.clock + 36) % 24) - 12; c.clock = (c.clock + dh * k + 24) % 24;
    var dd = ((g.dir - c.dir + 540) % 360) - 180; c.dir = (c.dir + dd * k + 360) % 360;
    c.col = mix(c.col, g.col, k);
    c.level = g.level; c.limit = g.limit;
  };

  Scene.prototype.draw = function (dt) {
    var ctx = this.ctx, W = this.w, H = this.h, c = this.cur, t = this.t;
    if (!c) return;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    var y0 = H * 0.6;
    var dl = daylight(c.clock);
    var sky = skyAt(c.clock);

    // sky
    var g = ctx.createLinearGradient(0, 0, 0, y0);
    g.addColorStop(0, rgb(sky.top)); g.addColorStop(1, rgb(sky.hor));
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, y0 + 1);

    // stars
    if (dl < 1) {
      ctx.fillStyle = "#F7F5EF";
      for (var i = 0; i < STARS.length; i++) {
        var s = STARS[i];
        var tw = this.still ? 1 : 0.75 + 0.25 * Math.sin(t * (0.6 + s[2]) + i);
        ctx.globalAlpha = (1 - dl) * (0.25 + 0.55 * s[2]) * tw * (1 - s[1] * 0.6);
        ctx.fillRect(s[0] * W, s[1] * y0 * 0.85, s[2] > 0.8 ? 1.6 : 1.1, s[2] > 0.8 ? 1.6 : 1.1);
      }
      ctx.globalAlpha = 1;
    }

    // sun by day, moon by night, on a low arc
    var hh = c.clock, body, frac;
    if (hh >= 5.5 && hh <= 18.5) { frac = (hh - 5.5) / 13; body = "sun"; }
    else { frac = ((hh + 24 - 18.5) % 24) / 11; body = "moon"; }
    var bx = W * (0.08 + 0.84 * frac), by = y0 - Math.sin(Math.PI * clamp(frac, 0, 1)) * y0 * 0.72;
    ctx.beginPath(); ctx.arc(bx, by, Math.max(6, H * 0.028), 0, Math.PI * 2);
    ctx.fillStyle = body === "sun" ? "rgba(255,244,214," + (0.55 + 0.45 * dl) + ")" : "rgba(247,245,239," + (0.75 * (1 - dl)) + ")";
    ctx.fill();

    // sea base
    var seaTop = mix(hex("#12345C"), hex("#5D8DB5"), dl), seaDeep = mix(hex("#05162B"), hex("#21507A"), dl);
    g = ctx.createLinearGradient(0, y0, 0, H);
    g.addColorStop(0, rgb(seaTop)); g.addColorStop(1, rgb(seaDeep));
    ctx.fillStyle = g; ctx.fillRect(0, y0, W, H - y0);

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
    var edgeCol = rgb(mix(seaTop, hex("#F7F5EF"), 0.35 + 0.2 * dl), 0.55);
    var haze = mix(seaTop, hex("#F7F5EF"), 0.12 + 0.1 * dl);
    for (var k = 0; k < 2; k++) {
      layer(k, A50, rgb(mix(haze, seaDeep, 0.2 + 0.22 * k)), edgeCol);
    }

    this.drawHeadland(ctx, W, H, y0, dl, sky);

    // the boat rides on the third layer; it is only out when the hour is aman
    if (c.boat > 0.02) {
      var bxp = W * 0.56, dx = 4;
      var yb = waveY(2, bxp, A50), yb2 = waveY(2, bxp + dx, A50);
      var ang = Math.atan2(yb2 - yb, dx);
      ctx.save();
      ctx.globalAlpha = c.boat;
      ctx.translate(bxp, yb - 1);
      ctx.rotate(ang * 0.8);
      var bs = Math.max(0.6, H / 320);
      ctx.fillStyle = rgb(mix(hex("#0B2545"), hex("#1A3A62"), dl));
      ctx.beginPath();
      ctx.moveTo(-16 * bs, -4 * bs); ctx.lineTo(16 * bs, -4 * bs); ctx.lineTo(11 * bs, 2 * bs); ctx.lineTo(-12 * bs, 2 * bs); ctx.closePath();
      ctx.fill();
      ctx.fillRect(-4 * bs, -9 * bs, 7 * bs, 5 * bs);
      ctx.fillRect(-0.6 * bs, -17 * bs, 1.2 * bs, 9 * bs);
      ctx.restore();
    }

    // crest band to p90, then the front swell at p50
    for (k = 2; k < 4; k++) {
      if (k === 3) layer(k, A90, rgb(mix(seaTop, hex("#F7F5EF"), 0.28 + 0.12 * dl), 0.55), null);
      layer(k, A50, rgb(mix(haze, seaDeep, 0.62 + 0.25 * (k - 2))), edgeCol);
    }

    // foam on the crests where the sea is steep or the wind is strong: a
    // thin sliver that follows the wave, thickest at the crest
    var caps = Math.max(steep, clamp((c.wind - 12) / 10, 0, 1));
    if (caps > 0.05) {
      ctx.fillStyle = "rgba(247,245,239," + (0.35 + 0.5 * caps) + ")";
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

    this.drawLight(ctx, W, H, y0, dl, c, t);
    this.drawWind(ctx, W, H, y0, dl, c, dt || 0);
  };

  Scene.prototype.drawHeadland = function (ctx, W, H, y0, dl) {
    var col = mix(hex("#030D1C"), hex("#22385A"), dl);
    var pts = [
      [0, y0 - H * 0.115], [W * 0.04, y0 - H * 0.125], [W * 0.15, y0 - H * 0.13],
      [W * 0.185, y0 - H * 0.12], [W * 0.2, y0 - H * 0.085], [W * 0.213, y0 - H * 0.05],
      [W * 0.226, y0 - H * 0.02], [W * 0.242, y0 + H * 0.05], [W * 0.258, y0 + H * 0.14],
      [W * 0.258, H], [0, H]
    ];
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    ctx.fillStyle = rgb(col); ctx.fill();
  };

  // A classic tapered lighthouse: tower with two dark bands, gallery deck,
  // glazed lantern room lit in the level colour, domed cap.
  Scene.prototype.drawLight = function (ctx, W, H, y0, dl, c, t) {
    var plateau = y0 - H * 0.128;
    var u = (H * 0.4) / 100; // the tower is 100 units tall
    var lx = Math.max(W * 0.1, 12 * (H * 0.4) / 100 + 8);
    function X(x) { return lx + x * u; }
    function Y(y) { return plateau - y * u; }
    var white = rgb(mix(hex("#D9DDE3"), hex("#F7F5EF"), dl));
    var dark = rgb(mix(hex("#0A1F3B"), hex("#0B2545"), dl));
    var col = c.col;
    var night = 1 - dl;
    var lc = [X(0), Y(79)];

    // beam: a slim wedge that rotates; in side view it shortens as it turns away
    var theta = this.still ? 0.35 : t * (2 * Math.PI / 9);
    var cs = Math.cos(theta), sn = Math.sin(theta);
    var dir = cs >= 0 ? 1 : -1;
    var reach = W * 1.05 * Math.pow(Math.abs(cs), 0.6);
    var alpha = (0.16 + 0.42 * night) * (0.35 + 0.65 * Math.abs(cs));
    if (reach > 4) {
      var aim = Math.atan2((y0 - 6) - lc[1], W * 0.95);
      ctx.save();
      ctx.translate(lc[0], lc[1]);
      ctx.rotate(dir > 0 ? aim : -aim);
      var half0 = 3 * u, halfEnd = half0 + reach * 0.085;
      var gb = ctx.createLinearGradient(0, 0, dir * reach, 0);
      gb.addColorStop(0, rgb(col, alpha));
      gb.addColorStop(0.65, rgb(col, alpha * 0.3));
      gb.addColorStop(1, rgb(col, 0));
      ctx.beginPath();
      ctx.moveTo(0, -half0); ctx.lineTo(dir * reach, -halfEnd); ctx.lineTo(dir * reach, halfEnd); ctx.lineTo(0, half0);
      ctx.closePath(); ctx.fillStyle = gb; ctx.fill();
      ctx.restore();
    }

    function quad(x1, y1, x2, y2, fill) {
      // a horizontal slice of the tapered tower between heights y1 and y2
      var w1 = 9 - y1 * 0.035, w2 = 9 - y2 * 0.035;
      ctx.beginPath();
      ctx.moveTo(X(-w1), Y(y1)); ctx.lineTo(X(w1), Y(y1)); ctx.lineTo(X(w2), Y(y2)); ctx.lineTo(X(-w2), Y(y2));
      ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
    }
    // keeper's house beside the tower, for scale
    ctx.fillStyle = white;
    ctx.fillRect(X(11), Y(14), 22 * u, 14 * u);
    ctx.fillStyle = dark;
    ctx.beginPath(); ctx.moveTo(X(9.5), Y(14)); ctx.lineTo(X(22), Y(23)); ctx.lineTo(X(34.5), Y(14)); ctx.closePath(); ctx.fill();
    ctx.fillRect(X(15), Y(9), 4 * u, 5 * u);
    ctx.fillStyle = rgb(col, 0.25 + 0.6 * night);
    ctx.fillRect(X(25), Y(10), 4 * u, 4 * u);
    // tower with two bands
    quad(0, 0, 0, 66, white);
    quad(0, 16, 0, 26, dark);
    quad(0, 40, 0, 50, dark);
    // a small door
    ctx.fillStyle = dark; ctx.fillRect(X(-1.6), Y(6), 3.2 * u, 6 * u);
    // gallery deck and rail
    ctx.fillStyle = dark;
    ctx.fillRect(X(-9), Y(69), 18 * u, 3 * u);
    ctx.fillRect(X(-9), Y(73), 18 * u, 1 * u);
    ctx.fillRect(X(-9), Y(73), 1 * u, 4 * u);
    ctx.fillRect(X(8), Y(73), 1 * u, 4 * u);
    // lantern room: glazing lit in the level colour, with mullions
    ctx.fillStyle = rgb(col);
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
    var flash = this.still ? 0.6 : Math.max(0, sn) * 0.6 + 0.4;
    var gr = ctx.createRadialGradient(lc[0], lc[1], 0, lc[0], lc[1], 22 * u);
    gr.addColorStop(0, rgb(col, (0.22 + 0.45 * night) * flash));
    gr.addColorStop(1, rgb(col, 0));
    ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(lc[0], lc[1], 22 * u, 0, Math.PI * 2); ctx.fill();
  };

  Scene.prototype.drawWind = function (ctx, W, H, y0, dl, c, dt) {
    var kt = Math.max(0, c.wind);
    var n = Math.min(this.streaks.length, Math.round(3 + kt * 1.6));
    var rad = (c.dir * Math.PI) / 180;
    // wind is named by where it comes from: from the east it blows west (left)
    var ew = -Math.sin(rad);
    var sign = ew >= 0 ? 1 : -1;
    var fore = Math.max(0.3, Math.abs(ew));
    var speed = (12 + kt * 9) * fore;
    var len = (8 + kt * 2.4) * fore;
    ctx.strokeStyle = dl > 0.5 ? "rgba(11,37,69," + (0.18 + 0.1 * dl) + ")" : "rgba(247,245,239,0.32)";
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
