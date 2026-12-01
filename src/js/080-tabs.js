  /* ---------- Navigation (Learn, Play, Tools, Me) and the colour theme ---------- */
  var VIEWS = ["learn", "songs", "play", "tools", "me"];
  function showView(name) {
    if (VIEWS.indexOf(name) < 0) name = "learn";
    VIEWS.forEach(function (v) {
      document.getElementById("view-" + v).hidden = v !== name;
      document.getElementById("tab-" + v).setAttribute("aria-selected", v === name ? "true" : "false");
    });
    document.body.setAttribute("data-view", name);
    try { window.scrollTo(0, 0); } catch (e) {}
  }
  VIEWS.forEach(function (g) {
    document.getElementById("tab-" + g).addEventListener("click", function () { showView(g); });
  });

  var THEME_KEY = "yobeat-theme", THEMES = ["", "light", "dark"], THEME_LABELS = ["Auto", "Light", "Dark"];
  function themeGet() {
    try { return Math.max(0, THEMES.indexOf(localStorage.getItem(THEME_KEY) || "")); } catch (e) { return 0; }
  }
  function themeSet(i) {
    var root = document.documentElement;
    if (THEMES[i]) root.setAttribute("data-theme", THEMES[i]); else root.removeAttribute("data-theme");
    try { localStorage.setItem(THEME_KEY, THEMES[i]); } catch (e) {}
  }
  themeSet(themeGet());
