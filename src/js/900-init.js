  load();
  buildPlay();
  buildKeys(); beatBuild(); buildStudio(); buildGuide();
  buildLessons();
  buildTools();
  buildAcademy();
  buildLearn();
  buildSongs();
  buildEar();
  buildPages();
  showView("learn");
  (function () {
    var sp = document.getElementById("splash"), t0 = window.__splashT0 || Date.now();
    if (!sp) return;
    var wait = Math.max(0, 1500 - (Date.now() - t0));
    setTimeout(function () {
      sp.classList.add("hide");
      setTimeout(function () { if (sp.parentNode) sp.parentNode.removeChild(sp); }, 600);
    }, wait);
  })();
