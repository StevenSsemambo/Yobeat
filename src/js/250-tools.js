  /* ---------- Tools: tuner, metronome, chord and scale finder ---------- */
  var T_GSTR = [["E", 82.41, 40], ["A", 110, 45], ["D", 146.83, 50], ["G", 196, 55], ["B", 246.94, 59], ["e", 329.63, 64]];
  var T_FLATS = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];

  /* --- Tuner: pitch from the microphone, using the YIN method --- */
  var TUNE = { on: false, stream: null, an: null, src: null, buf: null, timer: 0, mode: "guitar", lastNote: "" };
  function yinPitch(buf, sr) {
    var N = buf.length >> 1, d = new Float32Array(N), tau, i, s, rms = 0, sum = 0;
    for (i = 0; i < buf.length; i++) rms += buf[i] * buf[i];
    if (Math.sqrt(rms / buf.length) < 0.008) return 0;
    for (tau = 1; tau < N; tau++) { s = 0; for (i = 0; i < N; i += 2) { var df = buf[i] - buf[i + tau]; s += df * df; } d[tau] = s; }
    d[0] = 1;
    var cm = new Float32Array(N); cm[0] = 1;
    for (tau = 1; tau < N; tau++) { sum += d[tau]; cm[tau] = sum ? d[tau] * tau / sum : 1; }
    for (tau = 2; tau < N - 1; tau++) {
      if (cm[tau] < 0.12) {
        while (tau + 1 < N - 1 && cm[tau + 1] < cm[tau]) tau++;
        var x0 = cm[tau - 1], x1 = cm[tau], x2 = cm[tau + 1], den = 2 * (x0 - 2 * x1 + x2), sh = den ? (x0 - x2) / den : 0;
        return sr / (tau + sh);
      }
    }
    return 0;
  }
  function tunerShow(freq) {
    var note = $id("tn-note"), hz = $id("tn-hz"), needle = $id("tn-needle"), st = $id("tn-state");
    if (!freq) { note.textContent = "–"; hz.textContent = TUNE.on ? "Listening… play one note" : "Tap Start, then play a note"; needle.style.left = "50%"; st.textContent = ""; note.className = "tn-note"; return; }
    var mf = 69 + 12 * Math.log2(freq / 440), mr = Math.round(mf), cents = Math.round((mf - mr) * 100);
    note.textContent = T_NAMES[((mr % 12) + 12) % 12]; hz.textContent = freq.toFixed(1) + " Hz · " + tNoteName(mr);
    needle.style.left = (50 + Math.max(-50, Math.min(50, cents))) + "%";
    var ok = Math.abs(cents) <= 5;
    st.textContent = ok ? "In tune" : cents < 0 ? "Too low, tighten the string" : "Too high, loosen the string";
    note.className = "tn-note" + (ok ? " ok" : "");
    if (TUNE.mode === "guitar") {
      var best = 0, bd = 1e9;
      T_GSTR.forEach(function (g, i) { var dd = Math.abs(Math.log2(freq / g[1])); if (dd < bd) { bd = dd; best = i; } });
      Array.prototype.forEach.call($id("tn-strings").children, function (b, i) { b.classList.toggle("near", i === best); });
      if (!ok) st.textContent = "Closest string: " + T_GSTR[best][0] + ". " + (cents < 0 ? "Too low, tighten it" : "Too high, loosen it");
    }
  }
  function tunerLoop() {
    if (!TUNE.on || !TUNE.an) return;
    TUNE.an.getFloatTimeDomainData(TUNE.buf);
    tunerShow(yinPitch(TUNE.buf, ctx.sampleRate));
  }
  function tunerStop() {
    TUNE.on = false; clearInterval(TUNE.timer);
    try { if (TUNE.stream) TUNE.stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
    TUNE.stream = null; TUNE.an = null;
    $id("tn-btn").textContent = "Start tuner"; $id("tn-btn").setAttribute("aria-pressed", "false"); tunerShow(0);
  }
  function tunerStart() {
    initAudio();
    var msg = $id("tn-msg"); msg.textContent = "";
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { msg.textContent = "This browser cannot use the microphone. Open the app in Chrome or Safari over https."; return; }
    navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }).then(function (stream) {
      TUNE.stream = stream; TUNE.on = true;
      TUNE.src = ctx.createMediaStreamSource(stream);
      TUNE.an = ctx.createAnalyser(); TUNE.an.fftSize = 4096;
      TUNE.buf = new Float32Array(TUNE.an.fftSize);
      TUNE.src.connect(TUNE.an);
      TUNE.timer = setInterval(tunerLoop, 70);
      $id("tn-btn").textContent = "Stop tuner"; $id("tn-btn").setAttribute("aria-pressed", "true"); tunerShow(0);
    }).catch(function () { msg.textContent = "The microphone is blocked. Allow it in the browser settings, then try again."; });
  }
  function buildTuner() {
    var seg = $id("tn-mode");
    Array.prototype.forEach.call(seg.children, function (b) {
      b.addEventListener("click", function () {
        TUNE.mode = b.getAttribute("data-m");
        Array.prototype.forEach.call(seg.children, function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
        $id("tn-strings").hidden = TUNE.mode !== "guitar";
      });
    });
    var box = $id("tn-strings");
    T_GSTR.forEach(function (g, i) {
      var b = mk("button", "tnstr"); b.appendChild(mk("b", "", g[0])); b.appendChild(mk("small", "", String(6 - i)));
      b.setAttribute("aria-label", "Play string " + (6 - i) + ", " + g[0]);
      b.addEventListener("click", function () { initAudio(); lrnVoice("guitar"); playMidi(g[2], ctx.currentTime + 0.02, 2.2, 0.85); });
      box.appendChild(b);
    });
    $id("tn-btn").addEventListener("click", function () { TUNE.on ? tunerStop() : tunerStart(); });
    tunerShow(0);
  }

  /* --- Metronome --- */
  var MET = { on: false, bpm: 90, beats: 4, i: 0, next: 0, timer: 0, taps: [] };
  function toolMetSet(b) {
    MET.bpm = Math.max(30, Math.min(240, Math.round(b)));
    $id("mt-bpm").textContent = String(MET.bpm); $id("mt-range").value = String(MET.bpm);
  }
  function metDots() {
    var box = $id("mt-dots"); box.innerHTML = "";
    for (var i = 0; i < MET.beats; i++) box.appendChild(mk("i", i === 0 ? "acc" : ""));
  }
  function metTick() {
    while (MET.next < ctx.currentTime + 0.12) {
      var idx = MET.i % MET.beats, at = MET.next;
      lsClick(at, idx === 0);
      (function (idx, at) { setTimeout(function () { if (!MET.on) return; Array.prototype.forEach.call($id("mt-dots").children, function (d, k) { d.classList.toggle("on", k === idx); }); }, Math.max(0, (at - ctx.currentTime) * 1000)); })(idx, at);
      MET.i++; MET.next += 60 / MET.bpm;
    }
  }
  function metToggle() {
    if (MET.on) { MET.on = false; clearInterval(MET.timer); $id("mt-go").textContent = "Start"; $id("mt-go").setAttribute("aria-pressed", "false"); Array.prototype.forEach.call($id("mt-dots").children, function (d) { d.classList.remove("on"); }); return; }
    initAudio(); MET.on = true; MET.i = 0; MET.next = ctx.currentTime + 0.08;
    $id("mt-go").textContent = "Stop"; $id("mt-go").setAttribute("aria-pressed", "true");
    metTick(); MET.timer = setInterval(metTick, 25);
  }
  function buildMetronome() {
    $id("mt-down").addEventListener("click", function () { toolMetSet(MET.bpm - 1); });
    $id("mt-up").addEventListener("click", function () { toolMetSet(MET.bpm + 1); });
    $id("mt-range").addEventListener("input", function () { toolMetSet(Number($id("mt-range").value)); });
    $id("mt-go").addEventListener("click", metToggle);
    $id("mt-tap").addEventListener("click", function () {
      var n = performance.now();
      if (MET.taps.length && n - MET.taps[MET.taps.length - 1] > 2000) MET.taps = [];
      MET.taps.push(n); if (MET.taps.length > 6) MET.taps.shift();
      if (MET.taps.length >= 2) toolMetSet(60000 / ((MET.taps[MET.taps.length - 1] - MET.taps[0]) / (MET.taps.length - 1)));
    });
    var box = $id("mt-beats");
    [2, 3, 4, 6].forEach(function (n) {
      var b = mk("button", "chip", n + " beats"); b.setAttribute("aria-pressed", n === MET.beats ? "true" : "false");
      b.addEventListener("click", function () { MET.beats = n; MET.i = 0; Array.prototype.forEach.call(box.children, function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); }); metDots(); });
      box.appendChild(b);
    });
    metDots(); toolMetSet(MET.bpm);
  }

  /* --- Chord and scale finder --- */
  function findShape(rootPc, q) {
    var c = [T_NAMES[rootPc] + q, T_FLATS[rootPc] + q], i;
    for (i = 0; i < c.length; i++) if (G_LIB[c[i]] && tShapeOk(c[i])) return c[i];
    return null;
  }
  function findPcs() {
    var root = Number($id("fd-root").value), v = $id("fd-type").value, kind = v.split(":")[0], key = v.slice(kind.length + 1);
    if (kind === "c") return { root: root, pcs: T_CHORDQ[key].map(function (i) { return (root + i) % 12; }), kind: "c", q: key };
    return { root: root, pcs: T_SCALES[key].map(function (i) { return (root + i) % 12; }), kind: "s", q: key };
  }
  function renderFinder() {
    var f = findPcs(), names = tNames(f.pcs);
    var label = T_NAMES[f.root] + " " + (f.kind === "c" ? T_CHORD_NAMES[f.q] : T_SCALE_NAMES[f.q]);
    $id("fd-title").textContent = label;
    $id("fd-notes").textContent = names.join("  ");
    var kb = $id("fd-keys"); kb.innerHTML = "";
    var whites = [0, 2, 4, 5, 7, 9, 11], bl = { 1: 0, 3: 1, 6: 3, 8: 4, 10: 5 }, W = 14, i;
    for (i = 0; i < W; i++) {
      var pc = whites[i % 7], k = mk("div", "mk w" + (f.pcs.indexOf(pc) >= 0 ? " on" : "") + (pc === f.root ? " root" : ""), f.pcs.indexOf(pc) >= 0 ? T_NAMES[pc] : "");
      k.style.left = (i * 100 / W) + "%"; k.style.width = (100 / W) + "%"; kb.appendChild(k);
    }
    for (i = 0; i < W; i++) {
      var p2 = [1, 3, null, 6, 8, 10, null][i % 7];
      if (p2 === null || p2 === undefined) continue;
      var bk = mk("div", "mk b" + (f.pcs.indexOf(p2) >= 0 ? " on" : "") + (p2 === f.root ? " root" : ""), f.pcs.indexOf(p2) >= 0 ? T_NAMES[p2] : "");
      bk.style.left = ((i + 1) * 100 / W - 3.2) + "%"; bk.style.width = "6.4%"; kb.appendChild(bk);
    }
    var shapeName = f.kind === "c" ? findShape(f.root, f.q) : null, shape = shapeName ? G_LIB[shapeName] : null, neck = $id("fd-neck"), maxF = shape ? 5 : 12, s, fr;
    neck.innerHTML = ""; neck.style.setProperty("--cols", String(maxF + 1));
    for (s = 5; s >= 0; s--) {
      for (fr = 0; fr <= maxF; fr++) {
        var pcAt = (G_LOW[s] + fr) % 12, show = shape ? shape[s] === fr : f.pcs.indexOf(pcAt) >= 0;
        var c = mk("span", "nc" + (fr === 0 ? " nut" : "") + (show ? " on" : "") + (show && pcAt === f.root ? " root" : ""), show ? T_NAMES[pcAt] : "");
        if (shape && fr === 0 && shape[s] < 0) { c.textContent = "×"; c.className += " mute"; }
        neck.appendChild(c);
      }
    }
    $id("fd-neckcap").textContent = shape ? "Guitar shape for " + shapeName + ". An x means do not play that string." : "Where these notes are on the first 12 frets. Gold is the root.";
    var hear = $id("fd-hear");
    hear.onclick = function () {
      initAudio(); var t = ctx.currentTime + 0.05;
      if (shape) { lrnVoice("guitar"); shape.forEach(function (fv, i2) { if (fv >= 0) playMidi(G_LOW[i2] + fv, t + i2 * 0.05, 1.8, 0.8); }); }
      else { lrnVoice("piano"); var base = 48 + f.root; f.pcs.forEach(function (p, i3) { var m = base + ((p - f.root + 12) % 12); playMidi(m, t + i3 * (f.kind === "c" ? 0.02 : 0.28), f.kind === "c" ? 1.8 : 0.6, 0.8); }); if (f.kind === "s") playMidi(base + 12, t + f.pcs.length * 0.28, 0.9, 0.8); }
    };
  }
  function buildFinder() {
    var r = $id("fd-root");
    T_NAMES.forEach(function (n, i) { var o = mk("option", "", n); o.value = String(i); r.appendChild(o); });
    var t = $id("fd-type"), g1 = document.createElement("optgroup"), g2 = document.createElement("optgroup");
    g1.label = "Chords"; g2.label = "Scales";
    Object.keys(T_CHORDQ).forEach(function (q) { var o = mk("option", "", T_CHORD_NAMES[q]); o.value = "c:" + q; g1.appendChild(o); });
    Object.keys(T_SCALES).forEach(function (q) { var o = mk("option", "", T_SCALE_NAMES[q]); o.value = "s:" + q; g2.appendChild(o); });
    t.appendChild(g1); t.appendChild(g2);
    r.value = "0"; t.value = "c:";
    r.addEventListener("change", renderFinder); t.addEventListener("change", renderFinder);
    renderFinder();
  }
  function buildTools() { buildTuner(); buildMetronome(); buildFinder(); }
