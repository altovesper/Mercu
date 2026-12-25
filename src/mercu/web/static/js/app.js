/* The fisher's screen: pickers, decision card, scene, tide strip, hour sheet. */
(function () {
  "use strict";
  var M = window.Mercu;
  var root = document.getElementById("app");
  if (!root) return;

  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) {
    return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  };
  var ICON_ALERT = '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>';
  var ICON_SEND = '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z"/><path d="m21.854 2.147-10.94 10.939"/></svg>';
  var ICON_RETRY = '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/></svg>';

  var state = {
    source: root.dataset.source || "terkini",
    port: root.dataset.port || "pelabuhanratu",
    boat: root.dataset.boat || "jukung",
    demo: root.dataset.demo || "",
    snap: null,
    i: 0
  };
  try { state.snap = JSON.parse(($("app-data") || {}).textContent || "null"); } catch (e) { state.snap = null; }

  var els = {
    decision: $("decision"), body: $("decision-body"), chart: $("band-chart"), now: $("scene-now"), hello: document.querySelector('[data-k="hello"]'), days: $("days"), daysPanel: $("days-panel"), note: $("data-note"),
    scene: $("app-scene"), stripPanel: $("strip-panel"), stripSub: $("strip-sub"),
    replay: $("replay-info"), port: $("pick-port"), boat: $("pick-boat"), demo: $("pick-demo"),
    sheet: $("sheet"), sheetBody: $("sheet-body"), sheetTitle: $("sheet-title")
  };
  var scene = new window.MercuScene(els.scene.querySelector("canvas"), { light: els.scene.getAttribute("data-light"), mirror: true, sweep: true });
  var readout = {
    when: els.now.querySelector('[data-r="when"]'),
    level: els.now.querySelector('[data-r="level"]')
  };
  var line = {
    when: document.querySelector('[data-h="when"]'),
    lvl: document.querySelector('[data-h="lvl"]'),
    figs: document.querySelector('[data-h="figs"]')
  };
  var strip = new window.MercuStrip($("app-strip"), {
    compact: true,
    onSelect: function (i) { state.i = i; showHour(); },
    onActivate: function (i) { state.i = i; showHour(); openSheet(); }
  });

  function boat() { return state.snap && state.snap.boats[state.boat]; }
  function tz() { return state.snap ? M.tz(state.snap.timezone) : ""; }

  // ------------------------------------------------------------ persistence
  function persist() {
    M.store.set("mercu.port", state.port);
    M.store.set("mercu.boat", state.boat);
    document.cookie = "mercu_pref=" + state.port + "|" + state.boat + "; path=/; max-age=31536000; SameSite=Lax";
    var q = state.source === "ulang"
      ? "?sumber=ulang&demo=" + encodeURIComponent(state.demo) + "&perahu=" + state.boat
      : "?pelabuhan=" + state.port + "&perahu=" + state.boat;
    try { history.replaceState(null, "", "/app" + q); } catch (e) { /* file or sandbox */ }
  }

  // A greeting by the port's own clock: subuh, pagi, siang, sore, malam.
  function greet(timezone) {
    if (!els.hello) return;
    var h = new Date().getHours();
    try {
      h = parseInt(new Intl.DateTimeFormat("en-GB", { timeZone: timezone, hour: "2-digit", hour12: false }).format(new Date()), 10) % 24;
    } catch (e) { /* keep the device clock */ }
    var part = h >= 3 && h < 5 ? "subuh" : h >= 5 && h < 11 ? "pagi" : h >= 11 && h < 15 ? "siang" : h >= 15 && h < 18 ? "sore" : "malam";
    els.hello.textContent = "Selamat " + part + ", Bapak/Ibu.";
  }
  function bandClass(tone) { return "band band-app" + (tone ? " tone-" + tone : ""); }

  // ---------------------------------------------------------------- render
  // The chart band, corner labels and lantern rhythm belong to the port.
  function renderPlace() {
    var s = state.snap, pl = s.place || {};
    var name = document.querySelector('[data-k="port-name"]');
    var pos = document.querySelector('[data-k="port-pos"]');
    var light = document.querySelector('[data-k="light"]');
    if (name) name.textContent = s.name;
    if (pos && pl.lat) pos.textContent = pl.lat + "  " + pl.lon;
    if (light && pl.light) light.textContent = pl.light;
    if (pl.light) { scene.setLight(pl.light); els.scene.setAttribute("data-light", pl.light); }
    if (s.timezone) greet(s.timezone);
    var code = s.port;
    if (els.chart && code && els.chart.getAttribute("data-port") !== code) {
      els.chart.setAttribute("data-port", code);
      fetch("/peta/" + encodeURIComponent(code) + ".svg?w=1440&h=640&malam=1").then(function (r) {
        return r.ok ? r.text() : "";
      }).then(function (svg) {
        if (svg && els.chart.getAttribute("data-port") === code) els.chart.innerHTML = svg;
      }).catch(function () { /* keep the previous contours */ });
    }
  }

  function renderDecision() {
    var v = state.snap.views[state.boat], dec = v.decision;
    els.decision.className = bandClass(dec.tone);
    var say = dec.tone === "waspada" || dec.tone === "bahaya" ? ' lv-' + dec.tone : "";
    els.body.innerHTML =
      '<p class="greet">' + esc(dec.heading.replace("Bapak/Ibu, untuk", "Untuk")) + "</p>" +
      '<p class="say' + say + '">' + esc(dec.sentence) + "</p>" +
      (dec.follow ? '<p class="follow">' + esc(dec.follow) + "</p>" : "") +
      (state.source === "ulang" ? "" :
        '<div class="btn-row"><a class="btn btn-beam" href="/pulang?pelabuhan=' + esc(state.port) + "&amp;perahu=" + esc(state.boat) + '">' + ICON_SEND + "Saya berangkat</a></div>") +
      '<p class="notice">' + ICON_ALERT + '<span><strong>Peringatan BMKG dan syahbandar selalu didahulukan.</strong> Prakiraan bisa salah. "Aman" artinya laut di wilayah ini di bawah batas perahu, bukan jaminan perjalanan selamat.</span></p>';
    els.days.innerHTML = v.days.map(function (r) {
      return '<li><span class="d">' + esc(r.label) + "<small>" + esc(r.date) + "</small></span><span class=\"n\">" + esc(r.note) +
        '</span><span class="lvl' + (r.level ? " lv-" + r.level : "") + '">' + (r.level ? M.word[r.level] : "–") + "</span></li>";
    }).join("");
  }

  function renderNote() {
    var s = state.snap;
    if (s.replay) {
      els.note.textContent = "Putar ulang " + s.name + ". Model hanya dilatih dengan data sebelum " + M.dayShort(s.replay.date + "T00:00") + ".";
      return;
    }
    var text = "Prakiraan dibuat " + s.issued_text + ". Diperbarui tiap 6 jam.";
    var age = (Date.now() - new Date(s.issued_at).getTime()) / 3600000;
    if (age > 12) text = "Prakiraan ini dibuat " + s.issued_text + ", sudah " + Math.round(age) + " jam lalu. Angkanya bisa usang; cek juga BMKG.";
    els.note.textContent = text;
  }

  function render() {
    var s = state.snap, b = boat();
    els.daysPanel.hidden = false; els.scene.hidden = false; els.stripPanel.hidden = false; els.now.hidden = false;
    renderPlace();
    renderDecision();
    renderNote();
    els.stripSub.textContent = b.name;
    document.querySelector('[data-k="obs"]').hidden = !s.replay;
    document.querySelector('[data-k="inc"]').hidden = !(s.incident && s.incident.at);
    if (s.incident) {
      els.replay.hidden = false;
      els.replay.querySelector('[data-k="inc-text"]').textContent = s.incident.summary + " (" + s.incident.source + ")";
    } else {
      els.replay.hidden = true;
    }
    state.i = Math.min(state.i, b.hours.length - 1);
    strip.setData({
      hours: b.hours, limit: b.wave_limit_m, boatName: b.name,
      incidentAt: s.incident ? s.incident.at : null, tz: tz()
    }, state.i);
    showHour();
  }

  function showHour() {
    var b = boat();
    if (!b) return;
    var h = b.hours[state.i];
    if (!h) return;
    scene.set(h, b.wave_limit_m);
    var when = M.dayCompact(h.at) + ", " + M.clock(h.at) + " " + tz();
    readout.when.textContent = when;
    readout.level.textContent = M.word[h.level];
    readout.level.className = "level lv-" + h.level;
    line.when.textContent = when;
    line.lvl.textContent = M.word[h.level] + " · peluang " + M.pct(h.p_danger);
    line.lvl.className = "lvl lv-" + h.level;
    line.figs.textContent = M.figs(h);
  }

  function skeleton() {
    var tpl = $("tpl-skeleton");
    els.decision.className = bandClass("");
    els.body.innerHTML = tpl ? tpl.innerHTML : "";
    els.days.innerHTML = '<li aria-hidden="true"><div class="skel skel-line"></div><div class="skel skel-line"></div><div></div></li>' +
      '<li aria-hidden="true"><div class="skel skel-line"></div><div class="skel skel-line"></div><div></div></li>';
    els.decision.setAttribute("aria-busy", "true");
  }

  function emptyLive() {
    els.decision.className = bandClass("");
    var nm = document.querySelector('[data-k="port-name"]');
    if (nm) nm.textContent = els.port.options[els.port.selectedIndex].text;
    els.body.innerHTML =
      '<div class="empty">' +
      "<h2>Prakiraan terkini belum tersedia.</h2>" +
      "<p>Server ini belum menyimpan prakiraan untuk pelabuhan ini. Prakiraan biasanya diperbarui tiap 6 jam. Sementara itu, lihat putar ulang kejadian nyata.</p>" +
      '<button class="btn btn-beam" type="button" data-source="ulang">Putar ulang kejadian</button></div>';
    hideData();
  }

  function failed(msg) {
    els.decision.className = bandClass("err");
    els.body.innerHTML =
      '<div class="empty"><h2>Prakiraan tidak bisa dimuat.</h2><p>' + esc(msg) + "</p>" +
      '<button class="btn btn-beam" type="button" id="retry">' + ICON_RETRY + "Coba lagi</button></div>";
    hideData();
    $("retry").addEventListener("click", load);
  }

  function hideData() {
    els.daysPanel.hidden = true; els.scene.hidden = true; els.now.hidden = true; els.stripPanel.hidden = true; els.replay.hidden = true;
    els.note.textContent = "";
    els.decision.removeAttribute("aria-busy");
  }

  // ------------------------------------------------------------------ load
  var seq = 0;
  function load() {
    var my = ++seq;
    persist();
    skeleton();
    var url = state.source === "ulang"
      ? "/api/snapshot?sumber=ulang&demo=" + encodeURIComponent(state.demo)
      : "/api/snapshot?sumber=terkini&pelabuhan=" + encodeURIComponent(state.port);
    fetch(url, { headers: { Accept: "application/json" } }).then(function (res) {
      return res.json().then(function (body) { return { ok: res.ok, status: res.status, body: body }; });
    }).then(function (r) {
      if (my !== seq) return;
      els.decision.removeAttribute("aria-busy");
      if (r.status === 404 && state.source === "terkini") { state.snap = null; emptyLive(); return; }
      if (!r.ok) { failed(r.body && r.body.error ? r.body.error + " Coba pilih yang lain." : "Server menjawab dengan galat. Coba lagi sebentar lagi."); return; }
      state.snap = r.body;
      if (state.source === "ulang") state.demo = r.body.demo_id || state.demo;
      state.i = 0;
      render();
    }).catch(function () {
      if (my !== seq) return;
      failed(navigator.onLine === false
        ? "Ponsel sedang luring dan prakiraan ini belum pernah tersimpan. Sambungkan internet lalu coba lagi."
        : "Sambungan ke server terputus. Periksa sinyal lalu coba lagi.");
    });
  }

  function setSource(src) {
    if (src === state.source) return;
    state.source = src;
    document.querySelectorAll(".seg [data-source]").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.getAttribute("data-source") === src));
    });
    document.querySelectorAll("[data-for]").forEach(function (f) { f.hidden = f.getAttribute("data-for") !== src; });
    if (src === "ulang" && !state.demo) state.demo = els.demo.value;
    load();
  }

  // ----------------------------------------------------------------- sheet
  function openSheet() {
    var b = boat();
    if (!b) return;
    var h = b.hours[state.i];
    els.sheetTitle.innerHTML = esc(M.dayShort(h.at)) + ', <span class="mono">' + M.clock(h.at) + "</span> " + esc(tz());
    var limit = b.wave_limit_m;
    var obs = "";
    if (h.observed_hs != null) {
      var over = h.observed_hs > limit;
      obs = '<div class="truth"><p class="label">Yang terjadi menurut ERA5</p><p>Gelombang <span class="mono">' + M.num(h.observed_hs, 2) +
        " m</span>, angin <span class=\"mono\">" + Math.round(h.observed_wind) + " knot</span>. " +
        (over ? '<strong class="lv-bahaya">Di atas batas ' + esc(b.name.toLowerCase()) + ".</strong>" : "Di bawah batas " + esc(b.name.toLowerCase()) + ".") + "</p></div>";
    }
    var reasons = h.reasons && h.reasons.length
      ? '<div><p class="label">Alasan</p><ul class="reasons">' + h.reasons.map(function (r) { return "<li>" + esc(r) + "</li>"; }).join("") + "</ul></div>"
      : '<p class="muted">Gelombang dan angin diperkirakan di bawah batas ' + esc(b.name.toLowerCase()) + ".</p>";
    var rot = (h.wind_dir_deg + 180) % 360;
    els.sheetBody.innerHTML =
      '<div><p class="label">' + esc(b.name) + ", " + esc(state.snap.name) + '</p><p class="level-big lv-' + h.level + '">' + M.word[h.level] + "</p></div>" +
      '<dl class="facts">' +
      "<div><dt>Peluang melewati batas</dt><dd>" + M.pct(h.p_danger) + "<small>gelombang " + M.pct(h.p_wave) + ", angin " + M.pct(h.p_wind) + "</small></dd></div>" +
      "<div><dt>Gelombang p50–p90</dt><dd>" + M.range(h.hs_p50, h.hs_p90) + " m<small>batas " + M.num(limit, 2) + " m</small></dd></div>" +
      '<div><dt>Angin</dt><dd><span style="display:inline-flex;align-items:center;gap:6px">' + Math.round(h.wind_p50) + ' knot<svg class="icon" aria-hidden="true" style="transform:rotate(' + rot + 'deg)" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 7-7 7 7"/><path d="M12 19V5"/></svg></span><small>dari ' + M.compass(h.wind_dir_deg) + ", batas " + Math.round(b.wind_limit_kt) + " knot</small></dd></div>" +
      "<div><dt>Periode gelombang</dt><dd>" + M.num(h.wave_period_s, 1) + " detik<small>" + (h.wave_period_s >= 12 ? "alun panjang" : h.wave_period_s >= 8 ? "sedang" : "pendek dan rapat") + "</small></dd></div>" +
      "</dl>" + reasons + obs +
      '<p class="notice">' + ICON_ALERT + "<span>Prakiraan bisa salah. Ikuti juga peringatan BMKG dan syahbandar.</span></p>";
    if (typeof els.sheet.showModal === "function") els.sheet.showModal();
    else els.sheet.setAttribute("open", "");
  }
  function closeSheet() {
    if (typeof els.sheet.close === "function") els.sheet.close(); else els.sheet.removeAttribute("open");
  }
  $("sheet-close").addEventListener("click", closeSheet);
  els.sheet.addEventListener("click", function (e) { if (e.target === els.sheet) closeSheet(); });
  els.sheet.addEventListener("close", function () { $("app-strip").focus(); });
  $("open-sheet").addEventListener("click", openSheet);

  // ---------------------------------------------------------------- events
  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-source]");
    if (b && root.contains(b)) setSource(b.getAttribute("data-source"));
  });
  els.port.addEventListener("change", function () { state.port = els.port.value; load(); });
  els.demo.addEventListener("change", function () { state.demo = els.demo.value; load(); });
  els.boat.addEventListener("change", function () {
    state.boat = els.boat.value;
    if (state.snap && state.snap.boats[state.boat]) { persist(); render(); } else load();
  });

  // ------------------------------------------------------------------ boot
  // The server rendered with the cookie; localStorage is the fisher's own
  // memory, so it wins when the URL did not ask for something specific.
  var explicit = /[?&](pelabuhan|perahu|sumber|demo)=/.test(location.search);
  var savedPort = M.store.get("mercu.port"), savedBoat = M.store.get("mercu.boat");
  var needLoad = false;
  if (!explicit) {
    if (savedBoat && savedBoat !== state.boat && els.boat.querySelector('option[value="' + savedBoat + '"]')) { state.boat = savedBoat; els.boat.value = savedBoat; }
    if (savedPort && savedPort !== state.port && state.source === "terkini" && els.port.querySelector('option[value="' + savedPort + '"]')) {
      state.port = savedPort; els.port.value = savedPort; needLoad = true;
    }
  }
  if (needLoad) load();
  else if (state.snap) { persist(); render(); }
  else persist();
})();
