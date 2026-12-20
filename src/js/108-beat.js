  /* ---------- Backing beat: standard drum patterns played from real drum recordings (Pearl Master Studio kit by enoe, CC BY 3.0) ---------- */
  /* Pattern letters: X = accent, x = normal, o = soft ghost note, . = rest. One string per drum, one character per step. */
  var BEAT_STYLES = [
    { id: "rock", cmp: "X...............", name: "Rock", bpm: 110, sp: 4, n: 16, k: "X.......x.x.....", s: "....X.......X...", h: "x.x.x.x.x.x.x.x." },
    { id: "pop", cmp: "X.......X.......", name: "Pop", bpm: 100, sp: 4, n: 16, k: "X.......x..x....", s: "....X.......X...", h: "x.x.x.x.x.x.x.x.", o: "..............x." },
    { id: "ballad", cmp: "X.......X.......", name: "Ballad", bpm: 70, sp: 4, n: 16, k: "X.......x.......", r: "....X.......X...", h: "x...x...x...x..." },
    { id: "funk", cmp: "..x...x...x...x.", name: "Funk", bpm: 100, sp: 4, n: 16, k: "X..x..x..x.x....", s: "o...X..o.o..X..o", h: "xoxoxoxoxoxoxoxo" },
    { id: "disco", cmp: "..x...x...x...x.", name: "Disco", bpm: 118, sp: 4, n: 16, k: "X...x...x...x...", s: "....X.......X...", h: "x.x.x.x.x.x.x.x.", o: "..x...x...x...x." },
    { id: "reggae", cmp: "......x.......x.", name: "Reggae", bpm: 76, sp: 4, n: 16, k: "........X.......", r: "........X.......", h: "x.x.x.x.x.x.x.x.", b: "....o.......o..." },
    { id: "afro", cmp: "X..x..x.x.......", name: "Afrobeat", bpm: 104, sp: 4, n: 16, k: "X..x..x.x..x..x.", s: "....X.......X...", h: "x.x.x.x.x.x.x.x.", g: "ooooooooooooooo.", b: "x..x..x.x...x..." },
    { id: "hiphop", cmp: "X...............", name: "Hip-hop", bpm: 90, sp: 4, n: 16, k: "X..x....x.x.....", s: "....X.......X...", h: "x.x.x.x.x.x.x.x.", c: "....x.......x..." },
    { id: "shuffle", cmp: "X.....x.....", name: "Shuffle", bpm: 90, sp: 3, n: 12, k: "X.....x.....", s: "...X.....X..", h: "x.xx.xx.xx.x" },
    { id: "jazz", cmp: "..x.......x.", name: "Jazz swing", bpm: 120, sp: 3, n: 12, d: "x..x.xx..x.x", f: "...o.....o..", k: "o.....o.....", s: "..o.....o..." },
    { id: "waltz", cmp: "....x...x...", name: "Waltz", bpm: 96, sp: 4, n: 12, k: "X...........", s: "....x...x...", h: "x...x...x..." },
    { id: "click", name: "Click only", bpm: 100, sp: 1, n: 4, g: "XxXx", click: true }
  ];
  var BEAT_FILES = { k: "kick-01", s: "snare-01", ghost: "snare-02", h: "hihat-closed", o: "hihat-open", d: "ride-01", f: "hihat-closed", t1: "tom-01", t2: "tom-02", t3: "tom-03", crash: "crash-01" };
  var BEAT = { acc: false, bass: true, chords: true, key: 0, prog: "pop4", marks: [], ui: 0, on: false, style: "rock", bpm: 110, vol: 0.8, fill: true, count: true, buf: {}, loading: false, bus: null, timer: 0, step: 0, bar: 0, next: 0, openSrc: null, el: null };
  try { var bsv = JSON.parse(localStorage.getItem("yobeat-beat") || "{}"); if (bsv.style) BEAT.style = bsv.style; if (bsv.bpm) BEAT.bpm = bsv.bpm; if (typeof bsv.vol === "number") BEAT.vol = bsv.vol; if (typeof bsv.fill === "boolean") BEAT.fill = bsv.fill; if (typeof bsv.count === "boolean") BEAT.count = bsv.count; if (typeof bsv.acc === "boolean") BEAT.acc = bsv.acc; if (typeof bsv.bass === "boolean") BEAT.bass = bsv.bass; if (typeof bsv.chords === "boolean") BEAT.chords = bsv.chords; if (typeof bsv.key === "number") BEAT.key = bsv.key; if (bsv.prog) BEAT.prog = bsv.prog; } catch (e) {}
  function beatSave() { try { localStorage.setItem("yobeat-beat", JSON.stringify({ style: BEAT.style, bpm: BEAT.bpm, vol: BEAT.vol, fill: BEAT.fill, count: BEAT.count, acc: BEAT.acc, bass: BEAT.bass, chords: BEAT.chords, key: BEAT.key, prog: BEAT.prog })); } catch (e) {} }
  function beatStyle() { for (var i = 0; i < BEAT_STYLES.length; i++) if (BEAT_STYLES[i].id === BEAT.style) return BEAT_STYLES[i]; return BEAT_STYLES[0]; }
  function beatLoad() {
    if (BEAT.loading || !ctx || !window.fetch) return;
    BEAT.loading = true;
    var done = {};
    Object.keys(BEAT_FILES).forEach(function (key) {
      var f = BEAT_FILES[key];
      if (done[f]) { return; } done[f] = 1;
      fetch("samples/drums/" + f + ".mp3").then(function (r) { return r.ok ? r.arrayBuffer() : Promise.reject(); })
        .then(function (ab) { return new Promise(function (ok, no) { ctx.decodeAudioData(ab, ok, no); }); })
        .then(function (b) { BEAT.buf[f] = b; }).catch(function () {});
    });
  }
  function beatBus() {
    if (!BEAT.bus) { BEAT.bus = ctx.createGain(); BEAT.bus.connect(master); }
    BEAT.bus.gain.value = BEAT.vol;
    return BEAT.bus;
  }
  function beatVel(ch) { return ch === "X" ? 1 : ch === "x" ? 0.72 : ch === "o" ? 0.34 : 0; }
  function beatSample(file, t, vel, choke) {
    var b = BEAT.buf[file];
    if (!b) return null;
    var src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = b; g.gain.value = vel * (0.92 + Math.random() * 0.08);
    src.connect(g); g.connect(beatBus()); src.start(t);
    return { src: src, g: g };
  }
  function beatSynth(kind, t, vel) {
    var g = ctx.createGain(); g.gain.value = vel; g.connect(beatBus()); cur = g;
    if (kind === "r") noise(t, 0.07, "bandpass", 1900, 3, 0.9, 0.05);
    else if (kind === "c") { noise(t, 0.2, "bandpass", 1500, 1, 0.6, 0.14); noise(t + 0.011, 0.2, "bandpass", 1500, 1, 0.6, 0.12); noise(t + 0.022, 0.25, "bandpass", 1400, 1, 0.8, 0.16); }
    else if (kind === "g") noise(t, 0.08, "highpass", 6500, 0.7, 0.55, 0.06);
    else if (kind === "b") {
      [560, 845].forEach(function (fr) {
        var o = ctx.createOscillator(), og = ctx.createGain(), bp = ctx.createBiquadFilter();
        o.type = "square"; o.frequency.value = fr; bp.type = "bandpass"; bp.frequency.value = 700; bp.Q.value = 1.5;
        og.gain.setValueAtTime(0.22, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
        o.connect(bp); bp.connect(og); og.connect(g); o.start(t); o.stop(t + 0.3);
      });
    } else if (kind === "click") {
      var o2 = ctx.createOscillator(), og2 = ctx.createGain();
      o2.type = "sine"; o2.frequency.value = vel > 0.9 ? 1600 : 1100;
      og2.gain.setValueAtTime(0.7, t); og2.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
      o2.connect(og2); og2.connect(g); o2.start(t); o2.stop(t + 0.06);
    }
  }
  function beatHit(track, ch, t) {
    var v = beatVel(ch);
    if (!v) return;
    if (track === "k") beatSample(BEAT_FILES.k, t, v);
    else if (track === "s") beatSample(v < 0.5 ? BEAT_FILES.ghost : BEAT_FILES.s, t, v < 0.5 ? 0.6 : v);
    else if (track === "h" || track === "f") { if (BEAT.openSrc) { try { BEAT.openSrc.g.gain.setTargetAtTime(0, t, 0.015); } catch (e) {} BEAT.openSrc = null; } beatSample(BEAT_FILES.h, t, v * (track === "f" ? 0.7 : 0.85)); }
    else if (track === "o") BEAT.openSrc = beatSample(BEAT_FILES.o, t, v * 0.85);
    else if (track === "d") beatSample(BEAT_FILES.d, t, v * 0.8);
    else if (track === "r") beatSynth("r", t, v);
    else if (track === "c") beatSynth("c", t, v);
    else if (track === "b") beatSynth("b", t, v);
    else if (track === "g") beatSynth("g", t, v);
  }
  function beatStep(st, t, bar, i) {
    if (st.click) { beatSynth("click", t, i === 0 ? 1 : 0.7); return; }
    var fill = BEAT.fill && bar % 4 === 3 && i >= st.n - st.sp;
    ["k", "s", "h", "o", "d", "f", "r", "c", "b", "g"].forEach(function (tr) {
      if (!st[tr]) return;
      if (fill && (tr === "s" || tr === "h" || tr === "o" || tr === "d" || tr === "f" || tr === "r" || tr === "c")) return;
      beatHit(tr, st[tr].charAt(i), t);
    });
    if (fill) {
      var j = i - (st.n - st.sp), toms = st.sp === 4 ? ["t1", "t1", "t2", "t3"] : ["t1", "t2", "t3"];
      beatSample(BEAT_FILES[toms[j]], t, 0.85);
    }
    if (bar % 4 === 0 && i === 0 && BEAT.bar > 0 && BEAT.fill) beatSample(BEAT_FILES.crash, t, 0.55);
  }

  /* ---------- Chords and bass that follow a chord progression ---------- */
  var BEAT_KEYS = ["C", "D\u266D", "D", "E\u266D", "E", "F", "G\u266D", "G", "A\u266D", "A", "B\u266D", "B"];
  var BEAT_PROGS = [
    { id: "pop4", name: "I V vi IV (pop)", c: [[0, "M"], [7, "M"], [9, "m"], [5, "M"]], blues: false },
    { id: "fifties", name: "I vi IV V (50s)", c: [[0, "M"], [9, "m"], [5, "M"], [7, "M"]], blues: false },
    { id: "sad4", name: "vi IV I V", c: [[9, "m"], [5, "M"], [0, "M"], [7, "M"]], blues: false },
    { id: "gospel", name: "I IV I V (gospel)", c: [[0, "M"], [5, "M"], [0, "M"], [7, "M"]], blues: false },
    { id: "jazz", name: "ii V I (jazz)", c: [[2, "m7"], [7, "7"], [0, "M7"], [0, "M7"]], blues: false },
    { id: "blues", name: "12-bar blues", c: [[0, "7"], [0, "7"], [0, "7"], [0, "7"], [5, "7"], [5, "7"], [0, "7"], [0, "7"], [7, "7"], [5, "7"], [0, "7"], [7, "7"]], blues: true }
  ];
  var BEAT_Q = { M: [0, 4, 7], m: [0, 3, 7], "7": [0, 4, 7, 10], m7: [0, 3, 7, 10], M7: [0, 4, 7, 11] };
  var BEAT_QN = { M: "", m: "m", "7": "7", m7: "m7", M7: "maj7" };
  var BEAT_SH = ["C", "C\u266F", "D", "D\u266F", "E", "F", "F\u266F", "G", "G\u266F", "A", "A\u266F", "B"];
  function beatNm(pc) { return [2, 4, 7, 9, 11].indexOf(BEAT.key) >= 0 ? BEAT_SH[pc] : BEAT_KEYS[pc]; }
  function beatProg() { for (var i = 0; i < BEAT_PROGS.length; i++) if (BEAT_PROGS[i].id === BEAT.prog) return BEAT_PROGS[i]; return BEAT_PROGS[0]; }
  function beatChordAt(bar) {
    var pr = beatProg(), c = pr.c[bar % pr.c.length], pc = (BEAT.key + c[0]) % 12;
    return { pc: pc, q: c[1], name: beatNm(pc) + BEAT_QN[c[1]], tones: BEAT_Q[c[1]].map(function (x) { return (pc + x) % 12; }) };
  }
  function beatBassNote(pc) { return 28 + ((pc + 8) % 12); }
  function beatPlayBass(m, t, len, vel) {
    var o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), lp = ctx.createBiquadFilter(), f = midiFreq(m);
    o.type = "triangle"; o.frequency.value = f; o2.type = "sine"; o2.frequency.value = f * 2;
    lp.type = "lowpass"; lp.frequency.setValueAtTime(900, t); lp.frequency.exponentialRampToValueAtTime(260, t + 0.25);
    var og = ctx.createGain(); og.gain.value = 0.18; o2.connect(og); og.connect(lp); o.connect(lp);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.85 * vel, t + 0.012); g.gain.exponentialRampToValueAtTime(0.001, t + len);
    lp.connect(g); g.connect(beatBus()); o.start(t); o2.start(t); o.stop(t + len + 0.05); o2.stop(t + len + 0.05);
  }
  function beatPlayChord(ch, t, len, vel) {
    var base = 48 + ch.pc, notes = BEAT_Q[ch.q].map(function (x) { return base + x; });
    var hold = Math.max(0.15, (len - 1.1) / 2.2);
    var g = ctx.createGain(); g.gain.value = vel; g.connect(beatBus());
    notes.forEach(function (m, i) { cur = g; INSTR.piano(midiFreq(m), t + i * 0.008, hold); });
  }
  function beatAcc(st, t, bar, i) {
    if (!BEAT.acc || st.click) return;
    var ch = beatChordAt(bar), spb = 60 / BEAT.bpm, step = spb / st.sp, barSec = step * st.n;
    if (i === 0) BEAT.marks.push({ t: t, bar: bar });
    if (BEAT.bass) {
      var root = beatBassNote(ch.pc);
      if (st.id === "jazz") {
        if (i % 3 === 0) { var walk = [0, 4, 7, 9]; var tone = walk[(i / 3) | 0]; if (bar % 2 === 1) tone = [0, 7, 4, 2][(i / 3) | 0]; beatPlayBass(root + tone, t, spb * 0.95, 0.8); }
      } else if (st.k && st.k.charAt(i) !== ".") {
        var five = (i >= st.n / 2 && i > 0 && st.k.charAt(i) === "x" && bar % 2 === 1);
        beatPlayBass(five ? root + 7 : root, t, Math.min(spb * 1.5, step * 3), st.k.charAt(i) === "X" ? 0.95 : 0.75);
      } else if (st.id === "waltz" && i % 4 === 0 && i > 0) beatPlayBass(root + 7, t, spb * 0.8, 0.6);
    }
    if (BEAT.chords && st.cmp) {
      var c = st.cmp.charAt(i);
      if (c !== ".") {
        var hits = st.cmp.replace(/\./g, "").length;
        beatPlayChord(ch, t, hits <= 2 ? barSec / hits * 0.95 : Math.min(spb * 0.9, 1.4), c === "X" ? 0.5 : 0.4);
      }
    }
  }
  function beatTick() {
    if (!BEAT.on || !ctx) return;
    var st = beatStyle(), dur = 60 / BEAT.bpm / st.sp;
    while (BEAT.next < ctx.currentTime + 0.15) {
      if (BEAT.countLeft > 0) { beatSynth("click", BEAT.next, BEAT.countLeft === 4 ? 1 : 0.7); BEAT.countLeft--; BEAT.next += 60 / BEAT.bpm; continue; }
      beatStep(st, BEAT.next, BEAT.bar, BEAT.step); beatAcc(st, BEAT.next, BEAT.bar, BEAT.step);
      BEAT.next += dur; BEAT.step++;
      if (BEAT.step >= st.n) { BEAT.step = 0; BEAT.bar++; }
    }
  }
  function beatStart() {
    initAudio(); beatLoad(); beatBus();
    BEAT.on = true; BEAT.marks = []; BEAT.step = 0; BEAT.bar = 0; BEAT.next = ctx.currentTime + 0.12; BEAT.countLeft = BEAT.count && !beatStyle().click ? 4 : 0;
    clearInterval(BEAT.timer); BEAT.timer = setInterval(beatTick, 25); clearInterval(BEAT.ui); BEAT.ui = setInterval(beatNow, 100); beatTick(); beatPaint();
  }
  function beatStop() {
    if (!BEAT.on) return;
    BEAT.on = false; clearInterval(BEAT.timer); clearInterval(BEAT.ui); BEAT.marks = []; beatPaint();
  }
  function beatSet(style) {
    var was = beatStyle();
    BEAT.style = style; var st = beatStyle();
    BEAT.bpm = st.bpm; beatSave();
    if (BEAT.on) { BEAT.step = 0; BEAT.bar = 0; BEAT.countLeft = 0; BEAT.next = Math.max(BEAT.next, ctx.currentTime + 0.05); }
    beatPaint();
  }
  function beatNow() {
    if (!BEAT.el || !ctx) return;
    var cur2 = -1;
    for (var i = 0; i < BEAT.marks.length; i++) { if (BEAT.marks[i].t <= ctx.currentTime) cur2 = BEAT.marks[i].bar; }
    if (BEAT.marks.length > 8) BEAT.marks.splice(0, BEAT.marks.length - 8);
    var cells = BEAT.el.querySelectorAll("#bt-chords .bc");
    cells.forEach(function (c, k) { c.classList.toggle("now", BEAT.acc && cur2 >= 0 && (cur2 % cells.length) === k); });
  }
  function beatChordsPaint() {
    var wrap = BEAT.el.querySelector("#bt-chords"), pr = beatProg(), h = "";
    for (var i = 0; i < pr.c.length; i++) h += "<span class=\"bc\">" + beatChordAt(i).name + "</span>";
    wrap.innerHTML = h;
    var major = [0, 2, 4, 5, 7, 9, 11], blues = [0, 3, 5, 6, 7, 10], sc = pr.blues ? blues : major;
    BEAT.el.querySelector("#bt-fit").textContent = "Notes that fit: " + sc.map(function (x) { return beatNm((BEAT.key + x) % 12); }).join(" ") + (pr.blues ? " (blues scale)" : " (major scale)");
  }
  function beatPaint() {
    var b = document.getElementById("pl-beat");
    if (b) b.setAttribute("aria-pressed", BEAT.on ? "true" : "false");
    var e = BEAT.el; if (!e) return;
    var st = beatStyle();
    e.querySelectorAll("[data-style]").forEach(function (c) { c.setAttribute("aria-pressed", c.getAttribute("data-style") === BEAT.style ? "true" : "false"); });
    e.querySelector("#bt-go").textContent = BEAT.on ? "Stop beat" : "Start beat";
    e.querySelector("#bt-go").setAttribute("aria-pressed", BEAT.on ? "true" : "false");
    e.querySelector("#bt-bpm").textContent = BEAT.bpm + " BPM";
    e.querySelector("#bt-tempo").value = BEAT.bpm;
    e.querySelector("#bt-vol").value = Math.round(BEAT.vol * 100);
    e.querySelector("[data-opt=fill]").setAttribute("aria-pressed", BEAT.fill ? "true" : "false");
    e.querySelector("[data-opt=count]").setAttribute("aria-pressed", BEAT.count ? "true" : "false");
    e.querySelector("[data-opt=acc]").setAttribute("aria-pressed", BEAT.acc ? "true" : "false");
    e.querySelector("[data-opt=bass]").setAttribute("aria-pressed", BEAT.bass ? "true" : "false");
    e.querySelector("[data-opt=chords]").setAttribute("aria-pressed", BEAT.chords ? "true" : "false");
    e.querySelector("#bt-accbox").hidden = !BEAT.acc || st.click;
    e.querySelector("#bt-key").value = String(BEAT.key); e.querySelector("#bt-prog").value = BEAT.prog;
    beatChordsPaint();
    e.querySelector("#bt-sub").textContent = st.click ? "A steady click to keep time." : "Plays drums while you play. Pick a style, set the speed, then start the beat.";
  }
  function beatBuild() {
    var e = document.createElement("div");
    e.className = "pop beatpop"; e.id = "pl-beatpop"; e.hidden = true;
    var h = "<div class=\"btrow\"><div class=\"lbl\" style=\"flex:1\">Backing beat</div><button class=\"tb\" id=\"bt-x\" aria-label=\"Close\">&#10005;</button></div><p id=\"bt-sub\"></p><div class=\"row\">";
    BEAT_STYLES.forEach(function (s) { h += "<button class=\"chip small\" data-style=\"" + s.id + "\" aria-pressed=\"false\">" + s.name + "</button>"; });
    h += "</div><div class=\"btrow\"><button class=\"tb\" id=\"bt-down\" aria-label=\"Slower\">&minus;</button><input type=\"range\" id=\"bt-tempo\" min=\"50\" max=\"180\" step=\"1\" aria-label=\"Tempo\"><button class=\"tb\" id=\"bt-up\" aria-label=\"Faster\">+</button><b id=\"bt-bpm\"></b></div>" +
      "<div class=\"btrow\"><span>Volume</span><input type=\"range\" id=\"bt-vol\" min=\"10\" max=\"100\" step=\"1\" aria-label=\"Beat volume\"></div>" +
      "<div class=\"row\"><button class=\"chip small\" data-opt=\"count\" aria-pressed=\"true\">Count-in</button><button class=\"chip small\" data-opt=\"fill\" aria-pressed=\"true\">Drum fills</button></div>" +
      "<div class=\"row\"><button class=\"chip small\" data-opt=\"acc\" aria-pressed=\"false\">Add bass and chords</button></div>" +
      "<div id=\"bt-accbox\" hidden><div class=\"btrow\"><span>Key</span><select id=\"bt-key\" aria-label=\"Key\"></select><select id=\"bt-prog\" aria-label=\"Chord progression\"></select></div>" +
      "<div class=\"row\"><button class=\"chip small\" data-opt=\"bass\" aria-pressed=\"true\">Bass</button><button class=\"chip small\" data-opt=\"chords\" aria-pressed=\"true\">Chords</button></div>" +
      "<div id=\"bt-chords\" class=\"bchords\"></div><p id=\"bt-fit\"></p></div>" +
      "<button class=\"cta big\" id=\"bt-go\" aria-pressed=\"false\">Start beat</button>";
    e.innerHTML = h;
    plEl.stage.appendChild(e); BEAT.el = e;
    e.querySelectorAll("[data-style]").forEach(function (c) { c.addEventListener("click", function () { beatSet(c.getAttribute("data-style")); }); });
    BEAT_KEYS.forEach(function (k, i) { var o = document.createElement("option"); o.value = i; o.textContent = k; e.querySelector("#bt-key").appendChild(o); });
    BEAT_PROGS.forEach(function (p, i) { var o = document.createElement("option"); o.value = p.id; o.textContent = p.name; e.querySelector("#bt-prog").appendChild(o); });
    e.querySelector("#bt-key").addEventListener("change", function (ev) { BEAT.key = Number(ev.target.value); beatSave(); beatPaint(); });
    e.querySelector("#bt-prog").addEventListener("change", function (ev) { BEAT.prog = ev.target.value; beatSave(); if (BEAT.on) { BEAT.bar = 0; BEAT.step = 0; BEAT.next = Math.max(BEAT.next, ctx.currentTime + 0.05); } beatPaint(); });
    ["acc", "bass", "chords"].forEach(function (k) { e.querySelector("[data-opt=" + k + "]").addEventListener("click", function () { BEAT[k] = !BEAT[k]; beatSave(); beatPaint(); }); });
    e.querySelector("#bt-x").addEventListener("click", function () { e.hidden = true; });
    e.querySelector("#bt-go").addEventListener("click", function () { if (BEAT.on) beatStop(); else beatStart(); });
    e.querySelector("#bt-tempo").addEventListener("input", function (ev) { BEAT.bpm = Number(ev.target.value); beatSave(); beatPaint(); });
    e.querySelector("#bt-down").addEventListener("click", function () { BEAT.bpm = plClamp(BEAT.bpm - 2, 50, 180); beatSave(); beatPaint(); });
    e.querySelector("#bt-up").addEventListener("click", function () { BEAT.bpm = plClamp(BEAT.bpm + 2, 50, 180); beatSave(); beatPaint(); });
    e.querySelector("#bt-vol").addEventListener("input", function (ev) { BEAT.vol = Number(ev.target.value) / 100; if (BEAT.bus) BEAT.bus.gain.value = BEAT.vol; beatSave(); });
    e.querySelector("[data-opt=fill]").addEventListener("click", function () { BEAT.fill = !BEAT.fill; beatSave(); beatPaint(); });
    e.querySelector("[data-opt=count]").addEventListener("click", function () { BEAT.count = !BEAT.count; beatSave(); beatPaint(); });
    var bb = document.getElementById("pl-beat");
    if (bb) bb.addEventListener("click", function () {
      e.hidden = !e.hidden;
      if (!e.hidden) { initAudio(); beatLoad(); var op = document.getElementById("pl-pop"); if (op) op.hidden = true; }
    });
    beatPaint();
  }
