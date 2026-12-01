  /* ---------- App install and offline ---------- */
  (function () {
    var panel = document.getElementById("install-panel");
    var btn = document.getElementById("install-btn");
    var msg = document.getElementById("install-msg");
    var deferred = null;
    var standalone = (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) || window.navigator.standalone === true;
    if (standalone && panel) panel.hidden = true;
    window.addEventListener("beforeinstallprompt", function (e) {
      e.preventDefault();
      deferred = e;
      if (btn) btn.hidden = false;
    });
    if (btn) btn.addEventListener("click", function () {
      if (!deferred) return;
      deferred.prompt();
      deferred.userChoice.then(function () { deferred = null; btn.hidden = true; });
    });
    window.addEventListener("appinstalled", function () { if (panel) panel.hidden = true; });
    if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
      navigator.serviceWorker.register("sw.js").then(function () {
        if (msg) msg.textContent = "Works offline after the first visit.";
      }).catch(function () {});
    }
  })();

