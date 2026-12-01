  /* ---------- Stage: full-screen piano and guitar, used for free play and for lessons ---------- */
  var PL = { mode: "piano", open: false, guide: true, names: true, sustain: false, chords: false,
    start: 14, vis: 8, fret: 0, built: false, touches: {}, kw: 40 };
  var P_LO = 36, N_WHITE = 36, WSEM = [0, 2, 4, 5, 7, 9, 11];
  var G_LOW = [40, 45, 50, 55, 59, 64];          /* open strings, low E to high e */
  var G_MAX = 16, G_VIS = 8;
  var G_CHORDS = [["Am", [-1, 0, 2, 2, 1, 0]], ["C", [-1, 3, 2, 0, 1, 0]], ["Bm", [-1, 2, 4, 4, 3, 2]], ["E", [0, 2, 2, 1, 0, 0]],
    ["Dm", [-1, -1, 0, 2, 3, 1]], ["F", [1, 3, 3, 2, 1, 1]], ["Em", [0, 2, 2, 0, 0, 0]], ["G", [3, 2, 0, 0, 0, 3]], ["D", [-1, -1, 0, 2, 3, 2]], ["A", [-1, 0, 2, 2, 2, 0]]];
  var PL_HELP = {
    piano: "Tap or slide across the keys. Hit lower on a key for a louder note. Use the strip to jump between octaves.",
    guitar: "Tap frets, or drag across the strings to strum. Tap a chord on the right to strum it."
  };
  var plEl = {}, plKeys = {}, plModeChips = {}, plOpt = {}, plFs = false, plToastT = null;
  function plClamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function whiteMidi(i) { return P_LO + 12 * Math.floor(i / 7) + WSEM[i % 7]; }
  function hasBlack(i) { return i < N_WHITE - 1 && [0, 1, 3, 4, 5].indexOf(i % 7) >= 0; }
  function midiName(m) { return NOTE_NAMES[m % 12] + (Math.floor(m / 12) - 1); }
  function inKey(m) {
    var sc = SCALES[state.scale], pc = ((m - state.root) % 12 + 12) % 12, k;
    for (k = 0; k < sc.per; k++) if (sc.iv[k] % 12 === pc) return true;
    return false;
  }
  function whiteMidi(i) { return P_LO + 12 * Math.floor(i / 7) + WSEM[i % 7]; }
  function hasBlack(i) { return i < N_WHITE - 1 && [0, 1, 3, 4, 5].indexOf(i % 7) >= 0; }
  function midiName(m) { return NOTE_NAMES[m % 12] + (Math.floor(m / 12) - 1); }
  function inKey(m) {
    var sc = SCALES[state.scale], pc = ((m - state.root) % 12 + 12) % 12, k;
    for (k = 0; k < sc.per; k++) if (sc.iv[k] % 12 === pc) return true;
    return false;
  }
  function hasBlack(i) { return i < N_WHITE - 1 && [0, 1, 3, 4, 5].indexOf(i % 7) >= 0; }
  function midiName(m) { return NOTE_NAMES[m % 12] + (Math.floor(m / 12) - 1); }
  function inKey(m) {
    var sc = SCALES[state.scale], pc = ((m - state.root) % 12 + 12) % 12, k;
    for (k = 0; k < sc.per; k++) if (sc.iv[k] % 12 === pc) return true;
    return false;
  }
  function midiName(m) { return NOTE_NAMES[m % 12] + (Math.floor(m / 12) - 1); }
  function inKey(m) {
    var sc = SCALES[state.scale], pc = ((m - state.root) % 12 + 12) % 12, k;
    for (k = 0; k < sc.per; k++) if (sc.iv[k] % 12 === pc) return true;
    return false;
  }
  function inKey(m) {
    var sc = SCALES[state.scale], pc = ((m - state.root) % 12 + 12) % 12, k;
    for (k = 0; k < sc.per; k++) if (sc.iv[k] % 12 === pc) return true;
    return false;
  }
  function triad(m) {
    var sc = SCALES[state.scale], pcs = sc.iv.slice(0, sc.per).map(function (x) { return x % 12; });
    var rel = ((m - state.root) % 12 + 12) % 12, idx = pcs.indexOf(rel);
    if (idx < 0) return [m, m + 4, m + 7];
    var arr = pcs.concat(pcs.map(function (x) { return x + 12; }), pcs.map(function (x) { return x + 24; }));
    return [m, m + arr[idx + 2] - arr[idx], m + arr[idx + 4] - arr[idx]];
  }
  function toast(msg) {
    if (!plEl.toast) return;
    plEl.toast.textContent = msg;
    plEl.toast.classList.add("show");
    clearTimeout(plToastT);
    plToastT = setTimeout(function () { plEl.toast.classList.remove("show"); }, 3500);
  }
  function noteOn(pid, el, e) {
    var m = Number(el.getAttribute("data-midi"));
    if (!m) return;
    initAudio();
    var vel = 0.7;
    if (e && typeof e.clientY === "number") {
      var r = el.getBoundingClientRect();
      if (r.height) vel = 0.42 + 0.58 * plClamp((e.clientY - r.top) / r.height, 0, 1);
    }
    if (el.hasAttribute("data-str")) lessonHit("f", el.getAttribute("data-str") + "-" + el.getAttribute("data-fret"), el);
    else lessonHit("n", m, el);
    var notes = (PL.chords && PL.mode === "piano") ? triad(m) : [m];
    var t = ctx.currentTime + 0.004;
    notes.forEach(function (n, i) { playMidi(n, t + i * 0.012, PL.sustain ? 2.4 : 0.9, vel); });
    el.classList.add("down");
    PL.touches[pid] = { el: el, t0: ctx.currentTime };
  }
  function noteOff(pid) {
    var tc = PL.touches[pid];
    if (!tc) return;
    tc.el.classList.remove("down");
    delete PL.touches[pid];
  }

  function paintGuide() {
    var m, el;
    for (m in plKeys) {
      el = plKeys[m];
      var mm = Number(m);
      el.classList.toggle("inkey", inKey(mm));
      el.classList.toggle("isroot", ((mm - state.root) % 12 + 12) % 12 === 0);
    }
  }
  function renderPlay() {
    if (!plEl.board) return;
    var pk = PL.mode === "piano", gt = PL.mode === "guitar";
    ["piano", "guitar"].forEach(function (k) { plModeChips[k].setAttribute("aria-pressed", PL.mode === k ? "true" : "false"); });
    ["guide", "names", "sustain", "chords"].forEach(function (k) { plOpt[k].setAttribute("aria-pressed", PL[k] ? "true" : "false"); });
    plOpt.sustain.hidden = !pk; plOpt.chords.hidden = !pk;
    plEl.nav.hidden = false;
    plEl.strip.hidden = !pk;
    plEl.gtitle.hidden = !gt;
    plEl.chords.hidden = !gt;
    plEl.help.textContent = PL_HELP[PL.mode];
    plEl.sound.value = state.inst.keys;
    plEl.stage.style.setProperty("--vc", "var(--c-keys)");
    paintGuide();
  }

  function setStart(v) {
    PL.start = plClamp(Math.round(v), 0, N_WHITE - PL.vis);
    plEl.track.style.transform = "translateX(" + (-PL.start * PL.kw) + "px)";
    var mini = plEl.strip.clientWidth / N_WHITE;
    plEl.win.style.left = PL.start * mini + "px";
    plEl.win.style.width = PL.vis * mini + "px";
  }
  function buildPiano() {
    var b = plEl.board, w = b.clientWidth;
    if (!w) return false;
    b.className = "pboard" + (PL.guide ? " pl-guide" : "") + (PL.names ? " pl-names" : "");
    b.innerHTML = "";
    plKeys = {};
    PL.vis = plClamp(Math.round(w / 42), 7, 24);
    PL.kw = w / PL.vis;
    var tr = document.createElement("div");
    tr.className = "ptrack";
    tr.style.width = N_WHITE * PL.kw + "px";
    var i, blacks = [];
    for (i = 0; i < N_WHITE; i++) {
      var m = whiteMidi(i), k = document.createElement("div");
      k.className = "wk" + (m % 12 === 0 ? " c" : "");
      k.style.left = i * PL.kw + "px"; k.style.width = PL.kw + "px";
      k.setAttribute("data-midi", String(m));
      k.innerHTML = "<span>" + midiName(m) + "</span>";
      tr.appendChild(k); plKeys[m] = k;
      if (hasBlack(i)) {
        var bk = document.createElement("div"), bw = PL.kw * 0.62;
        bk.className = "bk";
        bk.style.left = (i + 1) * PL.kw - bw / 2 + "px"; bk.style.width = bw + "px";
        bk.setAttribute("data-midi", String(m + 1));
        blacks.push(bk); plKeys[m + 1] = bk;
      }
    }
    blacks.forEach(function (bk) { tr.appendChild(bk); });
    b.appendChild(tr);
    plEl.track = tr;
    var st = plEl.strip;
    Array.prototype.slice.call(st.querySelectorAll("i")).forEach(function (n) { n.remove(); });
    var mini = st.clientWidth / N_WHITE;
    for (i = 0; i < N_WHITE; i++) {
      var wi = document.createElement("i");
      wi.style.left = i * mini + "px"; wi.style.width = Math.max(1, mini - 1) + "px";
      st.insertBefore(wi, plEl.win);
      if (hasBlack(i)) {
        var bi = document.createElement("i");
        bi.className = "b"; bi.style.left = (i + 1) * mini - mini * 0.3 + "px"; bi.style.width = mini * 0.6 + "px";
        st.insertBefore(bi, plEl.win);
      }
    }
    tr.style.transition = "none";
    setStart(PL.built ? PL.start : Math.max(0, 14 - Math.floor((PL.vis - 7) / 2)));
    void tr.offsetWidth; tr.style.transition = "";
    renderPlay();
    return true;
  }
  function buildGuitar() {
    var b = plEl.board;
    if (!b.clientWidth) return false;
    b.className = "pboard gboard" + (PL.guide ? " pl-guide" : "") + (PL.names ? " pl-names" : "");
    b.innerHTML = "";
    plKeys = {};
    for (var row = 0; row < 6; row++) {
      var str = 5 - row, r = document.createElement("div");
      r.className = "grow" + (row >= 3 ? " wound" : "");
      r.style.setProperty("--sw", (1.2 + row * 0.55) + "px");
      for (var c = 0; c < G_VIS; c++) {
        var f = PL.fret + c, m = G_LOW[str] + f, cell = document.createElement("div");
        cell.className = "gc" + (f === 0 ? " nut" : "") + ((row === 2 && [3, 5, 7, 9, 15, 17, 19, 21].indexOf(f) >= 0) || ((row === 1 || row === 3) && f === 12) ? " dot" : "");
        cell.setAttribute("data-midi", String(m));
        cell.setAttribute("data-str", String(str)); cell.setAttribute("data-fret", String(f));
        cell.innerHTML = "<span>" + (PL.names ? NOTE_NAMES[m % 12] : "") + "</span>";
        r.appendChild(cell);
        if (!plKeys[m]) plKeys[m] = cell;
      }
      b.appendChild(r);
    }
    plEl.gtitle.textContent = "Frets " + PL.fret + " to " + (PL.fret + G_VIS - 1);
    renderPlay();
    return true;
  }
  function buildBoard() {
    var ok = PL.mode === "piano" ? buildPiano() : buildGuitar();
    PL.built = PL.built || ok;
    return ok;
  }
  function setMode(mode) {
    Object.keys(PL.touches).forEach(noteOff);
    if (PL.mode !== mode) PL.built = false;
    PL.mode = mode === "guitar" ? "guitar" : "piano";
    if (PL.mode === "guitar" && state.inst.keys === "piano") state.inst.keys = "guitar";
    if (PL.mode === "piano" && state.inst.keys === "guitar") state.inst.keys = "piano";
    save();
    buildBoard();
  }
  function strum(shape, name) {
    initAudio();
    lessonHit("c", name, name ? plEl.chords.querySelector('[data-chord="' + name + '"]') : null);
    PL.fret = 0;
    if (PL.mode === "guitar") buildGuitar();
    var t = ctx.currentTime + 0.01;
    shape.forEach(function (f, i) {
      if (f < 0) return;
      playMidi(G_LOW[i] + f, t + i * 0.028, 1.2, 0.8);
      var cell = plEl.board.querySelector('.gc[data-str="' + i + '"][data-fret="' + f + '"]');
      if (cell) { cell.classList.add("mark"); setTimeout(function () { cell.classList.remove("mark"); }, 900); }
    });
  }

  var PL_KEYS_W = ["KeyA", "KeyS", "KeyD", "KeyF", "KeyG", "KeyH", "KeyJ", "KeyK", "KeyL", "Semicolon", "Quote"];
  var PL_KEYS_B = [["KeyW", 0], ["KeyE", 1], ["KeyT", 3], ["KeyY", 4], ["KeyU", 5], ["KeyO", 7], ["KeyP", 8]];
  function codeMidi(code) {
    var base = Math.ceil(PL.start / 7) * 7, i = PL_KEYS_W.indexOf(code);
    if (i >= 0) return whiteMidi(Math.min(N_WHITE - 1, base + i));
    for (var k = 0; k < PL_KEYS_B.length; k++) if (PL_KEYS_B[k][0] === code) return whiteMidi(Math.min(N_WHITE - 1, base + PL_KEYS_B[k][1])) + 1;
    return 0;
  }
  function openStage(mode) {
    PL.open = true;
    plEl.stage.hidden = false;
    document.body.classList.add("stage-open");
    PL.built = false;
    setMode(mode);
    try {
      if (document.fullscreenEnabled && plEl.stage.requestFullscreen) {
        var pr = plEl.stage.requestFullscreen();
        plFs = true;
        if (pr && pr.then) pr.then(function () { try { screen.orientation.lock("landscape").catch(function () {}); } catch (e) {} }, function () { plFs = false; });
      }
    } catch (e) { plFs = false; }
    if (window.innerHeight > window.innerWidth) toast("Turn your phone sideways for the whole instrument");
  }
  function closeStage() {
    lessonStop();
    Object.keys(PL.touches).forEach(noteOff);
    PL.open = false;
    plEl.stage.hidden = true;
    plEl.pop.hidden = true;
    plEl.more.setAttribute("aria-expanded", "false");
    document.body.classList.remove("stage-open");
    try { if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen(); } catch (e) {}
    try { screen.orientation.unlock(); } catch (e) {}
    plFs = false;
  }
