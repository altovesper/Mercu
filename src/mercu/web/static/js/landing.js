/* Landing: the hero replay and the incident picker. */
(function () {
  "use strict";
  var M = window.Mercu;

  function readJSON(id) {
    var n = document.getElementById(id);
    if (!n) return null;
    try { return JSON.parse(n.textContent); } catch (e) { return null; }
  }
  function indexOf(hours, iso) {
    if (!iso) return -1;
    for (var i = 0; i < hours.length; i++) if (hours[i].at.slice(0, 13) === iso.slice(0, 13)) return i;
    return -1;
  }
  function stripData(snap) {
    return {
      hours: snap.boat.hours, limit: snap.boat.wave_limit_m, boatName: snap.boat.name,
      incidentAt: snap.incident ? snap.incident.at : null, tz: M.tz(snap.timezone)
    };
  }

  // ---------------------------------------------------------------- hero
  // The harbour scene, the readout, the ribbon and the 72-hour chart all show
  // the same hour; any of them can move it. In live mode port and boat change.
  var hero = readJSON("hero-data");
  var host = document.getElementById("hero-scene");
  if (hero && host) {
    var live = hero.mode === "live";
    var tz = M.tz(hero.timezone);
    var cur = { boat: hero.boat.code, hours: hero.boat.hours, limit: hero.boat.wave_limit_m, name: hero.boat.name, views: hero.views };
    var mapPorts = readJSON("map-ports") || [];
    var portOf = function (code) { return mapPorts.filter(function (p) { return p.code === code; })[0] || null; };
    var scene = new window.MercuScene(host.querySelector("canvas"), { light: host.getAttribute("data-light"), mirror: true, sweep: true });
    var ro = document.getElementById("hero-readout");
    var R = {};
    ro.querySelectorAll("[data-r]").forEach(function (n) { R[n.getAttribute("data-r")] = n; });
    var C = {};
    document.querySelectorAll("[data-c]").forEach(function (n) { C[n.getAttribute("data-c")] = n; });
    var ribbon = document.getElementById("hero-ribbon");
    var cells = ribbon.querySelector(".ribbon-cells");
    var head = ribbon.querySelector(".ribbon-head");
    var mark = ribbon.querySelector(".ribbon-mark");
    var playBtn = document.getElementById("hero-play");
    var incAt = live ? -1 : indexOf(cur.hours, hero.incident && hero.incident.at);
    var i = hero.now_idx || 0, timer = null;

    // Live: the hour that is "now" moves on while the page is open.
    function nowIndex() {
      if (!live) return -1;
      return Math.max(0, Math.min(cur.hours.length - 1, Math.floor((Date.now() - Date.parse(hero.issued_at)) / 3600000)));
    }
    function dayNote(h) {
      if (!cur.views || !cur.views[cur.boat]) return "";
      var date = M.dayShort(h.at);
      var row = cur.views[cur.boat].days.filter(function (r) { return r.date === date; })[0];
      return row ? row.note : "";
    }

    function show(idx, from) {
      var h = cur.hours[idx];
      if (!h) return;
      i = idx;
      scene.set(h, cur.limit);
      R.day.textContent = M.dayCompact(h.at);
      R.clock.textContent = M.clock(h.at);
      R.now.textContent = live && idx === nowIndex() ? ", sekarang" : "";
      R.level.textContent = M.word[h.level];
      R.level.className = "ro-level lv-" + h.level;
      R.hs.textContent = M.range(h.hs_p50, h.hs_p90) + " m";
      R.lim.textContent = M.num(cur.limit, 1) + " m";
      if (R.wind) R.wind.textContent = M.num(h.wind_p50, 0) + " knot";
      if (R.obs) R.obs.textContent = h.observed_hs == null ? "–" : M.num(h.observed_hs, 1) + " m";
      R.p.textContent = M.pct(h.p_danger);
      R.say.textContent = live ? dayNote(h) : (incAt >= 0 && Math.abs(idx - incAt) <= 1 && hero.incident ? hero.incident.summary : "");
      head.style.left = ((idx + 0.5) / cur.hours.length * 100) + "%";
      ribbon.setAttribute("aria-valuenow", String(idx));
      ribbon.setAttribute("aria-valuetext", M.dayCompact(h.at) + ", " + M.clock(h.at) + " " + tz + ", " + M.word[h.level]);
      if (from !== "strip" && strip) strip.select(idx, false);
    }

    var stripHost = document.getElementById("hero-strip");
    var strip = stripHost ? new window.MercuReplay(stripHost, {
      onSelect: function (idx) { show(idx, "strip"); },
      onInteract: function () { pause(); },
      label: "Garis waktu 72 jam. Geser atau pakai tombol panah untuk memilih jam."
    }) : null;
    function stripData() {
      return { hours: cur.hours, limit: cur.limit, boatName: cur.name, incidentAt: live ? null : hero.incident && hero.incident.at, tz: tz, nowIdx: nowIndex() };
    }
    if (strip) strip.setData(stripData(), i);

    function paintRibbon() {
      cells.innerHTML = cur.hours.map(function (h) { return '<i class="rb-' + h.level + '"></i>'; }).join("");
      ribbon.setAttribute("aria-valuemax", String(cur.hours.length - 1));
      if (live && mark) mark.style.left = ((nowIndex() + 0.5) / cur.hours.length * 100) + "%";
    }

    // Live: switch port or boat without leaving the page.
    var cache = {};
    function load(port) {
      if (cache[port]) return Promise.resolve(cache[port]);
      return fetch("/api/snapshot?pelabuhan=" + encodeURIComponent(port))
        .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
        .then(function (s) { cache[port] = s; return s; });
    }
    function apply(snap, boat) {
      var b = snap.boats[boat], pt = portOf(snap.port);
      cur = { boat: boat, hours: b.hours, limit: b.wave_limit_m, name: b.name, views: snap.views };
      if (pt && pt.light) scene.setLight(pt.light);
      paintRibbon();
      if (C.port) C.port.textContent = snap.name;
      if (C.boat) C.boat.textContent = b.name.charAt(0).toLowerCase() + b.name.slice(1);
      if (C.app) C.app.setAttribute("href", "/app?pelabuhan=" + snap.port + "&perahu=" + boat);
      if (strip) strip.setData(stripData(), i);
      show(Math.min(i, cur.hours.length - 1));
    }
    var selPort = document.getElementById("ro-port"), selBoat = document.getElementById("ro-boat");
    function change() {
      pause();
      ro.setAttribute("aria-busy", "true");
      load(selPort.value).then(function (s) { apply(s, selBoat.value); })
        .catch(function () { R.say.textContent = "Prakiraan pelabuhan ini belum bisa dimuat. Coba lagi sebentar."; })
        .then(function () { ro.removeAttribute("aria-busy"); });
    }
    if (selPort) selPort.addEventListener("change", change);
    if (selBoat) selBoat.addEventListener("change", change);

    // Ribbon: drag, click, or arrow keys.
    function atX(clientX) {
      var r = ribbon.getBoundingClientRect();
      return Math.max(0, Math.min(cur.hours.length - 1, Math.floor((clientX - r.left) / r.width * cur.hours.length)));
    }
    var dragging = false;
    ribbon.addEventListener("pointerdown", function (e) { dragging = true; ribbon.setPointerCapture(e.pointerId); pause(); show(atX(e.clientX)); });
    ribbon.addEventListener("pointermove", function (e) { if (dragging) show(atX(e.clientX)); });
    ribbon.addEventListener("pointerup", function () { dragging = false; });
    ribbon.addEventListener("keydown", function (e) {
      var n = cur.hours.length, step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 6, PageDown: -6 }[e.key];
      if (step) { pause(); show(Math.max(0, Math.min(n - 1, i + step))); e.preventDefault(); }
      else if (e.key === "Home") { pause(); show(0); e.preventDefault(); }
      else if (e.key === "End") { pause(); show(n - 1); e.preventDefault(); }
    });

    function setBtn(playing) {
      playBtn.innerHTML = playing
        ? '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="14" y="3" width="5" height="18" rx="1"/><rect x="5" y="3" width="5" height="18" rx="1"/></svg>'
        : '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z"/></svg>';
      playBtn.setAttribute("aria-label", playing ? "Jeda" : "Putar 72 jam");
    }
    function pause() { if (timer) { clearInterval(timer); timer = null; } setBtn(false); }
    // One hour every 320 ms; the scene eases the sea between hours itself.
    function play(until) {
      pause();
      if (i >= cur.hours.length - 1) i = 0;
      setBtn(true);
      timer = setInterval(function () {
        if (i >= until) { pause(); return; }
        show(i + 1);
      }, 320);
    }
    playBtn.addEventListener("click", function () { timer ? pause() : play(cur.hours.length - 1); });

    if (live) {
      show(nowIndex());
      // Keep "now" honest while the page stays open.
      setInterval(function () {
        var n = nowIndex();
        if (mark) mark.style.left = ((n + 0.5) / cur.hours.length * 100) + "%";
        if (!timer && R.now.textContent && i !== n) show(n);
      }, 60000);
    } else if (M.reducedMotion()) {
      show(incAt >= 0 ? incAt : 0);
    } else {
      show(0);
      // The one page-load moment: play once up to the incident hour.
      setTimeout(function () { if (i === 0) play(incAt >= 0 ? incAt : cur.hours.length - 1); }, 900);
    }
  }

  // ----------------------------------------------------------------- gis
  // The Java sea chart: the same forecast run as the hero, each port's
  // backtest accuracy beside it, and the reported incidents around it.
  var gisData = readJSON("gis-data");
  var gisCanvas = document.getElementById("gis-map");
  if (gisData && gisCanvas && window.MercuSeaMap) {
    var LV = { aman: "#2E7D32", waspada: "#E0A100", bahaya: "#C62828" };
    var NORTH = { karangsong: 1, batang: 1 };
    var ANCHOR = { pelabuhanratu: "right", karangsong: "left", batang: "right", sadeng: "left", prigi: "right" };
    var slider = document.getElementById("gis-hour"), when = document.getElementById("gis-when");
    var list = document.querySelector(".gis-ports");
    var portBy = {};
    gisData.forEach(function (p) { portBy[p.code] = p; });
    var pressed = list.querySelector('[aria-pressed="true"]');
    var start = null, hours = 72;
    function gview(W) {
      return W >= 700 ? { lon: [105.2, 113.0], top: -5.7 } : { lon: [105.4, 112.3], top: -5.85 };
    }
    var gmap = window.MercuSeaMap(gisCanvas, {
      base: gisCanvas.getAttribute("data-base"), waves: gisCanvas.getAttribute("data-waves"),
      limit: 2.5, ports: gisData.map(function (p) { return Object.assign({}, p, { label: false }); }), focus: pressed ? portBy[pressed.getAttribute("data-port")] : gisData[0],
      view: function (W, H) { return gview(W, H); },
      onFrame: function (ctx, m) {
        ctx.save();
        gisData.forEach(function (p) {
          var x = m.x(p.lon), y = m.y(p.lat), side = NORTH[p.code] ? -1 : 1, hot = m.focus && m.focus.code === p.code;
          // incidents in a row on the sea side of the port
          var n = p.incidents.length, gap = m.W < 560 ? 11 : 14;
          p.incidents.forEach(function (inc, j) {
            var cx = x + (j - (n - 1) / 2) * gap, cy = y + side * 20;
            ctx.beginPath(); ctx.arc(cx, cy, hot ? 6 : 5, 0, Math.PI * 2);
            ctx.fillStyle = LV[inc.level] || "#8C97A8"; ctx.fill();
            ctx.lineWidth = 1.6; ctx.strokeStyle = inc.obs > inc.limit ? "#FFFFFF" : "#0B2545"; ctx.stroke();
          });
          // name and accuracy in one box on the land side
          ctx.font = "600 13px 'Hanken Grotesk', system-ui, sans-serif";
          var name = p.short, nw = ctx.measureText(name).width;
          ctx.font = "600 12px 'Hanken Grotesk', system-ui, sans-serif";
          var tag = "galat \u2212" + p.cut + "%", tw = ctx.measureText(tag).width;
          // phones: the number alone; the list under the map names the ports
          var narrow = m.W < 560;
          if (narrow && !hot) return;
          var bw = Math.max(nw, tw) + 14, bh = 38;
          var left = ANCHOR[p.code] === "left" || (narrow && x + bw + 10 > m.W);
          var bx = left ? x - 6 - bw : x + 6, by = side > 0 ? y - 8 - bh : y + 8;
          ctx.fillStyle = "#0B2545"; ctx.fillRect(bx, by, bw, bh);
          ctx.lineWidth = hot ? 2 : 1; ctx.strokeStyle = hot ? "#F4B400" : "#3A5A80"; ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
          ctx.textAlign = "left";
          ctx.font = "600 13px 'Hanken Grotesk', system-ui, sans-serif"; ctx.fillStyle = "#FFFFFF"; ctx.fillText(name, bx + 7, by + 16);
          ctx.font = "600 12px 'Hanken Grotesk', system-ui, sans-serif"; ctx.fillStyle = "#F6D88A"; ctx.fillText(tag, bx + 7, by + 31);
        });
        ctx.restore();
      },
      onReady: function (m) {
        start = m.w && m.w.start; hours = m.w ? m.w.hours : 72;
        slider.max = String(hours - 1);
        var now = start ? Math.floor((Date.now() - Date.parse(start + ":00+07:00")) / 3600000) : 0;
        if (!(now >= 0 && now < hours)) now = 0;
        slider.value = String(now);
        setHour(now);
        paintBands();
      }
    });
    function stamp(h) {
      if (!start) return "";
      var iso = new Date(Date.parse(start + ":00Z") + h * 3600000).toISOString().slice(0, 16);
      return M.dayCompact(iso) + ", " + M.clock(iso) + " WIB";
    }
    function setHour(h) { gmap.set(h); when.textContent = stamp(h); }
    slider.addEventListener("input", function () { setHour(+slider.value); });
    function paintBands() {
      var host = document.getElementById("gis-bands");
      host.innerHTML = "";
      gmap.bands(2.5).forEach(function (b) {
        var s = document.createElement("span");
        s.innerHTML = '<i class="gk-sw"></i>';
        s.firstChild.style.background = b.colour;
        s.appendChild(document.createTextNode(b.label));
        host.appendChild(s);
      });
    }
    function pick(code) {
      var p = portBy[code]; if (!p) return;
      gmap.focus = p;
      list.querySelectorAll("button").forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-port") === code)); });
      gmap.set(+slider.value);
    }
    list.addEventListener("click", function (e) { var b = e.target.closest("button[data-port]"); if (b) pick(b.getAttribute("data-port")); });
    gisCanvas.addEventListener("click", function (e) {
      var r = gisCanvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, best = null, bd = 34;
      gisData.forEach(function (p) { var d = Math.hypot(gmap.x(p.lon) - x, gmap.y(p.lat) - y); if (d < bd) { bd = d; best = p; } });
      if (best) pick(best.code);
    });
  }

  // --------------------------------------------------------------- proof
  var pick = document.querySelector(".proof-pick");
  var proofHost = document.getElementById("proof-strip");
  if (pick && proofHost) {
    var verdict = document.getElementById("proof-verdict");
    var source = document.getElementById("proof-source");
    var pstrip = new window.MercuReplay(proofHost, { compact: true, label: "Garis waktu kejadian yang dipilih" });

    function judge(snap) {
      var hs = snap.boat.hours, inc = snap.incident;
      if (!inc) return "";
      var at = indexOf(hs, inc.at);
      var dayHours = hs.filter(function (h) { return h.at.slice(0, 10) === inc.day; });
      var bad = dayHours.filter(function (h) { return h.level !== "aman"; }).length;
      var first = -1;
      for (var k = 0; k < hs.length; k++) if (hs[k].level === "bahaya") { first = k; break; }
      var when = inc.at ? M.dayCompact(inc.at) + " " + M.clock(inc.at) : M.dayCompact(inc.day + "T00:00");
      if (bad === 0) {
        return "<strong>Meleset.</strong> Mercu menyebut aman sepanjang hari kejadian (" + when + "). Laut regional di bawah batas perahu; penyebabnya tidak terlihat oleh model wilayah.";
      }
      var out = "<strong>Mercu menandai " + bad + " dari " + dayHours.length + " jam</strong> pada hari kejadian sebagai tidak aman.";
      if (first >= 0 && at > first) {
        out += " Bahaya pertama muncul " + (at - first) + " jam sebelum kejadian " + M.clock(inc.at) + ".";
      }
      return out;
    }
    function choose(id) {
      var snap = readJSON("proof-" + id);
      if (!snap) return;
      pick.querySelectorAll("button").forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-demo") === id)); });
      var d = stripData(snap);
      var at = indexOf(d.hours, d.incidentAt);
      pstrip.setData(d, at >= 0 ? at : 0);
      verdict.innerHTML = judge(snap);
      source.textContent = snap.incident ? snap.incident.summary + " Sumber: " + snap.incident.source + "." : "";
    }
    pick.addEventListener("click", function (e) {
      var b = e.target.closest("button[data-demo]");
      if (b) choose(b.getAttribute("data-demo"));
    });
    var firstBtn = pick.querySelector("button[data-demo]");
    if (firstBtn) choose(firstBtn.getAttribute("data-demo"));
  }
})();
