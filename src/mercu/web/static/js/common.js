/* Shared helpers: Indonesian formatting, clipboard, offline state, service worker. */
(function () {
  "use strict";
  var DAYS = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
  var TZ = { "Asia/Jakarta": "WIB", "Asia/Makassar": "WITA", "Asia/Jayapura": "WIT" };
  var COMPASS = ["utara", "timur laut", "timur", "tenggara", "selatan", "barat daya", "barat", "barat laut"];
  var WORD = { aman: "Aman", waspada: "Waspada", bahaya: "Bahaya" };

  // Snapshot hours are naive local times ("2025-08-04T18:00:00"); keep them
  // as plain parts so the browser's own time zone never shifts them.
  function parts(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(iso);
    if (!m) return null;
    var y = +m[1], mo = +m[2], d = +m[3];
    var wd = new Date(Date.UTC(y, mo - 1, d)).getUTCDay();
    return { y: y, mo: mo, d: d, h: +m[4], mi: +m[5], wd: wd };
  }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function clock(iso) { var p = parts(iso); return p ? pad(p.h) + "." + pad(p.mi) : ""; }
  function dayShort(iso) { var p = parts(iso); return p ? DAYS[p.wd] + ", " + p.d + " " + MONTHS[p.mo - 1] + " " + p.y : ""; }
  function dayCompact(iso) { var p = parts(iso); return p ? DAYS[p.wd] + " " + p.d + " " + MONTHS[p.mo - 1] : ""; }
  function num(x, digits) {
    if (x == null || isNaN(x)) return "–";
    return Number(x).toFixed(digits == null ? 1 : digits).replace(".", ",");
  }
  function pct(p) { return Math.round(p * 100) + "%"; }
  function compass(deg) { return COMPASS[Math.round(((deg % 360) + 360) % 360 / 45) % 8]; }
  function tz(name) { return TZ[name] || name; }

  // Issued time in the port's clock. Snapshots carry an aware ISO string.
  function issuedLocal(snap) {
    try {
      var d = new Date(snap.issued_at);
      var f = new Intl.DateTimeFormat("en-CA", {
        timeZone: snap.timezone, year: "numeric", month: "2-digit", day: "2-digit",
        hour: "2-digit", minute: "2-digit", hour12: false
      }).formatToParts(d);
      var o = {};
      f.forEach(function (x) { o[x.type] = x.value; });
      var h = o.hour === "24" ? "00" : o.hour;
      return o.year + "-" + o.month + "-" + o.day + "T" + h + ":" + o.minute + ":00";
    } catch (e) {
      return String(snap.issued_at).slice(0, 19);
    }
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    return new Promise(function (resolve, reject) {
      var ta = document.createElement("textarea");
      ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy") ? resolve() : reject(new Error("copy failed")); }
      catch (e) { reject(e); }
      finally { document.body.removeChild(ta); }
    });
  }

  var store = {
    get: function (k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { window.localStorage.setItem(k, v); } catch (e) { /* private mode */ } }
  };

  function reducedMotion() {
    return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  function range(a, b) {
    var x = num(a, 1), y = num(b, 1);
    return x === y ? x : x + "–" + y;
  }
  function figs(h) {
    return "Gelombang " + range(h.hs_p50, h.hs_p90) + " m · angin " +
      Math.round(h.wind_p50) + " knot dari " + compass(h.wind_dir_deg);
  }

  window.Mercu = {
    figs: figs, range: range, parts: parts, clock: clock, dayShort: dayShort, dayCompact: dayCompact, num: num, pct: pct,
    compass: compass, tz: tz, word: WORD, issuedLocal: issuedLocal, copyText: copyText,
    store: store, reducedMotion: reducedMotion,
    colors: { aman: "#2E7D32", waspada: "#E0A100", bahaya: "#C62828" },
    inks: { aman: "#2E7D32", waspada: "#7A5600", bahaya: "#B71C1C" },
    beams: { aman: "#F4B400", waspada: "#E0A100", bahaya: "#C62828" }
  };

  // Offline bar: only shown when it needs attention.
  function syncOnline() {
    var bar = document.getElementById("offline-bar");
    if (bar) bar.hidden = navigator.onLine !== false;
  }
  window.addEventListener("online", syncOnline);
  window.addEventListener("offline", syncOnline);
  syncOnline();

  // Copy buttons: data-copy-target points at an element whose text is copied.
  document.addEventListener("click", function (ev) {
    var btn = ev.target.closest ? ev.target.closest("[data-copy-target]") : null;
    if (!btn) return;
    var src = document.getElementById(btn.getAttribute("data-copy-target"));
    var out = document.getElementById(btn.getAttribute("data-copy-status"));
    if (!src) return;
    var text = "value" in src && src.tagName !== "PRE" ? src.value : src.textContent;
    copyText(text).then(function () {
      if (out) out.textContent = btn.getAttribute("data-copy-ok") || "Tersalin.";
    }, function () {
      if (out) out.textContent = "Tidak bisa menyalin otomatis. Tandai teksnya lalu salin manual.";
    });
  });

  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("/sw.js").catch(function () { /* the app works without it */ });
    });
  }
})();
