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
  // The map, the readout, the ribbon and the 72-hour chart all show the same
  // hour; any of them can move it. In live mode the port and boat can change.
  var hero = readJSON("hero-data");
  var canvas = document.getElementById("hero-map");
  if (hero && canvas) {
    var live = hero.mode === "live";
    var tz = M.tz(hero.timezone);
    var cur = { snap: null, boat: hero.boat.code, hours: hero.boat.hours, limit: hero.boat.wave_limit_m, name: hero.boat.name, views: hero.views };
    var mapPorts = readJSON("map-ports") || [];
    var portOf = function (code) { return mapPorts.filter(function (p) { return p.code === code; })[0] || null; };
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
    var key = document.getElementById("map-key");
    var incAt = live ? -1 : indexOf(cur.hours, hero.incident && hero.incident.at);
    var incSpot = { lon: 106.93, lat: -7.53 };   // off Tegalbuleud, from the news report
    var i = hero.now_idx || 0, timer = null, offset = 0;

    // Live: the hour that is "now" moves on while the page is open.
    function nowIndex() {
      if (!live) return -1;
      return Math.max(0, Math.min(cur.hours.length - 1, Math.floor((Date.now() - Date.parse(hero.issued_at)) / 3600000)));
    }

    // Desktop: Java from Ujung Kulon to Prigi across the map, coast high up,
    // the open ocean below for the readout bar. Phones: west Java only.
    function view(W, H) {
      var west = W >= 700 ? 105.0 : 105.6, span = W >= 700 ? 8.5 : 5.4, k = W / span;
      if (H / k > 6.9) { k = H / 6.9; span = W / k; }
      return { lon: [west, west + span], top: W >= 700 ? -4.6 : -5.3 };
    }
    function drawIncident(ctx, m) {
      if (incAt < 0) return;
      var x = m.x(incSpot.lon), y = m.y(incSpot.lat), near = Math.abs(m.hour - offset - incAt);
      if (near > 6) return;
      ctx.save();
      ctx.fillStyle = "#FFFFFF"; ctx.strokeStyle = "#0B2545"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = "#B71C1C";
      ctx.beginPath(); ctx.moveTo(x - 3, y - 3); ctx.lineTo(x + 3, y + 3); ctx.moveTo(x + 3, y - 3); ctx.lineTo(x - 3, y + 3); ctx.stroke();
      ctx.font = "600 13px 'Hanken Grotesk', system-ui, sans-serif";
      var t = "Dua perahu terbalik, sekitar 22.00", tw = ctx.measureText(t).width;
      ctx.fillStyle = "#0B2545"; ctx.fillRect(x + 12, y - 11, tw + 14, 22);
      ctx.fillStyle = "#FFFFFF"; ctx.fillText(t, x + 19, y + 4);
      ctx.restore();
    }

    var map = window.MercuSeaMap(canvas, {
      base: canvas.getAttribute("data-base"), waves: canvas.getAttribute("data-waves"),
      limit: cur.limit, ports: mapPorts, focus: portOf(hero.port), view: view,
      onFrame: drawIncident,
      onReady: function (m) {
        // The wave field and the forecast may start at different hours.
        if (m.w && m.w.start) offset = Math.round((Date.parse(cur.hours[0].at) - Date.parse(m.w.start)) / 3600000);
        canvas.classList.add("on"); m.set(i + offset);
      }
    });

    function paintKey() {
      var L = cur.limit, b = map.bands(L);
      key.innerHTML = "";
      b.forEach(function (x) {
        var s = document.createElement("span");
        s.innerHTML = "<i></i>";
        s.firstChild.style.background = x.colour;
        s.appendChild(document.createTextNode(x.label));
        key.appendChild(s);
      });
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
      if (from !== "play") map.set(idx + offset);
      R.day.textContent = M.dayCompact(h.at);
      R.clock.textContent = M.clock(h.at);
      R.now.textContent = live && idx === nowIndex() ? ", sekarang" : "";
      R.level.textContent = M.word[h.level];
      R.level.className = "ro-level lv-" + h.level;
      R.hs.textContent = M.range(h.hs_p50, h.hs_p90) + " m";
      if (R.lim) R.lim.textContent = M.num(cur.limit, 1) + " m";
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
      var b = snap.boats[boat];
      cur = { snap: snap, boat: boat, hours: b.hours, limit: b.wave_limit_m, name: b.name, views: snap.views };
      map.focus = portOf(snap.port);
      map.setLimit(cur.limit);
      paintKey(); paintRibbon();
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
    function pause() { if (timer) { cancelAnimationFrame(timer); timer = null; } setBtn(false); }
    // Playback moves the field smoothly between hours: about 4 hours a second.
    function play(until) {
      pause();
      if (i >= cur.hours.length - 1) i = 0;
      setBtn(true);
      var t = i, last = performance.now();
      (function step(now) {
        t += (now - last) / 250; last = now;
        if (t >= until) { show(until); pause(); return; }
        map.set(t + offset);
        if (Math.floor(t) !== i) show(Math.floor(t), "play");
        timer = requestAnimationFrame(step);
      })(last);
    }
    playBtn.addEventListener("click", function () { timer ? pause() : play(cur.hours.length - 1); });

    paintKey();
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
