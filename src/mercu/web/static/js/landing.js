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
  var hero = readJSON("hero-data");
  var host = document.getElementById("hero-scene");
  if (hero && host) {
    var tz = M.tz(hero.timezone);
    var hours = hero.boat.hours;
    var scene = new window.MercuScene(host.querySelector("canvas"), { light: host.getAttribute("data-light"), mirror: true });
    var now = document.getElementById("hero-now");
    var r = {
      when: now.querySelector('[data-r="when"]'),
      level: now.querySelector('[data-r="level"]'),
      figs: now.querySelector('[data-r="figs"]')
    };
    var playBtn = document.getElementById("hero-play");
    var timer = null, i = 0, played = false;
    var stopAt = indexOf(hours, hero.incident && hero.incident.at);
    if (stopAt < 0) stopAt = hours.length - 1;

    function show(idx) {
      var h = hours[idx];
      if (!h) return;
      scene.set(h, hero.boat.wave_limit_m);
      r.when.textContent = M.dayCompact(h.at) + ", " + M.clock(h.at) + " " + tz;
      r.level.textContent = M.word[h.level];
      r.level.className = "level lv-" + h.level;
      r.figs.textContent = M.figs(h);
    }
    var strip = new window.MercuStrip(document.getElementById("hero-strip"), {
      onSelect: function (idx) { i = idx; show(idx); },
      onInteract: function () { pause(); },
      label: "Garis waktu putar ulang Pelabuhanratu. Geser atau pakai tombol panah untuk memilih jam."
    });
    strip.setData(stripData(hero), 0);
    show(0);

    function setBtn(playing) {
      playBtn.innerHTML = playing
        ? '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="14" y="3" width="5" height="18" rx="1"/><rect x="5" y="3" width="5" height="18" rx="1"/></svg>'
        : '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z"/></svg>';
      playBtn.setAttribute("aria-label", playing ? "Jeda putar ulang" : "Putar ulang 72 jam");
    }
    function pause() { if (timer) { clearInterval(timer); timer = null; } setBtn(false); }
    function play(until) {
      pause();
      if (i >= hours.length - 1) i = 0;
      setBtn(true);
      timer = setInterval(function () {
        if (i >= until) { pause(); return; }
        strip.select(i + 1);
      }, 340);
    }
    playBtn.addEventListener("click", function () { timer ? pause() : play(hours.length - 1); });

    // Auto-play once, slowly, up to the incident hour, when the hero is seen.
    if (!M.reducedMotion() && window.IntersectionObserver) {
      var io = new IntersectionObserver(function (entries) {
        if (entries[0].isIntersecting && !played) {
          played = true;
          io.disconnect();
          setTimeout(function () { if (i === 0) play(stopAt); }, 700);
        }
      }, { threshold: 0.5 });
      io.observe(host);
    }
  }

  // --------------------------------------------------------------- proof
  var pick = document.querySelector(".proof-pick");
  var proofHost = document.getElementById("proof-strip");
  if (pick && proofHost) {
    var verdict = document.getElementById("proof-verdict");
    var source = document.getElementById("proof-source");
    var pstrip = new window.MercuStrip(proofHost, { compact: true, label: "Garis waktu kejadian yang dipilih" });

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
