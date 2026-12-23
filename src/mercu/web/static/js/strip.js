/* The tide strip: 72 hours of wave height per boat.
   Per hour a band from p50 to p90 against the boat's limit, coloured by
   level, with a level row underneath, day separators and, for replays, the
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
    var top = 22, chartH = this.compact ? 74 : 96, gap = 6, rowH = 8, labH = 18;
    var H = top + chartH + gap + rowH + labH;
    var cw = W / n;
    var svg = el("svg", { viewBox: "0 0 " + W + " " + H, width: W, height: H, "aria-hidden": "true", focusable: "false" }, host);
    this.svg = svg; this.cw = cw; this.W = W; this.H = H; this.top = top; this.chartH = chartH;

    // The axis starts below the lowest value, not at zero, so the margin to
    // the limit is readable; tick labels keep the scale honest.
    var lo = d.limit, hi = d.limit;
    d.hours.forEach(function (h) {
      lo = Math.min(lo, h.hs_p50); hi = Math.max(hi, h.hs_p90);
      if (h.observed_hs != null) { lo = Math.min(lo, h.observed_hs); hi = Math.max(hi, h.observed_hs); }
    });
    var span = Math.max(hi - lo, d.limit * 0.4);
    var ymin = Math.max(0, lo - span * 0.6);
    var ymax = hi + span * 0.3;
    var stepV = [0.1, 0.2, 0.25, 0.5, 1, 2][0];
    [0.1, 0.2, 0.25, 0.5, 1, 2].forEach(function (s) { if ((ymax - ymin) / s >= 2) stepV = s; });
    ymin = Math.floor(ymin / stepV) * stepV;
    function y(v) { return top + chartH - ((v - ymin) / (ymax - ymin)) * chartH; }

    el("rect", { x: 0, y: top, width: W, height: chartH, fill: "#FFFFFF", stroke: "#CDD3DC", "stroke-width": 1, "shape-rendering": "crispEdges" }, svg);

    for (var tv = ymin + stepV; tv < ymax; tv += stepV) {
      var ty = y(tv);
      if (ty < top + 8) break;
      el("line", { x1: 0, x2: W, y1: ty, y2: ty, stroke: "#EEF0F3", "stroke-width": 1, "shape-rendering": "crispEdges" }, svg);
    }
    var bands = el("g", {}, svg);
    var pad = cw > 6 ? 0.8 : 0.3;
    d.hours.forEach(function (h, i) {
      var c = M.colors[h.level] || "#8C97A8";
      var x = i * cw + pad / 2, w = Math.max(1, cw - pad);
      el("rect", { x: x, y: y(h.hs_p50), width: w, height: Math.max(0, top + chartH - y(h.hs_p50)), fill: c, "fill-opacity": 0.2 }, bands);
      var yTop = y(h.hs_p90), yBot = y(h.hs_p50);
      if (yBot - yTop < 2.5) { var mid = (yTop + yBot) / 2; yTop = mid - 1.25; yBot = mid + 1.25; }
      el("rect", { x: x, y: yTop, width: w, height: yBot - yTop, fill: c }, bands);
      el("rect", { x: x, y: top + chartH + gap, width: w, height: rowH, fill: c }, bands);
    });

    for (var tv2 = ymin + stepV; tv2 < ymax; tv2 += stepV) {
      var ty2 = y(tv2);
      if (ty2 < top + 8) break;
      var at = el("text", { x: 3, y: ty2 - 2, class: "axis limit-label" }, svg);
      at.textContent = M.num(tv2, stepV < 0.5 ? 2 : 1) + " m";
    }

    // limit line
    var yl = y(d.limit);
    el("line", { x1: 0, x2: W, y1: yl, y2: yl, stroke: "#0B2545", "stroke-width": 1.25, "stroke-dasharray": "5 4" }, svg);
    var lt = el("text", { x: W - 4, y: yl - 4, "text-anchor": "end", class: "limit-label" }, svg);
    lt.textContent = "Batas " + d.boatName.toLowerCase() + " " + M.num(d.limit, 2) + " m";

    // observed truth (replays)
    var pts = [];
    d.hours.forEach(function (h, i) { if (h.observed_hs != null) pts.push((i * cw + cw / 2).toFixed(1) + "," + y(h.observed_hs).toFixed(1)); });
    if (pts.length > 1) {
      el("polyline", { points: pts.join(" "), fill: "none", stroke: "#FFFFFF", "stroke-width": 4, "stroke-linejoin": "round", "stroke-opacity": 0.9 }, svg);
      el("polyline", { points: pts.join(" "), fill: "none", stroke: "#0B2545", "stroke-width": 1.75, "stroke-linejoin": "round" }, svg);
    }

    // day separators and hour ticks
    var labY = top + chartH + gap + rowH + 13;
    d.hours.forEach(function (h, i) {
      var p = M.parts(h.at);
      if (!p) return;
      var x = i * cw;
      if (p.h === 0 || i === 0) {
        if (i > 0) el("line", { x1: x, x2: x, y1: 4, y2: top + chartH + gap + rowH, stroke: "#0B2545", "stroke-width": 1, "shape-rendering": "crispEdges" }, svg);
        var t = el("text", { x: x + 4, y: 14, class: "day-label" }, svg);
        t.textContent = M.dayCompact(h.at);
      } else if (p.h % 6 === 0) {
        var tt = el("text", { x: x, y: labY, "text-anchor": "middle" }, svg);
        tt.textContent = (p.h < 10 ? "0" : "") + p.h;
        tt.setAttribute("data-h", String(i));
      }
    });

    // incident marker
    if (d.incidentAt) {
      var idx = -1;
      d.hours.forEach(function (h, i) { if (h.at.slice(0, 13) === d.incidentAt.slice(0, 13)) idx = i; });
      if (idx >= 0) {
        var xi = idx * cw + cw / 2;
        el("line", { x1: xi, x2: xi, y1: top, y2: top + chartH, stroke: "#C62828", "stroke-width": 2, "stroke-dasharray": "3 3" }, svg);
        var it = el("text", { x: xi, y: labY, "text-anchor": xi > W - 60 ? "end" : "middle", class: "incident-label" }, svg);
        it.textContent = "Kejadian " + M.clock(d.incidentAt);
        svg.querySelectorAll("text[data-h]").forEach(function (t) {
          if (Math.abs(parseFloat(t.getAttribute("x")) - xi) < 40) t.remove();
        });
      }
    }

    // cursor
    this.cursor = el("g", {}, svg);
    el("rect", { x: -1, y: top, width: 2, height: chartH + gap + rowH, fill: "#0B2545" }, this.cursor);
    el("rect", { x: -6, y: top + chartH + gap + rowH, width: 12, height: 5, fill: "#0B2545" }, this.cursor);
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
