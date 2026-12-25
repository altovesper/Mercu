/* The 72-hour replay chart on the landing page, written for people who do
   not read charts: two named zones (safe and too high for this boat), the
   forecast line labelled where it ends, nights shaded, the incident named,
   and a sentence per day above it. The app and the landing page share it, so the hero
   can drive either. */
(function () {
  "use strict";
  var M = window.Mercu;
  var NS = "http://www.w3.org/2000/svg";

  function el(name, attrs, parent, text) {
    var n = document.createElementNS(NS, name);
    for (var k in attrs) n.setAttribute(k, attrs[k]);
    if (text != null) n.textContent = text;
    if (parent) parent.appendChild(n);
    return n;
  }
  function hourOf(iso) { return +iso.slice(11, 13); }
  var DAYS = { Sen: "Senin", Sel: "Selasa", Rab: "Rabu", Kam: "Kamis", Jum: "Jumat", Sab: "Sabtu", Min: "Minggu" };
  function dayLong(iso) { var c = M.dayCompact(iso), p = c.split(" "); return (DAYS[p[0]] || p[0]) + " " + p.slice(1).join(" "); }

  // Runs of the same level inside one day, for the sentences.
  function runs(hours) {
    var out = [];
    hours.forEach(function (h, i) {
      var last = out[out.length - 1];
      if (last && last.level === h.level) { last.to = i; } else out.push({ level: h.level, from: i, to: i });
    });
    return out;
  }
  function daySentence(dayHours) {
    var r = runs(dayHours), end = function (i) { return i + 1 >= dayHours.length ? "24.00" : M.clock(dayHours[i + 1].at); };
    if (r.length === 1) {
      return { aman: "Aman sepanjang hari.", waspada: "Waspada sepanjang hari.", bahaya: "Terlalu tinggi sepanjang hari." }[r[0].level];
    }
    var safe = r.filter(function (x) { return x.level === "aman"; }).sort(function (a, b) { return (b.to - b.from) - (a.to - a.from); })[0];
    var firstBad = r.filter(function (x) { return x.level === "bahaya"; })[0];
    var s = safe ? "Aman " + M.clock(dayHours[safe.from].at) + " sampai " + end(safe.to) + "." : "Tidak ada jam aman.";
    if (firstBad) s += " Terlalu tinggi mulai " + M.clock(dayHours[firstBad.from].at) + ".";
    return s;
  }

  function Replay(host, opts) {
    this.host = host;
    this.opts = opts || {};
    this.i = 0;
    host.classList.add("replay");
    this.days = document.createElement("div");
    this.days.className = "replay-days";
    host.appendChild(this.days);
    this.box = document.createElement("div");
    this.box.className = "replay-plot";
    this.box.tabIndex = 0;
    this.box.setAttribute("role", "slider");
    this.box.setAttribute("aria-label", this.opts.label || "Garis waktu 72 jam");
    host.appendChild(this.box);
    this.tip = document.createElement("div");
    this.tip.className = "replay-tip";
    this.tip.setAttribute("aria-hidden", "true");
    this.box.appendChild(this.tip);
    var self = this;
    window.addEventListener("resize", function () { clearTimeout(self._rt); self._rt = setTimeout(function () { self.render(); }, 120); });
    this.bind();
  }

  Replay.prototype.setData = function (data, index) {
    this.data = data;
    this.i = index || 0;
    this.render();
  };

  Replay.prototype.render = function () {
    var d = this.data; if (!d) return;
    var hs = d.hours, n = hs.length, L = d.limit, self = this;
    // Sentences per day.
    this.days.innerHTML = "";
    for (var s = 0; s < n; s += 24) {
      var dh = hs.slice(s, s + 24), worst = dh.some(function (h) { return h.level === "bahaya"; }) ? "bahaya" : dh.some(function (h) { return h.level === "waspada"; }) ? "waspada" : "aman";
      var c = document.createElement("div");
      c.className = "replay-day rd-" + worst;
      c.innerHTML = "<strong></strong><span></span>";
      c.firstChild.textContent = dayLong(dh[0].at);
      c.lastChild.textContent = daySentence(dh);
      this.days.appendChild(c);
    }

    var W = Math.max(320, this.box.clientWidth), narrow = W < 640;
    var H = this.opts.compact ? (narrow ? 240 : 270) : (narrow ? 280 : 340);
    var m = { l: narrow ? 36 : 52, r: narrow ? 12 : 104, t: 30, b: 34 };
    var pw = W - m.l - m.r, ph = H - m.t - m.b;
    var top = Math.max(L * 1.4, Math.ceil(Math.max.apply(null, hs.map(function (h) { return Math.max(h.hs_p50 || 0, h.observed_hs || 0); })) + 0.5));
    var X = function (i) { return m.l + (i + 0.5) / n * pw; };
    var Y = function (v) { return m.t + ph - v / top * ph; };
    this.X = X; this.m = m; this.pw = pw; this.ph = ph;

    if (this.svg) this.svg.remove();
    var svg = el("svg", { viewBox: "0 0 " + W + " " + H, width: W, height: H, "aria-hidden": "true" });
    this.box.insertBefore(svg, this.tip);
    this.svg = svg;

    // Night strip above the plot, 18.00 to 06.00, solid.
    var labelled = false;
    for (var i = 0; i < n; i++) {
      var h = hourOf(hs[i].at);
      if (h === 18 || (i === 0 && (h >= 18 || h < 6))) {
        var j = i; while (j < n && (hourOf(hs[j].at) >= 18 || hourOf(hs[j].at) < 6)) j++;
        var nx = m.l + i / n * pw, nw = (j - i) / n * pw;
        el("rect", { x: nx, y: m.t - 18, width: nw, height: 12, class: "night" }, svg);
        if (!labelled && nw > 44) { el("text", { x: nx + nw / 2, y: m.t - 9, class: "night-t", "text-anchor": "middle" }, svg, "malam"); labelled = true; }
        i = j - 1;
      }
    }
    // Y grid in metres.
    for (var v = 1; v < top; v++) {
      el("line", { x1: m.l, x2: m.l + pw, y1: Y(v), y2: Y(v), class: "grid" }, svg);
      el("text", { x: m.l - 8, y: Y(v) + 4, class: "ax", "text-anchor": "end" }, svg, v + " m");
    }
    // One solid bar per hour: height is the wave, colour is the decision.
    var bw = Math.max(1, pw / n - (pw / n > 6 ? 2 : 1));
    hs.forEach(function (hh, k) {
      var y = Y(hh.hs_p50);
      el("rect", { x: m.l + k / n * pw, y: y, width: bw, height: m.t + ph - y, class: "col col-" + hh.level }, svg);
    });
    el("line", { x1: m.l, x2: m.l + pw, y1: m.t + ph, y2: m.t + ph, class: "base" }, svg);
    // Day boundaries.
    for (var k = 0; k < n; k++) if (hourOf(hs[k].at) === 0 && k > 0) el("line", { x1: m.l + k / n * pw - 1, x2: m.l + k / n * pw - 1, y1: m.t - 18, y2: m.t + ph + 20, class: "dayline" }, svg);
    // What happened, then the boat's limit, on top of the bars.
    var obs = hs.map(function (hh, k) { return hh.observed_hs == null ? null : X(k) + "," + Y(hh.observed_hs); }).filter(Boolean);
    if (obs.length) el("polyline", { points: obs.join(" "), class: "obs" }, svg);
    el("line", { x1: m.l, x2: m.l + pw, y1: Y(L), y2: Y(L), class: "limit" }, svg);

    // Direct labels at the right end.
    if (!narrow) {
      var lastH = hs[n - 1], ex = m.l + pw + 8, labs = [{ y: Y(L), t: "Batas " + M.num(L, 1) + " m", c: "lab-lim" }];
      if (lastH.observed_hs != null) labs.push({ y: Y(lastH.observed_hs), t: "Yang terjadi", c: "lab-obs" });
      labs.sort(function (a, b) { return a.y - b.y; });
      for (var g = 1; g < labs.length; g++) if (labs[g].y - labs[g - 1].y < 17) labs[g].y = labs[g - 1].y + 17;
      labs.forEach(function (l) { el("text", { x: ex, y: l.y + 4, class: l.c }, svg, l.t); });
    }

    // Incident, or "now" in live mode.
    var inc = -1;
    if (d.incidentAt) for (var q = 0; q < n; q++) if (hs[q].at.slice(0, 13) === d.incidentAt.slice(0, 13)) inc = q;
    var pin = inc >= 0 ? { at: inc, t: M.clock(hs[inc].at) + " perahu terbalik", c: "inc" } : d.nowIdx >= 0 && d.nowIdx != null ? { at: d.nowIdx, t: "Sekarang", c: "now" } : null;
    if (pin) {
      el("line", { x1: X(pin.at), x2: X(pin.at), y1: m.t - 22, y2: m.t + ph, class: pin.c }, svg);
      var tx = X(pin.at), anchor = tx > m.l + pw - 120 ? "end" : tx < m.l + 60 ? "start" : "middle";
      el("text", { x: tx, y: m.t - 25, class: pin.c + "-t", "text-anchor": anchor }, svg, pin.t);
    }

    // Time axis.
    var px = pw / n, step = px * 6 >= 52 ? 6 : px * 12 >= 110 ? 12 : 24;
    // Day names win over hour ticks: an hour label too close after a day
    // name is dropped, and the last day name keeps inside the plot.
    var dayX = [];
    for (var a = 0; a < n; a++) if (hourOf(hs[a].at) === 0) dayX.push(m.l + a / n * pw);
    for (a = 0; a < n; a++) {
      var hr = hourOf(hs[a].at), xx = m.l + a / n * pw;
      if (hr % step !== 0) continue;
      if (hr === 0) {
        var end = xx + 78 > m.l + pw;
        if (end && dayX.some(function (d) { return d < xx && m.l + pw - 78 < d + 84; })) continue;
        el("text", { x: end ? m.l + pw : xx + 3, y: m.t + ph + 18, class: "ax ax-day", "text-anchor": end ? "end" : "start" }, svg, M.dayCompact(hs[a].at));
      } else {
        if (dayX.some(function (d) { return xx > d - 40 && xx < d + 82; })) continue;
        el("text", { x: xx + 3, y: m.t + ph + 18, class: "ax" }, svg, M.clock(hs[a].at));
      }
    }

    // Key in words, always shown.
    if (this.key) this.key.remove();
    this.key = document.createElement("p");
    this.key.className = "replay-key";
    this.key.innerHTML = '<span><i class="k-aman"></i>Aman</span><span><i class="k-waspada"></i>Waspada</span><span><i class="k-bahaya"></i>Bahaya</span>' +
      '<span><i class="k-lim"></i>Batas ' + M.num(L, 1) + ' m</span>' + (obs.length ? '<span><i class="k-obs"></i>Yang terjadi</span>' : "") + '<span><i class="k-night"></i>Malam</span>';
    this.host.insertBefore(this.key, this.box);

    // Cursor.
    this.cur = el("line", { y1: m.t - 18, y2: m.t + ph, class: "cursor" }, svg);
    this.dot = el("circle", { r: 5, class: "cursor-dot" }, svg);
    this.Y = Y;
    this.update(false);
  };

  Replay.prototype.update = function (announce) {
    var h = this.data.hours[this.i]; if (!h || !this.cur) return;
    var x = this.X(this.i);
    this.cur.setAttribute("x1", x); this.cur.setAttribute("x2", x);
    this.dot.setAttribute("cx", x); this.dot.setAttribute("cy", this.Y(h.hs_p50));
    this.dot.setAttribute("class", "cursor-dot cd-" + h.level);
    this.tip.innerHTML = "<strong></strong><span></span><em></em>";
    this.tip.children[0].textContent = M.dayCompact(h.at) + ", " + M.clock(h.at) + " " + (this.data.tz || "");
    this.tip.children[1].textContent = "Gelombang " + M.range(h.hs_p50, h.hs_p90) + " m" + (h.observed_hs == null ? "" : ", terjadi " + M.num(h.observed_hs, 1) + " m");
    this.tip.children[2].textContent = M.word[h.level] + ", peluang melewati batas " + M.pct(h.p_danger);
    this.tip.className = "replay-tip tip-" + h.level;
    var bw = this.box.clientWidth, tw = this.tip.offsetWidth || 220;
    // Beside the cursor, on the side with more room, so the line stays seen.
    this.tip.style.left = (x + 14 + tw <= bw ? x + 14 : Math.max(0, x - 14 - tw)) + "px";
    // Sit in the lower, mostly empty part of the safe zone.
    this.tip.style.top = Math.round(this.m.t + 2) + "px";
    this.box.setAttribute("aria-valuemin", "0");
    this.box.setAttribute("aria-valuemax", String(this.data.hours.length - 1));
    this.box.setAttribute("aria-valuenow", String(this.i));
    this.box.setAttribute("aria-valuetext", this.tip.children[0].textContent + ", " + this.tip.children[2].textContent);
    if (announce !== false && this.opts.onSelect) this.opts.onSelect(this.i, h);
  };

  Replay.prototype.select = function (i, announce) {
    if (!this.data) return;
    i = Math.max(0, Math.min(i, this.data.hours.length - 1));
    if (i === this.i && announce !== true) return;
    this.i = i;
    this.update(announce);
  };

  Replay.prototype.indexAt = function (clientX) {
    var r = this.box.getBoundingClientRect(), n = this.data.hours.length;
    return Math.floor((clientX - r.left - this.m.l) / this.pw * n);
  };

  Replay.prototype.bind = function () {
    var self = this, down = false, start = null;
    this.box.addEventListener("pointerdown", function (e) {
      down = true; start = { x: e.clientX, y: e.clientY }; self.box.setPointerCapture(e.pointerId);
      if (self.opts.onInteract) self.opts.onInteract();
      self.select(self.indexAt(e.clientX));
    });
    this.box.addEventListener("pointermove", function (e) {
      if (!self.data) return;
      if (down || e.pointerType === "mouse") {
        if (!down && self.opts.onInteract) self.opts.onInteract();
        self.select(self.indexAt(e.clientX));
      }
    });
    this.box.addEventListener("pointerup", function (e) {
      var tap = start && Math.abs(e.clientX - start.x) < 8 && Math.abs(e.clientY - start.y) < 10;
      down = false; start = null;
      if (tap && self.opts.onActivate) self.opts.onActivate(self.i);
    });
    this.box.addEventListener("keydown", function (e) {
      var step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 6, PageDown: -6 }[e.key];
      if (step) { if (self.opts.onInteract) self.opts.onInteract(); self.select(self.i + step); e.preventDefault(); }
      else if (e.key === "Home") { self.select(0); e.preventDefault(); }
      else if (e.key === "End") { self.select(self.data.hours.length - 1); e.preventDefault(); }
      else if ((e.key === "Enter" || e.key === " ") && self.opts.onActivate) { self.opts.onActivate(self.i); e.preventDefault(); }
    });
  };

  window.MercuReplay = Replay;
})();
