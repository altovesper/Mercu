/* The tide table: 72 hours of wave height per boat, drawn like a marigram.
   Per hour a band from p50 to p90 against the boat's limit, coloured by
   level, with a level row and gauge ticks underneath, alternating day bands,
   a gutter that carries the scale and the limit and, for replays, the
   observed ERA5 line and the incident time. Works as a slider: drag, tap,
   arrow keys. */
(function () {
  "use strict";
  var M = window.Mercu;
  var NS = "http://www.w3.org/2000/svg";

  function el(name, attrs, parent) {
    var e = document.createElementNS(NS, name);
    for (var k in attrs) if (attrs[k] != null) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  function Strip(host, opts) {
    this.host = host;
    this.opts = opts || {};
    this.i = 0;
    this.data = null;
    this.compact = !!this.opts.compact;
    host.classList.add("strip");
    host.setAttribute("role", "slider");
    host.setAttribute("tabindex", "0");
    host.setAttribute("aria-label", this.opts.label || "Garis waktu 72 jam. Geser atau pakai tombol panah untuk memilih jam.");
    host.setAttribute("aria-valuemin", "0");
    var self = this;
    this.bind();
    if (window.ResizeObserver) {
      var lastW = 0;
      new ResizeObserver(function () {
        var w = host.clientWidth;
        if (w && Math.abs(w - lastW) > 1) { lastW = w; self.render(); }
      }).observe(host);
    }
  }

  // data: { hours, limit, boatName, incidentAt (iso|null), incidentDay, tz }
  Strip.prototype.setData = function (data, index) {
    this.data = data;
    this.i = Math.max(0, Math.min(index || 0, data.hours.length - 1));
    this.host.setAttribute("aria-valuemax", String(Math.max(0, data.hours.length - 1)));
    this.render();
    this.update(false);
  };

  Strip.prototype.render = function () {
    var d = this.data, host = this.host;
    if (!d) return;
    host.innerHTML = "";
    var W = Math.max(280, host.clientWidth || 600);
    var n = d.hours.length || 1;
    // A tide table: plot on the left, a gauge gutter on the right that
    // carries the scale and the boat's limit, so no label sits on the bars.
    var G = W < 520 ? 56 : 74;
    var PW = W - G;
    var top = 20, chartH = this.compact ? 84 : 104, gap = 5, rowH = 7, tickH = 9, labH = 14;
    var base = top + chartH;
    var H = base + gap + rowH + tickH + labH + 2;
    var cw = PW / n;
    var svg = el("svg", { viewBox: "0 0 " + W + " " + H, width: W, height: H, "aria-hidden": "true", focusable: "false" }, host);
    this.svg = svg; this.cw = cw; this.W = W; this.H = H; this.top = top; this.chartH = chartH;

    // The axis starts below the lowest value, not at zero, so the margin to
    // the limit is readable; gauge figures keep the scale honest.
    var lo = d.limit, hi = d.limit;
    d.hours.forEach(function (h) {
      lo = Math.min(lo, h.hs_p50); hi = Math.max(hi, h.hs_p90);
      if (h.observed_hs != null) { lo = Math.min(lo, h.observed_hs); hi = Math.max(hi, h.observed_hs); }
    });
    var span = Math.max(hi - lo, d.limit * 0.4);
    var ymin = Math.max(0, lo - span * 0.6);
    var ymax = hi + span * 0.3;
    var stepV = 0.1;
    [0.1, 0.2, 0.25, 0.5, 1, 2].forEach(function (s) { if ((ymax - ymin) / s >= 2) stepV = s; });
    ymin = Math.floor(ymin / stepV) * stepV;
    function y(v) { return base - ((v - ymin) / (ymax - ymin)) * chartH; }

    // day bands: every other day a pale shallows tint
    var dayStarts = [];
    d.hours.forEach(function (h, i) { var p = M.parts(h.at); if (p && (p.h === 0 || i === 0)) dayStarts.push(i); });
    dayStarts.forEach(function (s0, k) {
      var s1 = k + 1 < dayStarts.length ? dayStarts[k + 1] : n;
      el("rect", { x: s0 * cw, y: top, width: (s1 - s0) * cw, height: chartH, fill: k % 2 ? "#F1F7F9" : "#FFFFFF" }, svg);
    });
    el("rect", { x: 0, y: top, width: PW, height: chartH, fill: "none", stroke: "#0B2545", "stroke-width": 1, "shape-rendering": "crispEdges" }, svg);

    var yl = y(d.limit);
    for (var tv = ymin + stepV; tv < ymax; tv += stepV) {
      var ty = y(tv);
      if (ty < top + 6) break;
      el("line", { x1: 0, x2: PW, y1: ty, y2: ty, stroke: "#DCE7EC", "stroke-width": 1, "shape-rendering": "crispEdges" }, svg);
      el("line", { x1: PW, x2: PW + 5, y1: ty, y2: ty, stroke: "#0B2545", "stroke-width": 1, "shape-rendering": "crispEdges" }, svg);
      if (Math.abs(ty - yl) > 22) {
        var gl = el("text", { x: PW + 8, y: ty + 3.5, class: "gauge" }, svg);
        gl.textContent = M.num(tv, stepV < 0.5 ? 2 : 1) + " m";
      }
    }

    var bands = el("g", {}, svg);
    var pad = cw > 6 ? 0.8 : 0.3;
    d.hours.forEach(function (h, i) {
      var c = M.colors[h.level] || "#8C97A8";
      var x = i * cw + pad / 2, w = Math.max(1, cw - pad);
      el("rect", { x: x, y: y(h.hs_p50), width: w, height: Math.max(0, base - y(h.hs_p50)), fill: c, "fill-opacity": 0.18 }, bands);
      var yTop = y(h.hs_p90), yBot = y(h.hs_p50);
      if (yBot - yTop < 2.5) { var mid = (yTop + yBot) / 2; yTop = mid - 1.25; yBot = mid + 1.25; }
      el("rect", { x: x, y: yTop, width: w, height: yBot - yTop, fill: c }, bands);
      el("rect", { x: x, y: base + gap, width: w, height: rowH, fill: c }, bands);
    });

    // the boat's limit, labelled in the gutter
    el("line", { x1: 0, x2: PW + 6, y1: yl, y2: yl, stroke: "#0B2545", "stroke-width": 1.25, "stroke-dasharray": "5 4" }, svg);
    var lw = el("text", { x: PW + 8, y: yl - 3, class: "limit-word" }, svg);
    lw.textContent = "Batas";
    var ln = el("text", { x: PW + 8, y: yl + 11, class: "limit-num" }, svg);
    ln.textContent = M.num(d.limit, 2) + " m";
    var lt = el("title", {}, svg);
    lt.textContent = "Batas " + d.boatName.toLowerCase() + " " + M.num(d.limit, 2) + " m";

    // observed truth (replays)
    var pts = [];
    d.hours.forEach(function (h, i) { if (h.observed_hs != null) pts.push((i * cw + cw / 2).toFixed(1) + "," + y(h.observed_hs).toFixed(1)); });
    if (pts.length > 1) {
      el("polyline", { points: pts.join(" "), fill: "none", stroke: "#FFFFFF", "stroke-width": 4, "stroke-linejoin": "round", "stroke-opacity": 0.9 }, svg);
      el("polyline", { points: pts.join(" "), fill: "none", stroke: "#0B2545", "stroke-width": 1.75, "stroke-linejoin": "round" }, svg);
    }

    // gauge ticks under the level row: every hour, longer every 3 and 6
    var tickTop = base + gap + rowH + 1;
    var labY = tickTop + tickH + labH - 3;
    var ticks = el("g", { stroke: "#0B2545", "stroke-width": 1, "shape-rendering": "crispEdges" }, svg);
    d.hours.forEach(function (h, i) {
      var p = M.parts(h.at);
      if (!p) return;
      var x = Math.round(i * cw) + 0.5;
      if (p.h === 0 || i === 0) {
        if (i > 0) el("line", { x1: x, x2: x, y1: 4, y2: tickTop + tickH }, ticks);
        var t = el("text", { x: x + 4, y: 13, class: "day-label" }, svg);
        t.textContent = M.dayCompact(h.at);
      } else {
        var len = p.h % 6 === 0 ? tickH : p.h % 3 === 0 ? 5 : (cw >= 5 ? 2.5 : 0);
        if (len) el("line", { x1: x, x2: x, y1: tickTop, y2: tickTop + len }, ticks);
        if (p.h % 6 === 0) {
          var tt = el("text", { x: x, y: labY, "text-anchor": "middle" }, svg);
          tt.textContent = (p.h < 10 ? "0" : "") + p.h;
          tt.setAttribute("data-h", String(i));
        }
      }
    });

    // incident marker
    if (d.incidentAt) {
      var idx = -1;
      d.hours.forEach(function (h, i) { if (h.at.slice(0, 13) === d.incidentAt.slice(0, 13)) idx = i; });
      if (idx >= 0) {
        var xi = idx * cw + cw / 2;
        el("line", { x1: xi, x2: xi, y1: top, y2: base, stroke: "#C62828", "stroke-width": 2, "stroke-dasharray": "3 3" }, svg);
        var it = el("text", { x: xi, y: labY, "text-anchor": xi > PW - 60 ? "end" : "middle", class: "incident-label" }, svg);
        it.textContent = "Kejadian " + M.clock(d.incidentAt);
        svg.querySelectorAll("text[data-h]").forEach(function (t) {
          if (Math.abs(parseFloat(t.getAttribute("x")) - xi) < 44) t.remove();
        });
      }
    }

    // cursor: a gauge index with a pointer on top
    this.cursor = el("g", {}, svg);
    el("rect", { x: -1, y: top, width: 2, height: chartH + gap + rowH, fill: "#0B2545" }, this.cursor);
    el("path", { d: "M-6 " + (top - 7) + "h12l-6 7z", fill: "#0B2545" }, this.cursor);
    this.update(false);
  };

  Strip.prototype.update = function (announce) {
    var d = this.data;
    if (!d || !this.cursor) return;
    var h = d.hours[this.i];
    this.cursor.setAttribute("transform", "translate(" + (this.i * this.cw + this.cw / 2).toFixed(1) + ",0)");
    this.host.setAttribute("aria-valuenow", String(this.i));
    if (h) {
      this.host.setAttribute("aria-valuetext", M.dayCompact(h.at) + " " + M.clock(h.at) + " " + (d.tz || "") + ", " + (M.word[h.level] || h.level) + ", peluang " + M.pct(h.p_danger));
    }
    if (announce !== false && this.opts.onSelect) this.opts.onSelect(this.i, h);
  };

  Strip.prototype.select = function (i, announce) {
    if (!this.data) return;
    i = Math.max(0, Math.min(i, this.data.hours.length - 1));
    if (i === this.i && announce !== true) return;
    this.i = i;
    this.update(announce);
  };

  Strip.prototype.indexAt = function (clientX) {
    var r = this.host.getBoundingClientRect();
    var x = (clientX - r.left) * (this.W / r.width);
    return Math.floor(x / this.cw);
  };

  Strip.prototype.bind = function () {
    var self = this, host = this.host, down = null;
    host.addEventListener("pointerdown", function (e) {
      if (!self.data || e.button > 0) return;
      down = { x: e.clientX, y: e.clientY, moved: false, id: e.pointerId };
      if (self.opts.onInteract) self.opts.onInteract();
      self.select(self.indexAt(e.clientX));
    });
    host.addEventListener("pointermove", function (e) {
      if (!down || e.pointerId !== down.id) return;
      if (!down.moved && Math.abs(e.clientX - down.x) > 6 && Math.abs(e.clientX - down.x) > Math.abs(e.clientY - down.y)) {
        down.moved = true;
        try { host.setPointerCapture(e.pointerId); } catch (err) { /* not capturable */ }
      }
      if (down.moved) self.select(self.indexAt(e.clientX));
    });
    function end(e) {
      if (!down || e.pointerId !== down.id) return;
      var tap = !down.moved && Math.abs(e.clientY - down.y) < 10;
      down = null;
      if (tap && e.type === "pointerup" && self.opts.onActivate) self.opts.onActivate(self.i);
    }
    host.addEventListener("pointerup", end);
    host.addEventListener("pointercancel", end);
    host.addEventListener("keydown", function (e) {
      if (!self.data) return;
      var step = { ArrowRight: 1, ArrowLeft: -1, ArrowUp: 1, ArrowDown: -1, PageUp: 24, PageDown: -24 }[e.key];
      if (step) {
        if (e.shiftKey && Math.abs(step) === 1) step *= 6;
        self.select(self.i + step); e.preventDefault();
        if (self.opts.onInteract) self.opts.onInteract();
      } else if (e.key === "Home") { self.select(0); e.preventDefault(); }
      else if (e.key === "End") { self.select(self.data.hours.length - 1); e.preventDefault(); }
      else if ((e.key === "Enter" || e.key === " ") && self.opts.onActivate) { self.opts.onActivate(self.i); e.preventDefault(); }
    });
  };

  window.MercuStrip = Strip;
})();