/* The strum column shows the ten everyday chords, or just the chords a lesson needs. */
  function plSetChords(names) {
    names = names && names.length ? names : G_CHORDS.map(function (c) { return c[0]; });
    plEl.chords.innerHTML = "";
    names.forEach(function (nm) {
      var shape = G_LIB[nm];
      if (!shape) return;
      var c = document.createElement("button");
      c.textContent = nm; c.setAttribute("data-chord", nm);
      c.setAttribute("aria-label", "Strum " + nm);
      c.addEventListener("pointerdown", function (e) { e.preventDefault(); strum(shape, nm); c.classList.add("hit"); });
      ["pointerup", "pointerleave", "pointercancel"].forEach(function (n) { c.addEventListener(n, function () { c.classList.remove("hit"); }); });
      c.addEventListener("click", function (e) { if (e.detail === 0) strum(shape, nm); });
      plEl.chords.appendChild(c);
    });
  }
  function buildPlay() {
    ["stage", "back", "mode", "sound", "more", "pop", "opts", "help", "nav", "left", "right", "strip", "win", "gtitle", "board", "chords", "toast"].forEach(function (id) {
      plEl[id] = document.getElementById(id === "stage" ? "stage" : "pl-" + id);
    });
    INSTS.keys.forEach(function (x) {
      var o = document.createElement("option"); o.value = x[0]; o.textContent = x[1]; plEl.sound.appendChild(o);
    });
    plEl.sound.addEventListener("change", function () {
      state.inst.keys = pickInst(plEl.sound.value);
      renderPlay(); save(); initAudio();
      playMidi(60, ctx.currentTime + 0.02, 0.5, 0.8);
      playMidi(64, ctx.currentTime + 0.3, 0.5, 0.8);
      playMidi(67, ctx.currentTime + 0.58, 0.9, 0.8);
    });
    [["piano", "Piano"], ["guitar", "Guitar"]].forEach(function (x) {
      var c = document.createElement("button");
      c.className = "chip"; c.textContent = x[1]; c.setAttribute("aria-pressed", "false");
      c.addEventListener("click", function () { if (PL.mode !== x[0]) setMode(x[0]); });
      plEl.mode.appendChild(c); plModeChips[x[0]] = c;
    });
    [["guide", "Key guide"], ["names", "Note names"], ["sustain", "Sustain"], ["chords", "Chords"]].forEach(function (x) {
      var c = document.createElement("button");
      c.className = "chip"; c.textContent = x[1]; c.setAttribute("aria-pressed", "false");
      c.addEventListener("click", function () {
        PL[x[0]] = !PL[x[0]];
        if (x[0] === "guide" || x[0] === "names") buildBoard(); else renderPlay();
      });
      plEl.opts.appendChild(c); plOpt[x[0]] = c;
    });
    plSetChords(null);
    plEl.back.addEventListener("click", closeStage);
    plEl.more.addEventListener("click", function () {
      var show = plEl.pop.hidden;
      plEl.pop.hidden = !show;
      plEl.more.setAttribute("aria-expanded", show ? "true" : "false");
    });
    document.addEventListener("pointerdown", function (e) {
      if (plEl.pop.hidden) return;
      if (plEl.pop.contains(e.target) || plEl.more.contains(e.target)) return;
      plEl.pop.hidden = true;
      plEl.more.setAttribute("aria-expanded", "false");
    });
    plEl.left.addEventListener("click", function () {
      if (PL.mode === "piano") setStart(PL.start - 7); else { PL.fret = plClamp(PL.fret - 4, 0, G_MAX - G_VIS); buildGuitar(); }
    });
    plEl.right.addEventListener("click", function () {
      if (PL.mode === "piano") setStart(PL.start + 7); else { PL.fret = plClamp(PL.fret + 4, 0, G_MAX - G_VIS); buildGuitar(); }
    });
    function stripTo(e) {
      var r = plEl.strip.getBoundingClientRect();
      setStart((e.clientX - r.left) / (r.width / N_WHITE) - PL.vis / 2);
    }
    var stripDrag = false;
    plEl.strip.addEventListener("pointerdown", function (e) { stripDrag = true; stripTo(e); });
    plEl.strip.addEventListener("pointermove", function (e) { if (stripDrag) stripTo(e); });
    ["pointerup", "pointercancel", "pointerleave"].forEach(function (n) { plEl.strip.addEventListener(n, function () { stripDrag = false; }); });

    plEl.board.addEventListener("pointerdown", function (e) {
      if (e.button) return;
      var k = e.target.closest ? e.target.closest("[data-midi]") : null;
      if (!k) return;
      e.preventDefault();
      noteOn(e.pointerId, k, e);
    });
    plEl.board.addEventListener("pointermove", function (e) {
      var tc = PL.touches[e.pointerId];
      if (!tc) return;
      var el = document.elementFromPoint(e.clientX, e.clientY);
      var k = el && el.closest ? el.closest("[data-midi]") : null;
      if (k && k !== tc.el && plEl.board.contains(k)) { noteOff(e.pointerId); noteOn(e.pointerId, k, e); }
    });
    ["pointerup", "pointercancel"].forEach(function (n) {
      document.addEventListener(n, function (e) { noteOff(e.pointerId); });
    });
    plEl.board.addEventListener("contextmenu", function (e) { e.preventDefault(); });

    document.addEventListener("keydown", function (e) {
      if (!PL.open) return;
      if (e.code === "Escape") { closeStage(); return; }
      var tag = e.target.tagName;
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
      if (PL.mode !== "piano") return;
      var m = codeMidi(e.code);
      if (!m || !plKeys[m]) return;
      e.preventDefault();
      noteOn("k" + e.code, plKeys[m], null);
    });
    document.addEventListener("keyup", function (e) { noteOff("k" + e.code); });

    document.addEventListener("fullscreenchange", function () {
      if (!document.fullscreenElement && plFs && PL.open) closeStage();
    });
    var rz = null;
    window.addEventListener("resize", function () {
      clearTimeout(rz);
      rz = setTimeout(function () { if (PL.open) buildBoard(); }, 120);
    });
    Array.prototype.forEach.call(document.querySelectorAll("#launch .lcard"), function (c) {
      c.addEventListener("click", function () { openStage(c.getAttribute("data-inst")); });
    });
  }

