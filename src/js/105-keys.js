  /* ---------- Computer keyboard: the whole piano, guitar chords and frets, and letters printed on the keys ----------
     Piano: two rows like music software. The lower row (Z to /) plays one octave and the upper row (Q to ]) the next one up;
     the row above each (S D F G H J K L and 2 3 4 5 6 7 8 9 0 - =) plays the black keys that sit between them.
     In a lesson the layout starts at the lesson's lowest note, so every note it asks for can be reached.
     Guitar: 1 to 0 strum the chords; the Q, A and Z rows are the frets of three strings, and Shift swaps to the other three. */
  var KB_P = {
    low: ["KeyZ", "KeyX", "KeyC", "KeyV", "KeyB", "KeyN", "KeyM", "Comma", "Period", "Slash"],
    lowB: ["KeyS", "KeyD", "KeyF", "KeyG", "KeyH", "KeyJ", "KeyK", "KeyL", "Semicolon"],
    up: ["KeyQ", "KeyW", "KeyE", "KeyR", "KeyT", "KeyY", "KeyU", "KeyI", "KeyO", "KeyP", "BracketLeft", "BracketRight"],
    upB: ["Digit2", "Digit3", "Digit4", "Digit5", "Digit6", "Digit7", "Digit8", "Digit9", "Digit0", "Minus", "Equal"]
  };
  var KB_G = [["KeyQ", "KeyW", "KeyE", "KeyR", "KeyT", "KeyY", "KeyU", "KeyI"], ["KeyA", "KeyS", "KeyD", "KeyF", "KeyG", "KeyH", "KeyJ", "KeyK"], ["KeyZ", "KeyX", "KeyC", "KeyV", "KeyB", "KeyN", "KeyM", "Comma"]];
  var KB_CH = ["Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6", "Digit7", "Digit8", "Digit9", "Digit0"];
  var KB_HIGH = [5, 4, 3], KB_LOWS = [2, 1, 0], kbLayout = null;

  function kbLabel(code) {
    var fb = /^Key([A-Z])$/.exec(code);
    if (kbLayout && kbLayout.get && kbLayout.get(code)) return String(kbLayout.get(code)).toUpperCase();
    if (fb) return fb[1];
    if (/^Digit\d$/.test(code)) return code.slice(5);
    return { Comma: ",", Period: ".", Slash: "/", Semicolon: ";", BracketLeft: "[", BracketRight: "]", Minus: "-", Equal: "=" }[code] || "";
  }
  function kbWhiteIdx(m) {
    var o = Math.floor((m - P_LO) / 12), r = (m - P_LO) % 12, i, w = 0;
    for (i = 0; i < 7; i++) if (WSEM[i] <= r) w = i;
    return 7 * o + w;
  }
  function kbAnchor() {
    var a = Math.floor((PL.start + PL.vis / 2 - 9) / 7) * 7 + 7 * (PL.kbo || 0);
    if (LS.on && LS.lesson && LS.lesson.inst === "piano") {
      var lo = 1e9, hi = -1;
      LS.events.forEach(function (e) { if (e.kind !== "n") return; var w = kbWhiteIdx(e.key); if (w < lo) lo = w; if (w > hi) hi = w; });
      if (hi >= 0) { var ca = Math.floor(lo / 7) * 7; a = hi <= ca + 18 ? ca : lo; }
    }
    return plClamp(a, 0, Math.max(0, N_WHITE - 19));
  }
  function kbPianoMap() {
    var a = kbAnchor(), byCode = {}, byMidi = {};
    function row(whites, blacks, base, label) {
      whites.forEach(function (code, i) {
        var w = base + i;
        if (w >= N_WHITE) return;
        byCode[code] = whiteMidi(w); if (label || byMidi[whiteMidi(w)] === undefined) byMidi[whiteMidi(w)] = code;
        if (i < blacks.length && hasBlack(w)) { byCode[blacks[i]] = whiteMidi(w) + 1; if (label || byMidi[whiteMidi(w) + 1] === undefined) byMidi[whiteMidi(w) + 1] = blacks[i]; }
      });
    }
    row(KB_P.up, KB_P.upB, a + 7, false);
    row(KB_P.low, KB_P.lowB, a, true);
    return { byCode: byCode, byMidi: byMidi };
  }
  /* Which three strings the plain letter keys play: the lower three when a tab lesson only uses those. */
  function kbGuitarLowDefault() {
    if (!(LS.on && LS.tab)) return false;
    var lo = 0, hi = 0;
    LS.events.forEach(function (e) { if (e.kind === "f") { if (Number(e.key.split("-")[0]) <= 2) lo++; else hi++; } });
    return lo > hi;
  }
  function kbGuitarStrings() { var lowDef = kbGuitarLowDefault(); return { def: lowDef ? KB_LOWS : KB_HIGH, alt: lowDef ? KB_HIGH : KB_LOWS }; }

  /* What key reaches a lesson event, or null. The reachability test uses this. */
  function kbReach(kind, key) {
    var i;
    if (kind === "n") return PL.mode === "piano" ? (kbPianoMap().byMidi[key] || (kbPianoMap().byMidi[key - 12] ? "Shift+" + kbPianoMap().byMidi[key - 12] : null)) : null;
    if (kind === "c") {
      var ch = plEl.chords ? plEl.chords.children : [];
      for (i = 0; i < ch.length && i < KB_CH.length; i++) if (ch[i].getAttribute("data-chord") === key) return KB_CH[i];
      return null;
    }
    if (kind === "f") {
      var q = key.split("-"), str = Number(q[0]), col = Number(q[1]) - PL.fret, g = kbGuitarStrings();
      if (col < 0 || col >= G_VIS) return null;
      if ((i = g.def.indexOf(str)) >= 0) return KB_G[i][col];
      if ((i = g.alt.indexOf(str)) >= 0) return "Shift+" + KB_G[i][col];
    }
    return null;
  }

  /* Letters on the keys. */
  function plKeysPaint() {
    if (!plEl || !plEl.board) return;
    var m, i, el, kc;
    if (PL.mode === "piano") {
      var map = kbPianoMap();
      for (m in plKeys) { el = plKeys[m]; kc = el.querySelector(".kc"); if (kc) kc.textContent = map.byMidi[m] ? kbLabel(map.byMidi[m]) : ""; }
    } else {
      var g = kbGuitarStrings();
      Array.prototype.forEach.call(plEl.board.querySelectorAll(".gc"), function (cell) {
        kc = cell.querySelector(".kc"); if (!kc) return;
        var str = Number(cell.getAttribute("data-str")), col = Number(cell.getAttribute("data-fret")) - PL.fret, r;
        if ((r = g.def.indexOf(str)) >= 0) kc.textContent = kbLabel(KB_G[r][col]);
        else if ((r = g.alt.indexOf(str)) >= 0) kc.textContent = "⇧" + kbLabel(KB_G[r][col]);
        else kc.textContent = "";
      });
      if (plEl.chords) for (i = 0; i < plEl.chords.children.length; i++) { kc = plEl.chords.children[i].querySelector(".kc"); if (kc) kc.textContent = i < KB_CH.length ? kbLabel(KB_CH[i]) : ""; }
    }
    plEl.stage.classList.toggle("pl-kc", !!PL.kc);
  }

  function kbDown(e) {
    if (!PL.open) return;
    if (e.code === "Escape") { if (kbGuideShown()) kbGuideClose(); else closeStage(); return; }
    if (kbGuideShown()) return;
    if (e.target && e.target.tagName === "INPUT") return;
    var tag = e.target && e.target.tagName;
    if (e.ctrlKey || e.metaKey || e.altKey || tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
    var onBtn = tag === "BUTTON", i;
    if (e.code === "Enter" && !onBtn && LS.on) {
      e.preventDefault();
      if (e.repeat) return;
      if (e.shiftKey) { if (!lsEl.hear.disabled) lsEl.hear.click(); }
      else if (!lsEl.res.hidden && !lsEl.next.hidden) lsEl.next.click();
      else lsEl.start.click();
      return;
    }
    if (e.repeat) return;
    if ((e.code === "ArrowUp" || e.code === "ArrowDown") && PL.mode === "piano" && !(LS.on && LS.lesson)) {
      e.preventDefault(); PL.kbo = plClamp((PL.kbo || 0) + (e.code === "ArrowUp" ? 1 : -1), -1, 1); plKeysPaint();
      toast("Keyboard letters: octave " + (PL.kbo > 0 ? "+" : "") + PL.kbo); return;
    }
    if (e.code === "ArrowLeft" || e.code === "ArrowRight") { if (onBtn) return; e.preventDefault(); (e.code === "ArrowLeft" ? plEl.left : plEl.right).click(); return; }
    if (PL.mode === "piano") {
      var m = kbPianoMap().byCode[e.code];
      if (m && e.shiftKey) m += 12;
      if (m && plKeys[m]) { e.preventDefault(); noteOn("k" + e.code, plKeys[m], null); }
      return;
    }
    var ci = KB_CH.indexOf(e.code);
    if (ci >= 0) {
      var btn = plEl.chords.children[ci];
      if (btn) { e.preventDefault(); btn.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, cancelable: true })); btn.classList.add("hit"); setTimeout(function () { btn.classList.remove("hit"); }, 140); }
      return;
    }
    if (e.code === "Space" && !onBtn) {
      var last = PL.lastChord && plEl.chords.querySelector('[data-chord="' + PL.lastChord + '"]');
      if (last) { e.preventDefault(); last.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, cancelable: true })); last.classList.add("hit"); setTimeout(function () { last.classList.remove("hit"); }, 140); }
      return;
    }
    for (i = 0; i < KB_G.length; i++) {
      var col = KB_G[i].indexOf(e.code);
      if (col < 0) continue;
      var g = kbGuitarStrings(), str = (e.shiftKey ? g.alt : g.def)[i], cell = plEl.board.querySelector('.gc[data-str="' + str + '"][data-fret="' + (PL.fret + col) + '"]');
      if (cell) { e.preventDefault(); noteOn("k" + e.code, cell, null); }
      return;
    }
  }

  /* ---------- Keyboard guide: a picture of which keys play what, opened from the keyboard button ---------- */
  var kbGuideEl = null;
  var KB_WH = ["C", "D", "E", "F", "G", "A", "B"], KB_BLK = [1, 1, 0, 1, 1, 1, 0];
  function kbMini(whites, blacks, title, sub) {
    var h = "<div class=\"kgm\"><b>" + title + "</b><small>" + sub + "</small><div class=\"kgk\" style=\"--n:" + whites.length + "\">";
    whites.forEach(function (c, i) {
      h += "<span class=\"kw\" style=\"left:" + (i * 100 / whites.length) + "%;width:" + (100 / whites.length) + "%\"><i>" + kbLabel(c) + "</i><em>" + KB_WH[i % 7] + "</em></span>";
    });
    whites.forEach(function (c, i) {
      if (i < blacks.length && KB_BLK[i % 7]) h += "<span class=\"kb\" style=\"left:" + ((i + 1) * 100 / whites.length - 100 / whites.length * 0.3) + "%;width:" + (100 / whites.length * 0.6) + "%\"><i>" + kbLabel(blacks[i]) + "</i></span>";
    });
    return h + "</div></div>";
  }
  function kbGuideHtml() {
    var piano = PL.mode === "piano", h = "<div class=\"kg-card\"><div class=\"kg-head\"><h3>" + (piano ? "Play the piano with your keyboard" : "Play the guitar with your keyboard") + "</h3><button class=\"tb\" id=\"kg-x\" aria-label=\"Close\">&#10005;</button></div><div class=\"kg-body\">";
    if (piano) {
      h += kbMini(KB_P.up, KB_P.upB, "Upper row", "Q to ] are the white keys, the number row is the black keys");
      h += kbMini(KB_P.low, KB_P.lowB, "Lower row", "Z to / are the white keys, S D F G H J K L are the black keys");
      h += "<ul><li>The lower row starts at the C below middle C. The upper row starts one octave higher, so the two rows overlap in the middle.</li>" +
        "<li>Hold <kbd>Shift</kbd> with any letter to play it one octave higher.</li>" +
        "<li><kbd>&#8592;</kbd> <kbd>&#8594;</kbd> move the visible range of the keyboard.</li>" +
        "<li><kbd>&#8593;</kbd> <kbd>&#8595;</kbd> move the letters one octave up or down. Use <kbd>&#8593;</kbd> to reach the highest keys.</li>" +
        "<li>Turn on <b>Key letters</b> in the options to see the letters printed on the keys.</li></ul>";
    } else {
      h += "<div class=\"kgg\"><b>Chords</b><small>Keys 1 to 0 play the chord buttons on the right, in order</small><div class=\"kgr\">";
      KB_CH.forEach(function (c) { h += "<span>" + kbLabel(c) + "</span>"; });
      h += "</div></div><div class=\"kgg\"><b>Frets</b><small>Each row is a string and each key along it is the next fret.</small>";
      [["Q", "A", "Z"], 0].forEach(function () {});
      KB_G.forEach(function (row, r) { h += "<div class=\"kgr\"><em>" + ["Top row", "Middle row", "Bottom row"][r] + "</em>"; row.forEach(function (c) { h += "<span>" + kbLabel(c) + "</span>"; }); h += "</div>"; });
      h += "</div><ul><li>The three rows play three strings. Hold <kbd>Shift</kbd> to play the other three strings.</li>" +
        "<li><kbd>Space</kbd> strums the last chord again.</li>" +
        "<li><kbd>&#8592;</kbd> <kbd>&#8594;</kbd> move along the neck.</li></ul>";
    }
    h += "<ul class=\"kg-all\"><li><kbd>Enter</kbd> starts or continues a lesson. <kbd>Shift</kbd>+<kbd>Enter</kbd> plays the example. <kbd>Esc</kbd> closes the instrument.</li></ul></div></div>";
    return h;
  }
  function kbGuideOpen() {
    if (!kbGuideEl) { kbGuideEl = document.createElement("div"); kbGuideEl.className = "kg"; kbGuideEl.hidden = true; plEl.stage.appendChild(kbGuideEl);
      kbGuideEl.addEventListener("click", function (e) { if (e.target === kbGuideEl || e.target.id === "kg-x") kbGuideClose(); }); }
    kbGuideEl.innerHTML = kbGuideHtml(); kbGuideEl.hidden = false;
    try { localStorage.setItem("yobeat-kbguide", "1"); } catch (e) {}
  }
  function kbGuideClose() { if (kbGuideEl) kbGuideEl.hidden = true; }
  function kbGuideShown() { return !!(kbGuideEl && !kbGuideEl.hidden); }
  function buildKeys() {
    try { var ac = JSON.parse(localStorage.getItem("yobeat-acc") || "{}"); PL.big = !!ac.big; PL.lefty = !!ac.lefty; } catch (e) {}
    try { PL.kc = !!(window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches); } catch (e) { PL.kc = false; }
    if (plOpt.kc) plOpt.kc.setAttribute("aria-pressed", PL.kc ? "true" : "false");
    var gb = document.getElementById("pl-kbg");
    if (gb) gb.addEventListener("click", function () { if (kbGuideShown()) kbGuideClose(); else kbGuideOpen(); });
    document.addEventListener("keydown", kbDown);
    try { if (navigator.keyboard && navigator.keyboard.getLayoutMap) navigator.keyboard.getLayoutMap().then(function (mp) { kbLayout = mp; plKeysPaint(); }, function () {}); } catch (e) {}
  }
