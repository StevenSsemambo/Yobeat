(function () {
/* ==== 000-core.js ==== */
  /* ---------- Core: shared constants and the small saved play state ---------- */
  var NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  var SCALES = { major: { name: "Major", per: 7, iv: [0, 2, 4, 5, 7, 9, 11, 12] } };
  var INSTS = { keys: [["piano", "Piano"], ["keys", "E-piano"], ["guitar", "Guitar"]] };
  function pickInst(v) {
    return INSTS.keys.some(function (x) { return x[0] === v; }) ? v : "piano";
  }

  /* state.inst.keys: the sound used for playing. state.root and scale drive the "key guide" on the stage (C major). */
  var state = { inst: { keys: "piano" }, master: 0.85, vol: { keys: 0.85 }, root: 0, scale: "major" };
  var STATE_KEY = "yobeat-play";
  function save() {
    try { localStorage.setItem(STATE_KEY, JSON.stringify({ inst: state.inst.keys, master: state.master })); } catch (e) {}
  }
  function load() {
    try {
      var s = JSON.parse(localStorage.getItem(STATE_KEY) || "null");
      if (!s) return;
      state.inst.keys = pickInst(s.inst);
      if (typeof s.master === "number" && s.master >= 0.1 && s.master <= 1) state.master = s.master;
    } catch (e) {}
  }

/* ==== 020-audio.js ==== */
  /* ---------- Audio: piano, electric piano and guitar sounds made in the browser (works offline) ---------- */
  var ctx = null, master = null, noiseBuf = null, keysBus = null, cur = null, hv = 1;

  /* Real grand piano: recorded notes (Salamander Grand Piano, Alexander Holm, CC BY 3.0) every minor third, pitched to the exact key.
     Until they have loaded, or if they cannot load, the built-in synthesized piano plays instead. */
  var SMP = { roots: [], buf: {}, loading: false };
  (function () {
    var nm = ["C", "Ds", "Fs", "A"], off = [0, 3, 6, 9];
    SMP.names = { 21: "A0" };
    for (var o = 1; o <= 8; o++) for (var k = 0; k < 4; k++) { var m = 12 * (o + 1) + off[k]; if (m <= 108) SMP.names[m] = nm[k] + o; }
    SMP.roots = Object.keys(SMP.names).map(Number).sort(function (a, b) { return a - b; });
  })();
  function smpLoad() {
    if (SMP.loading || !ctx || !window.fetch) return;
    SMP.loading = true;
    SMP.roots.forEach(function (m) {
      fetch("samples/piano/" + SMP.names[m] + ".mp3").then(function (r) { return r.ok ? r.arrayBuffer() : Promise.reject(); })
        .then(function (ab) { return new Promise(function (ok, no) { ctx.decodeAudioData(ab, ok, no); }); })
        .then(function (b) { SMP.buf[m] = b; }).catch(function () {});
    });
  }
  function smpNear(m) {
    var best = -1, bd = 99;
    for (var i = 0; i < SMP.roots.length; i++) { var r = SMP.roots[i]; if (SMP.buf[r] && Math.abs(r - m) < bd) { bd = Math.abs(r - m); best = r; } }
    return bd <= 3 ? best : -1;
  }

  /* Real classical guitar: recorded notes E2 to C5 (University of Iowa Musical Instrument Samples, prepared by Tonejs-Instruments), every semitone. */
  var SMG = { lo: 40, hi: 72, buf: {}, loading: false };
  function smgName(m) { return ["C", "Cs", "D", "Ds", "E", "F", "Fs", "G", "Gs", "A", "As", "B"][m % 12] + (Math.floor(m / 12) - 1); }
  function smgLoad() {
    if (SMG.loading || !ctx || !window.fetch) return;
    SMG.loading = true;
    for (var m = SMG.lo; m <= SMG.hi; m++) (function (mm) {
      fetch("samples/guitar/" + smgName(mm) + ".mp3").then(function (r) { return r.ok ? r.arrayBuffer() : Promise.reject(); })
        .then(function (ab) { return new Promise(function (ok, no) { ctx.decodeAudioData(ab, ok, no); }); })
        .then(function (b) { SMG.buf[mm] = b; }).catch(function () {});
    })(m);
  }
  function smgNear(m) {
    if (m < SMG.lo - 2 || m > SMG.hi + 7) return -1;
    var r = Math.max(SMG.lo, Math.min(SMG.hi, m));
    for (var d = 0; d <= 3; d++) { if (SMG.buf[r - d]) return r - d; if (d && SMG.buf[r + d]) return r + d; }
    return -1;
  }

  function initAudio() {
    if (ctx) { if (ctx.state === "suspended") ctx.resume(); return; }
    var AC = window.AudioContext || window.webkitAudioContext;
    ctx = new AC();
    var comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -10; comp.ratio.value = 6;
    master = ctx.createGain();
    master.gain.value = state.master;
    master.connect(comp);
    comp.connect(ctx.destination);
    keysBus = ctx.createGain();
    keysBus.gain.value = 1;
    keysBus.connect(master);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    var d = noiseBuf.getChannelData(0);
    for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    if (ctx.state === "suspended") ctx.resume();
    smpLoad(); smgLoad();
  }
  function setMaster(v) {
    state.master = Math.max(0.1, Math.min(1, v));
    if (master) master.gain.value = state.master;
    save();
  }

  function noise(t, dur, type, freq, q, peak, decay) {
    var s = ctx.createBufferSource();
    s.buffer = noiseBuf;
    var f = ctx.createBiquadFilter();
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    var g = ctx.createGain();
    g.gain.setValueAtTime(peak * hv, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + decay);
    s.connect(f); f.connect(g); g.connect(cur);
    s.start(t, Math.random() * 0.5);
    s.stop(t + dur);
  }

  function midiFreq(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  /* Plucked strings (Karplus-Strong). Each step averages a sample with the next one, so the loop is
     N - 0.5 samples long. The buffer is generated at a sample rate that makes that exactly one
     period of the note, so the pitch is exact; playback resamples. */
  var ksCache = {};
  function ksBuffer(f, damp, seconds, pluckPos) {
    var key = Math.round(f * 100) + ":" + damp + ":" + seconds + ":" + pluckPos;
    if (ksCache[key]) return ksCache[key];
    var N = Math.max(2, Math.round(44100 / f + 0.5));
    var sr = f * (N - 0.5);
    var n = Math.round(sr * seconds);
    var buf = ctx.createBuffer(1, n, sr);
    var d = buf.getChannelData(0);
    var line = new Float32Array(N), seed = 22695477 + N, i;
    for (i = 0; i < N; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      line[i] = (seed / 4294967296) * 2 - 1;
    }
    if (pluckPos > 0) {
      var k = Math.max(1, Math.round(N * pluckPos)), tmp = new Float32Array(N);
      for (i = 0; i < N; i++) tmp[i] = line[i] - line[(i + k) % N];
      line = tmp;
    }
    for (i = 0; i < n; i++) {
      var idx = i % N, nxt = (idx + 1) % N, y = line[idx];
      d[i] = y;
      line[idx] = damp * 0.5 * (y + line[nxt]);
    }
    ksCache[key] = buf;
    return buf;
  }

  var INSTR = {
    piano: function (f, t, len) {
      var m = Math.round(69 + 12 * Math.log(f / 440) / Math.LN2), r = smpNear(m);
      if (r < 0) { INSTR.pianoSynth(f, t, len); return; }
      var src = ctx.createBufferSource(), g = ctx.createGain();
      src.buffer = SMP.buf[r];
      src.playbackRate.value = Math.pow(2, (m - r) / 12);
      if (len === Infinity) {
        /* key held down: the note rings and slowly dies away by itself; off() is the damper coming down */
        g.gain.setValueAtTime(1, t);
        src.connect(g); g.connect(cur); src.start(t);
        return { off: function (when, fade) {
          try {
            g.gain.cancelScheduledValues(when); g.gain.setValueAtTime(Math.max(0.001, g.gain.value), when);
            g.gain.exponentialRampToValueAtTime(0.001, when + fade); src.stop(when + fade + 0.05);
          } catch (e) {}
        } };
      }
      var hold = Math.min(6.5, 1.1 + len * 2.2);
      g.gain.setValueAtTime(1, t);
      g.gain.setValueAtTime(1, t + hold);
      g.gain.exponentialRampToValueAtTime(0.001, t + hold + 0.6);
      src.connect(g); g.connect(cur);
      src.start(t); src.stop(t + hold + 0.65);
    },
    pianoSynth: function (f, t, len) {
      var tau = Math.max(0.7, Math.min(3.2, 3.2 - 0.55 * Math.log(f / 110) / Math.LN2));
      var dur = Math.min(3, 0.6 + len * 1.4 + tau * 0.45);
      var top = Math.min(8, Math.max(3, Math.floor(7000 / f)));
      for (var n = 1; n <= top; n++) {
        var o = ctx.createOscillator(), g = ctx.createGain();
        o.type = "sine";
        o.frequency.value = f * n * Math.sqrt(1 + 0.0004 * n * n);
        var a = (n % 2 === 0 ? 0.7 : 1) / Math.pow(n, 1.2) * 0.5;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(a, t + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0008, t + dur / (1 + 0.55 * (n - 1)));
        o.connect(g); g.connect(cur);
        o.start(t); o.stop(t + dur + 0.05);
      }
      noise(t, 0.06, "bandpass", Math.min(4000, f * 6), 1.2, 0.07, 0.03);
    },
    guitar: function (f, t, len) {
      var gm = Math.round(69 + 12 * Math.log(f / 440) / Math.LN2), gr = smgNear(gm);
      if (gr >= 0) {
        var gs = ctx.createBufferSource(), gg = ctx.createGain();
        gs.buffer = SMG.buf[gr]; gs.playbackRate.value = Math.pow(2, (gm - gr) / 12);
        var gh = Math.min(3.6, 0.7 + len * 2);
        gg.gain.setValueAtTime(0.85, t); gg.gain.setValueAtTime(0.85, t + gh); gg.gain.exponentialRampToValueAtTime(0.001, t + gh + 0.45);
        gs.connect(gg); gg.connect(cur); gs.start(t); gs.stop(t + gh + 0.5);
        return;
      }
      INSTR.guitarSynth(f, t, len);
    },
    guitarSynth: function (f, t, len) {
      var buf = ksBuffer(f, 0.9972, 1.8, 0.14);
      var src = ctx.createBufferSource(), g = ctx.createGain(), lp = ctx.createBiquadFilter();
      src.buffer = buf;
      lp.type = "lowpass"; lp.frequency.value = 3600; lp.Q.value = 0.7;
      var hold = Math.max(0.45, len * 2);
      g.gain.setValueAtTime(0.9, t);
      g.gain.setValueAtTime(0.9, t + hold);
      g.gain.exponentialRampToValueAtTime(0.001, t + hold + 0.5);
      src.connect(lp); lp.connect(g); g.connect(cur);
      src.start(t); src.stop(t + hold + 0.55);
    },
    keys: function (f, t, len) {
      var c = ctx.createOscillator(), m = ctx.createOscillator(), mg = ctx.createGain(), g = ctx.createGain();
      c.type = "sine"; c.frequency.value = f;
      m.type = "sine"; m.frequency.value = f;
      mg.gain.setValueAtTime(f * 2.4, t);
      mg.gain.exponentialRampToValueAtTime(f * 0.12, t + 0.55);
      m.connect(mg); mg.connect(c.frequency);
      var dur = Math.min(2.6, 0.8 + len * 1.5);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.6, t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      c.connect(g); g.connect(cur);
      c.start(t); m.start(t); c.stop(t + dur + 0.05); m.stop(t + dur + 0.05);
    }
  };

  /* One played note through the chosen sound, at a given loudness. */
  function playMidi(m, t, len, vel) {
    if (!ctx || !keysBus) return;
    var g = ctx.createGain();
    g.gain.value = typeof vel === "number" ? vel : 0.8;
    g.connect(keysBus);
    cur = g;
    return (INSTR[state.inst.keys] || INSTR.piano)(midiFreq(m), t, len);
  }
  function pianoHeldOk(m) { return state.inst.keys === "piano" && smpNear(m) >= 0; }

/* ==== 080-tabs.js ==== */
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

/* ==== 100-stage.js ==== */
  /* ---------- Stage: full-screen piano and guitar, used for free play and for lessons ---------- */
  var PL = { mode: "piano", open: false, guide: true, names: true, sustain: false, chords: false,
    start: 14, vis: 8, fret: 0, built: false, touches: {}, kw: 40, kc: false, big: false, lefty: false, lastChord: "" };
  var P_LO = 36, N_WHITE = 36, WSEM = [0, 2, 4, 5, 7, 9, 11];
  var G_LOW = [40, 45, 50, 55, 59, 64];          /* open strings, low E to high e */
  var G_MAX = 16, G_VIS = 8;
  var G_CHORDS = [["Am", [-1, 0, 2, 2, 1, 0]], ["C", [-1, 3, 2, 0, 1, 0]], ["Bm", [-1, 2, 4, 4, 3, 2]], ["E", [0, 2, 2, 1, 0, 0]],
    ["Dm", [-1, -1, 0, 2, 3, 1]], ["F", [1, 3, 3, 2, 1, 1]], ["Em", [0, 2, 2, 0, 0, 0]], ["G", [3, 2, 0, 0, 0, 3]], ["D", [-1, -1, 0, 2, 3, 2]], ["A", [-1, 0, 2, 2, 2, 0]]];
  var PL_HELP = {
    piano: "Tap or slide across the keys. Hit lower on a key for a louder note. On a computer keyboard: Z to / play the lower octave, Q to ] the upper one, and the number row plays the black keys. Hold Shift to play a key one octave higher, so the whole keyboard is reachable. Left and right arrows move the range; up and down arrows move the letters one octave. Switch on Key letters to see them on the keys.",
    guitar: "Tap frets, or drag across the strings to strum. Tap a chord on the right to strum it. On a computer keyboard: 1 to 0 strum the chords, the Q, A and Z rows are the frets (hold Shift for the lower three strings), Space strums again, arrows move along the neck."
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
    var voices = [];
    notes.forEach(function (n, i) {
      var held = PL.mode === "piano" && pianoHeldOk(n);
      var v = playMidi(n, t + i * 0.012, held ? Infinity : (PL.sustain ? 2.4 : 0.9), vel);
      if (held && v && v.off) voices.push(v);
    });
    el.classList.add("down");
    PL.touches[pid] = { el: el, t0: ctx.currentTime, voices: voices };
  }
  function noteOff(pid) {
    var tc = PL.touches[pid];
    if (!tc) return;
    tc.el.classList.remove("down");
    if (tc.voices && tc.voices.length && !PL.sustain) {
      var now = ctx.currentTime, fade = 0.22;
      tc.voices.forEach(function (v) { v.off(now, fade); });
    }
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
    ["guide", "names", "sustain", "chords", "kc", "big", "lefty"].forEach(function (k) { plOpt[k].setAttribute("aria-pressed", PL[k] ? "true" : "false"); });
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
    plKeysPaint();
  }
  function buildPiano() {
    var b = plEl.board, w = b.clientWidth;
    if (!w) return false;
    b.className = "pboard" + (PL.guide ? " pl-guide" : "") + (PL.names ? " pl-names" : "") + (PL.kc ? " pl-kc" : "");
    b.innerHTML = "";
    plKeys = {};
    PL.vis = plClamp(Math.round(w / (PL.big ? 64 : 42)), 5, 24);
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
      k.innerHTML = "<span>" + midiName(m) + "</span><i class=\"kc\"></i>";
      tr.appendChild(k); plKeys[m] = k;
      if (hasBlack(i)) {
        var bk = document.createElement("div"), bw = PL.kw * 0.62;
        bk.className = "bk";
        bk.style.left = (i + 1) * PL.kw - bw / 2 + "px"; bk.style.width = bw + "px";
        bk.setAttribute("data-midi", String(m + 1));
        bk.innerHTML = "<i class=\"kc\"></i>";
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
    b.className = "pboard gboard" + (PL.guide ? " pl-guide" : "") + (PL.names ? " pl-names" : "") + (PL.kc ? " pl-kc" : "") + (PL.lefty ? " lefty" : "");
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
        cell.innerHTML = "<span>" + (PL.names ? NOTE_NAMES[m % 12] : "") + "</span><i class=\"kc\"></i>";
        r.appendChild(cell);
        if (!plKeys[m]) plKeys[m] = cell;
      }
      b.appendChild(r);
    }
    plEl.gtitle.textContent = "Frets " + PL.fret + " to " + (PL.fret + G_VIS - 1);
    renderPlay();
    plKeysPaint();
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
    if (name) PL.lastChord = name;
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
    beatStop(); if (BEAT.el) BEAT.el.hidden = true;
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
      c.textContent = nm; c.setAttribute("data-chord", nm); c.appendChild(document.createElement("i")).className = "kc";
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
    [["guide", "Key guide"], ["names", "Note names"], ["sustain", "Sustain"], ["chords", "Chords"], ["kc", "Key letters"], ["big", "Big keys"], ["lefty", "Left-handed"]].forEach(function (x) {
      var c = document.createElement("button");
      c.className = "chip"; c.textContent = x[1]; c.setAttribute("aria-pressed", "false");
      c.addEventListener("click", function () {
        PL[x[0]] = !PL[x[0]];
        try { localStorage.setItem("yobeat-acc", JSON.stringify({ big: PL.big, lefty: PL.lefty })); } catch (e) {}
        if (x[0] === "guide" || x[0] === "names" || x[0] === "big") buildBoard(); else if (x[0] === "lefty") plEl.board.classList.toggle("lefty", PL.lefty && PL.mode === "guitar"); else { if (x[0] === "kc") plEl.board.classList.toggle("pl-kc", PL.kc); renderPlay(); }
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
      c.addEventListener("click", function () {
        openStage(c.getAttribute("data-inst"));
        var seen = false; try { seen = !!localStorage.getItem("yobeat-kbguide"); } catch (e) {}
        if (PL.kc && !seen) setTimeout(function () { if (PL.open && !LS.on) kbGuideOpen(); }, 500);
      });
    });
  }


/* ==== 105-keys.js ==== */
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

/* ==== 108-beat.js ==== */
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

/* ==== 110-lessons.js ==== */
  /* ---------- Lessons: follow the glowing keys, frets and chords ---------- */
  var LS = { early: 0, late: 0, started: 0, nextFn: null, tab: false, on: false, lesson: null, mode: "wait", state: "off", events: [], steps: [], idx: 0, view: 0, t0: 0, spb: 0.75, win: 0.4, tg: [], raf: 0, rows: 1 };
  var lsEl = {}, lsModeChips = {}, lsStars = {}, lsRows = [];
  try { lsStars = JSON.parse(localStorage.getItem("yobeat-stars") || "{}") || {}; } catch (e) { lsStars = {}; }
  function lsSaveStars() { try { localStorage.setItem("yobeat-stars", JSON.stringify(lsStars)); } catch (e) {} }
  function starsText(n) { return "★★★".slice(0, n) + "☆☆☆".slice(0, 3 - n); }

  function buildLessons() {
    ["bar", "exit", "title", "prog", "mode", "hear", "start", "ribbon", "track", "hit", "fb", "count", "res", "stars", "rt", "rs", "coach", "next", "retry", "done"].forEach(function (id) {
      lsEl[id] = document.getElementById("ls-" + id);
    });
    [["wait", "Wait for me"], ["time", "Keep time"]].forEach(function (x) {
      var c = document.createElement("button");
      c.className = "chip"; c.textContent = x[1]; c.setAttribute("aria-pressed", x[0] === LS.mode ? "true" : "false");
      c.addEventListener("click", function () { if (LS.mode !== x[0]) { LS.mode = x[0]; lsReady(); } });
      lsEl.mode.appendChild(c); lsModeChips[x[0]] = c;
    });
    lsEl.exit.addEventListener("click", lsExit);
    lsEl.start.addEventListener("click", lsStart);
    lsEl.retry.addEventListener("click", function () { lsEl.res.hidden = true; lsStart(); });
    lsEl.done.addEventListener("click", lsExit);
    lsEl.hear.addEventListener("click", function () { lsHear(); });
    lsEl.next.addEventListener("click", function () { var f = LS.nextFn; lsExit(); if (f) setTimeout(f, 60); });
  }
  var TAB_LAB = ["E", "A", "D", "G", "B", "e"];
  function lsRowOf(e) { return LS.tab ? lsRows.indexOf(e.key.split("-")[0]) : (e.row || 0); }
  function lsPrepare(l) {
    LS.lesson = l;
    LS.spb = 60 / l.bpm;
    LS.events = l.ev.map(function (e) { return { b: e.b, d: e.d, kind: e.kind, key: e.key, label: e.label, hide: !!e.hide, state: "", el: null, row: 0 }; });
    var map = {}, steps = [];
    LS.events.forEach(function (e) {
      var k = String(Math.round(e.b * 1000));
      if (!map[k]) { map[k] = { b: e.b, evs: [], left: [] }; steps.push(map[k]); }
      map[k].evs.push(e);
    });
    LS.steps = steps;
    LS.endBeat = LS.events.reduce(function (m, e) { return Math.max(m, e.b + e.d); }, 0);
    var gap = 1, last = {};
    LS.events.forEach(function (e) {
      var kk = e.kind + ":" + e.key;
      if (last[kk] !== undefined) gap = Math.min(gap, e.b - last[kk]);
      last[kk] = e.b;
    });
    LS.win = plClamp(Math.max(gap * 0.45, 0.11 / LS.spb), 0.12, 0.5);
    LS.bpb = (l.song && l.song.bpb) || 4;
    LS.chart = !!(l.song && l.song.chart);
    LS.ear = !!l.ear;
    lsRows = [];
    LS.tab = l.inst === "guitar" && LS.events.some(function (e) { return e.kind === "f"; });
    if (LS.tab) lsRows = ["5", "4", "3", "2", "1", "0"];
    LS.rows = Math.max(1, lsRows.length);
    if (!LS.tab) {
      /* Notes played together get their own lane, highest note on top, so none of them hide behind another. */
      var maxn = 1;
      steps.forEach(function (st) {
        var ns = st.evs.filter(function (e) { return e.kind === "n"; }).sort(function (a, b) { return b.key - a.key; });
        ns.forEach(function (e, i) { e.row = Math.min(i, 3); });
        maxn = Math.max(maxn, Math.min(ns.length, 4));
      });
      LS.rows = maxn;
      if (LS.chart) { LS.events.forEach(function (e) { e.row = 0; }); LS.rows = 1; }
    }
    LS.rh = LS.rows > 2 ? 24 : 30;
  }
  function lsBuildRibbon() {
    var tr = lsEl.track;
    tr.innerHTML = "";
    lsEl.ribbon.style.height = (LS.rows * LS.rh + 14) + "px";
    Array.prototype.slice.call(lsEl.ribbon.querySelectorAll(".rowlab")).forEach(function (n) { n.remove(); });
    if (LS.tab) lsRows.forEach(function (sidx, r) {
      var lab = document.createElement("div");
      lab.className = "rowlab"; lab.textContent = TAB_LAB[Number(sidx)]; lab.style.top = (7 + r * LS.rh) + "px"; lab.style.color = "var(--c-keys)";
      lsEl.ribbon.appendChild(lab);
    });
    LS.events.forEach(function (e) {
      var d = document.createElement("div");
      d.className = "rb";
      if (e.hide) d.style.display = "none";
      d.textContent = e.label;
      d.style.top = (7 + (lsRowOf(e) < 0 ? 0 : lsRowOf(e)) * LS.rh) + "px";
      if (LS.rh < 30) d.style.height = (LS.rh - 3) + "px";
      d.style.width = Math.max(34, e.d * 70 - 4) + "px";
      tr.appendChild(d);
      e.el = d;
    });
  }
  function lsResetEvents() {
    LS.events.forEach(function (e) { e.state = ""; if (e.el) e.el.className = "rb"; });
    LS.steps.forEach(function (st) { st.left = st.evs.map(function (e) { return e.kind + ":" + e.key; }); });
    LS.early = 0; LS.late = 0; LS.idx = 0; LS.score = 0; LS.combo = 0; LS.bestCombo = 0; LS.wrong = 0; LS.wb = {}; LS.cnt = { perfect: 0, good: 0, ok: 0, miss: 0 };
  }
  function lsReady() {
    LS.state = "ready";
    lsResetEvents();
    LS.view = LS.steps.length ? LS.steps[0].b : 0;
    Object.keys(lsModeChips).forEach(function (k) { lsModeChips[k].setAttribute("aria-pressed", LS.mode === k ? "true" : "false"); });
    lsEl.start.textContent = "Start";
    lsEl.hear.disabled = LS.ear && LS.hearLeft <= 0;
    lsEl.res.hidden = true;
    lsEl.count.textContent = "";
    lsEl.prog.textContent = LS.ear ? (LS.lesson.prompt || "Listen, then play it back") : LS.lesson.level + " · " + LS.lesson.bpm + " BPM · press Start";
  }
  function lsOpen(l) {
    beatStop(); if (BEAT.el) BEAT.el.hidden = true;
    lsPrepare(l);
    LS.on = true;
    plEl.stage.classList.add("lesson-on");
    lsEl.bar.hidden = false;
    lsEl.ribbon.hidden = !!l.ear;
    lsEl.mode.hidden = !!(l.ear || l.cmp);
    if (l.ear || l.cmp) LS.mode = "wait";
    if (l.ear) LS.hearLeft = l.noHear ? 0 : 3;
    lsEl.title.textContent = l.name;
    openStage(l.inst);
    if (l.inst === "guitar") {
      var cs = [];
      LS.events.forEach(function (e) { if (e.kind === "c" && cs.indexOf(e.key) < 0) cs.push(e.key); });
      if (cs.length) { G_EASY.forEach(function (n) { if (cs.length < 6 && cs.indexOf(n) < 0) cs.push(n); }); plSetChords(cs); } else plSetChords(null);
      if (LS.tab) {
        var fr = LS.events.map(function (e) { return Number(e.key.split("-")[1]); });
        PL.fret = Math.max.apply(null, fr) < G_VIS ? 0 : plClamp(Math.min.apply(null, fr), 0, G_MAX - G_VIS);
        buildGuitar();
      }
    }
    lsBuildRibbon();
    if (l.inst === "piano") {
      var mids = LS.events.map(function (e) { return e.key; });
      var wi = function (m) { var o = Math.floor((m - P_LO) / 12), r = (m - P_LO) % 12; return 7 * o + Math.max(0, WSEM.indexOf(r)); };
      var lo = wi(Math.min.apply(null, mids)), hi = wi(Math.max.apply(null, mids));
      var span = hi - lo + 1;
      var fit = function (n) {
        if (!plEl.track) buildBoard();
        if (plEl.track) { setStart(lo - Math.max(0, Math.floor((PL.vis - span) / 2))); lsBuildRibbon(); }
        else if (n < 20) setTimeout(function () { fit(n + 1); }, 50);
      };
      fit(0);
    }
    lsReady();
    plKeysPaint();
    cancelAnimationFrame(LS.raf);
    LS.raf = requestAnimationFrame(lsFrame);
    if (l.ear) setTimeout(function () { if (LS.on && LS.ear && LS.state === "ready") { lsStart(); if (!l.noHear) lsHear(true); } }, 700);
  }
  function lsStop() {
    LS.state = "off";
    cancelAnimationFrame(LS.raf);
    LS.tg.forEach(function (el) { el.classList.remove("tgt"); });
    LS.tg = [];
  }
  function lessonStop() {
    if (!LS.on) return;
    lsStop();
    LS.on = false;
    plEl.stage.classList.remove("lesson-on");
    lsEl.bar.hidden = true;
    lsEl.ribbon.hidden = true;
    lsEl.mode.hidden = false;
    lsEl.res.hidden = true;
    if (plEl.chords) plSetChords(null);
    plKeysPaint();
    if (typeof lrnRefresh === "function") lrnRefresh();
    lsEl.retry.hidden = false;
    if (typeof earBack === "function") earBack();
    if (typeof cmpBack === "function") cmpBack();
    if (typeof songRefresh === "function") songRefresh();
  }
  function lsExit() { closeStage(); }

  function lsStart() {
    initAudio();
    lsResetEvents();
    LS.started = Date.now();
    LS.state = "run";
    lsEl.res.hidden = true;
    lsEl.start.textContent = "Restart";
    lsEl.hear.disabled = LS.ear ? LS.hearLeft <= 0 : true;
    if (LS.mode === "time") {
      LS.t0 = ctx.currentTime + 0.2 + LS.bpb * LS.spb;
      LS.nextClick = -LS.bpb;
    } else {
      LS.view = LS.steps[0].b;
    }
    cancelAnimationFrame(LS.raf);
    LS.raf = requestAnimationFrame(lsFrame);
  }
  function lsClick(t, accent) {
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = accent ? 1500 : 1000;
    g.gain.setValueAtTime(0.16, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + 0.06);
  }
  function lsFb(txt) {
    lsEl.fb.textContent = txt;
    lsEl.fb.classList.add("show");
    clearTimeout(LS.fbT);
    LS.fbT = setTimeout(function () { lsEl.fb.classList.remove("show"); }, 450);
  }
  function lsFlash(el, cls) {
    if (!el) return;
    el.classList.add(cls);
    setTimeout(function () { el.classList.remove(cls); }, 220);
  }
  function lsElFor(kind, key) {
    if (kind === "n") return plKeys[key] || null;
    if (kind === "p") return plEl.board.querySelector('[data-pad="' + key + '"]');
    if (kind === "f") { var q = key.split("-"); return plEl.board.querySelector('.gc[data-str="' + q[0] + '"][data-fret="' + q[1] + '"]'); }
    return plEl.chords.querySelector('[data-chord="' + key + '"]');
  }
  function lessonHit(kind, key, el) {
    if (GD.expect) gdHit(kind, key);
    if (!LS.on || LS.state !== "run") return;
    var id = kind + ":" + key, i;
    if (LS.mode === "wait") {
      var st = LS.steps[LS.idx];
      if (!st) return;
      i = st.left.indexOf(id);
      if (i >= 0) {
        st.left.splice(i, 1);
        st.evs.forEach(function (e) { if (e.kind === kind && e.key === key && e.el) { e.state = "done"; e.el.classList.add("done"); } });
        if (!st.left.length) {
          LS.idx++;
          lsFb("Nice!");
          if (LS.idx >= LS.steps.length) lsFinish();
        }
      } else {
        LS.wrong++;
        lsFlash(el, "wrong");
      }
    } else {
      var bn = (ctx.currentTime - LS.t0) / LS.spb, best = null, bd = 1e9;
      LS.events.forEach(function (e) {
        if (e.state || e.kind !== kind || e.key !== key) return;
        var d = Math.abs(e.b - bn);
        if (d <= LS.win && d < bd) { best = e; bd = d; }
      });
      if (best) {
        var g = bd <= LS.win * 0.4 ? "perfect" : bd <= LS.win * 0.75 ? "good" : "ok";
        best.state = g; best.dt = bn - best.b;
        if (bn - best.b < -LS.win * 0.4) LS.early++; else if (bn - best.b > LS.win * 0.4) LS.late++;
        best.el.classList.add(g);
        LS.cnt[g]++;
        LS.combo++;
        LS.bestCombo = Math.max(LS.bestCombo, LS.combo);
        LS.score += (g === "perfect" ? 100 : g === "good" ? 60 : 30) + Math.min(LS.combo, 10) * 5;
        lsFb(g === "perfect" ? "Perfect!" : g === "good" ? "Good" : "Early/late");
      } else if (bn > -0.5) {
        LS.combo = 0; LS.wrong++;
        var wbi = Math.max(0, Math.floor(bn / LS.bpb)); LS.wb[wbi] = (LS.wb[wbi] || 0) + 1;
        lsFlash(el, "wrong");
      }
    }
  }
  function lsFinish() {
    if (LS.state === "done") return;
    var total = LS.events.length, stars, title, detail, l0 = LS.lesson;
    if (LS.mode === "time") {
      LS.events.forEach(function (e) { if (!e.state) { e.state = "miss"; e.el.classList.add("miss"); LS.cnt.miss++; } });
      var acc = (LS.cnt.perfect + LS.cnt.good * 0.7 + LS.cnt.ok * 0.4) / total;
      stars = acc >= 0.85 ? 3 : acc >= 0.6 ? 2 : acc >= 0.3 ? 1 : 0;
      title = stars === 3 ? "Great timing!" : stars === 2 ? "Nice playing!" : stars === 1 ? "Getting there" : "Keep practising";
      detail = LS.cnt.perfect + " perfect, " + LS.cnt.good + " good, " + LS.cnt.ok + " early or late, " + LS.cnt.miss + " missed. Score " + LS.score + ", best streak " + LS.bestCombo + ".";
    } else {
      stars = LS.wrong <= 2 ? 3 : LS.wrong <= 6 ? 2 : 1;
      title = stars === 3 ? "Clean run!" : "You finished it";
      detail = LS.wrong === 0 ? "No wrong notes." : LS.wrong + " wrong " + (LS.wrong === 1 ? "tap" : "taps") + ". Try “Keep time” next.";
    }
    var sg = l0.song ? songAfter(l0) : l0.ear ? earAfter(l0) : l0.cmp ? cmpAfter(l0) : null;
    if (sg && sg.mark) { stars = sg.stars; title = sg.title; detail = sg.detail; }
    LS.state = "done";
    LS.tg.forEach(function (el) { el.classList.remove("tgt"); });
    LS.tg = [];
    var l = LS.lesson;
    if (stars > (lsStars[l.id] || 0)) { if (typeof acadStars === "function") acadStars(l.id, stars - (lsStars[l.id] || 0)); lsStars[l.id] = stars; lsSaveStars(); }
    lsEl.stars.innerHTML = [0, 1, 2].map(function (k) { return '<span class="' + (k < stars ? "" : "off") + '">★</span>'; }).join("");
    var fin = typeof lrnOnFinish === "function" ? lrnOnFinish(l, stars, { mode: LS.mode, wrong: LS.wrong, early: LS.early, late: LS.late, cnt: LS.cnt, secs: (Date.now() - LS.started) / 1000 }) : null;
    if (sg) { fin = fin || { coach: "" }; if (sg.coach) fin.coach = sg.coach; fin.next = sg.next; fin.nextLabel = sg.nextLabel; }
    LS.nextFn = fin && fin.next ? fin.next : null;
    lsEl.next.hidden = !LS.nextFn;
    lsEl.next.textContent = fin && fin.nextLabel ? fin.nextLabel : "Next";
    lsEl.coach.textContent = fin ? fin.coach : "";
    lsEl.rt.textContent = title;
    lsEl.rs.textContent = detail;
    lsEl.res.hidden = false;
    lsEl.hear.disabled = LS.ear && LS.hearLeft <= 0;
    lsEl.start.textContent = "Start";
    lsEl.count.textContent = "";
  }

  function lsHear(auto) {
    if (LS.ear && !auto) { if (LS.hearLeft <= 0) return; LS.hearLeft--; }
    initAudio();
    var t0 = ctx.currentTime + 0.15, spb = LS.spb;
    LS.events.forEach(function (e) {
      var t = t0 + e.b * spb;
      if (e.kind === "n") playMidi(e.key, t, Math.max(0.25, e.d * spb * 0.95), 0.8);
      else if (e.kind === "f") { var fq = e.key.split("-"); playMidi(G_LOW[Number(fq[0])] + Number(fq[1]), t, Math.max(0.3, e.d * spb * 0.95), 0.8); }
      else {
        var shape = G_LIB[e.key];
        shape.forEach(function (f, i) { if (f >= 0) playMidi(G_LOW[i] + f, t + i * 0.028, 1.2, 0.75); });
      }
    });
    lsEl.hear.disabled = true;
    setTimeout(function () { if (LS.on && (LS.state !== "run" || LS.ear)) lsEl.hear.disabled = LS.ear && LS.hearLeft <= 0; }, (LS.endBeat * spb + 1) * 1000);
  }

  function lsFrame() {
    if (!LS.on) return;
    var W = lsEl.ribbon.clientWidth || 300, hitX = Math.min(90, W * 0.14);
    lsEl.hit.style.left = hitX + "px";
    lsEl.fb.style.left = hitX + 12 + "px";
    var ref = LS.view, i, tgs = [];
    if (LS.state === "run" && LS.mode === "time") {
      var bn = (ctx.currentTime - LS.t0) / LS.spb;
      ref = bn;
      while (LS.t0 + LS.nextClick * LS.spb < ctx.currentTime + 0.2 && LS.nextClick <= LS.endBeat + 1) {
        var sgs = LS.lesson.song, tt = LS.t0 + LS.nextClick * LS.spb;
        if (sgs && sgs.bkBars && SG.bk && LS.nextClick >= 0) sgBeat(sgs.bkBars, LS.nextClick, tt, LS.spb, LS.bpb);
        else lsClick(tt, ((LS.nextClick % LS.bpb) + LS.bpb) % LS.bpb === 0);
        LS.nextClick++;
      }
      LS.events.forEach(function (e) {
        if (!e.state && e.b + LS.win < bn) { e.state = "miss"; e.el.classList.add("miss"); LS.cnt.miss++; LS.combo = 0; }
        if (!e.state && e.b - bn < 1 && e.b - bn > -LS.win) tgs.push(lsElFor(e.kind, e.key));
      });
      lsEl.count.textContent = bn < -0.05 ? String(Math.min(LS.bpb, Math.ceil(-bn))) : "";
      lsEl.prog.textContent = "Score " + LS.score + " · streak " + LS.combo;
      if (bn > LS.endBeat + 1.2) lsFinish();
    } else if (LS.state === "run") {
      var st = LS.steps[LS.idx];
      if (st) {
        LS.view += (st.b - LS.view) * 0.22;
        ref = LS.view;
        st.left.forEach(function (id) { var q = id.split(":"); tgs.push(lsElFor(q[0], q[0] === "n" ? Number(q[1]) : q[1])); });
        lsEl.prog.textContent = LS.ear ? LS.lesson.prompt || "Note " + (LS.idx + 1) + " of " + LS.steps.length + " · replays left: " + LS.hearLeft : "Step " + (LS.idx + 1) + " of " + LS.steps.length;
      }
    } else if (LS.state === "ready") {
      var st0 = LS.steps[0];
      if (st0) st0.evs.forEach(function (e) { tgs.push(lsElFor(e.kind, e.key)); });
    }
    LS.events.forEach(function (e) {
      var x = hitX + (e.b - ref) * 70;
      var vis = x > -120 && x < W + 20;
      e.el.style.visibility = vis ? "visible" : "hidden";
      if (vis) e.el.style.transform = "translateX(" + x.toFixed(1) + "px)";
    });
    if ((LS.chart && LS.mode === "time") || LS.ear) tgs = [];
    tgs = tgs.filter(function (el) { return !!el; });
    LS.tg.forEach(function (el) { if (tgs.indexOf(el) < 0) el.classList.remove("tgt"); });
    tgs.forEach(function (el) { el.classList.add("tgt"); });
    LS.tg = tgs;
    LS.raf = requestAnimationFrame(lsFrame);
  }


/* ==== 200-theory.js ==== */
  /* ---------- Theory engine: the one source of musical facts ----------
     The AI tutor never decides what a chord or scale contains. It names things, and this file checks them. */
  var T_PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  var T_CHORDQ = {
    "": [0, 4, 7], m: [0, 3, 7], "7": [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], sus2: [0, 2, 7], sus4: [0, 5, 7],
    add9: [0, 4, 7, 14], "5": [0, 7], dim: [0, 3, 6], aug: [0, 4, 8], m6: [0, 3, 7, 9], "6": [0, 4, 7, 9]
  };
  var T_SCALES = {
    major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], pentmaj: [0, 2, 4, 7, 9], pentmin: [0, 3, 5, 7, 10],
    blues: [0, 3, 5, 6, 7, 10], dorian: [0, 2, 3, 5, 7, 9, 10], mixolydian: [0, 2, 4, 5, 7, 9, 10]
  };
  var T_SCALE_NAMES = { major: "Major", minor: "Natural minor", pentmaj: "Major pentatonic", pentmin: "Minor pentatonic", blues: "Blues", dorian: "Dorian", mixolydian: "Mixolydian" };
  var T_CHORD_NAMES = { "": "Major", m: "Minor", "7": "Dominant 7", m7: "Minor 7", maj7: "Major 7", sus2: "Sus2", sus4: "Sus4", add9: "Add9", "5": "Power chord", dim: "Diminished", aug: "Augmented", m6: "Minor 6", "6": "Major 6" };
  var T_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

  function tPc(name) {
    var m = /^([A-G])([#b]?)$/.exec(name);
    if (!m) return -1;
    return (T_PC[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? 11 : 0)) % 12;
  }
  function tMidi(n) {
    var m = /^([A-G])([#b]?)(\d)$/.exec(n);
    if (!m) return -1;
    return 12 * (Number(m[3]) + 1) + T_PC[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0);
  }
  function tNoteName(midi) { return T_NAMES[((midi % 12) + 12) % 12] + (Math.floor(midi / 12) - 1); }
  function tChord(name) {
    var m = /^([A-G][#b]?)(.*)$/.exec(name || "");
    if (!m || !T_CHORDQ.hasOwnProperty(m[2])) return null;
    var r = tPc(m[1]);
    return { root: r, q: m[2], name: name, pcs: T_CHORDQ[m[2]].map(function (i) { return (r + i) % 12; }) };
  }
  function tScale(rootName, type) {
    var r = tPc(rootName), iv = T_SCALES[type];
    return r < 0 || !iv ? null : iv.map(function (i) { return (r + i) % 12; });
  }
  function tNames(pcs) { return pcs.map(function (p) { return T_NAMES[p]; }); }

  /* Guitar chord shapes: fret per string, low E to high e, -1 = muted. The first ten are the ones on the strum column. */
  var G_LIB = {};
  G_CHORDS.forEach(function (c) { G_LIB[c[0]] = c[1]; });
  [["E7", [0, 2, 0, 1, 0, 0]], ["A7", [-1, 0, 2, 0, 2, 0]], ["D7", [-1, -1, 0, 2, 1, 2]], ["G7", [3, 2, 0, 0, 0, 1]], ["C7", [-1, 3, 2, 3, 1, 0]],
    ["B7", [-1, 2, 1, 2, 0, 2]], ["Am7", [-1, 0, 2, 0, 1, 0]], ["Em7", [0, 2, 0, 0, 0, 0]], ["Dm7", [-1, -1, 0, 2, 1, 1]], ["Cmaj7", [-1, 3, 2, 0, 0, 0]],
    ["Fmaj7", [-1, -1, 3, 2, 1, 0]], ["Gmaj7", [3, 2, 0, 0, 0, 2]], ["Dmaj7", [-1, -1, 0, 2, 2, 2]], ["Amaj7", [-1, 0, 2, 1, 2, 0]], ["Asus2", [-1, 0, 2, 2, 0, 0]],
    ["Asus4", [-1, 0, 2, 2, 3, 0]], ["Dsus2", [-1, -1, 0, 2, 3, 0]], ["Dsus4", [-1, -1, 0, 2, 3, 3]], ["Esus4", [0, 2, 2, 2, 0, 0]], ["Cadd9", [-1, 3, 2, 0, 3, 0]],
    ["B", [-1, 2, 4, 4, 4, 2]], ["Bb", [-1, 1, 3, 3, 3, 1]], ["F#m", [2, 4, 4, 2, 2, 2]], ["Gm", [3, 5, 5, 3, 3, 3]], ["Cm", [-1, 3, 5, 5, 4, 3]],
    ["Fm", [1, 3, 3, 1, 1, 1]], ["E5", [0, 2, 2, -1, -1, -1]], ["A5", [-1, 0, 2, 2, -1, -1]], ["D5", [-1, -1, 0, 2, 3, -1]], ["G5", [3, 5, 5, -1, -1, -1]],
    ["C5", [-1, 3, 5, 5, -1, -1]]].forEach(function (c) { G_LIB[c[0]] = c[1]; });
  var G_EASY = ["Em", "Am", "C", "G", "D", "A", "E", "Dm"];

  function tShapeMidi(shape) {
    var out = [];
    shape.forEach(function (f, i) { if (f >= 0) out.push(G_LOW[i] + f); });
    return out;
  }
  /* A shape is right when every sounded note belongs to the chord and the lowest note is the root. */
  function tShapeOk(name) {
    var c = tChord(name), s = G_LIB[name];
    if (!c || !s) return false;
    var mids = tShapeMidi(s);
    if (!mids.length || mids[0] % 12 !== c.root) return false;
    return mids.every(function (m) { return c.pcs.indexOf(m % 12) >= 0; }) && c.pcs.every(function (p, k) { return k > 2 || (k === 2 && c.pcs.length > 3) || mids.some(function (m) { return m % 12 === p; }); });
  }
  function tFretsFor(midi, maxFret) {
    var out = [];
    for (var s = 0; s < 6; s++) {
      var f = midi - G_LOW[s];
      if (f >= 0 && f <= maxFret) out.push([s, f]);
    }
    return out;
  }

  /* ---- Lesson format check. The same function checks AI lessons and the lessons we wrote by hand. ----
     Sequence strings:  piano  "C4 D4:2 E4/3 C4+E4+G4:2"  (note, :beats, /finger, + joins notes played together)   guitar chords "Em:4 Am:4"   guitar tab "6.0 5.2:2"  (string.fret:beats)   r:1 is a rest of one beat */
  var T_TAB_STR = ["E", "A", "D", "G", "B", "e"];
  function tSeq(inst, type, seq, errs, max) {
    var toks = String(seq || "").trim().split(/\s+/).filter(Boolean), out = [], b = 0, i;
    if (!toks.length) { errs.push("empty sequence"); return out; }
    if (toks.length > (max || 48)) { errs.push("sequence too long"); return out; }
    for (i = 0; i < toks.length; i++) {
      var t = toks[i], m, d;
      var rm = /^r(?::(\d+(?:\.\d+)?))?$/.exec(t);
      if (rm) { var rd = rm[1] ? Number(rm[1]) : 1; if (!(rd > 0 && rd <= 8)) { errs.push("bad rest"); return []; } b += rd; continue; }
      if (type === "melody") {
        m = /^([A-G][#b]?\d(?:\+[A-G][#b]?\d)*)(?::(\d+(?:\.\d+)?))?(?:\/([1-5]))?$/.exec(t) || /^([A-G][#b]?\d(?:\+[A-G][#b]?\d)*)(?:\/([1-5]))(?::(\d+(?:\.\d+)?))$/.exec(t);
        if (!m) { errs.push("bad note " + t); return []; }
        if (m.length > 3 && /^[A-G][^\/]*\/\d:/.test(t)) { var sw = m[2]; m[2] = m[3]; m[3] = sw; }
        d = m[2] ? Number(m[2]) : 1;
        var parts = m[1].split("+"), k;
        for (k = 0; k < parts.length; k++) {
          var mid = tMidi(parts[k]);
          if (mid < 36 || mid > 96) { errs.push("note out of range " + t); return []; }
          out.push({ b: b, d: d, kind: "n", key: mid, label: parts[k].replace(/\d/, "") + (m[3] && parts.length === 1 ? "\u00B7" + m[3] : "") });
        }
      } else if (type === "chords") {
        m = /^([A-G][#b]?[a-z0-9]*)(?::(\d+(?:\.\d+)?))?$/.exec(t);
        if (!m || !G_LIB[m[1]]) { errs.push("unknown chord " + t); return []; }
        d = m[2] ? Number(m[2]) : 4;
        out.push({ b: b, d: d, kind: "c", key: m[1], label: m[1] });
      } else if (type === "tab") {
        m = /^([1-6])\.(\d{1,2})(?::(\d+(?:\.\d+)?))?$/.exec(t);
        if (!m || Number(m[2]) > 12) { errs.push("bad tab note " + t); return []; }
        d = m[3] ? Number(m[3]) : 1;
        out.push({ b: b, d: d, kind: "f", key: (6 - Number(m[1])) + "-" + m[2], label: m[2] });
      } else { errs.push("unknown exercise type"); return []; }
      if (!(d > 0 && d <= 8)) { errs.push("bad length in " + t); return []; }
      b += d;
    }
    return out;
  }
  function tStr(x, max) { return typeof x === "string" ? x.replace(/\s+/g, " ").trim().slice(0, max) : ""; }
  function tShowOk(sh) {
    if (!sh || typeof sh !== "object") return null;
    var o = {};
    if (Array.isArray(sh.notes)) { o.notes = sh.notes.filter(function (n) { return typeof n === "string" && tMidi(n) >= 36 && tMidi(n) <= 96; }).slice(0, 8); if (!o.notes.length) delete o.notes; }
    if (typeof sh.chord === "string" && G_LIB[sh.chord]) o.chord = sh.chord;
    if (Array.isArray(sh.frets)) { o.frets = sh.frets.filter(function (f) { return /^[1-6]\.\d{1,2}$/.test(f) && Number(f.split(".")[1]) <= 12; }).slice(0, 8); if (!o.frets.length) delete o.frets; }
    return Object.keys(o).length ? o : null;
  }
  function tValidateLesson(raw, inst, skill) {
    var errs = [];
    if (!raw || typeof raw !== "object") return { ok: false, errors: ["not an object"] };
    var L = { skill: skill ? skill.id : tStr(raw.skill, 40), inst: inst, title: tStr(raw.title, 80), goal: tStr(raw.goal, 200), level: skill ? skill.lv : Math.max(1, Math.min(8, Number(raw.level) || 1)) };
    if (!L.title) errs.push("missing title");
    L.bpm = Math.max(40, Math.min(140, Math.round(Number(raw.bpm) || 70)));
    L.explain = (Array.isArray(raw.explain) ? raw.explain : []).map(function (s) { return tStr(s, 420); }).filter(Boolean).slice(0, 5);
    if (!L.explain.length) errs.push("missing explanation");
    L.steps = [];
    (Array.isArray(raw.steps) ? raw.steps : []).slice(0, 8).forEach(function (s) {
      var say = tStr(s && s.say, 300);
      if (say) L.steps.push({ say: say, show: tShowOk(s.show) });
    });
    L.exercises = [];
    (Array.isArray(raw.exercises) ? raw.exercises : []).slice(0, 4).forEach(function (x, i) {
      var type = inst === "piano" ? "melody" : (x && x.type === "tab" ? "tab" : "chords"), e = [], ev = tSeq(inst, type, x && x.seq, e);
      if (!ev.length) { errs.push("exercise " + (i + 1) + ": " + (e[0] || "invalid")); return; }
      if (type === "tab") {
        var fr = ev.map(function (q) { return Number(q.key.split("-")[1]); });
        if (Math.max.apply(null, fr) - Math.min.apply(null, fr) > 7) { errs.push("exercise " + (i + 1) + ": frets span too wide"); return; }
      }
      L.exercises.push({ name: tStr(x.name, 60) || ("Exercise " + (i + 1)), type: type, seq: String(x.seq).trim(), bpm: Math.max(40, Math.min(140, Math.round(Number(x.bpm) || L.bpm))), ev: ev });
    });
    if (!L.exercises.length) errs.push("no playable exercise");
    L.quiz = [];
    (Array.isArray(raw.quiz) ? raw.quiz : []).slice(0, 4).forEach(function (q) {
      var opts = Array.isArray(q && q.options) ? q.options.map(function (o) { return tStr(o, 90); }).filter(Boolean).slice(0, 4) : [], a = Number(q && q.answer);
      if (tStr(q && q.q, 200) && opts.length >= 2 && a >= 0 && a < opts.length && a % 1 === 0) L.quiz.push({ q: tStr(q.q, 200), options: opts, answer: a, why: tStr(q.why, 240) });
    });
    L.tips = (Array.isArray(raw.tips) ? raw.tips : []).map(function (s) { return tStr(s, 200); }).filter(Boolean).slice(0, 4);
    return errs.length && !L.exercises.length ? { ok: false, errors: errs } : { ok: !errs.length, errors: errs, lesson: L };
  }
  /* A validated lesson becomes one playable item per exercise, in the format the lesson player already understands. */
  function tPlayable(L, i) {
    var x = L.exercises[i];
    return { id: L.skill + "#" + i, skill: L.skill, inst: L.inst, name: x.name, level: "Level " + L.level, bpm: x.bpm, ev: x.ev, tab: x.type === "tab" };
  }

/* ==== 210-curriculum.js ==== */
  /* ---------- Curriculum: eight levels per instrument, from first sound to writing your own song ----------
     The AI tutor teaches inside this map. It never invents the order. Each skill is [id, title, goal]. */
  var CUR_SRC = {
    piano: [
      ["First sounds", [["Meet the keyboard", [["keys", "Find your way around the keys", "Name the white keys and find every C."], ["black", "Groups of black keys", "Use the groups of two and three black keys to find C, F, and the sharps."], ["beat", "Play a steady beat", "Play one note evenly for four beats."]]],
        ["Your first notes", [["hand", "Hand shape and fingers", "Number your fingers 1 to 5 and keep a relaxed, curved hand."], ["five", "Five-finger position", "Play C D E F G with fingers 1 to 5."], ["mary", "Your first tune", "Play a real tune today with a steady pulse."]]]]],
      ["Foundations", [["Find the notes", [["notes", "Play the C scale", "Play the notes of the C scale up and down."], ["steps", "Walk and jump", "Play notes that walk by step and notes that jump."], ["rhythm", "Short and long notes", "Hold notes for the right number of beats."]]],
        ["Melodies", [["twinkle", "Jumping a fifth", "Play a melody that jumps from C to G."], ["ode", "Repeated notes and steps", "Play a melody with repeats and neighbour notes."], ["thumb", "Thumb under", "Cross the thumb under to play a full octave."]]]]],
      ["Both hands", [["Left hand", [["lh", "Left-hand position", "Place the left hand in a five-finger position, C down to G."], ["bass", "Bass notes", "Play C and G in the left hand under a melody."], ["lhrh", "Hands together", "Play one note in each hand at the same time."]]],
        ["Chords", [["chordC", "The C major chord", "Play C, E and G together."], ["chordG", "G major and changing chords", "Move smoothly between C and G."], ["accomp", "Simple accompaniment", "Play a melody with a chord underneath."]]]]],
      ["Real songs", [["Chord skills", [["triads", "Triads in root position", "Play C, F and G major triads."], ["inv", "Inversions", "Change chords with the smallest movement."], ["prog", "The I IV V I progression", "Play the most common chord pattern in any song."]]],
        ["Playing songs", [["arps", "Broken chords", "Play the notes of a chord one at a time."], ["pop", "Four-chord pop loop", "Play C G Am F as a steady loop."], ["song", "A full song with a backing track", "Play a whole song from start to finish in time."]]]]],
      ["Play in any key", [["Scales you can use", [["major", "Major scales", "Play a major scale in any key you choose."], ["keys", "Keys and key signatures", "Know which notes belong to a key."], ["minor", "Minor scales", "Play natural minor and find the relative minor."]]],
        ["Make it fit", [["roman", "Chords that go together", "Pick the chords that sound right together in a key."], ["trans", "Transposing", "Move a melody to a new key."], ["vi", "I V vi IV in many keys", "Play the pop progression in three keys."]]]]],
      ["Style", [["Chord styles", [["gospel", "Gospel and church chords", "Add sixths and sevenths for a fuller sound."], ["blues", "The 12-bar blues", "Play the twelve-bar pattern with a left-hand groove."], ["ballad", "Pop ballad patterns", "Play flowing accompaniment under a singer."]]],
        ["Feel", [["afro", "Afrobeats chords and bass", "Play short chord stabs with a bouncing bass."], ["swing", "Swing and shuffle feel", "Play long-short rhythms."], ["comp", "Comping rhythms", "Play chords in rhythm patterns, not just on the beat."]]]]],
      ["Ear and improvisation", [["Ear", [["pent", "The pentatonic scale", "Play the five-note scale that always sounds good."], ["ear", "Hear intervals", "Name intervals by ear."], ["seventh", "Seventh chords", "Play and recognise seventh chords."]]],
        ["Making it up", [["improv", "Improvise over a loop", "Make up a melody over a chord loop."], ["answer", "Call and answer", "Answer a short phrase with a new one."], ["voicing", "Richer voicings", "Spread chords across both hands."]]]]],
      ["Creating", [["Write", [["write", "Write a four-bar melody", "Write a melody that starts and ends in the right place."], ["harm", "Harmonise your melody", "Add chords under your melody."], ["form", "Song form", "Plan a verse, chorus and bridge."]]],
        ["Finish", [["arrange", "Play with a steady beat", "Play your song along with the metronome at a steady tempo."], ["record", "Perform it", "Play your song from start to finish without stopping."], ["release", "Finish an original song", "Complete and share a song of your own."]]]]]
    ],
    guitar: [
      ["First sounds", [["Know your guitar", [["parts", "Parts of the guitar", "Name the parts and hold the guitar comfortably."], ["strings", "The open strings", "Name and play the six open strings, E A D G B e."], ["tune", "Tuning", "Tune each string with the tuner."]]],
        ["First notes", [["pick", "Holding the pick", "Play single strings with a relaxed pick."], ["frets", "Your first fretted notes", "Press a string just behind a fret and get a clear note."], ["riff", "Your first riff", "Play a short riff you can show a friend today."]]]]],
      ["Foundations", [["First chords", [["em", "The Em chord", "Play Em with two fingers."], ["am", "The Am chord", "Play Am with three fingers."], ["emam", "Changing between Em and Am", "Change chords without stopping the beat."]]],
        ["More chords", [["d", "The D chord", "Play D and use it with Em."], ["g", "The G and C chords", "Play G and C cleanly."], ["gcd", "Changing between G, C and D", "Play a three-chord loop."]]]]],
      ["Rhythm", [["Strumming", [["down", "Down strums on the beat", "Strum down on every beat."], ["downup", "Down and up strumming", "Strum down on the beat and up in between."], ["mute", "Stopping the strum", "Mute the strings to make a rhythm."]]],
        ["Songs", [["speed", "Faster chord changes", "Change chords in time at a steady tempo."], ["loop4", "A four-chord loop", "Play Em C G D."], ["song1", "Your first full song", "Play a whole song from start to finish."]]]]],
      ["Real songs", [["Bigger shapes", [["F", "The F chord", "Play F with a mini barre."], ["barre", "Barre chords", "Play the E-shape barre chord."], ["power", "Power chords", "Play two- and three-note power chords."]]],
        ["Playing songs", [["capo", "Capo and keys", "Change key with a capo."], ["pattern", "Strumming patterns", "Play a pattern with a pause on beat three."], ["play", "A song with a backing track", "Play a song in time with a beat."]]]]],
      ["Play in any key", [["Know the neck", [["neck", "Find any note on the neck", "Find any note on the low E and A strings."], ["major", "Major scale shapes", "Play a major scale in one position."], ["pent", "Minor pentatonic box", "Play the first pentatonic box."]]],
        ["Make it fit", [["shapes", "Chord shapes in more places", "See the same chord in a second place."], ["family", "Chords that go together", "Know which chords belong together in a key."], ["trans", "Change key", "Move a song to a new key with a capo."]]]]],
      ["Style", [["Picking", [["fingerpick", "A fingerpicking pattern", "Pick the strings of a chord one at a time."], ["ballad", "Ballad arpeggios", "Play flowing arpeggios under a singer."], ["blues", "Blues shuffle", "Play the 12-bar blues shuffle."]]],
        ["Grooves", [["funk", "Funk strumming", "Strum sixteenth notes with muting."], ["afro", "Afrobeat guitar groove", "Play short, bright, interlocking parts."], ["reggae", "Offbeat chops", "Play chords on the offbeat."]]]]],
      ["Ear and improvisation", [["Lead guitar", [["bend", "Bends and slides", "Bend a string up to pitch and slide between notes."], ["hammer", "Hammer-ons and pull-offs", "Play smooth runs with the fretting hand."], ["solo", "A first pentatonic solo", "Play a short solo over a loop."]]],
        ["Ear", [["improv", "Improvise over a loop", "Make up a melody over chords."], ["ear", "Hear intervals", "Name intervals by ear."], ["seventh", "Seventh chords", "Play and recognise seventh chords."]]]]],
      ["Creating", [["Write", [["write", "Write a riff", "Write a riff that repeats."], ["harm", "Chords for your song", "Choose chords that fit your melody."], ["form", "Song form", "Plan a verse, chorus and bridge."]]],
        ["Finish", [["arrange", "Play with a steady beat", "Play your song along with the metronome at a steady tempo."], ["record", "Perform it", "Play your song from start to finish without stopping."], ["release", "Finish an original song", "Complete and share a song of your own."]]]]]
    ]
  };
  var CUR = { piano: [], guitar: [] }, CUR_BY_ID = {};
  (function () {
    ["piano", "guitar"].forEach(function (inst) {
      CUR_SRC[inst].forEach(function (lv, li) {
        var level = { lv: li + 1, title: lv[0], units: [] };
        lv[1].forEach(function (u) {
          var unit = { title: u[0], skills: [] };
          u[1].forEach(function (s) {
            var sk = { id: (inst === "piano" ? "p" : "g") + (li + 1) + "." + s[0], inst: inst, lv: li + 1, unit: u[0], title: s[1], goal: s[2] };
            unit.skills.push(sk);
            CUR_BY_ID[sk.id] = sk;
          });
          level.units.push(unit);
        });
        CUR[inst].push(level);
      });
    });
  })();
  function curSkillsOf(inst, lv) { var out = []; CUR[inst][lv - 1].units.forEach(function (u) { out = out.concat(u.skills); }); return out; }
  function curAllSkills(inst) { var out = []; CUR[inst].forEach(function (l) { out = out.concat(curSkillsOf(inst, l.lv)); }); return out; }
  function curNext(id) { var sk = CUR_BY_ID[id], all = sk ? curAllSkills(sk.inst) : [], i = all.indexOf(sk); return i >= 0 && i < all.length - 1 ? all[i + 1] : null; }

  /* Lessons written by hand. They work with no internet and show the quality the AI lessons are held to. */
  var AUTH_RAW = {
    "p1.keys": { title: "Find your way around the keys", goal: "Name the white keys and find every C.", bpm: 60,
      explain: ["The keyboard repeats the same seven white-key names: C D E F G A B, then C again.", "Look at the black keys. They come in groups of two and groups of three. C is the white key just to the left of every group of two.", "One full repeat of the seven names is called an octave. The C near the middle of the piano is called middle C."],
      steps: [{ say: "Find a group of two black keys. The white key just to its left is C.", show: { notes: ["C4"] } }, { say: "Walk up the white keys one at a time: C D E F G A B, then C again.", show: { notes: ["C4", "D4", "E4", "F4", "G4", "A4", "B4", "C5"] } }],
      exercises: [{ name: "Walk up from C", seq: "C4 D4 E4 F4 G4 A4 B4 C5:2" }, { name: "Walk back down", seq: "C5 B4 A4 G4 F4 E4 D4 C4:2" }],
      quiz: [{ q: "Which white key sits just left of a group of two black keys?", options: ["C", "D", "F"], answer: 0, why: "C is just left of every group of two black keys." }, { q: "How many white-key names are there before the pattern repeats?", options: ["5", "7", "12"], answer: 1, why: "C D E F G A B, and then it starts again." }],
      tips: ["Sit tall with your forearms level and your wrists relaxed.", "Use any finger for now. Fingering comes in a few lessons."] },
    "p1.beat": { title: "Play a steady beat", goal: "Play one note evenly for four beats.", bpm: 70,
      explain: ["The beat is the steady pulse of music, like footsteps. Before you play tunes, learn to keep it even.", "Count 1 2 3 4 out loud and play on every count. Notes that last two counts are called half notes."],
      steps: [{ say: "Play middle C on every beat and count out loud.", show: { notes: ["C4"] } }],
      exercises: [{ name: "Four on the beat", seq: "C4 C4 C4 C4 C4 C4 C4 C4" }, { name: "Short and long", seq: "C4 C4 C4:2 C4 C4 C4:2" }],
      quiz: [{ q: "What is the beat?", options: ["The steady pulse", "The loudest note", "The fastest part"], answer: 0, why: "The beat is the steady pulse you could tap your foot to." }],
      tips: ["Tap your foot while you play.", "If you rush, slow down and count out loud."] },
    "p1.five": { title: "Five-finger position", goal: "Play C D E F G with fingers 1 to 5.", bpm: 70,
      explain: ["Number your fingers 1 to 5, starting with the thumb as 1. Rest your right hand so the thumb is on C and each finger sits on the next white key.", "Keep your fingers curved, like holding a small ball. Your hand does not need to jump around; each finger has its own key."],
      steps: [{ say: "Thumb (1) on C, then one finger on each key up to G.", show: { notes: ["C4", "D4", "E4", "F4", "G4"] } }],
      exercises: [{ name: "Up and down", seq: "C4/1 D4/2 E4/3 F4/4 G4/5 F4/4 E4/3 D4/2 C4/1:2" }, { name: "Skipping", seq: "C4/1 E4/3 G4/5 E4/3 C4/1:2" }],
      quiz: [{ q: "Which finger is number 1?", options: ["Thumb", "Index finger", "Little finger"], answer: 0, why: "The thumb is finger 1 and the little finger is finger 5." }],
      tips: ["Keep your wrist level, not drooping.", "Play from the finger, not from the arm."] },
    "p1.mary": { title: "First tune", goal: "Play a short tune with a steady pulse.", bpm: 80,
      explain: ["This tune uses only E, D, C and G, so your hand stays still. Look at the glowing keys, play each one in time and count steadily.", "Long notes are held for two beats. Listen to the tune once with Hear it before you play."],
      steps: [{ say: "The tune starts on E, steps down to C, then back up.", show: { notes: ["E4", "D4", "C4", "D4", "E4"] } }],
      exercises: [{ name: "Mary had a little lamb", seq: "E4/3 D4/2 C4/1 D4/2 E4/3 E4/3 E4/3:2 D4/2 D4/2 D4/2:2 E4/3 G4/5 G4/5:2" }],
      quiz: [{ q: "How long is a note marked with a 2?", options: ["Two beats", "Two seconds", "Twice as loud"], answer: 0, why: "The number is the number of beats the note is held." }],
      tips: ["Play it slowly first. Speed comes from being relaxed."] },
    "p2.twinkle": { title: "Jumping a fifth", goal: "Play a melody that jumps from C to G.", bpm: 80,
      explain: ["Most melodies move by steps, but sometimes they jump. From C to G is a jump of a fifth, and it sounds open and bright.", "Move your whole hand to the new position and look at the key, not your fingers."],
      steps: [{ say: "The tune jumps from C up to G, then climbs one step to A.", show: { notes: ["C4", "G4", "A4"] } }],
      exercises: [{ name: "Twinkle, twinkle", seq: "C4 C4 G4 G4 A4 A4 G4:2 F4 F4 E4 E4 D4 D4 C4:2" }],
      quiz: [{ q: "How many white keys apart are C and G, counting C as 1?", options: ["3", "5", "8"], answer: 1, why: "C D E F G: G is the fifth note counting from C." }],
      tips: ["Look ahead to the next note while you play the current one."] },
    "g1.strings": { title: "The open strings", goal: "Name and play the six open strings, E A D G B e.", bpm: 60,
      explain: ["A guitar has six strings. From the thickest, closest to your face, to the thinnest, they are E A D G B e.", "A way to remember: Eddie Ate Dynamite, Good Bye Eddie. The thickest string is called string 6 and the thinnest is string 1.", "In tab, each line is a string and a number is the fret. A zero means play the string open, with no finger."],
      steps: [{ say: "Play each string open, from the thickest to the thinnest.", show: { frets: ["6.0", "5.0", "4.0", "3.0", "2.0", "1.0"] } }],
      exercises: [{ name: "Thick to thin", type: "tab", seq: "6.0 5.0 4.0 3.0 2.0 1.0" }, { name: "Thin to thick", type: "tab", seq: "1.0 2.0 3.0 4.0 5.0 6.0" }],
      quiz: [{ q: "Which is the thickest string?", options: ["Low E (string 6)", "High e (string 1)", "G (string 3)"], answer: 0, why: "The low E is the thickest string and is called string 6." }, { q: "What does a 0 in tab mean?", options: ["Play it open", "Do not play", "Mute it"], answer: 0, why: "Zero is an open string with no finger pressing it." }],
      tips: ["Let each note ring before the next one."] },
    "g1.frets": { title: "Your first fretted notes", goal: "Press a string just behind a fret and get a clear note.", bpm: 60,
      explain: ["A fret is the metal bar on the neck. Press the string with your fingertip, just behind the fret, not on top of it. Press firmly and keep your thumb behind the neck.", "On the thin B string, fret 1 is C and fret 3 is D. On the high e string, fret 1 is F and fret 3 is G."],
      steps: [{ say: "Use your index finger for fret 1 and your ring finger for fret 3.", show: { frets: ["2.1", "2.3", "1.1", "1.3"] } }],
      exercises: [{ name: "B and e strings", type: "tab", seq: "2.0 2.1 2.3 1.0 1.1 1.3" }, { name: "Back down", type: "tab", seq: "1.3 1.1 1.0 2.3 2.1 2.0" }],
      quiz: [{ q: "Where on the fret should your fingertip press?", options: ["Just behind the fret bar", "On top of the fret bar", "In the middle of the gap"], answer: 0, why: "Just behind the fret gives a clear note with the lightest pressure." }],
      tips: ["If a note buzzes, move your finger closer to the fret and press a little harder."] },
    "g2.em": { title: "The Em chord", goal: "Play Em with two fingers.", bpm: 60,
      explain: ["Em, E minor, is the easiest chord and you only need two fingers. Put your middle finger on the A string at fret 2 and your ring finger on the D string at fret 2. All six strings ring.", "Strum down from the thickest string to the thinnest. Every string should sound clearly with no buzz."],
      steps: [{ say: "Middle finger on string 5, ring finger on string 4, both at fret 2.", show: { chord: "Em" } }],
      exercises: [{ name: "Strum Em", type: "chords", seq: "Em:4 Em:4 Em:4 Em:4" }],
      quiz: [{ q: "How many strings do you strum for Em?", options: ["All six", "Only the top three", "Four"], answer: 0, why: "Em uses all six strings, two of them fretted." }],
      tips: ["Arch your fingers so they do not touch the strings below.", "Strum slowly and listen for buzzing."] },
    "g2.am": { title: "The Am chord", goal: "Play Am with three fingers.", bpm: 60,
      explain: ["Am, A minor, uses three fingers. Index on the B string at fret 1, middle finger on the D string at fret 2, ring finger on the G string at fret 2.", "Do not play the thickest string. Start your strum on the A string, the second thickest."],
      steps: [{ say: "Index on string 2 fret 1, middle on string 4 fret 2, ring on string 3 fret 2.", show: { chord: "Am" } }],
      exercises: [{ name: "Strum Am", type: "chords", seq: "Am:4 Am:4 Am:4 Am:4" }],
      quiz: [{ q: "Which string is left out of Am?", options: ["Low E", "High e", "B"], answer: 0, why: "The lowest string is not part of this shape, so start from the A string." }],
      tips: ["Keep your thumb behind the neck, not over the top."] },
    "g2.emam": { title: "Changing between Em and Am", goal: "Change chords without stopping the beat.", bpm: 60,
      explain: ["A chord change should be smooth. Lift all fingers together, move, and land together. Your middle finger stays on the A or D string area, so use it as an anchor.", "Go slowly. A clean slow change turns into a fast one with practice. A wrong note is not a problem, only stopping is."],
      steps: [{ say: "Em then Am, four beats each. Look at where the middle finger goes.", show: { chord: "Em" } }],
      exercises: [{ name: "Four beats each", type: "chords", seq: "Em:4 Am:4 Em:4 Am:4 Em:4 Am:4" }, { name: "Two beats each", type: "chords", seq: "Em:2 Am:2 Em:2 Am:2 Em:2 Am:2 Em:2 Am:2" }],
      quiz: [{ q: "When the change feels hard, what should you do?", options: ["Slow down", "Press harder", "Stop and start over"], answer: 0, why: "Slow, clean changes build the muscle memory that makes it fast later." }],
      tips: ["Practise the change without strumming, just the fingers."] },
    "g2.d": { title: "The D chord", goal: "Play D and use it with Em.", bpm: 60,
      explain: ["D uses the four thinnest strings. Index finger on the G string at fret 2, middle finger on the high e string at fret 2, ring finger on the B string at fret 3. Start your strum on the D string.", "D and Em are a common pair. Practise the change between them."],
      steps: [{ say: "The three fingers form a small triangle.", show: { chord: "D" } }],
      exercises: [{ name: "Em and D", type: "chords", seq: "Em:4 D:4 Em:4 D:4 Em:4 D:4" }, { name: "Em, D and Am", type: "chords", seq: "Em:4 D:4 Am:4 D:4 Em:4 D:4" }],
      quiz: [{ q: "Which string does D start on?", options: ["D string", "Low E", "A string"], answer: 0, why: "D is played on the four thinnest strings, starting at the D string." }],
      tips: ["Make a small triangle with the three fingertips."] }
  };
  var AUTH_CACHE = {};
  function curAuthored(id) {
    if (!AUTH_RAW[id]) return null;
    if (AUTH_CACHE[id] === undefined) {
      var sk = CUR_BY_ID[id], r = tValidateLesson(AUTH_RAW[id], sk.inst, sk);
      AUTH_CACHE[id] = r.lesson ? r.lesson : null;
      if (r.lesson) r.lesson.source = "built-in";
    }
    return AUTH_CACHE[id];
  }

/* ==== 215-lessons-extra.js ==== */
  /* ---------- More hand-written lessons (levels 1 to 3). Added to AUTH_RAW; every one is checked by tValidateLesson. ---------- */
  (function () {
    function L(title, goal, bpm, explain, steps, exercises, quiz, tips) {
      return { title: title, goal: goal, bpm: bpm, explain: explain, steps: steps, exercises: exercises, quiz: quiz, tips: tips };
    }
    var X = {
      "p1.black": L("Groups of black keys", "Use the groups of two and three black keys to find C, F, and the sharps.", 60,
        ["The black keys come in groups of two and groups of three. They are your map, so you never have to count white keys.", "C sits just left of the group of two. F sits just left of the group of three. A black key is named from the white key beside it: the one to its right is a sharp (#), the sharp of the white key on its left."],
        [{ say: "Find the group of two black keys. These are C# and D#.", show: { notes: ["C#4", "D#4"] } }, { say: "Now the group of three: F#, G# and A#.", show: { notes: ["F#4", "G#4", "A#4"] } }],
        [{ name: "The group of two", seq: "C#4 D#4 C#4 D#4 C#4 D#4:2" }, { name: "The group of three", seq: "F#4 G#4 A#4 G#4 F#4:2" }],
        [{ q: "How many black keys are in the first group?", options: ["Two", "Three", "Five"], answer: 0, why: "Groups alternate: two black keys, then three." }, { q: "Which white key sits just left of the group of three black keys?", options: ["F", "C", "A"], answer: 0, why: "F is just left of every group of three." }],
        ["Use fingers 2 and 3 for black keys; they reach in more easily than the thumb."]),
      "p1.hand": L("Hand shape and fingers", "Number your fingers 1 to 5 and keep a relaxed, curved hand.", 60,
        ["Fingers are numbered 1 to 5 on each hand. The thumb is 1 and the little finger is 5. The same numbers apply to the left hand.", "Hold your hand as if resting it on a ball. Your fingertips, not the flats, touch the keys. Let your wrist float level with the keys."],
        [{ say: "Thumb on C, then one finger for each key up to G.", show: { notes: ["C4", "D4", "E4", "F4", "G4"] } }],
        [{ name: "Finger by finger", seq: "C4/1 D4/2 E4/3 F4/4 G4/5:2" }, { name: "Down again", seq: "G4/5 F4/4 E4/3 D4/2 C4/1:2" }],
        [{ q: "Which finger is number 5?", options: ["Little finger", "Thumb", "Ring finger"], answer: 0, why: "Counting from the thumb: 1 thumb, 2 index, 3 middle, 4 ring, 5 little finger." }],
        ["Shake out your hands before you play.", "If your hand hurts, stop and rest. Playing should feel easy."]),
      "p2.notes": L("Play the C scale", "Play the notes of the C scale up and down.", 70,
        ["Notes in music run up as you move right and down as you move left. Up is higher in pitch and down is lower.", "Play the C scale: all the white keys from C to the next C. Say each name as you play it."],
        [{ say: "Up: C D E F G A B C.", show: { notes: ["C4", "D4", "E4", "F4", "G4", "A4", "B4", "C5"] } }],
        [{ name: "Up and down", seq: "C4 D4 E4 F4 G4 A4 B4 C5 B4 A4 G4 F4 E4 D4 C4:2" }, { name: "Down and up", seq: "C5 B4 A4 G4 F4 E4 D4 C4 D4 E4 F4 G4 A4 B4 C5:2" }],
        [{ q: "Moving to the right on the piano makes notes...", options: ["Higher", "Lower", "Louder"], answer: 0, why: "Right is higher in pitch, left is lower." }],
        ["Say the names out loud. Saying and playing together locks them in."]),
      "p2.steps": L("Walk and jump", "Play notes that walk by step and notes that jump.", 70,
        ["A step moves to the next white key, like C to D. A skip jumps over one key, like C to E. A leap jumps further.", "When you read music, steps look like neighbours and skips look like a note with a gap. Seeing this helps you read faster."],
        [{ say: "Steps: C D E, each next to the other.", show: { notes: ["C4", "D4", "E4"] } }, { say: "Skips: C E G, each one missing a key.", show: { notes: ["C4", "E4", "G4"] } }],
        [{ name: "Steps", seq: "C4/1 D4/2 E4/3 D4/2 C4/1:2" }, { name: "Skips", seq: "C4/1 E4/3 G4/5 E4/3 C4/1:2" }, { name: "Mixed", seq: "C4/1 D4/2 F4/4 E4/3 G4/5 F4/4 D4/2 C4/1:2" }],
        [{ q: "C to E is a...", options: ["Skip", "Step", "Repeat"], answer: 0, why: "C to E jumps over D, so it is a skip." }],
        ["Before you play, say whether each move is a step or a skip."]),
      "p2.rhythm": L("Short and long notes", "Play notes of one, two and four beats.", 70,
        ["A quarter note lasts one beat. A half note lasts two beats. A whole note lasts four beats. In this app, :2 means two beats and :4 means four.", "Count out loud. For a half note say 1 and 2 while you hold the key. Do not let go early."],
        [{ say: "Short, short, long: count 1, 2, then 3 and 4.", show: { notes: ["C4", "C4", "D4"] } }],
        [{ name: "Quarter and half", seq: "C4 C4 D4:2 E4 E4 D4:2 C4:4" }, { name: "Half and whole", seq: "C4:2 D4:2 E4:2 F4:2 G4:4" }],
        [{ q: "How many beats is a half note?", options: ["Two", "One", "Four"], answer: 0, why: "A half note lasts half of a four-beat bar: two beats." }],
        ["Tap the beat with your foot so you can feel the long notes."]),
      "p2.ode": L("Repeated notes and steps", "Play a melody with repeats and neighbour notes.", 80,
        ["This famous tune from Beethoven's Ninth Symphony is in the public domain. It is almost all steps, with repeated notes at the start of each phrase.", "Your hand stays in one position. Play it slowly, then play it again a little faster."],
        [{ say: "It starts with two E notes, then walks up to G.", show: { notes: ["E4", "E4", "F4", "G4"] } }],
        [{ name: "Ode to Joy", seq: "E4/3 E4/3 F4/4 G4/5 G4/5 F4/4 E4/3 D4/2 C4/1 C4/1 D4/2 E4/3 E4/3:2 D4/2 D4/2:2" }],
        [{ q: "What is a repeated note?", options: ["The same note played again", "A note a step up", "A louder note"], answer: 0, why: "A repeat plays the same pitch again." }],
        ["Keep the same finger on the same key when the note repeats."]),
      "p2.thumb": L("Thumb under", "Cross the thumb under to play a full octave.", 70,
        ["Your hand only covers five keys. To play a full scale, pass the thumb under your hand after the third finger, so that you can keep going without a jump.", "Move your thumb early, while you play the last key before. Keep your wrist level and quiet."],
        [{ say: "Fingers 1 2 3, then the thumb goes under for F.", show: { notes: ["C4", "D4", "E4", "F4"] } }],
        [{ name: "C major scale, right hand", seq: "C4/1 D4/2 E4/3 F4/1 G4/2 A4/3 B4/4 C5/5:2" }, { name: "Back down", seq: "C5/5 B4/4 A4/3 G4/2 F4/1 E4/3 D4/2 C4/1:2" }],
        [{ q: "After which finger does the thumb go under, going up?", options: ["Finger 3", "Finger 5", "Finger 1"], answer: 0, why: "Play 1 2 3, then the thumb passes under to play the fourth note." }],
        ["Practise 3 then 1 slowly, on its own, before you play the full scale."]),

      "g1.parts": L("Parts of the guitar", "Name the parts and hold the guitar comfortably.", 60,
        ["The body holds the sound hole and bridge. The neck has the frets, thin metal bars. The headstock holds the tuning pegs that tighten each string.", "Sit with the guitar resting on your right leg if you are right-handed. The neck points slightly up. Your fretting hand is the left, your strumming hand is the right. Left-handed players do the reverse."],
        [{ say: "Pluck the thickest string, then the thinnest, to hear the range.", show: { frets: ["6.0", "1.0"] } }],
        [{ name: "Thick and thin", type: "tab", seq: "6.0 1.0 6.0 1.0 6.0 1.0:2" }],
        [{ q: "What do the tuning pegs do?", options: ["Tighten and loosen the strings", "Make the guitar louder", "Hold the pick"], answer: 0, why: "Turning a peg changes the string tension, and so the pitch." }, { q: "Where are the frets?", options: ["On the neck", "On the body", "On the headstock"], answer: 0, why: "Frets are the metal bars across the neck." }],
        ["A strap makes standing practice easier on your back."]),
      "g1.tune": L("Tuning", "Tune each string with the tuner.", 60,
        ["Tune before every practice. A guitar that is out of tune makes everything you play sound wrong.", "Open the Tools tab, choose Guitar, and pick a string. Play the open string and turn the peg slowly until the needle sits in the middle. Always tune up to the note from a little below."],
        [{ say: "From thickest to thinnest: E A D G B e.", show: { frets: ["6.0", "5.0", "4.0", "3.0", "2.0", "1.0"] } }],
        [{ name: "Check each string", type: "tab", seq: "6.0:2 5.0:2 4.0:2 3.0:2 2.0:2 1.0:2" }],
        [{ q: "Which way should you approach the note when tuning?", options: ["From below, tightening up", "From above, loosening down", "It does not matter"], answer: 0, why: "Coming up from below keeps the string stable once it reaches pitch." }],
        ["New strings go out of tune quickly. Tune a few times in the first days."]),
      "g1.pick": L("Holding the pick", "Play single strings with a relaxed pick.", 60,
        ["Hold the pick between your thumb and the side of your bent index finger. Only a small tip should show. Do not squeeze hard.", "Strike down on one string at a time. Let your wrist, not your whole arm, do the moving. The note should ring clear."],
        [{ say: "Play the A string four times with downstrokes.", show: { frets: ["5.0"] } }],
        [{ name: "One string", type: "tab", seq: "5.0 5.0 5.0 5.0 4.0 4.0 4.0 4.0" }, { name: "Two strings", type: "tab", seq: "5.0 4.0 5.0 4.0 5.0 4.0 5.0 4.0" }],
        [{ q: "How much of the pick should show past your fingers?", options: ["Just the tip", "Most of it", "None"], answer: 0, why: "A short tip gives control and a clean attack." }],
        ["A loose grip lets the pick glide instead of snagging."]),
      "g1.riff": L("Your first riff", "Play a short riff you can show a friend today.", 70,
        ["A riff is a short pattern that repeats. This one moves on the low E and A strings, using your first, second and third fingers.", "Count four beats and keep it steady. The pattern comes back to the open string, which makes it feel finished."],
        [{ say: "Open low E, then fret 3 on the same string, and into the A string.", show: { frets: ["6.0", "6.3", "5.0", "5.2"] } }],
        [{ name: "Riff one", type: "tab", seq: "6.0 6.0 6.3 6.0 5.0 5.2 5.0:2" }, { name: "Riff two", type: "tab", seq: "6.0 6.3 5.0 5.2 5.0 6.3 6.0:2" }],
        [{ q: "What is a riff?", options: ["A short repeated pattern", "A loud chord", "A kind of pick"], answer: 0, why: "A riff is a short phrase that repeats and defines a song." }],
        ["Play it slowly until it is even, then speed up one click at a time."]),
      "g2.g": L("The G and C chords", "Play G and C cleanly.", 60,
        ["G uses all six strings. Middle finger on the low E string at fret 3, index on the A string at fret 2, and ring finger on the high e string at fret 3. Let the other strings ring open.", "C uses five strings. Ring finger on the A string at fret 3, middle on the D string at fret 2, index on the B string at fret 1. Start your strum on the A string."],
        [{ say: "Start with G, all six strings.", show: { chord: "G" } }, { say: "Now C. Do not play the thick low E.", show: { chord: "C" } }],
        [{ name: "G and C", type: "chords", seq: "G:4 C:4 G:4 C:4 G:4 C:4" }, { name: "G, C and Em", type: "chords", seq: "G:4 Em:4 C:4 Em:4 G:4 C:4" }],
        [{ q: "Which string does C start on?", options: ["The A string", "Low E", "High e"], answer: 0, why: "C leaves out the low E string, so you start with the A string." }],
        ["Change only your fingers, not your whole hand. Keep your thumb behind the neck."]),
      "g2.gcd": L("Changing between G, C and D", "Play a three-chord loop.", 60,
        ["G, C and D are the three main chords of countless songs in the key of G. Learn to move between all three.", "Look for the shortest move. From G to D, your ring finger slides across. From C to G, you can keep a finger close."],
        [{ say: "Go G, C, D, G.", show: { chord: "G" } }],
        [{ name: "Slow loop", type: "chords", seq: "G:4 C:4 D:4 G:4 G:4 C:4 D:4 G:4" }, { name: "Two beats each", type: "chords", seq: "G:2 C:2 D:2 G:2 G:2 C:2 D:2 G:2" }],
        [{ q: "Why learn G, C and D together?", options: ["They are three chords in one key", "They are the loudest", "They use the same fingers"], answer: 0, why: "Many songs use just these three chords, so they unlock a lot of music." }],
        ["Say each chord name as you change so your brain gets ahead of your hands."]),
      "g3.down": L("Down strums on the beat", "Strum down on every beat.", 70,
        ["Rhythm is half of guitar. For now strum down once on each beat. Count 1 2 3 4 as you go.", "Keep the strumming hand moving in a steady swing. Let your wrist lead, as if flicking water from your fingertips."],
        [{ say: "Four down strums, one on each beat.", show: { chord: "Em" } }],
        [{ name: "Em, a strum per beat", type: "chords", seq: "Em:1 Em:1 Em:1 Em:1 Em:1 Em:1 Em:1 Em:1" }, { name: "Em and Am", type: "chords", seq: "Em:1 Em:1 Em:1 Em:1 Am:1 Am:1 Am:1 Am:1" }],
        [{ q: "In this exercise, how many strums are there in each bar?", options: ["Four", "Two", "Eight"], answer: 0, why: "One strum on each of the four beats." }],
        ["Do not look at your strumming hand. Listen to the pulse."]),
      "g3.speed": L("Faster chord changes", "Change chords in time at a steady tempo.", 70,
        ["Chord changes get faster in small steps. First two chords for four beats, then two beats each, then one.", "Your fingers need to prepare the next shape during the last beat of the current one. Think about the next chord early."],
        [{ say: "Em and Am, getting quicker.", show: { chord: "Am" } }],
        [{ name: "Speeding up", type: "chords", seq: "Em:4 Am:4 Em:2 Am:2 Em:2 Am:2 Em:1 Am:1 Em:1 Am:1 Em:2 Am:2" }],
        [{ q: "When should your fingers prepare the next chord?", options: ["During the last beat of the current chord", "After you strum it", "Never; just guess"], answer: 0, why: "Preparing early is the secret to changing in time." }],
        ["If you fall behind, jump back in on the next bar. Never stop the beat."]),
      "g3.loop4": L("A four-chord loop", "Play Em C G D.", 70,
        ["Em, C, G and D make a loop used in a huge number of songs. Four beats each, then around again.", "The loop sounds good because the chords move in a pattern your ear wants to hear again."],
        [{ say: "Em, C, G, D. Then repeat.", show: { chord: "Em" } }],
        [{ name: "One time round", type: "chords", seq: "Em:4 C:4 G:4 D:4" }, { name: "Twice round", type: "chords", seq: "Em:4 C:4 G:4 D:4 Em:4 C:4 G:4 D:4" }],
        [{ q: "What makes a loop useful?", options: ["It repeats so you can play along for a whole song", "It has no chords", "It is very fast"], answer: 0, why: "A repeating chord loop is the base of many songs." }],
        ["Hum a melody over the loop for fun."]),
      "g3.song1": L("Your first full song", "Play a whole song from start to finish.", 70,
        ["A song has sections. This one has a verse and a chorus built from four chords. Play it from the start to the end without stopping.", "If you make a mistake, keep going. A steady beat matters more than a perfect chord."],
        [{ say: "The verse uses G, D, Em and C.", show: { chord: "G" } }],
        [{ name: "Verse", type: "chords", seq: "G:4 D:4 Em:4 C:4 G:4 D:4 C:4 C:4" }, { name: "Verse and chorus", type: "chords", seq: "G:4 D:4 Em:4 C:4 G:4 D:4 C:4 C:4 C:4 G:4 D:4 G:4" }],
        [{ q: "If you miss a chord, what should you do?", options: ["Keep going", "Stop and restart", "Quit the song"], answer: 0, why: "Keeping time matters most. You can fix the chord next time." }],
        ["Play it along with the metronome in Tools when you are ready."])
    };
    Object.keys(X).forEach(function (k) { AUTH_RAW[k] = X[k]; });
  })();

/* ==== 216-lessons-l34.js ==== */
  /* ---------- Hand-written lessons for levels 3 and 4 (piano both hands and chords; guitar strumming, big chords, songs). ---------- */
  (function () {
    function L(title, goal, bpm, explain, steps, exercises, quiz, tips) {
      return { title: title, goal: goal, bpm: bpm, explain: explain, steps: steps, exercises: exercises, quiz: quiz, tips: tips };
    }
    function C(name, seq) { return { name: name, type: "chords", seq: seq }; }
    var X = {
      "p3.lh": L("Left-hand position", "Place the left hand in a five-finger position, C down to G.", 60,
        ["Your left hand mirrors your right. Rest your little finger (5) on the C below middle C and your thumb (1) on G. The fingers read 5 4 3 2 1 going up.", "The left hand usually plays the low notes: the bass and the chords. Keep your wrist level and your fingertips curved, just like the right hand."],
        [{ say: "Little finger on C, one finger on each key up to the thumb on G.", show: { notes: ["C3", "D3", "E3", "F3", "G3"] } }],
        [{ name: "Left hand up", seq: "C3/5 D3/4 E3/3 F3/2 G3/1:2" }, { name: "Left hand down", seq: "G3/1 F3/2 E3/3 D3/4 C3/5:2" }, { name: "Skip around", seq: "C3/5 E3/3 G3/1 E3/3 C3/5:2" }],
        [{ q: "Which left-hand finger plays the low C in this position?", options: ["Little finger (5)", "Thumb (1)", "Middle finger (3)"], answer: 0, why: "In the left hand the little finger is on the lowest note of the position." }],
        ["On a small screen turn your phone sideways so the low keys are in view.", "Practise the left hand alone until it feels as easy as the right."]),
      "p3.bass": L("Bass notes", "Play C and G in the left hand under a melody.", 66,
        ["The bass is the low note that holds the music up. Two bass notes, C and G, fit under most simple tunes in the key of C.", "Play the bass note on the first beat of each bar, then add the tune on top. Keep the bass steady and quiet so the tune stands out."],
        [{ say: "C is home. G is the note a fifth above it. Alternate them.", show: { notes: ["C3", "G3"] } }],
        [{ name: "Root and fifth", seq: "C3/5:2 G3/1:2 C3/5:2 G3/1:2 C3/5:4" }, { name: "Walking bass", seq: "C3 G3 C3 G3 C3 G3 C3:2" }, { name: "Bass with a tune", seq: "C3+E4:2 G3+D4:2 C3+E4:2 G3+D4:2 C3+C4:4" }],
        [{ q: "Which beat of the bar usually gets the bass note?", options: ["Beat one", "Beat four", "None"], answer: 0, why: "The bass lands on the first beat of the bar and anchors it." }],
        ["Play the bass note softer than the tune.", "Count 1 2 3 4 and place the bass on 1."]),
      "p3.lhrh": L("Hands together", "Play one note in each hand at the same time.", 60,
        ["Playing with both hands is a new skill, like patting your head and rubbing your stomach. Go slowly and play a note in each hand at exactly the same moment.", "On screen, notes joined by a plus sign are played together. Look at both notes first, then press them as one."],
        [{ say: "Low C and middle C together. One octave apart.", show: { notes: ["C3", "C4"] } }],
        [{ name: "Octaves", seq: "C3+C4:2 G3+G4:2 C3+C4:4" }, { name: "Bass with a tune", seq: "C3+C4:2 G3+D4:2 C3+E4:2 G3+D4:2 C3+C4:4" }, { name: "Up the steps", seq: "C3+E4 D3+F4 E3+G4 F3+A4 G3+B4 C3+C5:2" }],
        [{ q: "What does a plus sign between two notes mean?", options: ["Play them together", "Play the first twice", "Skip the second"], answer: 0, why: "Joined notes are pressed at the same moment." }],
        ["Slow down until both hands land together every time.", "If it breaks, practise each hand alone for a minute."]),
      "p3.chordC": L("The C major chord", "Play C, E and G together.", 60,
        ["A chord is three or more notes pressed together. C major is C, E and G. It sounds bright and settled, like the start of a song.", "Use fingers 1, 3 and 5 in the right hand: thumb on C, middle finger on E, little finger on G. Press all three at the same moment and let them ring."],
        [{ say: "Thumb on C, middle on E, little finger on G.", show: { chord: "C", notes: ["C4", "E4", "G4"] } }],
        [{ name: "Press the chord", seq: "C4+E4+G4:2 C4+E4+G4:2 C4+E4+G4:4" }, { name: "Notes then chord", seq: "C4 E4 G4 C4+E4+G4:3" }, { name: "Left-hand chord", seq: "C3+E3+G3:2 C3+E3+G3:2 C3+E3+G3:4" }],
        [{ q: "Which three notes make C major?", options: ["C, E, G", "C, D, E", "C, F, A"], answer: 0, why: "C major is the first, third and fifth notes of the C scale." }],
        ["Press all three keys together, not one after another.", "Keep your fingers curved so you do not hit neighbour keys."]),
      "p3.chordG": L("G major and changing chords", "Move smoothly between C and G.", 60,
        ["G major is G, B and D. To change from C to G without leaping, play G as B, D, G. From C, E, G move down a step: C to B, E to D, and G stays where it is.", "Moving the smallest distance is how pianists change chords smoothly. Lift all your fingers together and land together."],
        [{ say: "C major, then G major with the smallest movement.", show: { notes: ["C4", "E4", "G4", "B3", "D4"] } }],
        [{ name: "C to G", seq: "C4+E4+G4:2 B3+D4+G4:2 C4+E4+G4:2 B3+D4+G4:2" }, { name: "Smooth loop", seq: "C4+E4+G4:4 B3+D4+G4:4 C4+E4+G4:4 B3+D4+G4:4" }],
        [{ q: "What stays in place when changing from C to G this way?", options: ["The G", "The E", "Nothing"], answer: 0, why: "Both chords contain G, so the top finger stays put." }],
        ["Look for the note both chords share. It stays still."]),
      "p3.accomp": L("Simple accompaniment", "Play a melody with a chord underneath.", 66,
        ["Accompaniment is the support under a tune. The right hand plays the melody and the left hand plays a bass note or chord on the first beat of each bar.", "Here the left hand plays C then G under Mary Had a Little Lamb. Start slowly: bass note and first tune note together, then the rest of the bar."],
        [{ say: "Bass on beat one, tune on top.", show: { notes: ["C3", "E4"] } }],
        [{ name: "Mary with bass", seq: "C3+E4 D4 C4 D4 C3+E4 E4 E4:2 G3+D4 D4 D4:2 C3+E4 G4 G4:2" }, { name: "Slower, bass only on bar one", seq: "C3+E4 D4 C4 D4 E4 E4 E4:2" }],
        [{ q: "Which hand usually plays the melody?", options: ["The right", "The left", "Both always"], answer: 0, why: "The right hand carries the tune while the left supports it." }],
        ["Practise the bass notes alone first, then add the tune.", "Keep the beat even when the hands are busy."]),

      "p4.triads": L("Triads in root position", "Play C, F and G major triads.", 60,
        ["A triad is a three-note chord. In root position the chord name is the lowest note. C major is C E G, F major is F A C, and G major is G B D.", "These three chords cover a huge number of songs. Play each as one shape with fingers 1, 3, 5."],
        [{ say: "C, F and G triads, each a stack of three notes.", show: { notes: ["F4", "A4", "C5"] } }],
        [{ name: "C, F, G", seq: "C4+E4+G4:2 F4+A4+C5:2 G4+B4+D5:2 C4+E4+G4:2" }, { name: "Down and back", seq: "G4+B4+D5:2 F4+A4+C5:2 C4+E4+G4:4" }],
        [{ q: "Which note is the lowest in a root-position F chord?", options: ["F", "A", "C"], answer: 0, why: "In root position the chord's name note is lowest." }],
        ["Keep the same hand shape for every triad and just move it."]),
      "p4.inv": L("Inversions", "Change chords with the smallest movement.", 60,
        ["An inversion is the same chord with the notes reordered. C E G can also be played E G C or G C E. The chord is the same but your hand moves less.", "Playing F as C F A and G as B D G keeps the hand close to C. This is how real pianists change chords smoothly."],
        [{ say: "C stays the shape. F moves to C F A. G moves to B D G.", show: { notes: ["C4", "F4", "A4", "B3", "D4", "G4"] } }],
        [{ name: "Small moves", seq: "C4+E4+G4:2 C4+F4+A4:2 B3+D4+G4:2 C4+E4+G4:2" }, { name: "Round again", seq: "C4+E4+G4:2 C4+F4+A4:2 B3+D4+G4:2 C4+E4+G4:2 C4+F4+A4:2 B3+D4+G4:2 C4+E4+G4:4" }],
        [{ q: "Why use inversions?", options: ["To move your hand less", "To play louder", "To play faster"], answer: 0, why: "Inversions keep chords close together so changes are smooth." }],
        ["Play it slowly and watch how little your hand moves."]),
      "p4.prog": L("The I IV V I progression", "Play the most common chord pattern in any song.", 66,
        ["In the key of C the chords are C (I), F (IV) and G (V). The pattern C, F, G, C is in a huge number of songs. Your ear will know it.", "Play it with a bass note in the left hand and a chord in the right. Change on every bar and keep the beat steady."],
        [{ say: "C, F, G, back to C.", show: { notes: ["C4", "F4", "G4"] } }],
        [{ name: "Right hand only", seq: "C4+E4+G4:4 C4+F4+A4:4 B3+D4+G4:4 C4+E4+G4:4" }, { name: "Bass and chord", seq: "C3+C4+E4+G4:4 F3+C4+F4+A4:4 G3+B3+D4+G4:4 C3+C4+E4+G4:4" }],
        [{ q: "In the key of C, which chord is the V chord?", options: ["G", "F", "A"], answer: 0, why: "V is the fifth note of the scale, G." }],
        ["Say the chord names as you play: C, F, G, C."]),
      "p4.arps": L("Broken chords", "Play the notes of a chord one at a time.", 72,
        ["A broken chord, or arpeggio, plays the notes of a chord one after another instead of together. It sounds flowing and gentle.", "Play low, middle, high, middle, over and over. The same pattern fits every chord, you only change the notes."],
        [{ say: "C, E, G, E. Then repeat on F and G.", show: { notes: ["C4", "E4", "G4", "E4"] } }],
        [{ name: "C chord, broken", seq: "C4 E4 G4 E4 C4 E4 G4 E4" }, { name: "C, F, G", seq: "C4 E4 G4 E4 C4 F4 A4 F4 B3 D4 G4 D4 C4 E4 G4:2" }],
        [{ q: "What is a broken chord?", options: ["The notes played one at a time", "A chord played wrong", "A chord with a missing note"], answer: 0, why: "A broken chord spreads the notes out in time." }],
        ["Keep every note the same loudness for a smooth flow."]),
      "p4.pop": L("Four-chord pop loop", "Play C G Am F as a steady loop.", 72,
        ["C, G, Am and F is the best-known pop pattern. Hundreds of songs use it. In this order it sounds happy and complete.", "Use the smooth shapes: C as C E G, G as B D G, Am as C E A and F as C F A. Your hand barely moves."],
        [{ say: "C, G, Am, F in one loop.", show: { notes: ["C4", "E4", "G4", "B3", "D4", "A4"] } }],
        [{ name: "One time round", seq: "C4+E4+G4:4 B3+D4+G4:4 C4+E4+A4:4 C4+F4+A4:4" }, { name: "Twice round", seq: "C4+E4+G4:4 B3+D4+G4:4 C4+E4+A4:4 C4+F4+A4:4 C4+E4+G4:4 B3+D4+G4:4 C4+E4+A4:4 C4+F4+A4:4" }],
        [{ q: "How many chords are in this loop?", options: ["Four", "Three", "Six"], answer: 0, why: "C, G, Am and F make four chords." }],
        ["Play the loop slowly with a steady beat before speeding up."]),
      "p4.song": L("A full song with a backing track", "Play a whole song from start to finish in time.", 84,
        ["You now have everything to play a whole song: notes, both hands and chords. The Songs tab has pieces with a backing band for you to play along with.", "Here is part of Ode to Joy. Play it from the start to the end without stopping. When you are ready, open the Songs tab and perform the full piece."],
        [{ say: "Play the tune from start to finish. Do not stop if you make a mistake.", show: { notes: ["E4", "F4", "G4"] } }],
        [{ name: "Ode to Joy, part A", seq: "E4 E4 F4 G4 G4 F4 E4 D4 C4 C4 D4 E4 E4:1.5 D4:0.5 D4:2" }, { name: "Ode to Joy, part B", seq: "E4 E4 F4 G4 G4 F4 E4 D4 C4 C4 D4 E4 D4:1.5 C4:0.5 C4:2" }],
        [{ q: "If you make a mistake in a song, what should you do?", options: ["Keep going", "Stop and restart", "Give up"], answer: 0, why: "Keeping time matters more than one wrong note." }],
        ["Use Keep time to test yourself, then try the Songs tab."]),

      "g3.downup": L("Down and up strumming", "Strum down on the beat and up in between.", 60,
        ["Your strumming arm moves like a pendulum. It goes down on the beat and up in between, even when you do not hit the strings on the way up. Counting: 1 and 2 and 3 and 4 and.", "On screen each tap is a down strum on the beat. Keep your hand swinging and add a light up strum on the and if you can."],
        [{ say: "Down on 1, 2, 3, 4. Keep the arm moving in between.", show: { chord: "Em" } }],
        [C("Down on every beat", "Em:1 Em:1 Em:1 Em:1 Em:1 Em:1 Em:1 Em:1"), C("Change each bar", "Em:1 Em:1 Em:1 Em:1 Am:1 Am:1 Am:1 Am:1 Em:1 Em:1 Em:1 Em:1")],
        [{ q: "What does your hand do between the beats?", options: ["Keeps moving", "Stops", "Lifts off"], answer: 0, why: "A steady swinging arm keeps your rhythm even." }],
        ["Say the count out loud: one and two and three and four and.", "Start slowly. Speed comes from a relaxed wrist."]),
      "g3.mute": L("Stopping the strum", "Mute the strings to make a rhythm.", 60,
        ["Silence is part of rhythm. After a strum you can stop the sound by resting the side of your strumming hand on the strings, or by relaxing the pressure of your fretting fingers.", "Long notes ring through the beat. Short notes are cut off. Playing both makes your strumming sound like a real rhythm."],
        [{ say: "Strum, then stop the sound by touching the strings lightly.", show: { chord: "Em" } }],
        [C("Short and long", "Em:1 Em:1 Em:2 Em:1 Em:1 Em:2"), C("Muted on beat two", "Am:1 Am:1 Am:2 Em:1 Em:1 Em:2")],
        [{ q: "How can you stop a chord ringing?", options: ["Touch the strings lightly", "Hit harder", "Press the pick"], answer: 0, why: "A light touch dampens the strings and ends the sound." }],
        ["Listen for clean stops. A buzzing sound means too much pressure."]),

      "g4.F": L("The F chord", "Play F with a mini barre.", 60,
        ["F is the first hard chord for most players. Use one finger to press the two thinnest strings at fret 1, called a mini barre, then add the other fingers.", "Press near the fret with the flat of your finger, not the tip. If it buzzes, rotate your finger slightly. Do not worry if it takes weeks. Everyone struggles at first."],
        [{ say: "Index finger across the thin strings at fret 1, then add the other fingers.", show: { chord: "F" } }],
        [C("F and C", "F:4 C:4 F:4 C:4"), C("Am, F, C", "Am:4 F:4 C:4 C:4 Am:4 F:4 C:4 C:4")],
        [{ q: "What is the finger doing in a mini barre?", options: ["Pressing two strings at once", "Muting the bass", "Picking the strings"], answer: 0, why: "One finger lies flat across more than one string." }],
        ["Practise the shape without strumming first.", "Short daily tries work better than one long session."]),
      "g4.barre": L("Barre chords", "Play the E-shape barre chord.", 60,
        ["A barre chord uses one finger to press all six strings across a fret, like a movable capo. The shape then slides up and down the neck to make every chord.", "With the E-shape barre the root is on the low E string. Barre at the 3rd fret and you play Gm, at the 2nd fret you play F#m. The A-shape works the same on the A string."],
        [{ say: "Press every string with one finger, then add the other fingers.", show: { chord: "Gm" } }],
        [C("Gm and Cm", "Gm:4 Cm:4 Gm:4 Cm:4"), C("F#m and B", "F#m:4 B:4 F#m:4 B:4")],
        [{ q: "What makes a barre chord useful?", options: ["The shape moves up the neck", "It needs no fingers", "It only uses open strings"], answer: 0, why: "Slide the shape to any fret to play a different chord." }],
        ["Keep your thumb behind the neck for leverage.", "Barre chords are tiring. Rest often."]),
      "g4.power": L("Power chords", "Play two- and three-note power chords.", 80,
        ["A power chord uses just the root and the fifth, so it sounds strong and neutral. It is the sound behind rock and punk. Easy shapes like E5, A5 and D5 use two or three strings.", "Use your index and ring fingers. Strum only the strings in the shape and mute the rest."],
        [{ say: "E5 on the three low strings. Move the shape up for A5 and D5.", show: { chord: "E5" } }],
        [C("Chug", "E5:1 E5:1 E5:2 A5:1 A5:1 A5:2"), C("Power loop", "E5:2 E5:2 A5:2 A5:2 D5:2 D5:2 E5:4")],
        [{ q: "Which notes make a power chord?", options: ["Root and fifth", "Root and third", "All six strings"], answer: 0, why: "Only the first and fifth notes are played." }],
        ["Mute the unused strings with the side of your fretting hand."]),
      "g4.capo": L("Capo and keys", "Change key with a capo.", 66,
        ["A capo clamps across the neck and raises every string by the same amount. Put it on fret 2 and a G shape sounds like A. You use easy shapes but play in a higher key.", "This lets you match a singer's range without learning hard chords. Put the capo on fret 2 and play the same shapes, then listen to the key change."],
        [{ say: "Same shapes. With a capo they sound higher.", show: { chord: "G" } }],
        [C("Shapes in G", "G:4 C:4 D:4 G:4"), C("Shapes with Em", "Em:4 C:4 G:4 D:4")],
        [{ q: "What does a capo do?", options: ["Raises every string equally", "Makes you play louder", "Tunes the guitar"], answer: 0, why: "It shortens the strings so the pitch rises for every chord." }],
        ["This app plays without a capo, so the lesson is about the idea. You will hear it on a real guitar."]),
      "g4.pattern": L("Strumming patterns", "Play a pattern with a pause on beat three.", 70,
        ["A pattern repeats a rhythm in every bar. Here you strum on beats one, two and four and let beat three be silent. The silence makes the rhythm bounce.", "Count 1 2 3 4 and keep your arm moving through the empty beat. The chord rings through beat three."],
        [{ say: "Strum on 1, strum on 2, let it ring, strum on 4.", show: { chord: "G" } }],
        [C("One chord", "G:1 G:2 G:1 G:1 G:2 G:1"), C("Three chords", "G:1 G:2 G:1 C:1 C:2 C:1 D:1 D:2 D:1 G:1 G:2 G:1")],
        [{ q: "What happens on the beat you skip?", options: ["Your arm keeps moving", "You stop completely", "You strum twice"], answer: 0, why: "The arm keeps swinging so the rhythm stays even." }],
        ["Say the count: one, two, three, four, but strum only on 1, 2 and 4."]),
      "g4.play": L("A song with a backing track", "Play a song in time with a beat.", 84,
        ["The Songs tab has pieces with a backing band: bass and drums play along while you strum. Playing with others builds your timing quickly.", "Here is the verse from Pop Four Loop. Play it from start to finish, then open the Songs tab to perform the full song and get marked."],
        [{ say: "Verse: G, D, Em, C. Stay in time with the beat.", show: { chord: "G" } }],
        [C("Verse", "G:2 G:2 D:2 D:2 Em:2 Em:2 C:2 C:2"), C("Chorus", "C:2 C:2 G:2 G:2 D:4 D:4")],
        [{ q: "What helps most when playing with a backing track?", options: ["Keeping a steady beat", "Playing louder", "Playing faster"], answer: 0, why: "Steady time keeps you with the band." }],
        ["Use Keep time first, then perform in the Songs tab."])
    };
    Object.keys(X).forEach(function (k) { AUTH_RAW[k] = X[k]; });
  })();

/* ==== 217-lessons-piano58.js ==== */
  /* ---------- Hand-written piano lessons, levels 5 to 8 ---------- */
  (function () {
    function L(title, goal, bpm, explain, steps, exercises, quiz, tips) {
      return { title: title, goal: goal, bpm: bpm, explain: explain, steps: steps, exercises: exercises, quiz: quiz, tips: tips };
    }
    function Q(q, options, why) { return { q: q, options: options, answer: 0, why: why }; }
    function E(name, seq) { return { name: name, seq: seq }; }
    var X = {
      "p5.major": L("Major scales", "Play a major scale in any key you choose.", 70,
        ["Every major scale follows the same pattern of steps: whole, whole, half, whole, whole, whole, half. Start on any note and follow the pattern and you get a major scale.", "G major has one sharp, F sharp. F major has one flat, B flat. Play each slowly and say the note names. The black keys are part of the pattern."],
        [{ say: "G major: G A B C D E F-sharp G.", show: { notes: ["G4", "A4", "B4", "C5", "D5", "E5", "F#5", "G5"] } }, { say: "F major: F G A B-flat C D E F.", show: { notes: ["F4", "G4", "A4", "Bb4", "C5", "D5", "E5", "F5"] } }],
        [E("G major", "G4 A4 B4 C5 D5 E5 F#5 G5:2"), E("F major", "F4 G4 A4 Bb4 C5 D5 E5 F5:2"), E("D major", "D4 E4 F#4 G4 A4 B4 C#5 D5:2")],
        [Q("Which pattern makes a major scale?", ["Whole, whole, half, whole, whole, whole, half", "Half, half, whole, whole, half, whole, whole", "All half steps"], "Every major scale uses this pattern of whole and half steps.")],
        ["Play each scale up and down once without looking at your hands.", "Keep your thumb under smoothly when crossing."]),
      "p5.keys": L("Keys and key signatures", "Know which notes belong to a key.", 66,
        ["A key is the family of notes a song uses. The key of G uses F sharp instead of F. The key of F uses B flat instead of B. The key signature at the start of written music tells you this.", "The chords in a key come from its notes. In G: G, C and D are the main chords. Playing them with the right notes keeps everything in tune with the key."],
        [{ say: "In G major, the F is sharp.", show: { notes: ["F#4", "G4"] } }],
        [E("G major chords", "G4+B4+D5:2 C5+E5+G5:2 D5+F#5+A5:2 G4+B4+D5:2"), E("Notes of G", "G4 A4 B4 C5 D5 B4 G4:2")],
        [Q("Which note changes in the key of G?", ["F becomes F sharp", "C becomes C sharp", "B becomes B flat"], "G major has one sharp: F sharp.")],
        ["Learn the keys of C, G and F first. They cover most beginner songs."]),
      "p5.minor": L("Minor scales", "Play natural minor and find the relative minor.", 66,
        ["A minor scale sounds sadder than a major scale. A natural minor scale uses all the white keys from A to A. Every major key has a relative minor that shares its notes: C major and A minor are relatives.", "To find the relative minor count down three half steps from the major key. C major gives A minor. G major gives E minor."],
        [{ say: "A natural minor: all the white keys from A to A.", show: { notes: ["A3", "B3", "C4", "D4", "E4", "F4", "G4", "A4"] } }],
        [E("A minor", "A3 B3 C4 D4 E4 F4 G4 A4:2"), E("A minor down", "A4 G4 F4 E4 D4 C4 B3 A3:2"), E("C minor", "C4 D4 Eb4 F4 G4 Ab4 Bb4 C5:2")],
        [Q("What is the relative minor of C major?", ["A minor", "D minor", "G minor"], "Three half steps below C is A, so A minor shares C major's notes.")],
        ["Play the C major scale then the A minor scale. Notice they use the same keys."]),
      "p5.roman": L("Chords that go together", "Pick the chords that sound right together in a key.", 66,
        ["In a major key, chords built on each scale note go together. In C: C, Dm, Em, F, G, Am. We name them with roman numerals: I, ii, iii, IV, V, vi. Capitals are major and lower case are minor.", "Most songs use I, IV, V and vi. Learn these numbers and you can play any song in any key."],
        [{ say: "The six chords of C major, in order.", show: { notes: ["C4", "E4", "G4"] } }],
        [E("The family", "C4+E4+G4:2 D4+F4+A4:2 E4+G4+B4:2 F4+A4+C5:2 G4+B4+D5:2 A4+C5+E5:2"), E("I vi IV V", "C4+E4+G4:2 A3+C4+E4:2 F3+A3+C4:2 G3+B3+D4:2")],
        [Q("What does V mean in the key of C?", ["The G chord", "The F chord", "The A minor chord"], "V is the chord built on the fifth note, G.")],
        ["Play the family once, slowly, and listen for which chords feel like home and which feel unfinished."]),
      "p5.trans": L("Transposing", "Move a melody to a new key.", 70,
        ["Transposing means moving every note of a tune by the same amount so it sits in a new key. Singers often need a different key to match their voice.", "Here Twinkle starts on C. In G it starts on G. Every note shifts the same distance, so the tune is the same but higher or lower."],
        [{ say: "Same tune, new key: C then G.", show: { notes: ["C4", "G3"] } }],
        [E("In C", "C4 C4 G4 G4 A4 A4 G4:2"), E("In G", "G3 G3 D4 D4 E4 E4 D4:2")],
        [Q("What happens to the tune when you transpose it?", ["Every note moves the same amount", "Only the first note moves", "The rhythm changes"], "All notes shift by the same distance so the melody stays the same shape.")],
        ["Find the start note first, then move step by step the same way."]),
      "p5.vi": L("I V vi IV in many keys", "Play the pop progression in three keys.", 72,
        ["I V vi IV is the pop progression. In C it is C, G, Am, F. In G it is G, D, Em, C. In D it is D, A, Bm, G. The pattern is the same, only the starting note changes.", "Practise the three keys until each loop feels easy. The numbers stay the same, so you never need to relearn a song."],
        [{ say: "Same pattern, three different keys.", show: { notes: ["C4", "G3", "D4"] } }],
        [E("In C", "C4+E4+G4:2 B3+D4+G4:2 C4+E4+A4:2 C4+F4+A4:2"), E("In G", "G3+B3+D4:2 F#3+A3+D4:2 G3+B3+E4:2 G3+C4+E4:2"), E("In D", "D4+F#4+A4:2 C#4+E4+A4:2 D4+F#4+B4:2 D4+G4+B4:2")],
        [Q("Which chords make I V vi IV in G?", ["G D Em C", "G C D Em", "G Am C D"], "I is G, V is D, vi is Em, IV is C.")],
        ["Say the numbers as you play: one, five, six, four."]),

      "p6.gospel": L("Gospel and church chords", "Add sixths and sevenths for a fuller sound.", 66,
        ["Gospel playing uses richer chords. Add the sixth note to C and you get C6: C E G A. Add the seventh to F and you get Fmaj7: F A C E. These extra notes make the sound warm and full.", "Play four-note chords with your thumb and three fingers. Keep your hand loose and let each chord ring before the next."],
        [{ say: "C6 is C major with an added A on top.", show: { notes: ["C4", "E4", "G4", "A4"] } }],
        [E("Fuller chords", "C4+E4+G4+A4:2 F4+A4+C5+E5:2 C4+E4+G4+A4:2 G3+B3+D4+F4:2"), E("Slow worship", "C4+E4+G4+A4:4 F4+A4+C5+E5:4 G3+B3+D4+F4:4 C4+E4+G4+A4:4")],
        [Q("What does an added sixth do to a chord?", ["Makes it warmer and fuller", "Makes it minor", "Makes it quieter"], "The extra note adds richness without changing the chord's name.")],
        ["Listen to the top note of each chord. It makes a tune on its own."]),
      "p6.blues": L("The 12-bar blues", "Play the twelve-bar pattern with a left-hand groove.", 80,
        ["The twelve-bar blues uses three chords, I, IV and V, in a set order across twelve bars. In C they are C7, F7 and G7. The left hand plays a rolling bass line while the right hand plays chords or a tune.", "Start with the C bass line: C E G A B-flat A G E. Then learn the F and G lines. They have the same shape moved up."],
        [{ say: "The bass line for the first chord: C E G A, B-flat A G E.", show: { notes: ["C3", "E3", "G3", "A3", "Bb3"] } }],
        [E("C bass line", "C3 E3 G3 A3 Bb3 A3 G3 E3"), E("C, F, G lines", "C3 E3 G3 A3 Bb3 A3 G3 E3 F3 A3 C4 D4 Eb4 D4 C4 A3 G3 B3 D4 E4 F4 E4 D4 B3")],
        [Q("How many bars is the blues?", ["Twelve", "Eight", "Sixteen"], "The twelve-bar blues has twelve bars.")],
        ["Play the bass line steadily and slowly, then add the right hand."]),
      "p6.ballad": L("Pop ballad patterns", "Play flowing accompaniment under a singer.", 70,
        ["In a ballad the left hand plays a gentle rolling pattern: low note, then up through the chord and back. It sounds like water flowing under the singer.", "Play low, then fifth, then octave, then fifth again. Keep it soft and even. Change the pattern's starting note for each chord."],
        [{ say: "Low C, then G, then C above, then G again.", show: { notes: ["C3", "G3", "C4"] } }],
        [E("Roll on C", "C3 G3 C4 G3 C3 G3 C4 G3"), E("C, Am, F, G", "C3 G3 C4 G3 C3 G3 C4 G3 A2 E3 A3 E3 A2 E3 A3 E3 F2 C3 F3 C3 F2 C3 F3 C3 G2 D3 G3 D3 G2 D3 G3 D3")],
        [Q("How should a ballad accompaniment feel?", ["Soft and flowing", "Loud and sharp", "Fast and busy"], "It supports the singer without drawing attention.")],
        ["Play softly. The singer is the star.", "Use the sustain in your mind: let each note ring into the next."]),
      "p6.afro": L("Afrobeats chords and bass", "Play short chord stabs with a bouncing bass.", 100,
        ["Afrobeats rhythm bounces. The bass plays a bright pattern and the chords come as short stabs between the beats. The spaces matter as much as the notes.", "Play the bass note, then two quick chord stabs, then the bass again. Use a rest to leave a gap."],
        [{ say: "Bass, stab, stab, bass.", show: { notes: ["C3", "C4", "E4", "G4"] } }],
        [E("One bar", "C3:1 C4+E4+G4:0.5 r:0.5 C4+E4+G4:1 C3:1"), E("Two chords", "C3:1 C4+E4+G4:0.5 r:0.5 C4+E4+G4:1 C3:1 F3:1 C4+F4+A4:0.5 r:0.5 C4+F4+A4:1 F3:1")],
        [Q("What gives Afrobeats chords their bounce?", ["Short stabs and gaps", "Long held chords", "Very loud playing"], "Short chords with spaces between them create a bouncing feel.")],
        ["Count the gaps. A rest is a beat you keep without playing."]),
      "p6.swing": L("Swing and shuffle feel", "Play long-short rhythms.", 76,
        ["Swing turns even notes into long-short pairs, like a skipping rhythm. Instead of tap, tap, tap, tap you feel long, short, long, short.", "Here we write the long note as one and a half beats and the short as half a beat. Real swing is a little looser, so listen and let it breathe."],
        [{ say: "Long, short, long, short.", show: { notes: ["C4", "D4"] } }],
        [E("Swing scale", "C4:1.5 D4:0.5 E4:1.5 F4:0.5 G4:1.5 F4:0.5 E4:1.5 D4:0.5 C4:4")],
        [Q("What is swing?", ["A long-short rhythm", "Playing very fast", "Playing without a beat"], "Swing makes pairs of notes unequal: long then short.")],
        ["Tap your foot on the beat and let the long note lean into it."]),
      "p6.comp": L("Comping rhythms", "Play chords in rhythm patterns, not just on the beat.", 80,
        ["Comping, from accompanying, means playing chords in a rhythm that supports the music. A good pattern keeps moving and leaves space.", "The 3-3-2 pattern splits eight beats into groups of three, three and two. It is used everywhere in pop and Latin music. Play it on any chord."],
        [{ say: "Three, three, two. Count it out: ONE two three, ONE two three, ONE two.", show: { notes: ["C4", "E4", "G4"] } }],
        [E("3-3-2 on C", "C4+E4+G4:1.5 C4+E4+G4:1.5 C4+E4+G4:1 C4+E4+G4:1.5 C4+E4+G4:1.5 C4+E4+G4:1"), E("C and F", "C4+E4+G4:1.5 C4+E4+G4:1.5 C4+E4+G4:1 F4+A4+C5:1.5 F4+A4+C5:1.5 F4+A4+C5:1")],
        [Q("What is comping?", ["Playing chords in a supporting rhythm", "Playing a solo", "Tuning the piano"], "Comping is rhythmic chord playing that supports the music.")],
        ["Leave space. The best comping does not fill every beat."]),

      "p7.pent": L("The pentatonic scale", "Play the five-note scale that always sounds good.", 76,
        ["The pentatonic scale has only five notes, so almost everything you play on it sounds good. In C the notes are C D E G A. There is no F or B, the two notes that clash.", "The minor pentatonic starts on A: A C D E G. Use it to make up tunes over minor chords."],
        [{ say: "C pentatonic: C D E G A.", show: { notes: ["C4", "D4", "E4", "G4", "A4"] } }],
        [E("C pentatonic", "C4 D4 E4 G4 A4 C5:2"), E("A minor pentatonic", "A3 C4 D4 E4 G4 A4:2"), E("Free pattern", "E4 G4 A4 G4 E4 D4 C4:2")],
        [Q("How many notes are in a pentatonic scale?", ["Five", "Seven", "Twelve"], "Penta means five.")],
        ["Try making up your own pattern on these five notes."]),
      "p7.ear": L("Hear intervals", "Name intervals by ear.", 70,
        ["An interval is the distance between two notes. A third sounds sweet, a fifth sounds open and strong, and an octave sounds like the same note higher.", "Press Hear it, listen with your eyes closed, then try to play the pair yourself. Notice how each distance feels."],
        [{ say: "C to E is a third. C to G is a fifth. C to C is an octave.", show: { notes: ["C4", "E4", "G4", "C5"] } }],
        [E("Third, fifth, octave", "C4 E4 C4 G4 C4 C5:2"), E("Together", "C4+E4:2 C4+G4:2 C4+C5:4")],
        [Q("Which interval sounds like the same note higher?", ["Octave", "Third", "Fifth"], "An octave doubles the pitch so the note repeats higher.")],
        ["Sing each note back before you play it. It trains your ear fast."]),
      "p7.seventh": L("Seventh chords", "Play and recognise seventh chords.", 66,
        ["A seventh chord adds one more note, the seventh, above a triad. Cmaj7 is C E G B and sounds dreamy. C7 is C E G B-flat and sounds bluesy and wants to move on.", "Play each chord and listen to its colour. Major seventh sounds smooth. Dominant seventh sounds restless."],
        [{ say: "Cmaj7 is C E G B. It sounds dreamy.", show: { notes: ["C4", "E4", "G4", "B4"] } }],
        [E("A smooth loop", "C4+E4+G4+B4:4 F4+A4+C5+E5:4 G3+B3+D4+F4:4 C4+E4+G4+B4:4"), E("Minor sevenths", "A3+C4+E4+G4:4 D4+F4+A4+C5:4 G3+B3+D4+F4:4 C4+E4+G4+B4:4")],
        [Q("Which chord sounds bluesy and restless?", ["C7", "Cmaj7", "C"], "The dominant seventh has a tension that wants to move.")],
        ["Compare the C chord with the same chord plus the seventh to hear the difference."]),
      "p7.improv": L("Improvise over a loop", "Make up a melody over a chord loop.", 80,
        ["To improvise, play a chord loop and make up a tune on top using the pentatonic scale. You cannot play a wrong note if you stay on the scale.", "Start with long notes. Then add shorter ones. Repeat a short idea and change it slightly. This is how melodies get made."],
        [{ say: "Play the loop, then make up your own tune with C, D, E, G and A.", show: { notes: ["C4", "D4", "E4", "G4", "A4"] } }],
        [E("Example tune", "G4 A4 C5 A4 G4 E4 D4:2 E4 G4 A4 G4 E4 D4 C4:4"), E("Chord loop", "C3+E3+G3:4 A2+C3+E3:4 F2+A2+C3:4 G2+B2+D3:4")],
        [Q("What note rule helps you improvise safely?", ["Stay on the pentatonic scale", "Play only the black keys", "Play fast"], "Pentatonic notes fit the chords and keep it sounding good.")],
        ["Record yourself or play it twice. The second time will be better."]),
      "p7.answer": L("Call and answer", "Answer a short phrase with a new one.", 72,
        ["Call and answer is a conversation in music. One phrase asks and the next replies, like a question and answer. The reply uses similar notes but ends differently.", "Play the call, then the answer. The call ends away from home and the answer ends back on C."],
        [{ say: "The call goes up. The answer comes back down.", show: { notes: ["C4", "E4", "G4"] } }],
        [E("Call and answer", "C4 E4 G4 E4 D4:2 r:2 D4 F4 A4 F4 C4:2"), E("Your turn", "E4 G4 A4 G4 E4:2 r:2 A4 G4 E4 D4 C4:2")],
        [Q("Where should the answer phrase end?", ["Back home on C", "Anywhere", "On the loudest note"], "The answer resolves the question.")],
        ["Leave a short silence between the call and the answer."]),
      "p7.voicing": L("Richer voicings", "Spread chords across both hands.", 66,
        ["A voicing is how you arrange a chord's notes. Spreading the notes across both hands, with root and fifth in the left and the rest in the right, sounds bigger than a close block of notes.", "Play the root and fifth low, then the third and octave high. The wide spacing sounds like a full band."],
        [{ say: "Root and fifth in the left, third and octave in the right.", show: { notes: ["C3", "G3", "E4", "C5"] } }],
        [E("Spread chords", "C3+G3+E4+C5:4 F3+C4+A4+C5:4 G3+D4+B4+D5:4 C3+G3+E4+C5:4")],
        [Q("What does spreading a chord across two hands do?", ["Makes it sound bigger", "Makes it quieter", "Changes its name"], "Wide voicings fill the space and sound richer.")],
        ["Practise one chord at a time, then change slowly."]),

      "p8.write": L("Write a four-bar melody", "Write a melody that starts and ends in the right place.", 72,
        ["A good four-bar melody has a question and an answer. Bars one and two ask and bars three and four reply and end on home, C.", "Pick a rhythm and repeat it. Use steps and small jumps. End on a long note. Here is an example. Change a few notes and make it yours."],
        [{ say: "Start on C, move up, come back, and end on C.", show: { notes: ["C4", "E4", "G4"] } }],
        [E("Example", "C4 E4 G4 E4 D4 F4 A4 F4 E4 G4 E4 D4 C4:4"), E("Variation", "E4 G4 A4 G4 E4 D4 C4 D4 E4 D4 C4 D4 C4:4")],
        [Q("Where should a four-bar melody end?", ["Home, on C", "On any note", "On the highest note"], "Ending on the home note makes it feel finished.")],
        ["Hum your melody first, then find it on the keys."]),
      "p8.harm": L("Harmonise your melody", "Add chords under your melody.", 72,
        ["Harmonising means choosing chords that fit your tune. Look at the notes in each bar and pick the chord that contains most of them. Notes C, E, G fit C. Notes D, F, A fit Dm.", "Start with I, IV and V. Play the chord on the first beat of the bar and the tune on top."],
        [{ say: "Match each bar to a chord that has its notes.", show: { notes: ["C3", "E4", "G4"] } }],
        [E("Melody with chords", "C3+C4 E4 G4 E4 F3+D4 F4 A4 F4 G3+E4 G4 E4 D4 C3+C4:4")],
        [Q("How do you choose a chord for a bar?", ["Pick one that contains the melody's notes", "Pick a random one", "Always use C"], "The chord should share notes with the melody.")],
        ["If two chords fit, choose the one that gives you a smoother change."]),
      "p8.form": L("Song form", "Plan a verse, chorus and bridge.", 72,
        ["Songs have sections. The verse tells the story, the chorus is the main hook, and the bridge gives a change. A common plan: verse, chorus, verse, chorus, bridge, chorus.", "Make the chorus higher or stronger than the verse. Make the bridge use a new chord to feel different."],
        [{ say: "Verse, chorus, bridge. Each one has its own mood.", show: { notes: ["C4", "G4"] } }],
        [E("Verse then chorus", "C4+E4+G4:4 F4+A4+C5:4 C4+E4+G4:4 G3+B3+D4:4 F4+A4+C5:4 G3+B3+D4:4 C4+E4+G4:4 C4+E4+G4:4")],
        [Q("Which section is usually the main hook?", ["Chorus", "Verse", "Intro"], "The chorus is the part people remember and sing.")],
        ["Write your plan on paper first: V, C, V, C, B, C."]),
      "p8.arrange": L("Play with a steady beat", "Play your song along with the metronome at a steady tempo.", 80,
        ["Good playing is steady. Use the Keep time mode or the metronome in Tools to check that your tempo does not rush or drag.", "Play a short loop over and over, then slowly raise the speed. Start slow enough to play it perfectly."],
        [{ say: "Turn on Keep time and play along with the click.", show: { notes: ["C4"] } }],
        [E("Steady quarter notes", "C4 E4 G4 E4 C4 E4 G4 E4 C4 E4 G4 E4 C4 E4 G4:2"), E("Steady chords", "C4+E4+G4:2 F4+A4+C5:2 G3+B3+D4:2 C4+E4+G4:2")],
        [Q("What does the metronome help with?", ["Keeping a steady tempo", "Tuning", "Playing louder"], "A metronome gives you a steady click to match.")],
        ["Raise the speed a little at a time. Never speed up when it still has mistakes."]),
      "p8.record": L("Perform it", "Play your song from start to finish without stopping.", 80,
        ["A performance means playing the whole piece without stopping, even when you make a mistake. Keep going. The audience, or you, will barely notice a small slip.", "Pick a song from the Songs tab. Play it through twice, then perform it once for a mark."],
        [{ say: "Play the whole piece through. Do not stop.", show: { notes: ["C4"] } }],
        [E("Run-through", "E4 E4 F4 G4 G4 F4 E4 D4 C4 C4 D4 E4 E4:1.5 D4:0.5 D4:2")],
        [Q("What should you do after a mistake in a performance?", ["Keep going", "Start again", "Stop playing"], "Keep the beat and carry on.")],
        ["Open the Songs tab and aim for gold."]),
      "p8.release": L("Finish an original song", "Complete and share a song of your own.", 80,
        ["Finishing a song means choosing the melody, chords and form, then playing it through from start to end. It does not need to be perfect. Finished is better than perfect.", "Use a pattern you know: a four-bar melody, I V vi IV chords, verse and chorus. Play it for someone."],
        [{ say: "Put it together: melody, chords, form.", show: { notes: ["C4", "G4"] } }],
        [E("Song skeleton", "C4+E4+G4:4 B3+D4+G4:4 C4+E4+A4:4 C4+F4+A4:4 C4+E4+G4:4 B3+D4+G4:4 C4+E4+A4:4 C4+F4+A4:4")],
        [Q("What matters most when finishing a song?", ["Playing it through to the end", "Making it perfect", "Making it long"], "A finished song teaches more than an endless draft.")],
        ["Share it with a friend. Their feedback helps you improve."])
    };
    Object.keys(X).forEach(function (k) { AUTH_RAW[k] = X[k]; });
  })();

/* ==== 218-lessons-guitar58.js ==== */
  /* ---------- Hand-written guitar lessons, levels 5 to 8 ---------- */
  (function () {
    function L(title, goal, bpm, explain, steps, exercises, quiz, tips) {
      return { title: title, goal: goal, bpm: bpm, explain: explain, steps: steps, exercises: exercises, quiz: quiz, tips: tips };
    }
    function Q(q, options, why) { return { q: q, options: options, answer: 0, why: why }; }
    function C(name, seq) { return { name: name, type: "chords", seq: seq }; }
    function T(name, seq) { return { name: name, type: "tab", seq: seq }; }
    var X = {
      "g5.neck": L("Find any note on the neck", "Find any note on the low E and A strings.", 70,
        ["On every string each fret is one half step higher. On the low E string the natural notes sit at frets 0 (E), 1 (F), 3 (G), 5 (A), 7 (B), 8 (C), 10 (D) and 12 (E). The A string is the same pattern shifted: 0 (A), 2 (B), 3 (C), 5 (D), 7 (E).", "Learn the low E and A strings and you can find any bass note for any chord. Name each note as you play it."],
        [{ say: "Low E string: E F G A B.", show: { frets: ["6.0", "6.1", "6.3", "6.5", "6.7"] } }, { say: "A string: A B C D E.", show: { frets: ["5.0", "5.2", "5.3", "5.5", "5.7"] } }],
        [T("Low E string", "6.0 6.1 6.3 6.5 6.7:2"), T("A string", "5.0 5.2 5.3 5.5 5.7:2"), T("Same notes, two strings", "6.5 5.0 6.7 5.2 6.8 5.3:2")],
        [Q("Which note is at the 3rd fret of the low E string?", ["G", "F", "A"], "Low E, F, then G at fret 3.")],
        ["Say each note name as you play it.", "Notice the same note appears in two places: fret 5 on low E is the open A string."]),
      "g5.major": L("Major scale shapes", "Play a major scale in one position.", 76,
        ["A scale shape on guitar is a pattern of frets that you can slide anywhere. The C major scale in one position uses three strings and frets 2 to 5. Play it up and down.", "Use one finger per fret in the box so your hand does not need to jump. This one shape in any position gives you every major scale."],
        [{ say: "C major in one position: C D E F G A B C.", show: { frets: ["5.3", "5.5", "4.2", "4.3", "4.5", "3.2", "3.4", "3.5"] } }],
        [T("C major up", "5.3 5.5 4.2 4.3 4.5 3.2 3.4 3.5:2"), T("C major down", "3.5 3.4 3.2 4.5 4.3 4.2 5.5 5.3:2"), T("G major", "6.3 6.5 5.2 5.3 5.5 4.2 4.4 4.5:2")],
        [Q("Why learn a scale shape?", ["You can slide it to any key", "It makes you louder", "It tunes the guitar"], "Slide the same pattern up or down the neck to change key.")],
        ["Take it slowly and keep your fingers close to the strings."]),
      "g5.pent": L("Minor pentatonic box", "Play the first pentatonic box.", 80,
        ["The minor pentatonic box is the most used shape in rock and blues. At the 5th fret it is A minor pentatonic: two notes on each string, frets 5 and 7 or 5 and 8.", "Play it up and down slowly. Learn the shape by heart and you can solo over any minor chord."],
        [{ say: "Two notes per string, starting at the 5th fret.", show: { frets: ["6.5", "6.8", "5.5", "5.7", "4.5", "4.7"] } }],
        [T("Box up", "6.5 6.8 5.5 5.7 4.5 4.7 3.5 3.7 2.5 2.8 1.5 1.8:2"), T("Box down", "1.8 1.5 2.8 2.5 3.7 3.5 4.7 4.5 5.7 5.5 6.8 6.5:2")],
        [Q("How many notes per string are in the box?", ["Two", "Three", "Five"], "Pentatonic boxes use two notes on each string.")],
        ["Use your index finger for fret 5 and your little finger for fret 8."]),
      "g5.shapes": L("Chord shapes in more places", "See the same chord in a second place.", 66,
        ["Most chords can be played in two or more places on the neck. A is an open chord, but the barre version, called B when moved up two frets, uses the same A-shape. Learn the shapes and you can play any chord.", "Play the A-shape barre at different frets. The shape stays the same and only the root changes."],
        [{ say: "The A shape. Open for A, barred two frets higher for B.", show: { chord: "B" } }],
        [C("A and B", "A:4 B:4 A:4 B:4"), C("E-shape barre", "F#m:4 Gm:4 F#m:4 Gm:4")],
        [Q("What changes when you slide a barre shape up the neck?", ["The chord name", "The shape", "The number of fingers"], "The shape stays the same. Only the root changes.")],
        ["Practise one shape at several frets before learning a new shape."]),
      "g5.family": L("Chords that go together", "Know which chords belong together in a key.", 72,
        ["Chords that belong to one key go together. In G major the family is G, Am, Bm, C, D, Em. Most songs in G use G, C, D and Em. Learn a family and you can pick chords for any song in that key.", "The key of C: C, Dm, Em, F, G, Am. The key of D: D, Em, F#m, G, A, Bm."],
        [{ say: "The G family: G, Am, Bm, C, D, Em.", show: { chord: "G" } }],
        [C("G family", "G:2 Am:2 Bm:2 C:2 D:2 Em:2 G:4"), C("A common pattern", "G:4 Em:4 C:4 D:4")],
        [Q("Which chord is in the key of G?", ["D", "F", "Bb"], "D is the fifth chord in G major.")],
        ["Pick any two chords from the family and make a song."]),
      "g5.trans": L("Change key", "Move a song to a new key with a capo.", 72,
        ["To change a song's key you move every chord up or down by the same amount. G, C, D, G becomes D, G, A, D if you move up a fifth. A capo does the same thing without changing the shapes.", "Singers often need a lower or higher key. Practise the same song in two keys."],
        [{ say: "Same pattern, new key.", show: { chord: "D" } }],
        [C("In G", "G:4 C:4 D:4 G:4"), C("In D", "D:4 G:4 A:4 D:4")],
        [Q("What stays the same when you change key?", ["The pattern of chord numbers", "The chord names", "The notes"], "I IV V stays I IV V in every key.")],
        ["Count the distance between the old and new starting chords and move all chords by that much."]),

      "g6.fingerpick": L("A fingerpicking pattern", "Pick the strings of a chord one at a time.", 70,
        ["Fingerpicking plays the strings of a chord one at a time instead of strumming. Your thumb plays the low strings and your fingers play the high strings.", "A common pattern on Am: thumb on the A string, then the G, B and G strings. Repeat it smoothly and keep the chord held down."],
        [{ say: "Thumb on A string, then G, B, G.", show: { frets: ["5.0", "3.2", "2.1", "3.2"] } }],
        [T("Am pattern", "5.0 3.2 2.1 3.2 1.0 3.2 2.1 3.2"), T("Am to Em", "5.0 3.2 2.1 3.2 1.0 3.2 2.1 3.2 6.0 3.0 2.0 3.0 1.0 3.0 2.0 3.0")],
        [Q("Which finger plays the low strings in fingerpicking?", ["The thumb", "The little finger", "The index"], "The thumb handles the bass strings.")],
        ["Keep the chord shape still while the picking hand moves."]),
      "g6.ballad": L("Ballad arpeggios", "Play flowing arpeggios under a singer.", 66,
        ["An arpeggio picks the notes of a chord one by one and lets them ring together. It sounds like a harp. Hold the chord shape and pick low to high and back.", "Play one note per beat, evenly. Change chords on the first note of each bar."],
        [{ say: "Pick the strings of G: low to high and back.", show: { chord: "G" } }],
        [T("G arpeggio", "6.3 4.0 3.0 2.0 1.3 2.0 3.0 4.0"), T("G then C", "6.3 4.0 3.0 2.0 1.3 2.0 3.0 4.0 5.3 4.2 3.0 2.1 1.0 2.1 3.0 4.2")],
        [Q("What is an arpeggio?", ["A chord played one note at a time", "A very fast strum", "A tuning method"], "The notes of a chord are played one after another.")],
        ["Let the notes ring into each other for a smooth sound."]),
      "g6.blues": L("Blues shuffle", "Play the 12-bar blues shuffle.", 84,
        ["The blues uses E7, A7 and B7 in a twelve-bar pattern. A shuffle plays the beat long-short, long-short. Strum each chord with a strong pulse and let the rhythm skip.", "The pattern: four bars of E7, two of A7, two of E7, one of B7, one of A7, one of E7, one of B7. Learn the order by heart."],
        [{ say: "E7, A7, B7. The three chords of the blues in E.", show: { chord: "E7" } }],
        [C("The first eight bars", "E7:2 E7:2 E7:2 E7:2 E7:2 E7:2 E7:2 E7:2 A7:2 A7:2 A7:2 A7:2 E7:2 E7:2 E7:2 E7:2"), C("The turnaround", "B7:2 B7:2 A7:2 A7:2 E7:2 E7:2 B7:4")],
        [Q("How many bars is the 12-bar blues?", ["Twelve", "Eight", "Sixteen"], "The name tells you: twelve bars.")],
        ["Count the bars out loud. Knowing where you are in the form is the key to blues."]),
      "g6.funk": L("Funk strumming", "Strum sixteenth notes with muting.", 90,
        ["Funk uses short, snappy strums. The strumming hand keeps moving all the time, but you let many strums be muted, so only some notes sound. The mute makes a percussive chop.", "Use a seventh chord like Em7 or Am7. Play short strums and stop the sound quickly with your fretting hand."],
        [{ say: "Short chops on Em7. Stop the sound after each one.", show: { chord: "Em7" } }],
        [C("Chop on E minor", "Em7:1 Em7:1 Em7:2 Em7:1 Em7:1 Em7:2"), C("Two chords", "Em7:1 Em7:1 Em7:2 Am7:1 Am7:1 Am7:2")],
        [Q("What gives funk strumming its snap?", ["Short, muted strums", "Long ringing chords", "Very slow tempo"], "The muted chops create a percussive sound.")],
        ["Relax your fretting hand quickly after each strum to stop the sound."]),
      "g6.afro": L("Afrobeat guitar groove", "Play short, bright, interlocking parts.", 100,
        ["Afrobeat guitar plays short, bright, repeating patterns. The notes are quick and the gaps are part of the groove. The guitar locks with the drums and bass.", "Play small chord chops with rests. Make each one short and crisp, and keep the pattern steady."],
        [{ say: "Short, bright chops with gaps between them.", show: { chord: "G" } }],
        [C("Chop pattern", "G:1 r:1 C:1 r:1 G:1 r:1 D:1 r:1"), C("Quick chops", "G:1 G:1 r:1 C:1 G:1 G:1 r:1 D:1")],
        [Q("What matters as much as the notes in this groove?", ["The gaps", "Loud playing", "Long notes"], "The gaps give the groove its bounce.")],
        ["Keep your strumming hand moving through the gaps."]),
      "g6.reggae": L("Offbeat chops", "Play chords on the offbeat.", 80,
        ["Reggae guitar plays the chord on the offbeat, the beats between the counts. Count one and two and three and four and, and play on each and. The drums and bass hold the beat and the guitar skanks above them.", "On screen the gaps are rests. Play only on beats two and four. Short chops, lightly held."],
        [{ say: "Rest on one and three. Play on two and four.", show: { chord: "Am" } }],
        [C("Offbeat Am", "r:1 Am:1 r:1 Am:1 r:1 Am:1 r:1 Am:1"), C("Two chords", "r:1 Em:1 r:1 Em:1 r:1 Am:1 r:1 Am:1")],
        [Q("On which beats do you play in a basic reggae skank?", ["Two and four", "One and three", "Every beat"], "Reggae plays on the offbeats.")],
        ["Count out loud. The empty beats are the groove."]),

      "g7.bend": L("Bends and slides", "Bend a string up to pitch and slide between notes.", 70,
        ["A bend pushes a string sideways so the pitch rises. A slide moves one finger along the string from one fret to another. Both make a guitar sing like a voice.", "On a real guitar, bend the 7th fret up until it matches the 9th fret. On screen you play both notes so you hear the target. A slide is the same: the second note is where you land."],
        [{ say: "Play fret 7, then fret 9. That is what a two-fret bend should sound like.", show: { frets: ["3.7", "3.9"] } }],
        [T("Bend target", "3.7 3.9 3.7 3.9:2"), T("Slide up", "3.5 3.7 3.5 3.7 3.5 3.7:2")],
        [Q("What is a bend?", ["Pushing a string sideways to raise pitch", "Moving the capo", "Muting a string"], "Pushing the string tightens it so the note goes up.")],
        ["On a real guitar, bend with your whole hand, not just one finger.", "Always check a bend against the target note."]),
      "g7.hammer": L("Hammer-ons and pull-offs", "Play smooth runs with the fretting hand.", 76,
        ["A hammer-on plays a second note by banging a finger onto the string without picking. A pull-off plays a lower note by pulling the finger off with a small flick. Both make notes flow smoothly.", "Pick the first note, hammer on to the second, then pull off back. It works best on fast pairs of notes."],
        [{ say: "Fret 5 then 7 on the same string, hammered on.", show: { frets: ["2.5", "2.7"] } }],
        [T("Hammer and pull", "2.5:0.5 2.7:0.5 2.5:0.5 2.7:0.5 2.5 2.8 2.5:2"), T("Run", "1.5:0.5 1.7:0.5 1.5:0.5 1.8:0.5 2.5:0.5 2.7:0.5 2.5:0.5 2.8:0.5")],
        [Q("How is a hammer-on played?", ["Fret a note without picking", "Pick twice", "Mute the string"], "The finger hits the string hard enough to sound.")],
        ["Use firm, quick finger movements and keep the fingertip close to the fret."]),
      "g7.solo": L("A first pentatonic solo", "Play a short solo over a loop.", 84,
        ["A solo is a melody made from a scale. With the minor pentatonic box you can build a solo that fits over an Am loop. Start with a simple idea, repeat it, then change it.", "Play a short phrase twice and end it on the home note, A. Short and singable beats long and fast."],
        [{ say: "Use the box and end on A.", show: { frets: ["1.5", "1.8", "2.5", "2.8"] } }],
        [T("A short solo", "1.5 1.8 1.5 2.8 2.5 3.7 3.5:2 1.5 1.8 1.5 2.8 2.5 3.7 3.5:2"), C("The loop to play over", "Am:4 G:4 F:4 G:4")],
        [Q("What makes a good simple solo?", ["A phrase you repeat and change", "As many notes as possible", "Only high notes"], "A repeated and changed idea sounds musical.")],
        ["Sing the phrase in your head before you play it."]),
      "g7.improv": L("Improvise over a loop", "Make up a melody over chords.", 84,
        ["Improvising means making music up as you play. Over an Am G F G loop, use the A minor pentatonic box. Any note in the box sounds right.", "Start with one long note, then a short phrase. Leave gaps. Repeat a phrase you like, then change one note."],
        [{ say: "Stay in the box and listen to the chords.", show: { frets: ["1.5", "1.8", "2.5", "2.8", "3.5", "3.7"] } }],
        [T("A starter phrase", "1.5:2 2.8 2.5 3.7 3.5:2 1.5:2 2.5 3.7 3.5:2"), C("The loop", "Am:4 G:4 F:4 G:4")],
        [Q("What can you do if you are stuck improvising?", ["Repeat a short phrase", "Stop playing", "Play faster"], "Repeating gives you time to think and shapes your solo.")],
        ["Record a loop and play over it."]),
      "g7.ear": L("Hear intervals", "Name intervals by ear.", 70,
        ["An interval is the distance between two notes. A fourth is five frets away on the same string, a fifth is seven frets. Songs use these distances over and over.", "Play each pair and listen. Try to sing the second note before you play it."],
        [{ say: "Fourth: open A to the 5th fret. Fifth: open A to the 7th fret.", show: { frets: ["5.0", "5.5", "5.7"] } }],
        [T("Fourth and fifth", "5.0 5.5 5.0 5.7 5.0 5.5 5.7:2")],
        [Q("How many frets higher is a fifth?", ["Seven", "Five", "Twelve"], "A perfect fifth is seven half steps, or seven frets.")],
        ["Sing the interval first, then play to check."]),
      "g7.seventh": L("Seventh chords", "Play and recognise seventh chords.", 66,
        ["Seventh chords add a fourth note for colour. Cmaj7 is smooth and dreamy. Am7 is warm and mellow. G7 is bluesy and wants to move. Learn these three and you can colour any song.", "Play each chord and listen to its colour. Try to hear the difference between major and dominant sevenths."],
        [{ say: "Am7, Dmaj7 and Cmaj7: warm, smooth and dreamy.", show: { chord: "Am7" } }],
        [C("A smooth loop", "Am7:4 D7:4 Gmaj7:4 Cmaj7:4"), C("Bluesy", "G7:4 C7:4 G7:4 D7:4")],
        [Q("Which chord sounds dreamy and smooth?", ["Cmaj7", "G7", "E7"], "Major sevenths sound smooth, dominant sevenths sound restless.")],
        ["Compare a chord with its seventh version to hear the new note."]),

      "g8.write": L("Write a riff", "Write a riff that repeats.", 80,
        ["A riff is a short pattern that repeats and defines a song. The best riffs are simple: a few notes, a strong rhythm. Start on a note you know and move by steps.", "Here is an example. Play it, then change one note and make it your own."],
        [{ say: "Four notes, a short pattern that repeats.", show: { frets: ["5.0", "5.2", "5.3", "5.2"] } }],
        [T("An example riff", "5.0:0.5 5.0:0.5 5.3 5.2 5.0 5.0:0.5 5.0:0.5 5.3 5.5 5.3"), T("A variation", "5.0:0.5 5.0:0.5 5.3 5.5 5.7 5.5 5.3 5.2")],
        [Q("What makes a good riff?", ["A short pattern that repeats", "A long complicated line", "Only chords"], "A riff is memorable because it is short and repeated.")],
        ["If it is hard to play, it is probably too complicated. Simplify."]),
      "g8.harm": L("Chords for your song", "Choose chords that fit your melody.", 76,
        ["Chords support a tune. Look at the notes of your melody and choose chords that share them. A tune made of G, B and D fits the G chord. A tune with C, E and G fits C.", "Start with chords from one key. G, C, D and Em fit most tunes in G."],
        [{ say: "Pick the chord that has the melody's notes.", show: { chord: "G" } }],
        [C("Try these", "G:4 Em:4 C:4 D:4"), C("Or these", "G:4 D:4 Em:4 C:4")],
        [Q("How do you pick a chord to go under a melody?", ["Choose one that shares its notes", "Pick at random", "Always play G"], "Shared notes make the chord fit.")],
        ["Play the melody and chords together and listen for clashes."]),
      "g8.form": L("Song form", "Plan a verse, chorus and bridge.", 76,
        ["A song has sections: the verse tells the story, the chorus has the hook and the bridge gives a change. Plan the order, like verse, chorus, verse, chorus, bridge, chorus.", "Use different chords in the bridge so it feels like a change."],
        [{ say: "Verse, chorus, bridge.", show: { chord: "G" } }],
        [C("Verse and chorus", "G:4 D:4 Em:4 C:4 C:4 G:4 D:4 D:4")],
        [Q("Which section changes the mood of a song?", ["The bridge", "The verse", "The intro"], "The bridge gives a contrast before the final chorus.")],
        ["Write your plan down: V, C, V, C, B, C."]),
      "g8.arrange": L("Play with a steady beat", "Play your song along with the metronome at a steady tempo.", 80,
        ["Playing steadily matters more than playing fast. Use Keep time or the metronome in Tools. Play a short loop until it is clean, then raise the speed a little.", "A steady strum with clean changes sounds better than a fast, messy one."],
        [{ say: "Turn on Keep time and match the click.", show: { chord: "G" } }],
        [C("Steady loop", "G:4 C:4 D:4 G:4 G:4 C:4 D:4 G:4")],
        [Q("What should you do before raising the tempo?", ["Play the loop cleanly", "Play louder", "Stop practising"], "Clean first, then faster.")],
        ["Raise the tempo by only a few beats per minute at a time."]),
      "g8.record": L("Perform it", "Play your song from start to finish without stopping.", 80,
        ["Performing means playing a whole piece through, even when you slip. Keep the beat and carry on. Mistakes are small if you keep going.", "Pick a song from the Songs tab and play it through twice. Then perform it for a mark."],
        [{ say: "Play the whole piece. Do not stop.", show: { chord: "G" } }],
        [C("Run-through", "G:2 G:2 D:2 D:2 Em:2 Em:2 C:2 C:2")],
        [Q("What should you do after a mistake in a performance?", ["Keep going", "Restart", "Stop"], "Keep the beat and move on.")],
        ["Open the Songs tab and aim for gold."]),
      "g8.release": L("Finish an original song", "Complete and share a song of your own.", 80,
        ["Finishing a song means picking a riff or chords, a form and a tempo, then playing it through. It does not need to be perfect. A finished song teaches more than an unfinished masterpiece.", "Use what you know: a four-chord loop, a riff, verse and chorus. Play it for a friend."],
        [{ say: "Put it all together: chords, form, tempo.", show: { chord: "G" } }],
        [C("Song skeleton", "G:4 D:4 Em:4 C:4 G:4 D:4 Em:4 C:4")],
        [Q("What matters most when finishing a song?", ["Playing it through to the end", "Making it perfect", "Making it long"], "Finished teaches more than endless drafts.")],
        ["Share it and ask for one thing they liked."])
    };
    Object.keys(X).forEach(function (k) { AUTH_RAW[k] = X[k]; });
  })();

/* ==== 220-library.js ==== */
  /* ---------- Saved lessons: kept on the device so practice works with no internet ---------- */
  var LIB = { items: {}, db: null, ok: false };
  function libInit(done) {
    try {
      var raw = JSON.parse(localStorage.getItem("yobeat-lib") || "{}");
      if (raw && typeof raw === "object") LIB.items = raw;
    } catch (e) {}
    if (!window.indexedDB) { done && done(); return; }
    var req;
    try { req = indexedDB.open("yobeat", 1); } catch (e) { done && done(); return; }
    req.onupgradeneeded = function () { req.result.createObjectStore("lessons", { keyPath: "id" }); };
    req.onerror = function () { done && done(); };
    req.onsuccess = function () {
      LIB.db = req.result; LIB.ok = true;
      try {
        var all = LIB.db.transaction("lessons").objectStore("lessons").getAll();
        all.onsuccess = function () {
          all.result.forEach(function (it) { LIB.items[it.id] = it; });
          done && done();
        };
        all.onerror = function () { done && done(); };
      } catch (e) { done && done(); }
    };
  }
  function libFallbackSave() { try { localStorage.setItem("yobeat-lib", JSON.stringify(LIB.items)); } catch (e) {} }
  function libPut(skillId, lesson) {
    var it = { id: skillId, inst: lesson.inst, title: lesson.title, savedAt: Date.now(), lesson: lesson };
    LIB.items[skillId] = it;
    if (LIB.db) { try { LIB.db.transaction("lessons", "readwrite").objectStore("lessons").put(it); } catch (e) { libFallbackSave(); } }
    else libFallbackSave();
  }
  function libDel(skillId) {
    delete LIB.items[skillId];
    if (LIB.db) { try { LIB.db.transaction("lessons", "readwrite").objectStore("lessons").delete(skillId); } catch (e) { libFallbackSave(); } }
    else libFallbackSave();
  }
  function libGet(skillId) { return LIB.items[skillId] ? LIB.items[skillId].lesson : null; }
  function libAll() { return Object.keys(LIB.items).map(function (k) { return LIB.items[k]; }).sort(function (a, b) { return b.savedAt - a.savedAt; }); }


/* ==== 230-tutor.js ==== */
  /* ---------- Student profile and the AI tutor client ----------
     The tutor lives behind /api/tutor (a Netlify Function that holds the Groq and Gemini keys). */
  var STU = { name: "", inst: "piano", onboarded: false, lv: { piano: 1, guitar: 1 }, mins: 0, streak: 0, last: "", sessions: 0, mistakes: {}, goal: "" };
  try { var stuRaw = JSON.parse(localStorage.getItem("yobeat-student") || "null"); if (stuRaw && typeof stuRaw === "object") Object.keys(stuRaw).forEach(function (k) { STU[k] = stuRaw[k]; }); } catch (e) {}
  function stuSave() { try { localStorage.setItem("yobeat-student", JSON.stringify(STU)); } catch (e) {} }
  function dayKey(d) { d = d || new Date(); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
  function stuTouchStreak() {
    var today = dayKey();
    if (STU.last === today) return;
    var y = new Date(); y.setDate(y.getDate() - 1);
    STU.streak = STU.last === dayKey(y) ? STU.streak + 1 : 1;
    STU.last = today;
  }
  function stuStreakNow() {
    var y = new Date(); y.setDate(y.getDate() - 1);
    return STU.last === dayKey() || STU.last === dayKey(y) ? STU.streak : 0;
  }
  function stuSummary() {
    var inst = STU.inst, all = curAllSkills(inst), done = all.filter(function (s) { return lrnSkillStars(s.id) > 0; });
    var weak = Object.keys(STU.mistakes || {}).sort(function (a, b) { return STU.mistakes[b] - STU.mistakes[a]; }).slice(0, 3);
    return { name: STU.name || "", instrument: inst, level: STU.lv[inst], skillsDone: done.length, skillsTotal: all.length, streakDays: stuStreakNow(), minutes: Math.round(STU.mins), trouble: weak, goal: STU.goal || "" };
  }

  var TUT = { url: "/api/tutor", history: [], busy: false };
  function tutCall(body) {
    return new Promise(function (resolve) {
      if (typeof navigator !== "undefined" && navigator.onLine === false) { resolve({ ok: false, offline: true, error: "You are offline." }); return; }
      var ctl = typeof AbortController !== "undefined" ? new AbortController() : null, to = setTimeout(function () { ctl && ctl.abort(); }, 28000);
      fetch(TUT.url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: ctl ? ctl.signal : undefined })
        .then(function (r) { return r.json().catch(function () { return { ok: false, error: "The tutor sent an unreadable answer." }; }); })
        .then(function (j) { clearTimeout(to); resolve(j && j.ok ? j : { ok: false, error: (j && j.error) || "The tutor is not available right now." }); })
        .catch(function () { clearTimeout(to); resolve({ ok: false, offline: typeof navigator !== "undefined" && navigator.onLine === false, error: "Could not reach the tutor. Check your connection." }); });
    });
  }

  /* Ask the tutor for a lesson on one skill. The answer is checked by the theory engine; one repair attempt if it is wrong. */
  function tutGenerate(skill, opts) {
    opts = opts || {};
    var body = { task: "lesson", inst: skill.inst, skill: { id: skill.id, title: skill.title, goal: skill.goal, level: skill.lv, unit: skill.unit },
      student: stuSummary(), allowedChords: Object.keys(G_LIB), variation: opts.variation || 0, fix: opts.fix || null };
    return tutCall(body).then(function (res) {
      if (!res.ok) return res;
      var v = tValidateLesson(res.data && res.data.lesson, skill.inst, skill);
      if (v.lesson && v.lesson.exercises.length) { v.lesson.source = "tutor"; return { ok: true, lesson: v.lesson, provider: res.provider }; }
      if (!opts.fix) return tutGenerate(skill, { variation: opts.variation, fix: v.errors.slice(0, 4) });
      return { ok: false, error: "The tutor's lesson did not pass the music check. Try again." };
    });
  }

  var TUT_ACTIONS = { play: 1, show: 1, lesson: 1, metronome: 1 };
  function tutCleanActions(list) {
    var out = [];
    (Array.isArray(list) ? list : []).slice(0, 4).forEach(function (a) {
      if (!a || !TUT_ACTIONS[a.type]) return;
      if (a.type === "play" || a.type === "show") {
        var sh = tShowOk(a);
        if (sh) out.push({ type: a.type, notes: sh.notes, chord: sh.chord, frets: sh.frets });
      } else if (a.type === "lesson" && CUR_BY_ID[a.skill]) out.push({ type: "lesson", skill: a.skill });
      else if (a.type === "metronome") out.push({ type: "metronome", bpm: Math.max(30, Math.min(240, Math.round(Number(a.bpm) || 80))) });
    });
    return out;
  }
  function tutChat(text, ctx) {
    TUT.history.push({ role: "user", content: String(text).slice(0, 600) });
    TUT.history = TUT.history.slice(-10);
    var inst = STU.inst, lv = STU.lv[inst], sk = curSkillsOf(inst, lv).concat(lv < 8 ? curSkillsOf(inst, lv + 1) : []).map(function (s) { return { id: s.id, title: s.title }; });
    return tutCall({ task: "chat", messages: TUT.history, context: ctx || {}, student: stuSummary(), allowedChords: Object.keys(G_LIB), skills: sk }).then(function (res) {
      if (!res.ok) { TUT.history.pop(); return res; }
      var d = res.data || {}, say = tStr(d.say, 1400) || "I am not sure how to answer that. Can you ask it another way?";
      TUT.history.push({ role: "assistant", content: say });
      return { ok: true, say: say, actions: tutCleanActions(d.actions) };
    });
  }
  /* What the tutor says with no internet: rule-based, from the saved progress. */
  function tutOffline() {
    var inst = STU.inst, all = curAllSkills(inst), todo = all.filter(function (s) { return lrnSkillStars(s.id) < 3 && lrnLessonFor(s.id); }).slice(0, 3);
    if (!todo.length) return "I am offline, so I cannot write new lessons. Practise your saved ones again for better timing, or open the Tools tab for the tuner and metronome.";
    return "I am offline, so I can only plan from what is saved. Today, practise: " + todo.map(function (s) { return s.title; }).join(", ") + ". Aim for a clean run at a slow tempo before you speed up.";
  }

/* ==== 240-learn.js ==== */
  /* ---------- Learn tab: the path, lesson sheets, the tutor chat ---------- */
  var lrnTemp = {}, lrnSel = { lv: 0, skill: null, ex: 0 }, lrnBusy = false;
  function mk(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined && text !== null) e.textContent = text; return e; }
  function $id(id) { return document.getElementById(id); }

  function lrnLessonFor(id) { return lrnTemp[id] || libGet(id) || curAuthored(id) || null; }
  function lrnSkillStars(id) {
    var L = lrnLessonFor(id);
    if (!L) return 0;
    var m = 3;
    L.exercises.forEach(function (x, i) { m = Math.min(m, lsStars[id + "#" + i] || 0); });
    return m;
  }
  function lrnNextSkill() {
    var inst = STU.inst, all = curAllSkills(inst).filter(function (s) { return s.lv >= STU.lv[inst]; }), i;
    for (i = 0; i < all.length; i++) if (lrnSkillStars(all[i].id) < 1) return all[i];
    return null;
  }
  function lrnVoice(inst) {
    if (inst === "guitar" && state.inst.keys === "piano") state.inst.keys = "guitar";
    if (inst === "piano" && state.inst.keys === "guitar") state.inst.keys = "piano";
  }
  function lrnToast(msg) {
    var t = $id("app-toast");
    t.textContent = msg; t.classList.add("show");
    clearTimeout(lrnToast.t);
    lrnToast.t = setTimeout(function () { t.classList.remove("show"); }, 3200);
  }

  /* ---- Tutor actions: play it, show it on the instrument, open a lesson, set the metronome ---- */
  function tutPlay(a) {
    initAudio();
    var t = ctx.currentTime + 0.1;
    lrnVoice(a.chord || a.frets ? "guitar" : "piano");
    if (a.chord) G_LIB[a.chord].forEach(function (f, i) { if (f >= 0) playMidi(G_LOW[i] + f, t + i * 0.05, 1.8, 0.8); });
    else if (a.notes) a.notes.forEach(function (n, i) { playMidi(tMidi(n), t + i * 0.5, 0.7, 0.8); });
    else if (a.frets) a.frets.forEach(function (f, i) { var q = f.split("."); playMidi(G_LOW[6 - Number(q[0])] + Number(q[1]), t + i * 0.5, 0.9, 0.8); });
  }
  function lrnFitPiano(mids) {
    var wi = function (m) { var o = Math.floor((m - P_LO) / 12), r = (m - P_LO) % 12; return 7 * o + Math.max(0, WSEM.indexOf(r)); };
    var lo = wi(Math.min.apply(null, mids)), hi = wi(Math.max.apply(null, mids));
    setStart(lo - Math.max(0, Math.floor((PL.vis - (hi - lo + 1)) / 2)));
  }
  function tutShow(a) {
    var inst = a.notes ? "piano" : "guitar";
    if (!PL.open) openStage(inst); else if (PL.mode !== inst) setMode(inst);
    var els = [];
    if (a.notes) { var mids = a.notes.map(tMidi); lrnFitPiano(mids); mids.forEach(function (m) { if (plKeys[m]) els.push(plKeys[m]); }); }
    if (a.chord) {
      PL.fret = 0; buildGuitar();
      G_LIB[a.chord].forEach(function (f, i) { if (f >= 0) { var c = plEl.board.querySelector('.gc[data-str="' + i + '"][data-fret="' + f + '"]'); if (c) els.push(c); } });
      var btn = plEl.chords.querySelector('[data-chord="' + a.chord + '"]'); if (btn) els.push(btn);
    }
    if (a.frets) {
      var fr = a.frets.map(function (f) { return Number(f.split(".")[1]); });
      PL.fret = Math.max(...fr) < G_VIS ? 0 : plClamp(Math.min.apply(null, fr), 0, G_MAX - G_VIS); buildGuitar();
      a.frets.forEach(function (f) { var q = f.split("."), c = plEl.board.querySelector('.gc[data-str="' + (6 - Number(q[0])) + '"][data-fret="' + q[1] + '"]'); if (c) els.push(c); });
    }
    els.forEach(function (e) { e.classList.add("tgt"); });
    setTimeout(function () { els.forEach(function (e) { e.classList.remove("tgt"); }); }, 6000);
  }
  function tutRun(a) {
    if (a.type === "play") tutPlay(a);
    else if (a.type === "show") tutShow(a);
    else if (a.type === "lesson") { showView("learn"); lrnOpenSkill(a.skill); lrnCloseSheet("tutor-sheet"); }
    else if (a.type === "metronome") { toolMetSet(a.bpm); showView("tools"); lrnCloseSheet("tutor-sheet"); }
  }
  function tutActionLabel(a) {
    if (a.type === "play") return "▶ Hear " + (a.chord || (a.notes ? a.notes.join(" ") : a.frets.join(" ")));
    if (a.type === "show") return "Show " + (a.chord || (a.notes ? a.notes.join(" ") : a.frets.join(" "))) + " on the " + (a.notes ? "piano" : "guitar");
    if (a.type === "lesson") return "Open lesson: " + CUR_BY_ID[a.skill].title;
    return "Set metronome to " + a.bpm;
  }

  /* ---- Hero, path, level list ---- */
  function lrnInst() { return STU.inst; }
  function lrnRenderHero() {
    var inst = lrnInst(), all = curAllSkills(inst), done = all.filter(function (s) { return lrnSkillStars(s.id) > 0; }).length;
    $id("lrn-hi").textContent = STU.name ? "Hi " + STU.name : "Welcome";
    $id("lrn-sub").textContent = (inst === "piano" ? "Piano" : "Guitar") + " · Level " + STU.lv[inst] + " · " + done + " of " + all.length + " skills";
    $id("lrn-streak-n").textContent = String(stuStreakNow());
    Array.prototype.forEach.call($id("lrn-inst").children, function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-i") === inst ? "true" : "false"); });
    var nx = lrnNextSkill(), cont = $id("lrn-continue");
    if (nx) {
      cont.hidden = false; cont.setAttribute("data-skill", nx.id);
      $id("lrn-cont-k").textContent = done ? "Continue" : "Start here";
      $id("lrn-cont-t").textContent = nx.title;
      $id("lrn-cont-g").textContent = "Level " + nx.lv + " · " + nx.unit;
    } else cont.hidden = true;
  }
  function lrnLevelFrac(inst, lv) {
    var sk = curSkillsOf(inst, lv), d = sk.filter(function (s) { return lrnSkillStars(s.id) > 0; }).length;
    return d / sk.length;
  }
  function lrnRenderPath() {
    var inst = lrnInst(), box = $id("lrn-path"), nx = lrnNextSkill();
    box.innerHTML = "";
    function node(lv, title, f, cur) {
      var b = mk("button", "pnode");
      b.setAttribute("data-lv", String(lv));
      b.setAttribute("aria-pressed", lv === lrnSel.lv ? "true" : "false");
      b.setAttribute("aria-label", "Level " + lv + ", " + title + ", " + Math.round(f * 100) + " percent done");
      if (cur) b.classList.add("current");
      if (f >= 1) b.classList.add("done");
      if (lv > 8) b.classList.add("pro");
      var ring = mk("span", "pring"); ring.style.setProperty("--p", String(Math.round(f * 100)));
      ring.appendChild(mk("b", "", String(lv)));
      b.appendChild(ring); b.appendChild(mk("span", "pname", title));
      b.addEventListener("click", function () { lrnSel.lv = lv; lrnRenderPath(); lrnRenderLevel(); });
      box.appendChild(b);
    }
    for (var lv = 1; lv <= 10; lv++) {
      if (lv <= 8) node(lv, CUR[inst][lv - 1].title, lrnLevelFrac(inst, lv), !!(nx && nx.lv === lv));
      else node(lv, sgLvTitle(inst, lv), acadProFrac(inst, lv), !nx && acadProFrac(inst, lv - 1) >= 1 && acadProFrac(inst, lv) < 1);
      if (lv === 4 || lv === 8 || lv === 10) {
        var t = ACAD_TIERS[lv === 4 ? 0 : lv === 8 ? 1 : 2], got = acadHasDiploma(inst, t.k), d = mk("span", "pdip" + (got ? " got" : ""));
        d.setAttribute("title", t.n); d.appendChild(mk("i", "", "\u2605")); d.appendChild(mk("em", "", t.short));
        box.appendChild(d);
      }
    }
    var cur = box.querySelector('[aria-pressed="true"]');
    if (cur && cur.scrollIntoView) { try { box.scrollLeft = Math.max(0, cur.offsetLeft - box.clientWidth / 2 + cur.offsetWidth / 2); } catch (e) {} }
  }
  function lrnRenderLevel() {
    var inst = lrnInst(), L = CUR[inst][lrnSel.lv - 1], box = $id("lrn-level");
    box.innerHTML = "";
    if (lrnSel.lv > 8) { acadRenderPro(box, inst, lrnSel.lv); return; }
    var head = mk("div", "lvhead");
    head.appendChild(mk("h3", "", "Level " + L.lv + ": " + L.title));
    head.appendChild(mk("p", "", Math.round(lrnLevelFrac(inst, L.lv) * 100) + "% complete"));
    box.appendChild(head);
    L.units.forEach(function (u) {
      var card = mk("section", "unit");
      card.appendChild(mk("h4", "", u.title));
      u.skills.forEach(function (s) {
        var st = lrnSkillStars(s.id), has = !!lrnLessonFor(s.id), row = mk("button", "skill");
        row.setAttribute("data-skill", s.id);
        var ic = mk("span", "sico" + (st ? " done" : ""), st ? "✓" : "");
        var tx = mk("span", "stx"); tx.appendChild(mk("strong", "", s.title)); tx.appendChild(mk("small", "", s.goal));
        var tag = mk("span", "stag", curAuthored(s.id) ? "Built-in" : libGet(s.id) ? "Saved" : has ? "Not saved" : "Tutor");
        row.appendChild(ic); row.appendChild(tx);
        var right = mk("span", "sright"); right.appendChild(mk("span", "sstars", st ? "★".repeat(st) : "")); right.appendChild(tag); row.appendChild(right);
        row.addEventListener("click", function () { lrnOpenSkill(s.id); });
        card.appendChild(row);
      });
      acadUnitFooter(card, inst, L, u);
      box.appendChild(card);
    });
    acadLevelFooter(box, inst, L.lv);
  }
  function lrnRefresh() {
    if (!$id("lrn-path")) return;
    lrnRenderHero(); acadRenderToday(); lrnRenderPath(); lrnRenderLevel(); lrnRenderMe();
    if (!$id("lesson-sheet").hidden && lrnSel.skill) lrnRenderSheet();
  }

  /* ---- Lesson sheet ---- */
  function lrnOpenSkill(id) {
    lrnSel.skill = id;
    $id("lesson-sheet").hidden = false;
    document.body.classList.add("sheet-open");
    lrnRenderSheet();
    $id("sh-body").scrollTop = 0;
  }
  function lrnCloseSheet(id) {
    $id(id).hidden = true;
    if ($id("lesson-sheet").hidden && $id("tutor-sheet").hidden && $id("pg-sheet").hidden && $id("song-sheet").hidden && $id("ear-sheet").hidden) document.body.classList.remove("sheet-open");
  }
  function lrnPlayable(L, i) { var p = tPlayable(L, i); return p; }
  function lrnHear(L, i) {
    initAudio(); lrnVoice(L.inst);
    var x = L.exercises[i], t0 = ctx.currentTime + 0.15, spb = 60 / x.bpm;
    x.ev.forEach(function (e) {
      var t = t0 + e.b * spb;
      if (e.kind === "n") playMidi(e.key, t, Math.max(0.25, e.d * spb * 0.95), 0.8);
      else if (e.kind === "f") { var q = e.key.split("-"); playMidi(G_LOW[Number(q[0])] + Number(q[1]), t, Math.max(0.3, e.d * spb * 0.95), 0.8); }
      else G_LIB[e.key].forEach(function (f, k) { if (f >= 0) playMidi(G_LOW[k] + f, t + k * 0.028, 1.2, 0.75); });
    });
  }
  function lrnPractice(L, i) {
    lrnSel.ex = i;
    lsOpen(lrnPlayable(L, i));
  }
  function lrnRenderSheet() {
    var id = lrnSel.skill, sk = CUR_BY_ID[id], L = lrnLessonFor(id), body = $id("sh-body");
    $id("sh-meta").textContent = (sk.inst === "piano" ? "Piano" : "Guitar") + " · Level " + sk.lv + " · " + sk.unit;
    $id("sh-title").textContent = L ? L.title : sk.title;
    var save = $id("sh-save"), saved = !!libGet(id);
    save.hidden = !L || L.source === "built-in";
    save.textContent = saved ? "Saved offline ✓" : "Save for offline";
    save.setAttribute("aria-pressed", saved ? "true" : "false");
    body.innerHTML = "";
    if (!L) {
      var emp = mk("div", "empty");
      emp.appendChild(mk("p", "goal", sk.goal));
      emp.appendChild(mk("p", "", "The tutor writes this lesson for you, checked against the music rules, in a few seconds. Then you can save it to practise offline."));
      var gb = mk("button", "cta big", lrnBusy ? "Writing your lesson…" : "Ask the tutor to write this lesson");
      gb.disabled = lrnBusy; gb.id = "sh-gen";
      gb.addEventListener("click", function () { lrnGenerate(sk, 0); });
      emp.appendChild(gb);
      var msg = mk("p", "gen-msg"); msg.id = "gen-msg"; msg.setAttribute("role", "status"); emp.appendChild(msg);
      body.appendChild(emp);
      $id("sh-practice").hidden = true;
      return;
    }
    $id("sh-practice").hidden = false;
    body.appendChild(mk("p", "goal", L.goal));
    var pr = mk("section", "blk"); pr.appendChild(mk("h4", "", "Play it"));
    L.exercises.forEach(function (x, i) {
      var r = mk("div", "exr"), tx = mk("div", "ext");
      tx.appendChild(mk("strong", "", x.name));
      tx.appendChild(mk("small", "", (x.type === "tab" ? "Single notes" : x.type === "chords" ? "Chords" : "Notes") + " · " + x.bpm + " BPM · " + x.ev.length + (x.type === "chords" ? " chords" : " notes")));
      var stars = lsStars[id + "#" + i] || 0;
      var bt = mk("span", "sbtns"), hb = mk("button", "mini", "Hear"), pb = mk("button", "mini cta", "Play");
      hb.addEventListener("click", function () { lrnHear(L, i); });
      pb.addEventListener("click", function () { lrnPractice(L, i); });
      pb.setAttribute("data-ex", String(i));
      bt.appendChild(hb); bt.appendChild(pb);
      r.appendChild(tx); r.appendChild(mk("span", "sstars", starsText(stars))); r.appendChild(bt);
      pr.appendChild(r);
    });
    body.appendChild(pr);
    var ex = mk("section", "blk"); ex.appendChild(mk("h4", "", "How"));
    if (L.explain.length) ex.appendChild(mk("p", "", L.explain[0]));
    if (L.explain.length > 1) {
      var dt = mk("details", "morex"); dt.appendChild(mk("summary", "", "More detail"));
      L.explain.slice(1).forEach(function (p) { dt.appendChild(mk("p", "", p)); });
      ex.appendChild(dt);
    }
    body.appendChild(ex);
    if (L.steps.length) {
      var st = mk("section", "blk"); st.appendChild(mk("h4", "", "Show me"));
      L.steps.forEach(function (s, i) {
        var r = mk("div", "step"); r.appendChild(mk("span", "snum", String(i + 1))); r.appendChild(mk("p", "", s.say));
        if (s.show) {
          var bs = mk("span", "sbtns"), b1 = mk("button", "mini", "Show"), b2 = mk("button", "mini", "Hear");
          var act = { notes: s.show.notes, chord: s.show.chord, frets: s.show.frets };
          b1.addEventListener("click", function () { tutShow(act); });
          b2.addEventListener("click", function () { tutPlay(act); });
          bs.appendChild(b1); bs.appendChild(b2); r.appendChild(bs);
        }
        st.appendChild(r);
      });
      body.appendChild(st);
    }
    if (L.quiz.length) {
      var qz = mk("details", "blk quickcheck"); qz.appendChild(mk("summary", "", "Quick check (optional)"));
      L.quiz.forEach(function (q) {
        var card = mk("div", "quiz"); card.appendChild(mk("p", "q", q.q));
        var fb = mk("p", "qfb"); fb.setAttribute("role", "status");
        q.options.forEach(function (o, k) {
          var ob = mk("button", "qopt", o);
          ob.addEventListener("click", function () {
            Array.prototype.forEach.call(card.querySelectorAll(".qopt"), function (x) { x.disabled = true; });
            ob.classList.add(k === q.answer ? "right" : "wrong");
            if (k !== q.answer) card.querySelectorAll(".qopt")[q.answer].classList.add("right");
            fb.textContent = (k === q.answer ? "Correct. " : "Not quite. ") + q.why;
          });
          card.appendChild(ob);
        });
        card.appendChild(fb); qz.appendChild(card);
      });
      body.appendChild(qz);
    }
    if (L.tips.length) {
      var tp = mk("section", "blk tips"); tp.appendChild(mk("h4", "", "Tips"));
      var ul = mk("ul"); L.tips.forEach(function (t) { ul.appendChild(mk("li", "", t)); }); tp.appendChild(ul); body.appendChild(tp);
    }
    var more = mk("section", "blk more");
    var nb = mk("button", "chip", "New version from the tutor");
    nb.addEventListener("click", function () { lrnGenerate(sk, Date.now() % 1000 + 1); });
    var mm = mk("p", "gen-msg"); mm.id = "gen-msg"; mm.setAttribute("role", "status");
    if (L.source === "built-in") more.appendChild(mk("p", "hint", "This lesson is built in, so it always works offline."));
    else more.appendChild(mk("p", "hint", L.source === "tutor" ? "Written by your tutor and checked against the music rules." : ""));
    more.appendChild(nb); more.appendChild(mm); body.appendChild(more);
  }
  function lrnGenerate(sk, variation) {
    if (lrnBusy) return;
    lrnBusy = true; lrnRenderSheetBusy(true);
    tutGenerate(sk, { variation: variation }).then(function (res) {
      lrnBusy = false;
      if (res.ok) {
        lrnTemp[sk.id] = res.lesson;
        if (libGet(sk.id)) libPut(sk.id, res.lesson);
        lrnRefresh();
      } else {
        lrnRenderSheetBusy(false);
        var m = $id("gen-msg"); if (m) m.textContent = res.offline ? "You are offline. Built-in lessons and saved lessons still work." : (res.error || "Something went wrong.");
      }
    });
  }
  function lrnRenderSheetBusy(on) {
    var g = $id("sh-gen"); if (g) { g.disabled = on; g.textContent = on ? "Writing your lesson…" : "Ask the tutor to write this lesson"; }
    var m = $id("gen-msg"); if (m && on) m.textContent = "Asking the tutor…";
  }

  /* ---- After an exercise: update progress, coach line, next step ---- */
  function lrnOnFinish(l, stars, info) {
    var out = { coach: "", next: null };
    stuTouchStreak(); STU.sessions++; STU.mins += Math.max(0.5, info.secs / 60);
    if (l.skill && info.wrong >= 3) STU.mistakes[l.skill] = (STU.mistakes[l.skill] || 0) + info.wrong;
    stuSave();
    if (typeof acadOnExercise === "function") acadOnExercise(l, stars);
    if (l.cp && typeof acadCpAfter === "function") { var cpr = acadCpAfter(l, stars); if (cpr) { lrnRefresh(); return cpr; } }
    var parts = [];
    if (info.mode === "time") {
      if (info.early > info.late + 1) parts.push("You tended to play early. Count the beat out loud and wait for it.");
      else if (info.late > info.early + 1) parts.push("You tended to play a little late. Look ahead to the next note while you play.");
      else if (info.cnt.perfect + info.cnt.good > 0) parts.push("Your timing was steady.");
      if (info.cnt.miss > 0) parts.push(info.cnt.miss + " missed. Slow the tempo and try again.");
    } else if (info.wrong === 0) parts.push("No wrong notes. Try Keep time to test your rhythm.");
    else parts.push("Look at the glow before you play, then press once.");
    var sk = l.skill ? CUR_BY_ID[l.skill] : null, L = sk ? lrnLessonFor(sk.id) : null;
    if (sk && L && stars > 0) {
      var i = Number(String(l.id).split("#")[1] || 0);
      if (i + 1 < L.exercises.length) { out.next = function () { lrnPractice(L, i + 1); }; out.nextLabel = "Next exercise"; }
      else {
        var skillDone = lrnSkillStars(sk.id) > 0;
        if (skillDone) parts.push("Skill complete: " + sk.title + ".");
        var nx = curNext(sk.id);
        if (nx) { out.next = function () { showView("learn"); lrnOpenSkill(nx.id); }; out.nextLabel = "Next skill"; }
      }
    }
    out.coach = parts.join(" ");
    lrnRefresh();
    return out;
  }

  /* ---- Tutor chat sheet ---- */
  var ttBusy = false;
  function ttAdd(role, text, actions) {
    var log = $id("tt-log"), m = mk("div", "msg " + role);
    m.appendChild(mk("p", "", text));
    if (actions && actions.length) {
      var ab = mk("div", "macts");
      actions.forEach(function (a) { var b = mk("button", "chip small", tutActionLabel(a)); b.addEventListener("click", function () { tutRun(a); }); ab.appendChild(b); });
      m.appendChild(ab);
    }
    log.appendChild(m);
    log.scrollTop = log.scrollHeight;
    return m;
  }
  function ttContext() {
    var c = { instrument: STU.inst, level: STU.lv[STU.inst] };
    if (lrnSel.skill && CUR_BY_ID[lrnSel.skill]) { var sk = CUR_BY_ID[lrnSel.skill]; c.skill = { id: sk.id, title: sk.title, goal: sk.goal }; var L = lrnLessonFor(sk.id); if (L) c.lesson = { title: L.title, exercises: L.exercises.map(function (x) { return x.name + ": " + x.seq; }) }; }
    return c;
  }
  function ttSend(text) {
    text = String(text || "").trim();
    if (!text || ttBusy) return;
    ttAdd("me", text);
    var wait = ttAdd("bot typing", "Thinking…");
    ttBusy = true; $id("tt-send").disabled = true;
    tutChat(text, ttContext()).then(function (res) {
      ttBusy = false; $id("tt-send").disabled = false;
      wait.remove();
      if (res.ok) ttAdd("bot", res.say, res.actions);
      else ttAdd("bot", (res.offline ? tutOffline() : (res.error || "The tutor could not answer.")), null);
    });
  }
  function ttOpen() {
    $id("tutor-sheet").hidden = false;
    document.body.classList.add("sheet-open");
    var log = $id("tt-log");
    if (!log.children.length) {
      ttAdd("bot", "Hi" + (STU.name ? " " + STU.name : "") + "! I am your " + (STU.inst === "piano" ? "piano" : "guitar") + " tutor. Ask me anything, and I can play it, show it on the instrument, or open the right lesson.", null);
      var q = $id("tt-quick"); q.innerHTML = "";
      (STU.inst === "piano" ? ["What should I practise today?", "Explain this lesson simply", "How do I read notes?", "Why do my hands feel tense?"] : ["What should I practise today?", "Explain this lesson simply", "Why does my chord buzz?", "How do I change chords faster?"]).forEach(function (t) {
        var b = mk("button", "chip small", t); b.addEventListener("click", function () { ttSend(t); }); q.appendChild(b);
      });
    }
    $id("tt-status").textContent = navigator.onLine === false ? "Offline: I can only plan from your saved lessons." : "Online";
    setTimeout(function () { try { $id("tt-input").focus(); } catch (e) {} }, 50);
  }

  /* ---- Onboarding and the Me tab ---- */
  function lrnRenderMe() {
    if (!$id("me-prog")) return;
    var box = $id("me-prog"); box.innerHTML = "";
    ["piano", "guitar"].forEach(function (inst) {
      var all = curAllSkills(inst), d = all.filter(function (s) { return lrnSkillStars(s.id) > 0; }).length;
      var r = mk("div", "prow"); r.appendChild(mk("strong", "", inst === "piano" ? "Piano" : "Guitar"));
      var bar = mk("div", "pbar"), fill = mk("i"); fill.style.width = Math.round(d / all.length * 100) + "%"; bar.appendChild(fill);
      r.appendChild(bar); r.appendChild(mk("small", "", d + " of " + all.length + " skills"));
      box.appendChild(r);
    });
    $id("me-name").textContent = STU.name || "Learner";
    $id("me-sub").textContent = (STU.inst === "piano" ? "Piano" : "Guitar") + " · Level " + (STU.lv[STU.inst] || 1);
    $id("me-stats").textContent = stuStreakNow() + " day streak · " + Math.round(STU.mins) + " minutes practised · " + STU.sessions + " exercises finished";
    var lib = $id("me-lib"); lib.innerHTML = "";
    var items = libAll();
    $id("me-lib-n").textContent = items.length ? items.length + " saved" : "";
    if (!items.length) lib.appendChild(mk("p", "hint", "Lessons you save from the Learn tab appear here and work with no internet."));
    items.forEach(function (it) {
      var r = mk("div", "librow"), tx = mk("button", "libopen"); tx.appendChild(mk("strong", "", it.title)); tx.appendChild(mk("small", "", (it.inst === "piano" ? "Piano" : "Guitar") + " · " + (CUR_BY_ID[it.id] ? CUR_BY_ID[it.id].title : "")));
      tx.addEventListener("click", function () { showView("learn"); lrnOpenSkill(it.id); });
      var del = mk("button", "mini", "Remove");
      del.addEventListener("click", function () { libDel(it.id); lrnRefresh(); });
      r.appendChild(tx); r.appendChild(del); lib.appendChild(r);
    });
    acadRenderAwards();
    $id("me-net").textContent = navigator.onLine === false ? "Offline" : "Online";
  }
  function lrnBuildOnboarding() {
    var on = $id("lrn-onb"), hero = $id("lrn-hero");
    on.hidden = !!STU.onboarded; hero.hidden = !STU.onboarded;
    if (STU.onboarded) return;
    var pick = { inst: STU.inst, lv: 1 };
    function chips(boxId, opts, key) {
      var box = $id(boxId); box.innerHTML = "";
      opts.forEach(function (o) {
        var b = mk("button", "chip", o[1]); b.setAttribute("aria-pressed", pick[key] === o[0] ? "true" : "false");
        b.addEventListener("click", function () { pick[key] = o[0]; chips(boxId, opts, key); });
        box.appendChild(b);
      });
    }
    chips("onb-inst", [["piano", "Piano"], ["guitar", "Guitar"]], "inst");
    chips("onb-exp", [[1, "Complete beginner"], [3, "I know a little"], [5, "I play songs already"]], "lv");
    $id("onb-go").onclick = function () {
      STU.name = $id("onb-name").value.trim().slice(0, 20);
      STU.inst = pick.inst; STU.lv.piano = pick.lv; STU.lv.guitar = pick.lv; STU.onboarded = true;
      lrnSel.lv = pick.lv; stuSave(); lrnBuildOnboarding(); lrnRefresh();
    };
  }
  function buildLearn() {
    libInit(function () { lrnRefresh(); });
    lrnSel.lv = STU.lv[STU.inst] || 1;
    Array.prototype.forEach.call($id("lrn-inst").children, function (b) {
      b.addEventListener("click", function () { STU.inst = b.getAttribute("data-i"); lrnSel.lv = STU.lv[STU.inst] || 1; stuSave(); lrnRefresh(); });
    });
    $id("lrn-continue").addEventListener("click", function () { lrnOpenSkill($id("lrn-continue").getAttribute("data-skill")); });
    $id("sh-close").addEventListener("click", function () { lrnCloseSheet("lesson-sheet"); });
    $id("sh-ask").addEventListener("click", ttOpen);
    $id("sh-practice").addEventListener("click", function () {
      var L = lrnLessonFor(lrnSel.skill); if (!L) return;
      var i = 0; while (i < L.exercises.length - 1 && (lsStars[lrnSel.skill + "#" + i] || 0) > 0) i++;
      lrnPractice(L, i);
    });
    $id("sh-save").addEventListener("click", function () {
      var L = lrnLessonFor(lrnSel.skill); if (!L) return;
      if (libGet(lrnSel.skill)) libDel(lrnSel.skill); else { libPut(lrnSel.skill, L); lrnToast("Saved. This lesson now works offline."); }
      lrnRefresh();
    });
    $id("tutor-fab").addEventListener("click", ttOpen);
    acadInit();
    $id("tt-close").addEventListener("click", function () { lrnCloseSheet("tutor-sheet"); });
    $id("tt-form").addEventListener("submit", function (e) { e.preventDefault(); var i = $id("tt-input"); var v = i.value; i.value = ""; ttSend(v); });
    document.addEventListener("keydown", function (e) {
      if (e.code === "Escape" && !PL.open) { if (!$id("tutor-sheet").hidden) lrnCloseSheet("tutor-sheet"); else if (!$id("ear-sheet").hidden) earClose(); else if (!$id("song-sheet").hidden) sgClose(); else if (!$id("lesson-sheet").hidden) lrnCloseSheet("lesson-sheet"); }
    });
    window.addEventListener("online", lrnRenderMe); window.addEventListener("offline", lrnRenderMe);
    lrnBuildOnboarding(); lrnRefresh();
  }

/* ==== 250-tools.js ==== */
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

/* ==== 260-pages.js ==== */
  /* ---------- Pages: Settings, Help, About, Privacy and Terms ---------- */
  var APP_VERSION = "1.0.0";
  var PG = {};
  function pgEl(tag, cls, text) { return mk(tag, cls || "", text); }
  function pgH(t) { return pgEl("h3", "", t); }
  function pgP(t) { return pgEl("p", "", t); }
  function pgList(items) { var u = pgEl("ul"); items.forEach(function (t) { u.appendChild(pgEl("li", "", t)); }); return u; }
  function pgDetails(q, a) { var d = pgEl("details", "faq"); d.appendChild(pgEl("summary", "", q)); d.appendChild(pgP(a)); return d; }

  PG.settings = { title: "Settings", build: function (b) {
    b.appendChild(pgH("Your name"));
    var nm = pgEl("input", "txt"); nm.id = "st-name"; nm.maxLength = 20; nm.value = STU.name || ""; nm.setAttribute("aria-label", "Your name"); nm.placeholder = "Your name (optional)";
    nm.addEventListener("change", function () { STU.name = nm.value.trim().slice(0, 20); stuSave(); lrnRefresh(); });
    b.appendChild(nm);
    b.appendChild(pgH("Instrument"));
    var seg = pgEl("div", "seg"); seg.setAttribute("role", "group");
    ["piano", "guitar"].forEach(function (i) {
      var x = pgEl("button", "", i === "piano" ? "Piano" : "Guitar"); x.setAttribute("aria-pressed", STU.inst === i ? "true" : "false");
      x.addEventListener("click", function () { STU.inst = i; stuSave(); lrnSel.lv = STU.lv[i] || 1; lrnRefresh(); Array.prototype.forEach.call(seg.children, function (y) { y.setAttribute("aria-pressed", y === x ? "true" : "false"); }); });
      seg.appendChild(x);
    });
    b.appendChild(seg);
    b.appendChild(pgH("Colour theme"));
    var th = pgEl("div", "seg"); th.setAttribute("role", "group");
    THEME_LABELS.forEach(function (l, i) {
      var x = pgEl("button", "", l); x.setAttribute("aria-pressed", themeGet() === i ? "true" : "false");
      x.addEventListener("click", function () { themeSet(i); Array.prototype.forEach.call(th.children, function (y) { y.setAttribute("aria-pressed", y === x ? "true" : "false"); }); });
      th.appendChild(x);
    });
    b.appendChild(th);
    b.appendChild(pgH("Volume"));
    var vol = pgEl("input"); vol.type = "range"; vol.min = "10"; vol.max = "100"; vol.value = String(Math.round(state.master * 100)); vol.setAttribute("aria-label", "Volume");
    vol.addEventListener("input", function () { setMaster(Number(vol.value) / 100); });
    vol.addEventListener("change", function () { initAudio(); lrnVoice(STU.inst); playMidi(60, ctx.currentTime + 0.02, 0.5, 0.8); });
    b.appendChild(vol);
    b.appendChild(pgH("Your data"));
    b.appendChild(pgP("Everything is saved on this device only."));
    var row = pgEl("div", "chips");
    var rl = pgEl("button", "chip", "Delete saved lessons");
    rl.addEventListener("click", function () {
      if (!rl.getAttribute("data-sure")) { rl.setAttribute("data-sure", "1"); rl.textContent = "Tap again to delete them"; return; }
      libAll().forEach(function (it) { libDel(it.id); }); rl.removeAttribute("data-sure"); rl.textContent = "Deleted"; lrnRefresh();
    });
    var rp = pgEl("button", "chip", "Reset my progress");
    rp.addEventListener("click", function () {
      if (!rp.getAttribute("data-sure")) { rp.setAttribute("data-sure", "1"); rp.textContent = "Tap again to reset"; return; }
      lsStars = {}; lsSaveStars(); STU.lv = { piano: 1, guitar: 1 }; STU.mins = 0; STU.streak = 0; STU.last = ""; STU.sessions = 0; STU.mistakes = {}; stuSave();
      lrnSel.lv = 1; rp.removeAttribute("data-sure"); rp.textContent = "Progress reset"; lrnRefresh();
    });
    row.appendChild(rl); row.appendChild(rp); b.appendChild(row);
  } };

  PG.help = { title: "Help and how it works", build: function (b) {
    b.appendChild(pgH("How YoBeat teaches"));
    b.appendChild(pgP("Each lesson starts with playing. Tap Play on an exercise and the instrument lights up where to put your fingers. Read the short note under it only when you need it."));
    b.appendChild(pgDetails("What are Wait for me and Keep time?", "Wait for me pauses until you play the right note, so you can go at your own speed. Keep time plays along at a steady tempo with a count-in and scores your timing from one to three stars."));
    b.appendChild(pgDetails("How do I move up a level?", "Finish the exercises in a skill and the next skill opens. Each level has six skills. You can open any skill at any time."));
    b.appendChild(pgDetails("What does the tutor do?", "The tutor writes extra lessons for any skill, answers questions, and can play or show anything on the instrument. It needs an internet connection. Lessons you save from it work offline."));
    b.appendChild(pgDetails("Does it work offline?", "Yes. After the first visit the built-in lessons, saved lessons, instruments, tuner and metronome work with no internet. Only the tutor chat and new lessons need a connection."));
    b.appendChild(pgDetails("The instrument is too small on my phone", "Turn your phone sideways. The instrument shows more keys or frets and the controls move to the side."));
    b.appendChild(pgDetails("I hear no sound", "Check the volume and that silent mode is off. Browsers start sound only after you tap something, so tap a key once. In Settings you can raise the app volume."));
    b.appendChild(pgDetails("The tuner does not hear my instrument", "Allow the microphone when asked. Play one note at a time in a quiet room and hold it. If you blocked the microphone, allow it again in your browser's site settings."));
    b.appendChild(pgDetails("How do I install it?", "On iPhone: tap Share, then Add to Home Screen. On Android or desktop Chrome: open the browser menu and choose Install app."));
    b.appendChild(pgH("Practice tips"));
    b.appendChild(pgList(["Practise a little every day. Ten minutes beats one long session a week.", "Go slowly first. Speed comes from playing without tension.", "Keep going after a mistake. Keeping the beat matters more than a perfect note."]));
  } };

  PG.about = { title: "About YoBeat", build: function (b) {
    var h = pgEl("div", "about-head"); h.innerHTML = document.querySelector(".brand svg").outerHTML.replace('class="logo"', 'class="about-logo"').replace(/id="b_logo"/g, 'id="b_about"').replace(/url\(#b_logo\)/g, "url(#b_about)");
    var hw = pgEl("div"); hw.appendChild(pgEl("strong", "", "YoBeat")); hw.appendChild(pgEl("small", "", "Version " + APP_VERSION)); h.appendChild(hw);
    b.appendChild(h);
    b.appendChild(pgP("YoBeat takes you from your first note to making your own music on guitar and piano. You learn by playing, with a path of short practical lessons and an AI tutor that explains, shows and plays alongside you."));
    b.appendChild(pgH("What is inside"));
    b.appendChild(pgList(["Eight levels for piano and eight for guitar, from first sounds to writing a song.", "Real-feel piano and guitar with lights that show where to play.", "A tutor that writes lessons for you and answers questions.", "A tuner, a metronome and a chord and scale finder.", "Offline use, so you can practise anywhere."]));
    b.appendChild(pgH("Good to know"));
    b.appendChild(pgP("The piano uses recorded notes of a real grand piano and the other sounds are made in your browser, so they are close to the real instrument. The AI tutor can make mistakes. If something it says does not feel right, ask your teacher or try another source."));
    b.appendChild(pgH("Credits"));
    b.appendChild(pgP("Piano sound: Salamander Grand Piano by Alexander Holm, licensed under Creative Commons Attribution 3.0 (creativecommons.org/licenses/by/3.0). The recordings were shortened and converted for use in this app."));
    b.appendChild(pgP("Guitar sound: classical guitar from the University of Iowa Electronic Music Studios Musical Instrument Samples, prepared as single notes by the Tonejs-Instruments project (Creative Commons Attribution 3.0). The recordings were shortened and converted for use in this app."));
    b.appendChild(pgP("MP3 export in the Studio uses lamejs, a JavaScript port of the LAME encoder, licensed under the GNU Lesser General Public License 3.0 (github.com/zhuker/lamejs). It is loaded only when you save an MP3."));
    b.appendChild(pgP("Drum sounds for the backing beat: Pearl Master Studio drum kit by enoe, licensed under Creative Commons Attribution 3.0. The recordings were shortened and converted for use in this app."));
  } };

  PG.privacy = { title: "Privacy", build: function (b) {
    b.appendChild(pgP("Short version: YoBeat has no accounts, no ads and no tracking. Your progress stays on your device."));
    b.appendChild(pgH("Stored on your device"));
    b.appendChild(pgList(["Your name (if you give one), instrument, level, stars, practice time and saved lessons.", "Settings such as theme and volume."]));
    b.appendChild(pgP("You can remove all of this in Settings, or by clearing the site data in your browser."));
    b.appendChild(pgH("The tutor"));
    b.appendChild(pgP("When you ask the tutor for a lesson or send it a message, YoBeat sends your message, the skill you are on and a short progress summary (first name, instrument, level, streak, what you found hard) to our server. The server forwards it to an AI provider (Groq or Google Gemini) to write the answer. Do not type private information into the chat."));
    b.appendChild(pgH("Microphone"));
    b.appendChild(pgP("The tuner listens through your microphone only while it is on. The sound is analysed on your device and is never recorded or uploaded."));
    b.appendChild(pgH("Fonts"));
    b.appendChild(pgP("The app loads its fonts from Google Fonts the first time it opens online, which lets Google see your network address as for any website. After that the fonts are kept for offline use."));
  } };

  PG.terms = { title: "Terms of use", build: function (b) {
    b.appendChild(pgP("YoBeat is a learning tool. By using it you agree to these simple terms."));
    b.appendChild(pgList(["Use it for your own learning and practice.", "The lessons and the AI tutor give general guidance. They may contain mistakes and are not a replacement for a teacher.", "Stop playing and rest if your hands, wrists or ears hurt. See a doctor for pain or injury.", "Do not misuse the tutor or try to overload it. Requests may be limited to keep it free for everyone.", "The app is provided as it is, without promises that it is always available or error free."]));
    b.appendChild(pgP("These terms may change as the app grows. Continuing to use YoBeat means you accept the latest version."));
  } };

  function pgOpen(id) {
    var p = PG[id]; if (!p) return;
    $id("pg-title").textContent = p.title;
    var b = $id("pg-body"); b.innerHTML = "";
    p.build(b);
    $id("pg-sheet").hidden = false; b.scrollTop = 0;
    document.body.classList.add("sheet-open");
  }
  function pgClose() {
    $id("pg-sheet").hidden = true;
    if ($id("lesson-sheet").hidden && $id("tutor-sheet").hidden) document.body.classList.remove("sheet-open");
  }
  function buildPages() {
    Array.prototype.forEach.call(document.querySelectorAll("[data-page]"), function (b) {
      b.addEventListener("click", function () { pgOpen(b.getAttribute("data-page")); });
    });
    $id("pg-close").addEventListener("click", pgClose);
    document.addEventListener("keydown", function (e) { if (e.code === "Escape" && !$id("pg-sheet").hidden) pgClose(); });
  }

/* ==== 270-songs.js ==== */
  /* ---------- Songs: listen, learn the sections, perform with a backing band, get marked, fix the weak bars ----------
     Only public-domain tunes and original pieces are used. Every section is checked by the same tSeq parser as the lessons. */
  var SG_SRC = [
    { id: "p.bun", inst: "piano", lv: 1, bpm: 66, tag: "Nursery rhyme", title: "Hot Cross Buns",
      blurb: "Three notes, one famous tune. Your first real song: right hand only, thumb on C.",
      tips: ["Fingers 3, 2, 1 walk down: E, D, C.", "In the second part the notes are quick. Say “one-and, two-and” as you play."],
      sec: [{ n: "Part A", seq: "E4/3 D4/2 C4/1:2 E4/3 D4/2 C4/1:2", bk: "C C" }, { n: "Part B", seq: "C4:0.5 C4:0.5 C4:0.5 C4:0.5 D4:0.5 D4:0.5 D4:0.5 D4:0.5 E4/3 D4/2 C4/1:2", bk: "C C" }, { n: "Part A again", seq: "E4/3 D4/2 C4/1:2 E4/3 D4/2 C4/1:2", bk: "C C" }] },
    { id: "p.mary", inst: "piano", lv: 1, bpm: 72, tag: "Nursery rhyme", title: "Mary Had a Little Lamb",
      blurb: "Four notes: C D E G. Learn the shape of the tune, then play it with the band.",
      tips: ["Thumb on C, then 2 on D, 3 on E, 5 on G.", "The long notes last two beats. Count them: one, two."],
      sec: [{ n: "First half", seq: "E4/3 D4/2 C4/1 D4/2 E4/3 E4/3 E4/3:2 D4/2 D4/2 D4/2:2 E4/3 G4/5 G4/5:2", bk: "C C G C" }, { n: "Second half", seq: "E4/3 D4/2 C4/1 D4/2 E4/3 E4/3 E4/3 E4/3 D4/2 D4/2 E4/3 D4/2 C4/1:4", bk: "C C G C" }] },
    { id: "p.lune", inst: "piano", lv: 1, bpm: 70, tag: "French folk song", title: "Au Clair de la Lune",
      blurb: "A gentle old French tune. The slow notes let you practise a smooth, even touch.",
      tips: ["Play each note the same loudness.", "Hold the long notes until the next beat starts."],
      sec: [{ n: "The tune", seq: "C4 C4 C4 D4 E4:2 D4:2 C4 E4 D4 D4 C4:4", bk: "C C G C" }, { n: "Once more", seq: "C4 C4 C4 D4 E4:2 D4:2 C4 E4 D4 D4 C4:4", bk: "C C G C" }] },
    { id: "p.twinkle", inst: "piano", lv: 2, bpm: 76, tag: "Traditional", title: "Twinkle, Twinkle, Little Star",
      blurb: "Your hand moves out to A. Steps and jumps, the same tune everyone knows.",
      tips: ["Move your whole hand so the thumb sits on C and the little finger reaches A.", "Notice that the first and last lines are the same."],
      sec: [{ n: "Line 1 and 2", seq: "C4/1 C4/1 G4/5 G4/5 A4/5 A4/5 G4/5:2 F4/4 F4/4 E4/3 E4/3 D4/2 D4/2 C4/1:2", bk: "C F C G" }, { n: "Line 3 and 4", seq: "G4/5 G4/5 F4/4 F4/4 E4/3 E4/3 D4/2:2 G4/5 G4/5 F4/4 F4/4 E4/3 E4/3 D4/2:2", bk: "C C C G" }, { n: "Line 5 and 6", seq: "C4/1 C4/1 G4/5 G4/5 A4/5 A4/5 G4/5:2 F4/4 F4/4 E4/3 E4/3 D4/2 D4/2 C4/1:2", bk: "C F C G" }] },
    { id: "p.jingle", inst: "piano", lv: 2, bpm: 96, tag: "Traditional carol", title: "Jingle Bells (chorus)",
      blurb: "A bouncy tune with a quick dotted rhythm. Great for timing.",
      tips: ["The long-short pair (C then D) is the “all the way” bit: count 3, 3-and, 4.", "Keep the beat steady even when the notes get busy."],
      sec: [{ n: "Jingle all the way", seq: "E4 E4 E4:2 E4 E4 E4:2 E4 G4 C4:1.5 D4:0.5 E4:4", bk: "C C C C" }, { n: "Oh what fun", seq: "F4 F4 F4:1.5 F4:0.5 F4 E4 E4 E4:0.5 E4:0.5 E4 D4 D4 E4 D4:2 G4:2", bk: "F C G G" }] },
    { id: "p.ode", inst: "piano", lv: 3, bpm: 84, tag: "Classical, Beethoven", title: "Ode to Joy",
      blurb: "One of the best-known melodies in the world, and it fits under one hand.",
      tips: ["Think of the tune as steps: up, up, then back down.", "In the last bar of each part the dotted note leans into the next one."],
      sec: [{ n: "Part A", seq: "E4 E4 F4 G4 G4 F4 E4 D4 C4 C4 D4 E4 E4:1.5 D4:0.5 D4:2", bk: "C C C G" }, { n: "Part B", seq: "E4 E4 F4 G4 G4 F4 E4 D4 C4 C4 D4 E4 D4:1.5 C4:0.5 C4:2", bk: "C C G C" }] },
    { id: "p.light", inst: "piano", lv: 3, bpm: 88, tag: "Original", title: "First Light",
      blurb: "A rolling pattern that climbs through three chords. Written for YoBeat, so the tune is yours to keep.",
      tips: ["Each bar is a small arpeggio: play the notes of a chord one at a time.", "Let the last note ring for the full four beats."],
      sec: [{ n: "Climb", seq: "C4 E4 G4 E4 C4 E4 G4:2 D4 F4 A4 F4 D4 F4 A4:2", bk: "C C Dm Dm" }, { n: "Rise and settle", seq: "E4 G4 B4 G4 E4:2 D4 C4 C4:4", bk: "Em C C" }] },
    { id: "p.moon", inst: "piano", lv: 4, bpm: 80, tag: "Original", title: "Moonlit Walk",
      blurb: "A minor-key piece with a flowing right hand. Your first piece that sounds like real music.",
      tips: ["Keep your wrist loose; the arpeggios should flow, not jump.", "The sharp note, G#, is the black key just left of A."],
      sec: [{ n: "Verse", seq: "A4 C5 E5 C5 A4 C5 E5:2 G4 B4 D5 B4 G4 B4 D5:2", bk: "Am Am G G" }, { n: "Bridge", seq: "F4 A4 C5 A4 F4 A4 C5:2 E4 G#4 B4 G#4 E4:4", bk: "F F E E" }, { n: "Ending", seq: "A4 C5 E5 C5 E5 C5 A4:2 A4:4", bk: "Am Am Am" }] },

    { id: "p.lightly", inst: "piano", lv: 2, bpm: 84, tag: "Traditional", title: "Lightly Row",
      blurb: "A cheerful old folk tune that moves by steps and small jumps. A good test of your hand position.",
      tips: ["Thumb on C. The tune stays inside one five-finger position plus G.", "Listen for the two matching halves."],
      sec: [{ n: "First half", seq: "G4/5 E4/3 E4/3:2 F4/4 D4/2 D4/2:2 C4/1 D4/2 E4/3 F4/4 G4/5 G4/5 G4/5:2", bk: "C G C C" }, { n: "Second half", seq: "G4/5 E4/3 E4/3:2 F4/4 D4/2 D4/2:2 C4/1 E4/3 G4/5 G4/5 E4/3:4", bk: "C G C C" }] },
    { id: "p.frere", inst: "piano", lv: 2, bpm: 88, tag: "Traditional round", title: "Frere Jacques",
      blurb: "A tune built from short phrases that each play twice. Notice the pattern and it becomes easy.",
      tips: ["Every phrase is played twice. Learn it once and repeat.", "The low G at the end is played by your thumb moving down."],
      sec: [{ n: "Phrases 1 and 2", seq: "C4 D4 E4 C4 C4 D4 E4 C4 E4 F4 G4:2 E4 F4 G4:2", bk: "C C C C" }, { n: "Phrases 3 and 4", seq: "G4:0.5 A4:0.5 G4:0.5 F4:0.5 E4 C4 G4:0.5 A4:0.5 G4:0.5 F4:0.5 E4 C4 C4 G3 C4:2 C4 G3 C4:2", bk: "C C G C" }] },
    { id: "p.rain", inst: "piano", lv: 3, bpm: 80, tag: "Original", title: "Rain Taps",
      blurb: "Both hands together: a bass note on every bar with a gentle patter above. Written for YoBeat.",
      tips: ["The first note of every bar is two notes together.", "Keep the patter light, like raindrops."],
      sec: [{ n: "Drizzle", seq: "C3+E4 G4 E4 G4 C3+E4 G4 E4 G4 G3+D4 G4 D4 G4 G3+D4 G4 D4 G4", bk: "C C G G" }, { n: "Downpour", seq: "F3+C4 A4 C4 A4 F3+C4 A4 C4 A4 C3+E4 G4 E4 G4 C3+C4:4", bk: "F F C C" }] },
    { id: "p.walk", inst: "piano", lv: 3, bpm: 84, tag: "Original", title: "Walking Home",
      blurb: "The left hand walks up a scale while the right hand sings above it.",
      tips: ["Watch the bottom note: it climbs one step each bar.", "Keep the walking line steady."],
      sec: [{ n: "Out the door", seq: "C3+E4:2 D3+F4 E3+G4 F3+A4:2 G3+G4:2", bk: "C G" }, { n: "Home again", seq: "A3+C5 G3+B4 F3+A4 E3+G4 D3+F4:2 G3+D4:2 C3+C4:4", bk: "Am Dm C" }] },
    { id: "p.sunrise", inst: "piano", lv: 4, bpm: 76, tag: "Original", title: "Slow Sunrise",
      blurb: "The C G Am F loop with a melody on top. The kind of piece that fits a singer.",
      tips: ["Think of two hands as two voices: low roots, high tune.", "Take the tempo slowly and let the chords ring."],
      sec: [{ n: "Dawn", seq: "C3+E4:2 C3+G4:2 G3+D4:2 G3+B4:2 A3+C5:2 A3+E4:2 F3+A4:2 F3+C5:2", bk: "C G Am F" }, { n: "Light", seq: "F3+C5:2 F3+A4:2 C3+G4:2 C3+E4:2 G3+D5:2 G3+B4:2 C3+C5:4", bk: "F C G C" }] },
    { id: "p.market", inst: "piano", lv: 4, bpm: 92, tag: "Original", title: "Night Market",
      blurb: "A minor-key groove with a bouncing rhythm. Your right hand plays the tune and the left plays the bass.",
      tips: ["The first note of each bar is long, then two quick notes.", "G sharp is the black key between G and A."],
      sec: [{ n: "Lights up", seq: "A3+A4:1.5 C5:0.5 E5 C5 A3+A4:1.5 C5:0.5 E5 C5 G3+G4:1.5 B4:0.5 D5 B4 G3+G4:1.5 B4:0.5 D5 B4", bk: "Am Am G G" }, { n: "Crowd", seq: "F3+F4:1.5 A4:0.5 C5 A4 E3+E4:1.5 G#4:0.5 B4 G#4 A3+A4:4 A3+E4:4", bk: "F E Am Am" }] },

    { id: "g.camp", inst: "guitar", lv: 1, bpm: 70, tag: "Original", title: "Campfire Two",
      blurb: "Two chords, Em and Am, and a steady strum. Perfect for your first song.",
      tips: ["Switch chords on the beat, even if it feels slow at first.", "Tap the chord, then look ahead at the next one."],
      sec: [{ n: "Verse", seq: "Em:2 Em:2 Em:2 Em:2 Am:2 Am:2 Am:2 Am:2", bk: "Em Em Am Am" }, { n: "Chorus", seq: "Em:2 Em:2 Am:2 Am:2 Em:2 Em:2 Em:4", bk: "Em Am Em Em" }] },
    { id: "g.bun", inst: "guitar", lv: 1, bpm: 66, tag: "Nursery rhyme", title: "Hot Cross Buns (single notes)",
      blurb: "Pick the tune on the top two strings. Three notes, the same tune you know.",
      tips: ["Number 1 is the thin top string. Open means no finger on the fret.", "Pick down on every note at first."],
      sec: [{ n: "Part A", seq: "1.0 2.3 2.1:2 1.0 2.3 2.1:2", bk: "C C" }, { n: "Part B", seq: "2.1:0.5 2.1:0.5 2.1:0.5 2.1:0.5 2.3:0.5 2.3:0.5 2.3:0.5 2.3:0.5 1.0 2.3 2.1:2", bk: "C C" }, { n: "Part A again", seq: "1.0 2.3 2.1:2 1.0 2.3 2.1:2", bk: "C C" }] },
    { id: "g.mary", inst: "guitar", lv: 1, bpm: 72, tag: "Nursery rhyme", title: "Mary Had a Little Lamb (single notes)",
      blurb: "The same tune as the piano version, played as single notes on two strings.",
      tips: ["Fret 3 on the second string is D, fret 1 is C, and the top string open is E.", "Keep your fretting fingers close to the fret wire."],
      sec: [{ n: "First half", seq: "1.0 2.3 2.1 2.3 1.0 1.0 1.0:2 2.3 2.3 2.3:2 1.0 1.3 1.3:2", bk: "C C G C" }, { n: "Second half", seq: "1.0 2.3 2.1 2.3 1.0 1.0 1.0 1.0 2.3 2.3 1.0 2.3 2.1:4", bk: "C C G C" }] },
    { id: "g.road", inst: "guitar", lv: 2, bpm: 80, tag: "Original", title: "Three Chord Road",
      blurb: "G, C and D: the three chords behind thousands of songs. Strum them in time.",
      tips: ["D to G is the trickiest change. Practise it alone, slowly.", "Strum on the beat; every chord here lasts two beats."],
      sec: [{ n: "Verse", seq: "G:2 G:2 C:2 C:2 G:2 G:2 D:2 D:2", bk: "G C G D" }, { n: "Chorus", seq: "C:4 D:4 G:2 G:2 G:4", bk: "C D G G" }, { n: "Verse again", seq: "G:2 G:2 C:2 C:2 G:2 G:2 D:2 D:2", bk: "G C G D" }] },
    { id: "g.ode", inst: "guitar", lv: 2, bpm: 84, tag: "Classical, Beethoven", title: "Ode to Joy (single notes)",
      blurb: "Beethoven's famous tune on the top two strings. Careful, steady picking.",
      tips: ["Use fingers 1 and 3 on the second string for C and D.", "Slide nothing: lift and place each finger cleanly."],
      sec: [{ n: "Part A", seq: "1.0 1.0 1.1 1.3 1.3 1.1 1.0 2.3 2.1 2.1 2.3 1.0 1.0:1.5 2.3:0.5 2.3:2", bk: "C C C G" }, { n: "Part B", seq: "1.0 1.0 1.1 1.3 1.3 1.1 1.0 2.3 2.1 2.1 2.3 1.0 2.3:1.5 2.1:0.5 2.1:2", bk: "C C G C" }] },
    { id: "g.sun", inst: "guitar", lv: 3, bpm: 72, tag: "Traditional folk progression", title: "Rising Sun Blues",
      blurb: "A haunting minor-key chord pattern from folk tradition: Am, C, D, F. Play it with feeling.",
      tips: ["F is a big chord. Take it slowly and use the shape on screen.", "Lean on the first beat of every bar."],
      sec: [{ n: "Verse", seq: "Am:2 Am:2 C:2 C:2 D:2 D:2 F:2 F:2", bk: "Am C D F" }, { n: "Turnaround", seq: "Am:2 Am:2 C:2 C:2 E:2 E:2 E:4", bk: "Am C E E" }] },
    { id: "g.loop", inst: "guitar", lv: 3, bpm: 84, tag: "Original", title: "Pop Four Loop",
      blurb: "G, D, Em, C. Four chords that fit hundreds of pop songs. This one is original.",
      tips: ["Keep the strum even: down on every chord.", "The chorus starts on C, so look ahead."],
      sec: [{ n: "Verse", seq: "G:2 G:2 D:2 D:2 Em:2 Em:2 C:2 C:2", bk: "G D Em C" }, { n: "Chorus", seq: "C:2 C:2 G:2 G:2 D:4 D:4", bk: "C G D D" }, { n: "Verse again", seq: "G:2 G:2 D:2 D:2 Em:2 Em:2 C:2 C:2", bk: "G D Em C" }] },
    { id: "g.canon", inst: "guitar", lv: 4, bpm: 76, tag: "Classical progression", title: "Canon Colours",
      blurb: "The eight-chord pattern from Pachelbel's Canon. Smooth changes make it beautiful.",
      tips: ["B minor is a barre chord. Use the shape shown and press firmly.", "Think of the pattern in two halves of four chords."],
      sec: [{ n: "First four", seq: "D:4 A:4 Bm:4 F#m:4", bk: "D A Bm F#m" }, { n: "Last four", seq: "G:4 D:4 G:4 A:4", bk: "G D G A" }, { n: "Round again", seq: "D:4 A:4 Bm:4 F#m:4", bk: "D A Bm F#m" }] },
    { id: "g.blues", inst: "guitar", lv: 4, bpm: 80, tag: "Twelve-bar blues", title: "Blues in E",
      blurb: "The twelve-bar blues with E7, A7 and B7. The pattern every band knows.",
      tips: ["Three chords, twelve bars. Learn the form and you can jam with anyone.", "B7 is the turnaround. It tells everyone the form is about to repeat."],
      sec: [{ n: "Bars 1 to 4", seq: "E7:2 E7:2 E7:2 E7:2 E7:2 E7:2 E7:2 E7:2", bk: "E7 E7 E7 E7" }, { n: "Bars 5 to 8", seq: "A7:2 A7:2 A7:2 A7:2 E7:2 E7:2 E7:2 E7:2", bk: "A7 A7 E7 E7" }, { n: "Bars 9 to 12", seq: "B7:2 B7:2 A7:2 A7:2 E7:2 E7:2 B7:4", bk: "B7 A7 E7 B7" }] },
    { id: "g.lightly", inst: "guitar", lv: 2, bpm: 84, tag: "Traditional", title: "Lightly Row (single notes)",
      blurb: "The folk tune from the piano list, picked on the top strings.",
      tips: ["G is on the top string at fret 3.", "Pick alternately down and up once it feels easy."],
      sec: [{ n: "First half", seq: "1.3 1.0 1.0:2 1.1 2.3 2.3:2 2.1 2.3 1.0 1.1 1.3 1.3 1.3:2", bk: "C G C C" }, { n: "Second half", seq: "1.3 1.0 1.0:2 1.1 2.3 2.3:2 2.1 1.0 1.3 1.3 1.0:4", bk: "C G C C" }] },
    { id: "g.minor", inst: "guitar", lv: 3, bpm: 78, tag: "Original", title: "Minor Morning",
      blurb: "Am, G, C and Em with a gentle strum. A moody little piece with a bright ending.",
      tips: ["Look ahead to the next chord while the current one rings.", "Let the Dm in the chorus feel like a deep breath."],
      sec: [{ n: "Verse", seq: "Am:2 Am:2 G:2 G:2 C:2 C:2 Em:2 Em:2", bk: "Am G C Em" }, { n: "Chorus", seq: "Dm:2 Dm:2 Am:2 Am:2 G:2 G:2 Em:2 Em:2", bk: "Dm Am G Em" }] },
    { id: "g.frere", inst: "guitar", lv: 3, bpm: 88, tag: "Traditional round", title: "Frere Jacques (single notes)",
      blurb: "Short phrases, each played twice, picked across three strings.",
      tips: ["The low note at the end is the open third string.", "Each phrase repeats, so learn one and copy it."],
      sec: [{ n: "Phrases 1 and 2", seq: "2.1 2.3 1.0 2.1 2.1 2.3 1.0 2.1 1.0 1.1 1.3:2 1.0 1.1 1.3:2", bk: "C C C C" }, { n: "Phrases 3 and 4", seq: "1.3:0.5 1.5:0.5 1.3:0.5 1.1:0.5 1.0 2.1 1.3:0.5 1.5:0.5 1.3:0.5 1.1:0.5 1.0 2.1 2.1 3.0 2.1:2 2.1 3.0 2.1:2", bk: "C C G C" }] },
    { id: "g.power", inst: "guitar", lv: 4, bpm: 96, tag: "Original", title: "Power Rock",
      blurb: "Power chords and a chugging rhythm. Short, loud and fun to play.",
      tips: ["Mute the strings you are not playing with the side of your hand.", "Chug on the short chords, then let the long one ring."],
      sec: [{ n: "Riff", seq: "E5:1 E5:1 E5:2 A5:1 A5:1 A5:2 D5:1 D5:1 D5:2 E5:4", bk: "E A D E" }, { n: "Turn", seq: "A5:2 A5:2 E5:2 E5:2 D5:2 D5:2 E5:4", bk: "A E D E" }] },
    { id: "g.barre", inst: "guitar", lv: 4, bpm: 70, tag: "Original", title: "Barre Ballad",
      blurb: "Gm, Cm, Bb and F. Barre chords in a slow, heartfelt pattern.",
      tips: ["Press with the side of your index finger, near the fret.", "Take breaks between runs: barre chords are tiring."],
      sec: [{ n: "Verse", seq: "Gm:2 Gm:2 Cm:2 Cm:2 Bb:2 Bb:2 F:2 F:2", bk: "Gm Cm Bb F" }, { n: "Chorus", seq: "Cm:2 Cm:2 Gm:2 Gm:2 F:2 F:2 Gm:4", bk: "Cm Gm F Gm" }] }
    ,{ id: "p.canon", inst: "piano", lv: 5, bpm: 66, tag: "Classical, Pachelbel", title: "Canon in D (melody)",
      blurb: "The famous descending tune over its famous bass. Key of D, so watch the F sharp and C sharp.",
      tips: ["Two sharps: F sharp and C sharp. Set your hand before you start.", "Each bar holds two bass notes and two tune notes. Keep it slow and even."],
      sec: [{ n: "The tune", seq: "D3+F#4:2 A3+E4:2 B3+D4:2 F#3+C#4:2 G3+B3:2 D3+A3:2 G3+B3:2 A3+C#4:2", bk: "D Bm G A" }, { n: "Moving on", seq: "D3+F#4 A4 D5 A4 A3+E4 A4 C#5 A4 B3+D4 F#4 B4 F#4 F#3+C#4 E4 A4 E4", bk: "D A Bm F#m" }, { n: "Round again", seq: "D3+F#4:2 A3+E4:2 B3+D4:2 F#3+C#4:2 G3+B3:2 D3+A3:2 G3+B3:2 A3+C#4:2", bk: "D Bm G A" }] },
    { id: "p.garden", inst: "piano", lv: 5, bpm: 88, tag: "Original", title: "Garden in G",
      blurb: "A rolling piece in G major with both hands working. One sharp to remember.",
      tips: ["F sharp is the black key just right of F.", "Keep the pattern even: bass note, then three notes of the chord."],
      sec: [{ n: "Morning", seq: "G3+G4 B4 D5 B4 G3+G4 B4 D5 B4 C4+E4 G4 C5 G4 C4+E4 G4 C5 G4", bk: "G G C C" }, { n: "Afternoon", seq: "D4+F#4 A4 D5 A4 D4+F#4 A4 D5 A4 G3+B3 D4 G4 D4 G3+B3 D4 G4:2", bk: "D D G G" }, { n: "Evening", seq: "E4+G4 B4 E5 B4 C4+E4 G4 C5 G4 D4+F#4 A4 D5 A4 G3+B3+D4+G4:4", bk: "Em C D G" }] },
    { id: "p.gospel", inst: "piano", lv: 6, bpm: 72, tag: "Original", title: "Sunday Feeling",
      blurb: "Rich four-note chords with a gospel push. Press them together and let them ring.",
      tips: ["The long chord, then the short one, gives the push. Count one-two-three-and.", "Four notes at once: curve your fingers and press them as one."],
      sec: [{ n: "Gather", seq: "C4+E4+G4+A4:3 C4+E4+G4+A4:1 F4+A4+C5+E5:3 F4+A4+C5+E5:1 C4+E4+G4+A4:3 C4+E4+G4+A4:1 G3+B3+D4+F4:4", bk: "C F C G" }, { n: "Rise", seq: "A3+C4+E4+G4:3 A3+C4+E4+G4:1 D4+F4+A4+C5:3 D4+F4+A4+C5:1 G3+B3+D4+F4:3 G3+B3+D4+F4:1 C4+E4+G4+B4:4", bk: "Am Dm G C" }, { n: "Amen", seq: "F4+A4+C5+E5:3 F4+A4+C5+E5:1 C4+E4+G4+A4:3 C4+E4+G4+A4:1 G3+B3+D4+F4:3 G3+B3+D4+F4:1 C4+E4+G4+A4:4", bk: "F C G C" }] },
    { id: "p.shuffle", inst: "piano", lv: 6, bpm: 84, tag: "Original", title: "Blue Shuffle",
      blurb: "A twelve-bar blues with a swinging long-short feel. Lean into the long notes.",
      tips: ["Long note, short note, long note, short note: like skipping.", "B flat and E flat are the black keys that give it the blues sound."],
      sec: [{ n: "Bars 1 to 4", seq: "C4:1.5 E4:0.5 G4:1.5 A4:0.5 Bb4:1.5 A4:0.5 G4:1.5 E4:0.5 C4:1.5 E4:0.5 G4:1.5 A4:0.5 Bb4:1.5 A4:0.5 G4:1.5 E4:0.5", bk: "C7 C7 C7 C7" }, { n: "Bars 5 to 8", seq: "F4:1.5 A4:0.5 C5:1.5 D5:0.5 Eb5:1.5 D5:0.5 C5:1.5 A4:0.5 C4:1.5 E4:0.5 G4:1.5 A4:0.5 Bb4:1.5 A4:0.5 G4:1.5 E4:0.5", bk: "F7 F7 C7 C7" }, { n: "Bars 9 to 12", seq: "G4:1.5 B4:0.5 D5:1.5 E5:0.5 F5:1.5 E5:0.5 D5:1.5 B4:0.5 C4:1.5 E4:0.5 G4:1.5 E4:0.5 C4:4", bk: "G7 G7 C7 C7" }] },
    { id: "p.sprint", inst: "piano", lv: 7, bpm: 104, tag: "Original", title: "Pentatonic Sprint",
      blurb: "Fast runs on the A minor pentatonic scale, with a bluesy twist. Built for speed and control.",
      tips: ["Fingers, not wrist: keep your hand quiet and let each finger do the work.", "E flat is the blue note. It slides between D and E."],
      sec: [{ n: "The run", seq: "A3:0.5 C4:0.5 D4:0.5 E4:0.5 G4:0.5 E4:0.5 D4:0.5 C4:0.5 A3:0.5 C4:0.5 D4:0.5 E4:0.5 G4:0.5 A4:0.5 G4:0.5 E4:0.5 D4:0.5 E4:0.5 G4:0.5 A4:0.5 C5:0.5 A4:0.5 G4:0.5 E4:0.5 A4:4", bk: "Am Am Dm E" }, { n: "Blue note", seq: "A3:0.5 C4:0.5 D4:0.5 Eb4:0.5 E4:0.5 G4:0.5 A4:1 A4:0.5 G4:0.5 E4:0.5 Eb4:0.5 D4:0.5 C4:0.5 A3:1 A3:4", bk: "Am Am Am" }] },
    { id: "p.jazz", inst: "piano", lv: 7, bpm: 84, tag: "Original", title: "Autumn Rooms",
      blurb: "A jazz-style ii V I with seventh chords. The chords move smoothly in a small space.",
      tips: ["Each chord has four notes. Notice how few notes actually move.", "The gap after the short chord is a rest: keep counting."],
      sec: [{ n: "Walk in", seq: "D3+F4+A4+C5:2 D3+F4+A4+C5:1 r:1 G3+F4+B4+D5:2 G3+F4+B4+D5:1 r:1 C4+E4+G4+B4:3 C4+E4+G4+B4:1 A3+G4+C5+E5:4", bk: "Dm G C Am" }, { n: "Settle", seq: "D3+F4+A4+C5:4 G3+F4+B4+D5:4 C4+E4+G4+B4:4 C4+E4+G4+B4:4", bk: "Dm G C C" }] },
    { id: "p.suite", inst: "piano", lv: 8, bpm: 92, tag: "Original", title: "Evening Suite",
      blurb: "A full-length piece in five parts: intro, theme, bridge, return and finale. Your assessment piece.",
      tips: ["Plan the five parts: they repeat the theme, so learn it once.", "In the finale hold every chord for its full length."],
      sec: [{ n: "Intro", seq: "C4+E4 G4 C5 G4 A3+E4 A4 C5 A4 F3+F4 A4 C5 A4 G3+D4 G4 B4 G4", bk: "C Am F G" }, { n: "Theme", seq: "C4+E5 D5 C5 D5 G3+B4 C5 D5 B4 A3+C5 E5 D5 C5 F3+A4 C5 A4 F4", bk: "C G Am F" }, { n: "Bridge", seq: "D3+F4+A4+C5:4 G3+F4+B4+D5:4 C4+E4+G4+B4:4 A3+G4+C5+E5:4", bk: "Dm G C Am" }, { n: "Return", seq: "C4+E5 D5 C5 D5 G3+B4 C5 D5 B4 A3+C5 E5 D5 C5 F3+A4 C5 A4 F4", bk: "C G Am F" }, { n: "Finale", seq: "C4+E4+G4+C5:4 F3+A3+C4+F4:4 G3+B3+D4+G4:4 C4+E4+G4+C5:8", bk: "C F G C C" }] },
    { id: "p.prelude", inst: "piano", lv: 8, bpm: 88, tag: "Original", title: "Rolling Prelude",
      blurb: "A flowing study of broken chords in the style of the great preludes. Steady eighth notes all the way.",
      tips: ["Eight notes to a bar, the same shape on each chord.", "Let your hand glide. Do not jump."],
      sec: [{ n: "First turn", seq: "C4:0.5 E4:0.5 G4:0.5 C5:0.5 E5:0.5 C5:0.5 G4:0.5 E4:0.5 A3:0.5 C4:0.5 E4:0.5 A4:0.5 C5:0.5 A4:0.5 E4:0.5 C4:0.5 F3:0.5 A3:0.5 C4:0.5 F4:0.5 A4:0.5 F4:0.5 C4:0.5 A3:0.5 G3:0.5 B3:0.5 D4:0.5 G4:0.5 B4:0.5 G4:0.5 D4:0.5 B3:0.5", bk: "C Am F G" }, { n: "Second turn", seq: "D4:0.5 F4:0.5 A4:0.5 D5:0.5 A4:0.5 F4:0.5 A4:0.5 F4:0.5 G3:0.5 B3:0.5 D4:0.5 G4:0.5 B4:0.5 G4:0.5 D4:0.5 B3:0.5 C4:0.5 E4:0.5 G4:0.5 C5:0.5 E5:0.5 C5:0.5 G4:0.5 E4:0.5 C4:0.5 E4:0.5 G4:0.5 C5:0.5 G4:0.5 E4:0.5 G4:0.5 E4:0.5", bk: "Dm G C C" }, { n: "Third turn", seq: "A3:0.5 C4:0.5 E4:0.5 A4:0.5 C5:0.5 A4:0.5 E4:0.5 C4:0.5 E4:0.5 G4:0.5 B4:0.5 E5:0.5 B4:0.5 G4:0.5 B4:0.5 G4:0.5 F3:0.5 A3:0.5 C4:0.5 F4:0.5 A4:0.5 F4:0.5 C4:0.5 A3:0.5 G3:0.5 B3:0.5 D4:0.5 G4:0.5 B4:0.5 G4:0.5 D4:0.5 B3:0.5", bk: "Am Em F G" }, { n: "Close", seq: "C4:0.5 E4:0.5 G4:0.5 C5:0.5 E5:0.5 C5:0.5 G4:0.5 E4:0.5 C4+E4+G4+C5:4", bk: "C C" }] },

    { id: "g.canonmel", inst: "guitar", lv: 5, bpm: 66, tag: "Classical, Pachelbel", title: "Canon in D (single notes)",
      blurb: "The famous descending tune on the top strings. Key of D, so F sharp and C sharp appear.",
      tips: ["F sharp is the top string at fret 2. C sharp is the second string at fret 2.", "Keep the long notes ringing until the next one."],
      sec: [{ n: "The tune", seq: "1.2:2 1.0:2 2.3:2 2.2:2 2.0:2 3.2:2 2.0:2 2.2:2", bk: "D Bm G A" }, { n: "Moving on", seq: "1.2 1.0 2.3 2.2 2.0 3.2 2.0 2.2 1.2 1.0:0.5 1.2:0.5 1.0 2.3 2.2 2.0:0.5 2.2:0.5 2.0 2.2", bk: "D Bm G A" }] },
    { id: "g.openroad", inst: "guitar", lv: 5, bpm: 92, tag: "Original", title: "Open Road in G",
      blurb: "A chord piece with a bouncy pattern and a surprise Bm. Strum, pause, strum.",
      tips: ["Strum on beats one, two and four. Let beat three ring.", "Bm is a barre chord. Press firmly and look for the shape on screen."],
      sec: [{ n: "Set off", seq: "G:1 G:2 G:1 Em:1 Em:2 Em:1 C:1 C:2 C:1 D:1 D:2 D:1", bk: "G Em C D" }, { n: "The turn", seq: "Am:1 Am:2 Am:1 Bm:1 Bm:2 Bm:1 C:1 C:2 C:1 D:1 D:2 D:1", bk: "Am Bm C D" }, { n: "Home", seq: "G:1 G:2 G:1 D:1 D:2 D:1 Em:1 Em:2 Em:1 C:4", bk: "G D Em C" }] },
    { id: "g.shuffle", inst: "guitar", lv: 6, bpm: 92, tag: "Original", title: "Shuffle Night",
      blurb: "A twelve-bar blues with a gap in every bar. The rests are the groove.",
      tips: ["Strum, rest, strum, strum: count one, two, three, four and keep your arm moving.", "Learn where the chord changes: bar 5, bar 7, bar 9."],
      sec: [{ n: "Bars 1 to 4", seq: "E7:1 r:1 E7:1 E7:1 E7:1 r:1 E7:1 E7:1 E7:1 r:1 E7:1 E7:1 E7:1 r:1 E7:1 E7:1", bk: "E7 E7 E7 E7" }, { n: "Bars 5 to 8", seq: "A7:1 r:1 A7:1 A7:1 A7:1 r:1 A7:1 A7:1 E7:1 r:1 E7:1 E7:1 E7:1 r:1 E7:1 E7:1", bk: "A7 A7 E7 E7" }, { n: "Bars 9 to 12", seq: "B7:1 r:1 B7:1 B7:1 A7:1 r:1 A7:1 A7:1 E7:1 r:1 E7:1 E7:1 B7:1 r:1 B7:1 B7:1", bk: "B7 A7 E7 B7" }] },
    { id: "g.island", inst: "guitar", lv: 6, bpm: 80, tag: "Original", title: "Island Offbeat",
      blurb: "Reggae chops: play only on beats two and four, and let the band hold the beat.",
      tips: ["Count one, TWO, three, FOUR and strike only on the capitals.", "Keep chops short: lift your fingers right after the strum."],
      sec: [{ n: "Verse", seq: "r:1 Am:1 r:1 Am:1 r:1 Am:1 r:1 Am:1 r:1 Dm:1 r:1 Dm:1 r:1 Dm:1 r:1 Dm:1", bk: "Am Am Dm Dm" }, { n: "Chorus", seq: "r:1 G:1 r:1 G:1 r:1 C:1 r:1 C:1 r:1 Am:1 r:1 Am:1 r:1 Am:1 r:1 Am:1", bk: "G C Am Am" }] },
    { id: "g.boxsolo", inst: "guitar", lv: 7, bpm: 92, tag: "Original", title: "Box Solo",
      blurb: "A solo built on the A minor pentatonic box: a question, an answer and a fast run.",
      tips: ["Stay in the box: frets 5 to 8.", "The fast run uses alternate picking: down, up, down, up."],
      sec: [{ n: "Question", seq: "1.5 1.8 1.5 2.8 2.5 3.7 3.5:2 1.5 1.8 1.5 2.8 2.5 3.7 3.5:2", bk: "Am Am G G" }, { n: "Answer", seq: "3.7 3.5 3.7 2.8 2.5 2.8 2.5:2 1.8 1.5 2.8 2.5 3.7 3.5 5.5:2", bk: "Am Am G G" }, { n: "Fast run", seq: "1.5:0.5 1.8:0.5 1.5:0.5 2.8:0.5 2.5:0.5 2.8:0.5 2.5:0.5 3.7:0.5 3.5:0.5 3.7:0.5 3.5:0.5 4.7:0.5 4.5:0.5 4.7:0.5 4.5:0.5 5.7:0.5 5.5:4", bk: "Am Am Am" }] },
    { id: "g.autumn", inst: "guitar", lv: 7, bpm: 78, tag: "Original", title: "Autumn Chords",
      blurb: "Seventh chords that glide from one to the next. Warm and a little jazzy.",
      tips: ["Many of these chords share fingers. Look for the finger that stays.", "Play every chord cleanly before you worry about speed."],
      sec: [{ n: "Falling leaves", seq: "Am7:2 Am7:2 D7:2 D7:2 Gmaj7:2 Gmaj7:2 Cmaj7:4", bk: "Am7 D7 Gmaj7 Cmaj7" }, { n: "Fireside", seq: "Dm7:2 Dm7:2 G7:2 G7:2 Cmaj7:2 Cmaj7:2 Am7:4", bk: "Dm7 G7 Cmaj7 Am7" }] },
    { id: "g.finale", inst: "guitar", lv: 8, bpm: 88, tag: "Original", title: "Full Band Finale",
      blurb: "Five parts, twenty bars, chords with different patterns. Your guitar assessment piece.",
      tips: ["Plan the five parts: verse and chorus are the heart.", "Keep the beat steady through the bridge: it is the hardest part."],
      sec: [{ n: "Verse", seq: "G:1 G:2 G:1 D:1 D:2 D:1 Em:1 Em:2 Em:1 C:1 C:2 C:1", bk: "G D Em C" }, { n: "Chorus", seq: "C:4 G:4 D:4 Em:2 Em:2", bk: "C G D Em" }, { n: "Bridge", seq: "Am7:2 Am7:2 D7:2 D7:2 Bm:4 Bm:4", bk: "Am7 D7 Bm Bm" }, { n: "Last chorus", seq: "C:4 G:4 D:4 Em:2 Em:2", bk: "C G D Em" }, { n: "Outro", seq: "G:4 Gmaj7:4 C:4 G:4", bk: "G Gmaj7 C G" }] },
    { id: "g.stadium", inst: "guitar", lv: 8, bpm: 100, tag: "Original", title: "Stadium",
      blurb: "Power chords, chugs and gaps at speed. A rock piece to prove your control.",
      tips: ["Chug on the short ones and let the last chord ring.", "Mute the strings you are not playing."],
      sec: [{ n: "Riff", seq: "E5:1 E5:1 E5:1 r:1 A5:1 A5:1 A5:1 r:1 D5:1 D5:1 D5:1 r:1 E5:4", bk: "E A D E" }, { n: "Chorus", seq: "G5:2 G5:2 A5:2 A5:2 D5:2 D5:2 E5:4", bk: "G A D E" }, { n: "Riff again", seq: "A5:1 A5:1 A5:1 r:1 E5:1 E5:1 E5:1 r:1 G5:1 G5:1 G5:1 r:1 D5:2 D5:2", bk: "A E G D" }, { n: "Bridge", seq: "C5:4 C5:4 D5:4 D5:4", bk: "C C D D" }, { n: "Last riff", seq: "E5:1 E5:1 E5:1 r:1 A5:1 A5:1 A5:1 r:1 D5:1 D5:1 D5:1 r:1 E5:4", bk: "E A D E" }] }
    ,{ id: "p.waltz", inst: "piano", lv: 9, bpm: 112, bpb: 3, tag: "Original, 3/4", title: "Moonlit Waltz",
      blurb: "A waltz in A minor with a bass note and chords in the left hand and a singing tune above. Three beats to the bar.",
      tips: ["Count one-two-three. The bass lands on one, the chords on two and three.", "Four notes at once on some beats: curve your fingers and press together.", "Shape the phrase: lean into the first beat of each bar."],
      sec: [{ n: "Theme", seq: "A3+E5:1 E4+A4+C5:1 E4+A4+B4:1 D4+D5:1 F4+A4+C5:1 F4+A4+D5:1 E3+B4:1 G#4+B4+D5:1 G#4+B4+E5:1 A3+C5:1 E4+A4:2", bk: "Am Dm E Am" }, { n: "Bridge", seq: "C4+E5:1 E4+G4+C5:1 E4+G4+C5:1 G3+D5:1 D4+G4+B4:1 D4+G4+B4:1 A3+C5:1 E4+A4+C5:1 E4+A4+B4:1 E3+B4:1 G#4+B4+D5:1 G#4+B4+E5:1", bk: "C G Am E" }, { n: "Return", seq: "D4+D5:1 F4+A4+C5:1 F4+A4+D5:1 E3+B4:1 G#4+B4+D5:1 G#4+B4+E5:1 A3+C5:1 E4+A4+C5:1 E4+A4+E5:1 A3+A4+C5+E5:3", bk: "Dm E Am Am" }] },
    { id: "p.groove", inst: "piano", lv: 9, bpm: 96, tag: "Original, funk", title: "Sixteenth Street",
      blurb: "A funk-style groove in sixteenth notes, then a break of short stabs. Fast, exact and relentless.",
      tips: ["Sixteen notes to a bar: count one-e-and-a, two-e-and-a.", "Keep your wrist loose and let your fingers do the work.", "In the break, the rests are as important as the chords."],
      sec: [{ n: "Groove", seq: "A3+A4:0.25 C5:0.25 E5:0.25 C5:0.25 A4:0.25 C5:0.25 E5:0.25 D5:0.25 A3+C5:0.25 E5:0.25 G5:0.25 E5:0.25 D5:0.25 C5:0.25 A4:0.25 G4:0.25 A3+A4:0.25 C5:0.25 E5:0.25 C5:0.25 A4:0.25 C5:0.25 E5:0.25 D5:0.25 A3+C5:0.25 E5:0.25 G5:0.25 E5:0.25 E5:0.25 D5:0.25 C5:0.25 A4:0.25 D4+D5:0.25 F5:0.25 G5:0.25 F5:0.25 D5:0.25 F5:0.25 G5:0.25 G5:0.25 D4+F5:0.25 G5:0.25 G5:0.25 F5:0.25 D5:0.25 F5:0.25 A4:0.25 D5:0.25 A3+A4:0.25 C5:0.25 E5:0.25 C5:0.25 A4:0.25 C5:0.25 E5:0.25 C5:0.25 A3+A4+C5+E5:2", bk: "Am Am Dm Am" }, { n: "Break", seq: "A3+F4+A4+C5:0.75 r:0.25 A3+F4+A4+C5:0.75 r:0.25 A3+F4+A4+C5:0.5 r:0.5 F4+A4+C5:1 G3+G4+B4+D5:0.75 r:0.25 G3+G4+B4+D5:0.75 r:0.25 G3+G4+B4+D5:0.5 r:0.5 G4+B4+D5:1 A3+A4+C5+E5:0.75 r:0.25 A3+A4+C5+E5:0.75 r:0.25 A3+A4+C5+E5:0.5 r:0.5 A4+C5+E5:1 A3+A4+C5+E5:0.75 r:0.25 A3+A4+C5+E5:0.75 r:0.25 A3+A4+C5+E5:2", bk: "F G Am Am" }] },
    { id: "p.barca", inst: "piano", lv: 10, bpm: 144, bpb: 6, tag: "Original, 6/8", title: "Barcarolle by Lamplight",
      blurb: "A rocking 6/8 piece with a rolling left hand and a long melody on top. The kind of piece that shows control.",
      tips: ["Six pulses to the bar: feel it as two groups of three.", "The melody sits on pulses one and four. Everything else is the gentle roll.", "Keep the roll even and quiet so the tune sings."],
      sec: [{ n: "Theme", seq: "C4+E5:1 E4:1 G4:1 C4+D5:1 E4:1 G4:1 G3+D5:1 B3:1 D4:1 G3+B4:1 B3:1 D4:1 A3+C5:1 C4:1 E4:1 A3+B4:1 C4:1 E4:1 F3+A4:1 A3:1 C4:1 F3+G4:1 A3:1 C4:1", bk: "C G Am F" }, { n: "Rising", seq: "F3+C5:1 A3:1 C4:1 F3+A4:1 A3:1 C4:1 C4+E5:1 E4:1 G4:1 C4+D5:1 E4:1 G4:1 G3+B4:1 B3:1 D4:1 G3+D5:1 B3:1 D4:1 C4+E4+G4+C5:6", bk: "F C G C" }, { n: "Return", seq: "E3+B4:1 G3:1 B3:1 E3+G4:1 G3:1 B3:1 A3+E5:1 C4:1 E4:1 A3+C5:1 C4:1 E4:1 F3+C5:1 A3:1 C4:1 F3+A4:1 A3:1 C4:1 G3+D4+G4+B4:6", bk: "Em Am F G" }] },

    { id: "g.waltz", inst: "guitar", lv: 9, bpm: 120, bpb: 3, tag: "Original, 3/4", title: "Moonlit Waltz (fingerstyle)",
      blurb: "A fingerstyle waltz: a bass note then two higher notes, bar after bar. Three beats to the bar.",
      tips: ["Thumb on the bass strings, fingers on the high strings.", "Count one-two-three with the bass on one.", "Keep the chord shape held down for the whole bar."],
      sec: [{ n: "Theme", seq: "5.0:1 3.2:0.5 2.1:0.5 1.0:1 4.0:1 3.2:0.5 2.3:0.5 1.1:1 6.0:1 3.1:0.5 2.0:0.5 1.0:1 5.0:1 3.2:0.5 2.1:0.5 1.0:1", bk: "Am Dm E Am" }, { n: "Bridge", seq: "5.3:1 3.0:0.5 2.1:0.5 1.0:1 6.3:1 3.0:0.5 2.0:0.5 1.3:1 5.0:1 3.2:0.5 2.1:0.5 1.0:1 6.0:1 3.1:0.5 2.0:0.5 1.0:1", bk: "C G Am E" }, { n: "Return", seq: "4.0:1 3.2:0.5 2.3:0.5 1.1:1 6.0:1 3.1:0.5 2.0:0.5 1.0:1 5.0:1 3.2:0.5 2.1:0.5 1.0:1 5.0:3", bk: "Dm E Am Am" }] },
    { id: "g.funk", inst: "guitar", lv: 9, bpm: 96, tag: "Original, funk", title: "Sixteenth Funk",
      blurb: "Short, tight chord chops with gaps, sixteenth-note funk. Stay relaxed and keep the arm moving.",
      tips: ["Think of the strumming arm as a constant swing. You only hit on the marked beats.", "Cut each chop short with your fretting hand.", "Learn one bar and repeat it."],
      sec: [{ n: "Verse", seq: "Em7:0.5 Em7:0.25 r:0.25 Em7:0.5 r:0.5 Em7:0.25 Em7:0.25 r:0.5 Em7:1 Em7:0.5 Em7:0.25 r:0.25 Em7:0.5 r:0.5 Em7:0.25 Em7:0.25 r:0.5 Em7:1 Am7:0.5 Am7:0.25 r:0.25 Am7:0.5 r:0.5 Am7:0.25 Am7:0.25 r:0.5 Am7:1 Em7:0.5 Em7:0.25 r:0.25 Em7:0.5 r:0.5 Em7:0.25 Em7:0.25 r:0.5 Em7:1", bk: "Em7 Em7 Am7 Em7" }, { n: "Turn", seq: "Am7:0.5 Am7:0.25 r:0.25 Am7:0.5 r:0.5 Am7:0.25 Am7:0.25 r:0.5 Am7:1 D7:0.5 D7:0.25 r:0.25 D7:0.5 r:0.5 D7:0.25 D7:0.25 r:0.5 D7:1 Em7:0.5 Em7:0.25 r:0.25 Em7:0.5 r:0.5 Em7:0.25 Em7:0.25 r:0.5 Em7:1 Em7:0.5 r:0.5 Em7:0.5 r:0.5 Em7:2", bk: "Am7 D7 Em7 Em7" }] },
    { id: "g.barca", inst: "guitar", lv: 10, bpm: 138, bpb: 6, tag: "Original, 6/8", title: "Barcarolle (fingerstyle)",
      blurb: "A rolling 6/8 fingerstyle piece across four chords. Six steady pulses to the bar.",
      tips: ["Feel two groups of three in every bar.", "Hold each chord shape and let the notes ring into each other.", "Keep the thumb steady: it sets the pulse."],
      sec: [{ n: "Theme", seq: "5.3:1 3.0:1 2.1:1 1.0:1 2.1:1 3.0:1 6.3:1 4.0:1 3.0:1 2.0:1 3.0:1 4.0:1 5.0:1 3.2:1 2.1:1 1.0:1 2.1:1 3.2:1 6.1:1 3.2:1 2.1:1 1.1:1 2.1:1 3.2:1", bk: "C G Am F" }, { n: "Rising", seq: "6.1:1 3.2:1 2.1:1 1.1:1 2.1:1 3.2:1 5.3:1 3.0:1 2.1:1 1.0:1 2.1:1 3.0:1 6.3:1 4.0:1 3.0:1 2.0:1 3.0:1 4.0:1 5.3:6", bk: "F C G C" }, { n: "Return", seq: "6.0:1 4.2:1 3.0:1 2.0:1 3.0:1 4.2:1 5.0:1 3.2:1 2.1:1 1.0:1 2.1:1 3.2:1 6.1:1 3.2:1 2.1:1 1.1:1 2.1:1 3.2:1 6.3:6", bk: "Em Am F G" }] }
    ,{ id: "pc.pop", inst: "piano", lv: 9, bpm: 78, tag: "Chart", title: "Chart: Pop Ballad",
      blurb: "A lead sheet for a pop ballad. Accompany it from the chords alone, with the backing band.",
      tips: ["Know your triads in root position before you start.", "Look one chord ahead: the chart tells you what is coming."],
      chart: { pat: "whole", form: [{ n: "Verse", bars: ["C", "G", "Am", "F", "C", "G", "F", "G"] }, { n: "Chorus", bars: ["F", "C", "G", "Am", "F", "C", "G", "C"] }] } },
    { id: "pc.soul", inst: "piano", lv: 9, bpm: 84, tag: "Chart", title: "Chart: Soul Sevenths",
      blurb: "Seventh chords with a 3-3-2 push. Keep the rhythm and find every chord from the name.",
      tips: ["Seventh chords have four notes: stack thirds from the root.", "The 3-3-2 rhythm is: one-two-three, one-two-three, one-two."],
      chart: { pat: "332", form: [{ n: "Verse", bars: ["Cmaj7", "Am7", "Dm7", "G7", "Em7", "A7", "Dm7", "G7"] }, { n: "Chorus", bars: ["Fmaj7", "Em7", "Dm7", "G7", "Cmaj7", "A7", "Dm7|G7", "Cmaj7"] }] } },
    { id: "pc.blues", inst: "piano", lv: 10, bpm: 92, tag: "Chart", title: "Chart: Blues in A",
      blurb: "A twelve-bar blues chart with stabs. Know the form and the sevenths.",
      tips: ["A7, D7 and E7: A is I, D is IV and E is V.", "Stabs: hit on one, hit on three, hit on the and of three, hit on four."],
      chart: { pat: "stab", form: [{ n: "Bars 1 to 4", bars: ["A7", "A7", "A7", "A7"] }, { n: "Bars 5 to 8", bars: ["D7", "D7", "A7", "A7"] }, { n: "Bars 9 to 12", bars: ["E7", "D7", "A7", "E7"] }] } },
    { id: "pc.key", inst: "piano", lv: 10, bpm: 88, tag: "Chart", title: "Chart: Key Change",
      blurb: "A verse in C, a chorus that lifts to D, and a bar that changes chords half way. Read ahead.",
      tips: ["The key change happens at the chorus. Every chord moves up a step.", "Where two chords share a bar, give each two beats."],
      chart: { pat: "332", form: [{ n: "Verse in C", bars: ["C", "Am", "F", "G", "C", "Am", "F|G", "C"] }, { n: "Chorus in D", bars: ["D", "Bm", "G", "A", "D", "Bm", "G|A", "D"] }] } },
    { id: "gc.pop", inst: "guitar", lv: 9, bpm: 78, tag: "Chart", title: "Chart: Pop Ballad",
      blurb: "A lead sheet for a pop ballad. Accompany it from the chords alone, with the backing band.",
      tips: ["Strum once on each chord and change on time.", "Look one chord ahead: the chart tells you what is coming."],
      chart: { pat: "whole", form: [{ n: "Verse", bars: ["C", "G", "Am", "F", "C", "G", "F", "G"] }, { n: "Chorus", bars: ["F", "C", "G", "Am", "F", "C", "G", "C"] }] } },
    { id: "gc.soul", inst: "guitar", lv: 9, bpm: 84, tag: "Chart", title: "Chart: Soul Sevenths",
      blurb: "Seventh chords with a 3-3-2 push. Keep the rhythm and find every shape from the name.",
      tips: ["Many seventh shapes are small changes to the chord you know.", "The 3-3-2 rhythm is: one-two-three, one-two-three, one-two."],
      chart: { pat: "332", form: [{ n: "Verse", bars: ["Cmaj7", "Am7", "Dm7", "G7", "Em7", "A7", "Dm7", "G7"] }, { n: "Chorus", bars: ["Fmaj7", "Em7", "Dm7", "G7", "Cmaj7", "A7", "Dm7|G7", "Cmaj7"] }] } },
    { id: "gc.blues", inst: "guitar", lv: 10, bpm: 92, tag: "Chart", title: "Chart: Blues in A",
      blurb: "A twelve-bar blues chart with stabs. Know the form and the sevenths.",
      tips: ["A7, D7 and E7: A is I, D is IV and E is V.", "Stabs: hit on one, hit on three, hit on the and of three, hit on four."],
      chart: { pat: "stab", form: [{ n: "Bars 1 to 4", bars: ["A7", "A7", "A7", "A7"] }, { n: "Bars 5 to 8", bars: ["D7", "D7", "A7", "A7"] }, { n: "Bars 9 to 12", bars: ["E7", "D7", "A7", "E7"] }] } },
    { id: "gc.key", inst: "guitar", lv: 10, bpm: 88, tag: "Chart", title: "Chart: Key Change",
      blurb: "A verse in C, a chorus that lifts to D, and a bar that changes chords half way. Read ahead.",
      tips: ["The key change happens at the chorus. Every chord moves up a step.", "Where two chords share a bar, give each two beats."],
      chart: { pat: "332", form: [{ n: "Verse in C", bars: ["C", "Am", "F", "G", "C", "Am", "F|G", "C"] }, { n: "Chorus in D", bars: ["D", "Bm", "G", "A", "D", "Bm", "G|A", "D"] }] } }
    ,{ id: "pc.folk", inst: "piano", lv: 9, bpm: 100, tag: "Chart", title: "Chart: Folk Rock in G",
      blurb: "A driving folk-rock chart. Four chords, a chorus that starts on the IV, and no room to hesitate.",
      tips: ["G, D, Em and C are the four chords of this song. Learn the order, then the feel.","The chorus starts on C. Look ahead one bar so the change is on time."],
      chart: { pat: "332", form: [{ n: "Verse", bars: ["G","D","Em","C","G","D","C","G"] },{ n: "Chorus", bars: ["C","G","D","Em","C","G","D","D"] }] } }
    ,{ id: "pc.gospel", inst: "piano", lv: 10, bpm: 86, tag: "Chart", title: "Chart: Gospel Turnaround",
      blurb: "A gospel-style chart with the sad minor IV chord and a turnaround. The Fm is the colour of the whole piece.",
      tips: ["F to Fm is one note moving. Hear how it darkens the sound.","The turnaround at the end of each part (A7, Dm7, G7) pulls you back to the start."],
      chart: { pat: "332", form: [{ n: "Verse", bars: ["C","C7","F","Fm","C","G7","C","G7"] },{ n: "Chorus", bars: ["F","C","Dm7","G7","C","A7","Dm7","G7"] }] } }
    ,{ id: "pc.minor", inst: "piano", lv: 10, bpm: 92, tag: "Chart", title: "Chart: Minor Turn",
      blurb: "A minor-key chart that uses sevenths and a major chord borrowed from outside the key. Read every symbol.",
      tips: ["Am, Am7, Dm7, G7 then Cmaj7 and Fmaj7: the chords walk down a ladder.","Bb is a colour chord. Expect it and place it on the beat."],
      chart: { pat: "332", form: [{ n: "Verse", bars: ["Am","Am7","Dm7","G7","Cmaj7","Fmaj7","E7","Am"] },{ n: "Chorus", bars: ["Dm7","G7","Cmaj7","Fmaj7","Bb","E7","Am","E7"] }] } }
    ,{ id: "pc.lift", inst: "piano", lv: 10, bpm: 90, tag: "Chart", title: "Chart: Step Up",
      blurb: "A verse in G whose chorus lifts to A. Every chord moves up a step, and two bars share chords.",
      tips: ["The key change is a plain move up a step. G becomes A, Em becomes F#m, C becomes D, D becomes E.","In the shared bars, give each chord two beats."],
      chart: { pat: "332", form: [{ n: "Verse in G", bars: ["G","Em","C","D","G","Em","C|D","G"] },{ n: "Chorus in A", bars: ["A","F#m","D","E","A","F#m","D|E","A"] }] } }
    ,{ id: "gc.folk", inst: "guitar", lv: 9, bpm: 100, tag: "Chart", title: "Chart: Folk Rock in G",
      blurb: "A driving folk-rock chart. Four chords, a chorus that starts on the IV, and no room to hesitate.",
      tips: ["G, D, Em and C are the four chords of this song. Learn the order, then the feel.","The chorus starts on C. Look ahead one bar so the change is on time."],
      chart: { pat: "332", form: [{ n: "Verse", bars: ["G","D","Em","C","G","D","C","G"] },{ n: "Chorus", bars: ["C","G","D","Em","C","G","D","D"] }] } }
    ,{ id: "gc.gospel", inst: "guitar", lv: 10, bpm: 86, tag: "Chart", title: "Chart: Gospel Turnaround",
      blurb: "A gospel-style chart with the sad minor IV chord and a turnaround. The Fm is the colour of the whole piece.",
      tips: ["F to Fm is one note moving. Hear how it darkens the sound.","The turnaround at the end of each part (A7, Dm7, G7) pulls you back to the start."],
      chart: { pat: "332", form: [{ n: "Verse", bars: ["C","C7","F","Fm","C","G7","C","G7"] },{ n: "Chorus", bars: ["F","C","Dm7","G7","C","A7","Dm7","G7"] }] } }
    ,{ id: "gc.minor", inst: "guitar", lv: 10, bpm: 92, tag: "Chart", title: "Chart: Minor Turn",
      blurb: "A minor-key chart that uses sevenths and a major chord borrowed from outside the key. Read every symbol.",
      tips: ["Am, Am7, Dm7, G7 then Cmaj7 and Fmaj7: the chords walk down a ladder.","Bb is a colour chord. Expect it and place it on the beat."],
      chart: { pat: "332", form: [{ n: "Verse", bars: ["Am","Am7","Dm7","G7","Cmaj7","Fmaj7","E7","Am"] },{ n: "Chorus", bars: ["Dm7","G7","Cmaj7","Fmaj7","Bb","E7","Am","E7"] }] } }
    ,{ id: "gc.lift", inst: "guitar", lv: 10, bpm: 90, tag: "Chart", title: "Chart: Step Up",
      blurb: "A verse in G whose chorus lifts to A. Every chord moves up a step, and two bars share chords.",
      tips: ["The key change is a plain move up a step. G becomes A, Em becomes F#m, C becomes D, D becomes E.","In the shared bars, give each chord two beats."],
      chart: { pat: "332", form: [{ n: "Verse in G", bars: ["G","Em","C","D","G","Em","C|D","G"] },{ n: "Chorus in A", bars: ["A","F#m","D","E","A","F#m","D|E","A"] }] } }
    ,{ id: "p.strut", inst: "piano", lv: 10, bpm: 112, tag: "Original, ragtime", title: "Lamplight Strut",
      blurb: "An original ragtime-style piece: an oom-pah left hand with a syncopated tune above. Steady hands, bouncing rhythm.",
      tips: ["Left hand is a bass note, then a chord, then a bass note, then a chord. Keep it like a metronome.", "The tune lands between the beats. Count one-and-two-and and play the tune on the ands.", "Four notes on a beat are four fingers pressing together. Curve your fingers."],
      sec: [{ n: "Strut", seq: "C4+E5:0.5 G5:0.5 E4+G4+E5:0.5 C5:0.5 C4+E5:0.5 G5:0.5 E4+G4+C5:1 C4+D5:0.5 E5:0.5 E4+G4+C5:0.5 A4:0.5 C4+G4:1 E4+G4:1 D4+F5:0.5 D5:0.5 F4+B4+D5:0.5 G5:0.5 D4+F5:0.5 D5:0.5 F4+B4+D5:1 C4+E5:1 E4+G4+C5:1 C4+G4+E5:2", bk: "C C G7 C" }, { n: "Climb", seq: "F4+A5:0.5 F5:0.5 A4+C5+F5:0.5 C5:0.5 F4+A4:0.5 C5:0.5 A4+C5+F5:1 C4+G5:0.5 E5:0.5 E4+G4+C5:0.5 G4:0.5 C4+E5:0.5 G5:0.5 E4+G4+C5+E5:1 D4+B4:0.5 D5:0.5 F4+B4+D5:0.5 B4:0.5 D4+G4:0.5 B4:0.5 F4+B4+D5:1 C4+C5:1 E4+G4:0.5 E4+G4:0.5 C4+E4+G4+C5:2", bk: "F C G7 C" }] }
    ,{ id: "g.study", inst: "guitar", lv: 10, bpm: 100, tag: "Original, fingerstyle", title: "Arpeggio Study in A minor",
      blurb: "A classical-style fingerstyle study: eight even notes in every bar, a different chord shape under each. It rewards patience and a relaxed hand.",
      tips: ["The thumb plays the bass note on the beat. The other fingers take the higher strings.", "Keep every note even. Slow and clean beats fast and rough.", "Hold the whole chord shape down for the whole bar so the notes ring together."],
      sec: [{ n: "Theme", seq: "5.0:0.5 3.2:0.5 2.1:0.5 1.0:0.5 2.1:0.5 3.2:0.5 2.1:0.5 1.0:0.5 4.0:0.5 3.2:0.5 2.3:0.5 1.1:0.5 2.3:0.5 3.2:0.5 2.3:0.5 1.1:0.5 6.0:0.5 4.2:0.5 3.1:0.5 2.0:0.5 1.0:0.5 2.0:0.5 3.1:0.5 2.0:0.5 5.0:0.5 3.2:0.5 2.1:0.5 1.0:0.5 2.1:0.5 3.2:0.5 2.1:0.5 1.0:0.5", bk: "Am Dm E Am" }, { n: "Turn", seq: "5.3:0.5 3.0:0.5 2.1:0.5 1.0:0.5 2.1:0.5 3.0:0.5 2.1:0.5 1.0:0.5 6.3:0.5 4.0:0.5 3.0:0.5 2.0:0.5 1.3:0.5 2.0:0.5 3.0:0.5 2.0:0.5 4.0:0.5 3.2:0.5 2.3:0.5 1.1:0.5 2.3:0.5 3.2:0.5 2.3:0.5 1.1:0.5 6.0:0.5 4.2:0.5 3.1:0.5 2.0:0.5 1.0:0.5 2.0:0.5 3.1:0.5 2.0:0.5", bk: "C G Dm E" }, { n: "Return", seq: "5.0:0.5 3.2:0.5 2.1:0.5 1.0:0.5 2.1:0.5 3.2:0.5 2.1:0.5 1.0:0.5 4.0:0.5 3.2:0.5 2.3:0.5 1.1:0.5 2.3:0.5 3.2:0.5 2.3:0.5 1.1:0.5 6.0:0.5 4.2:0.5 3.1:0.5 2.0:0.5 1.0:0.5 2.0:0.5 3.1:0.5 2.0:0.5 5.0:4", bk: "Am Dm E Am" }] }
  ];

  var SONGS = [], SG_BY = {}, SG = { inst: null, cur: null, bk: true, queue: [], qi: 0, listening: false }, SGP = {};
  try { SGP = JSON.parse(localStorage.getItem("yobeat-songs") || "{}") || {}; } catch (e) { SGP = {}; }
  try { SG.bk = localStorage.getItem("yobeat-bk") !== "0"; } catch (e) {}
  function sgSave() { try { localStorage.setItem("yobeat-songs", JSON.stringify(SGP)); } catch (e) {} }

  /* ---- Chart songs: only the chords are given. The player must know the notes (piano) or the shapes (guitar). ---- */
  var SG_PAT = { whole: [[4, 1]], "332": [[1.5, 1], [1.5, 1], [1, 1]], stab: [[1, 1], [1, 0], [0.5, 1], [0.5, 0], [1, 1]] };
  function sgNoteName(m) { return NOTE_NAMES[m % 12] + (Math.floor(m / 12) - 1); }
  /* Root position, root as the lowest note, nearest at or above the G below middle C. */
  function sgVoice(name) {
    var c = tChord(name), cur, out, k, n;
    if (!c) return null;
    cur = 55 + (((c.root - 55) % 12) + 12) % 12; out = [cur];
    for (k = 1; k < c.pcs.length; k++) { n = cur + 1; while (n % 12 !== c.pcs[k] % 12) n++; cur = n; out.push(n); }
    return out;
  }
  function sgChartExpand(src) {
    var inst = src.inst, bp = src.bpb || 4, secs = [];
    src.chart.form.forEach(function (f) {
      var toks = [], bk = [], names = {}, b = 0;
      f.bars.forEach(function (bar) {
        var parts = bar.split("|"), slot = bp / parts.length;
        bk.push(bar);
        parts.forEach(function (ch) {
          var pat = parts.length === 1 && slot === 4 ? SG_PAT[src.chart.pat || "whole"] : [[slot, 1]];
          pat.forEach(function (h) {
            if (!h[1]) { toks.push("r:" + h[0]); }
            else {
              var v = inst === "piano" ? sgVoice(ch) : null;
              toks.push((v ? v.map(sgNoteName).join("+") : ch) + ":" + h[0]);
              names[String(Math.round(b * 1000))] = ch;
            }
            b += h[0];
          });
        });
      });
      secs.push({ n: f.n, seq: toks.join(" "), bk: bk.join(" "), names: names });
    });
    return secs;
  }
  function sgBuild(src) {
    if (src.chart) src.sec = sgChartExpand(src);
    var errs = [], off = 0, ev = [], bk = [], secs = [], bp = src.bpb || 4;
    src.sec.forEach(function (s) {
      var type = src.inst === "piano" ? "melody" : (/^\d\./.test(s.seq) ? "tab" : "chords"), e = [], rel = tSeq(src.inst, type, s.seq, e, 110);
      if (!rel.length) { errs.push(src.id + " " + s.n + ": " + (e[0] || "invalid")); return; }
      var len = Math.ceil(rel.reduce(function (m, x) { return Math.max(m, x.b + x.d); }, 0) / bp - 1e-9) * bp, bars = len / bp, chs = s.bk.split(" ");
      while (chs.length < bars) chs.push(chs[chs.length - 1]);
      chs = chs.slice(0, bars);
      secs.push({ n: s.n, start: off, len: len, bars: bars, ev: rel, bk: chs });
      if (s.names) {
        var seen = {};
        rel.forEach(function (x) {
          var nm = s.names[String(Math.round(x.b * 1000))], k2 = String(Math.round(x.b * 1000));
          if (nm) { if (seen[k2]) x.hide = true; else { seen[k2] = 1; x.label = nm; } }
        });
      }
      rel.forEach(function (x) { ev.push({ b: x.b + off, d: x.d, kind: x.kind, key: x.key, label: x.label, hide: !!x.hide }); });
      bk = bk.concat(chs);
      off += len;
    });
    if (errs.length) return { err: errs };
    return { id: src.id, inst: src.inst, lv: src.lv, bpm: src.bpm, tag: src.tag, title: src.title, blurb: src.blurb, tips: src.tips, secs: secs, ev: ev, bk: bk, bars: off / bp, bpb: bp, chart: src.chart ? src.chart : null };
  }
  SG_SRC.forEach(function (s, n) { var r = sgBuild(s); r.n = n; if (r.err) { if (window.console) console.warn(r.err.join("; ")); } else { SONGS.push(r); SG_BY[r.id] = r; } });
  SONGS.sort(function (a, b) { return a.inst === b.inst ? a.lv - b.lv || a.n - b.n : a.n - b.n; });
  function sgPass(song) { return song.lv <= 4 ? 0.7 : song.lv <= 6 ? 0.75 : song.lv <= 8 ? 0.8 : song.lv === 9 ? 0.85 : 0.88; }
  function sgGold(song) { return Math.max(0.9, sgPass(song) + 0.05); }
  var SG_PRO = { 9: "Pro I: session ready", 10: "Pro II: stage ready" };
  function sgLvTitle(inst, L) { return L <= 8 ? CUR[inst][L - 1].title : SG_PRO[L]; }
  function sgPassed(id) { return (lsStars["song:" + id] || 0) >= 2; }
  function sgPctFmt(id) { return SGP[id] ? Math.round(SGP[id].best * 100) + "%" : ""; }

  /* ---- Backing band: a soft bass line and a light drum kit, made from oscillators and noise ---- */
  var SG_PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  function sgRoot(ch) { var m = /^([A-G])([#b]?)/.exec(ch || "C"); return m ? (SG_PC[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0) + 12) % 12 : 0; }
  function sgBass(t, midi, dur) {
    var o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
    o.type = "triangle"; o.frequency.value = midiFreq(midi);
    f.type = "lowpass"; f.frequency.value = 520;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.34, t + 0.015); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(f); f.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.05);
  }
  function sgKick(t) {
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.22);
  }
  function sgNoiseHit(t, type, freq, peak, dur) {
    var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf; f.type = type; f.frequency.value = freq;
    g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(master); s.start(t, Math.random() * 0.4); s.stop(t + dur + 0.02);
  }
  /* One beat of backing. beat counts from the first bar of the song (or of the practice slice). */
  function sgBeat(bkBars, beat, t, spb, bpb) {
    var bp = bpb || 4, bar = Math.floor(beat / bp), bt = beat % bp, ch = bkBars[bar];
    if (!ch) return;
    if (ch.indexOf("|") >= 0) { var pp = ch.split("|"); ch = bt < bp / 2 ? pp[0] : pp[1]; }
    var root = 36 + sgRoot(ch);
    if (bp === 3) {
      if (bt === 0) { sgBass(t, root, spb * 1.8); sgKick(t); }
      else sgNoiseHit(t, "highpass", 1800, 0.12, 0.09);
    } else if (bp === 6) {
      if (bt === 0) { sgBass(t, root, spb * 2.6); sgKick(t); }
      else if (bt === 3) { sgBass(t, root + 7, spb * 2.4); sgNoiseHit(t, "highpass", 1800, 0.2, 0.13); }
    } else {
      if (bt === 0) sgBass(t, root, spb * 1.6);
      else if (bt === 2) sgBass(t, root + 7, spb * 1.4);
      else if (bt === 3) sgBass(t + spb * 0.5, root + 12, spb * 0.4);
      if (bt === 0 || bt === 2) sgKick(t);
      else sgNoiseHit(t, "highpass", 1800, 0.22, 0.13);
    }
    sgNoiseHit(t, "highpass", 7000, bp === 6 ? 0.05 : 0.07, 0.04);
    if (bp !== 6) sgNoiseHit(t + spb / 2, "highpass", 7000, 0.04, 0.03);
  }

  /* ---- Listen: the whole song, or one section, with the band ---- */
  function sgPlayEv(inst, ev, bpm, t0) {
    var spb = 60 / bpm;
    ev.forEach(function (e) {
      var t = t0 + e.b * spb;
      if (e.kind === "n") playMidi(e.key, t, Math.max(0.25, e.d * spb * 0.95), 0.8);
      else if (e.kind === "f") { var q = e.key.split("-"); playMidi(G_LOW[Number(q[0])] + Number(q[1]), t, Math.max(0.3, e.d * spb * 0.95), 0.8); }
      else G_LIB[e.key].forEach(function (f, k) { if (f >= 0) playMidi(G_LOW[k] + f, t + k * 0.028, Math.max(1.2, e.d * spb * 0.9), 0.75); });
    });
  }
  function sgListen(song, k) {
    initAudio(); lrnVoice(song.inst);
    var sec = k === undefined ? null : song.secs[k], ev = sec ? sec.ev : song.ev, bks = sec ? sec.bk : song.bk, beats = (sec ? sec.len : song.bars * song.bpb), t0 = ctx.currentTime + 0.2, spb = 60 / song.bpm, i;
    sgPlayEv(song.inst, ev, song.bpm, t0);
    if (SG.bk) for (i = 0; i < beats; i++) sgBeat(bks, i, t0 + i * spb, spb, song.bpb);
    SG.listening = true; sgRender();
    clearTimeout(SG.lt);
    SG.lt = setTimeout(function () { SG.listening = false; sgRender(); }, (beats * spb + 1.2) * 1000);
  }

  /* ---- Items for the lesson player ---- */
  function sgSongItem(song) {
    return { id: "song:" + song.id, inst: song.inst, name: song.title, level: "Song · Level " + song.lv, bpm: song.bpm, ev: song.ev, song: { id: song.id, perform: true, bkBars: song.bk, bpb: song.bpb, chart: !!song.chart } };
  }
  function sgSecItem(song, k) {
    var s = song.secs[k];
    return { id: "song:" + song.id + ":" + k, inst: song.inst, name: song.title + " · " + s.n, level: "Song · Level " + song.lv, bpm: song.bpm, ev: s.ev, song: { id: song.id, k: k, bkBars: s.bk, bpb: song.bpb, chart: !!song.chart } };
  }
  function sgFixItem(song, a, b) {
    var lo = a * song.bpb, hi = (b + 1) * song.bpb, ev = song.ev.filter(function (e) { return e.b >= lo - 1e-6 && e.b < hi - 1e-6; }).map(function (e) { return { b: e.b - lo, d: e.d, kind: e.kind, key: e.key, label: e.label }; });
    return { id: "song:" + song.id + ":fix", inst: song.inst, name: "Fix " + (a === b ? "bar " + (a + 1) : "bars " + (a + 1) + " to " + (b + 1)), level: "Slow practice · " + song.title, bpm: Math.max(40, Math.round(song.bpm * 0.75)), ev: ev, song: { id: song.id, fix: true, bkBars: song.bk.slice(a, b + 1), bpb: song.bpb, chart: !!song.chart } };
  }
  function sgOpenSection(song, k) { LS.mode = "wait"; lsOpen(sgSecItem(song, k)); }
  function sgOpenPerform(song, inExam) { if (!inExam) SG.ex = null; LS.mode = "time"; lsOpen(sgSongItem(song)); }
  function sgOpenFix(song, i) {
    SG.qi = i;
    var r = SG.queue[i];
    LS.mode = "wait";
    lsOpen(sgFixItem(song, r[0], r[1]));
    lsEl.prog.textContent = "Listen first, then play it";
    setTimeout(function () { if (LS.on && LS.state === "ready") lsHear(); }, 800);
  }

  /* ---- Marking, called by the lesson player when a song item finishes ---- */
  function sgScore(e) { return e.state === "perfect" ? 1 : e.state === "good" ? 0.7 : e.state === "ok" ? 0.4 : 0; }
  function sgRanges(bars) {
    var out = [];
    bars.forEach(function (b) {
      var last = out[out.length - 1];
      if (last && b - last[1] <= 1 && last[1] - last[0] < 2) last[1] = b; else out.push([b, b]);
    });
    return out;
  }
  function sgRangeText(r) { return r[0] === r[1] ? "bar " + (r[0] + 1) : "bars " + (r[0] + 1) + " to " + (r[1] + 1); }
  function songAfter(l) {
    if (typeof acadMark === "function") acadMark("s");
    var sg = l.song, song = sg && SG_BY[sg.id];
    if (!song) return null;
    var out = { mark: false, coach: "", next: null, nextLabel: "" }, i;
    lsEl.retry.hidden = false;
    if (sg.fix) {
      if (SG.qi + 1 < SG.queue.length) { out.next = function () { sgOpenFix(song, SG.qi + 1); }; out.nextLabel = "Next weak spot"; }
      else { out.next = function () { sgOpenPerform(song); }; out.nextLabel = "Play the whole song"; }
      out.coach = "Good. Play it a few times until it feels easy, then try the whole song again.";
      return out;
    }
    if (sg.k !== undefined) {
      if (sg.k + 1 < song.secs.length) { out.next = function () { sgOpenSection(song, sg.k + 1); }; out.nextLabel = "Next section"; }
      else { out.next = function () { sgOpenPerform(song); }; out.nextLabel = "Perform the song"; }
      out.coach = "Switch to Keep time when you can play it with no mistakes, then perform the whole song.";
      return out;
    }
    if (!sg.perform || LS.mode !== "time") return out;
    var bars = {}, acc = 0, n = LS.events.length;
    LS.events.forEach(function (e) {
      var bi = Math.floor((e.b + 1e-6) / song.bpb), o = bars[bi] || (bars[bi] = { n: 0, s: 0, miss: 0, early: 0, late: 0 }), s = sgScore(e);
      o.n++; o.s += s; acc += s;
      if (e.state === "miss") o.miss++;
      else if (e.state === "ok") { if (e.dt < 0) o.early++; else o.late++; }
    });
    acc /= n;
    var weak = [], lines = [];
    Object.keys(bars).map(Number).sort(function (a, b) { return a - b; }).forEach(function (bi) {
      var o = bars[bi], w = (LS.wb && LS.wb[bi]) || 0;
      o.wrong = w;
      if (o.s / o.n < 0.8 || w >= 2) {
        weak.push(bi);
        var why = [];
        if (o.miss) why.push("missed " + o.miss + (o.miss === 1 ? " note" : " notes"));
        if (o.early > o.late && o.early) why.push("played early");
        else if (o.late) why.push("played late");
        if (w >= 2) why.push(w + " wrong taps");
        lines.push("Bar " + (bi + 1) + ": " + (why.join(", ") || "timing was off") + ".");
      }
    });
    var thr = sgPass(song), gold = sgGold(song), stars = acc >= gold ? 3 : acc >= thr ? 2 : acc >= thr * 0.57 ? 1 : 0, pct = Math.floor(acc * 100);
    var p = SGP[sg.id] || { best: 0, tries: 0 };
    p.tries++; p.best = Math.max(p.best, acc); SGP[sg.id] = p; sgSave();
    out.mark = true; out.stars = stars;
    out.title = stars === 3 ? "Gold! " + pct + "%" : stars === 2 ? "Passed: " + pct + "%" : stars === 1 ? "Close: " + pct + "%" : "Not yet: " + pct + "%";
    out.detail = "Pass mark " + Math.round(thr * 100) + "%, gold " + Math.round(gold * 100) + "%. " + (weak.length ? weak.length + (weak.length === 1 ? " bar needs" : " bars need") + " work." : stars >= 2 ? "Every bar was solid." : "Keep the beat steady.");
    out.coach = lines.slice(0, 3).join(" ");
    if (!lines.length) out.coach = stars >= 2 ? "Clean playing all the way through." : "Your timing drifted a little. Try the sections again in Wait mode, then perform.";
    var ex = SG.ex;
    if (ex && ex.inst === song.inst && ex.lv === song.lv && ex.queue[ex.i] === song.id) {
      ex.results.push({ id: song.id, pct: pct, ok: stars >= 2 });
      out.coach = (stars >= 2 ? "Passed. " : "Below the pass mark. ") + lines.slice(0, 2).join(" ");
      if (ex.i + 1 < ex.queue.length) { out.next = function () { ex.i++; sgOpenPerform(SG_BY[ex.queue[ex.i]], true); }; out.nextLabel = "Next exam piece"; }
      else if (ex.needEar) { out.next = function () { earStart(ex.inst, ex.lv >= 10 ? "p2" : "p1", "exam", function (res) { ex.ear = res; var fin = function () { sgExamFinish(ex); showView("songs"); sgOpenExamView(ex.inst, ex.lv); }; if (ex.needCmp) cmpStart(ex.inst, "exam", function (r) { ex.cmp = r; fin(); }); else fin(); }); }; out.nextLabel = "Ear and skills check"; }
      else { sgExamFinish(ex); out.next = function () { showView("songs"); sgOpenExamView(ex.inst, ex.lv); }; out.nextLabel = "See your result"; }
      lsEl.retry.hidden = true;
      return out;
    }
    if (weak.length) {
      SG.queue = sgRanges(weak);
      out.next = function () { sgOpenFix(song, 0); };
      out.nextLabel = stars >= 2 ? "Polish " + sgRangeText(SG.queue[0]) : "Fix " + sgRangeText(SG.queue[0]);
      out.coach += " Tap the button and I will play it for you, then you try it slowly.";
    } else if (stars >= 2) {
      var nx = SONGS.filter(function (s) { return s.inst === song.inst && !sgPassed(s.id) && s.id !== song.id; })[0];
      if (nx) { out.next = function () { showView("songs"); sgOpen(nx.id); }; out.nextLabel = "Next song: " + nx.title; }
    }
    return out;
  }

  /* ---- Songs tab ---- */
    function sgSongStars(id) { return lsStars["song:" + id] || 0; }
  function sgRenderList() {
    var inst = SG.inst || STU.inst || "piano", list = $id("sg-list"), done = 0, all = SONGS.filter(function (s) { return s.inst === inst; });
    list.innerHTML = "";
    all.forEach(function (s) { if (sgPassed(s.id)) done++; });
    $id("sg-sub").textContent = done + " of " + all.length + " songs passed. Play them all on the on-screen " + (inst === "piano" ? "piano" : "guitar") + ".";
    Array.prototype.forEach.call($id("sg-inst").children, function (c) { c.setAttribute("aria-pressed", c.getAttribute("data-i") === inst ? "true" : "false"); });
    var lvls = [];
    all.forEach(function (s) { if (lvls.indexOf(s.lv) < 0) lvls.push(s.lv); });
    lvls.forEach(function (L) {
      list.appendChild(mk("h3", "sg-lv", "Level " + L + " · " + sgLvTitle(inst, L)));
      var group = all.filter(function (s) { return s.lv === L; });
      group.forEach(function (s) {
        var b = mk("button", "skill"), ic = mk("span", "sico" + (sgPassed(s.id) ? " done" : ""), sgPassed(s.id) ? "\u2713" : "\u266A"), tx = mk("span", "stx"), st = sgSongStars(s.id);
        tx.appendChild(mk("strong", "", s.title));
        tx.appendChild(mk("small", "", s.tag + " \u00B7 " + s.secs.length + " parts \u00B7 " + s.bars + " bars" + (SGP[s.id] ? " \u00B7 best " + sgPctFmt(s.id) : "")));
        b.appendChild(ic); b.appendChild(tx); b.appendChild(mk("span", "sg-st", starsText(st)));
        b.addEventListener("click", function () { sgOpen(s.id); });
        list.appendChild(b);
      });
      var rec = SGE[sgExKey(inst, L)], eb = mk("button", "skill sg-exam"), ei = mk("span", "sico" + (rec && rec.pass ? " done" : ""), rec && rec.pass ? "\u2713" : "\u2605"), et = mk("span", "stx");
      et.appendChild(mk("strong", "", "Level " + L + " exam"));
      et.appendChild(mk("small", "", rec && rec.pass ? "Passed \u00B7 " + Math.round(rec.avg) + "% \u00B7 view your certificate" : "Perform all " + group.length + " pieces once" + (L >= 9 ? ", then pass the ear and skills check," : "") + " to earn your certificate"));
      eb.appendChild(ei); eb.appendChild(et);
      eb.addEventListener("click", function () { sgOpenExamView(inst, L); });
      list.appendChild(eb);
    });
    if (typeof earRenderCards === "function") earRenderCards(list, inst);
  }
  function sgOpen(id) {
    SG.cur = id; SG.view = null;
    $id("song-sheet").hidden = false;
    document.body.classList.add("sheet-open");
    sgRender();
    $id("sg-body").scrollTop = 0;
  }
  function sgRender() {
    var sh = $id("song-sheet");
    if (sh.hidden) return;
    if (SG.view) { sgRenderExam(); return; }
    if (!SG.cur) return;
    $id("sg-listen").hidden = false; $id("sg-play").textContent = "Perform";
    var song = SG_BY[SG.cur], body = $id("sg-body"), st = sgSongStars(song.id);
    $id("sg-meta").textContent = (song.inst === "piano" ? "Piano" : "Guitar") + " · Level " + song.lv + " · " + song.tag;
    $id("sg-title").textContent = song.title;
    body.innerHTML = "";
    body.appendChild(mk("p", "sg-blurb", song.blurb));
    if (song.chart) {
      var ch = mk("div", "sg-chart");
      song.chart.form.forEach(function (f) {
        ch.appendChild(mk("h4", "sg-cs", f.n));
        var g = mk("div", "sg-bars");
        f.bars.forEach(function (b) { g.appendChild(mk("span", "sg-bar", b.split("|").join("  "))); });
        ch.appendChild(g);
      });
      body.appendChild(ch);
      body.appendChild(mk("p", "sg-p", song.inst === "piano" ? "Only the chords are shown. Play each chord in root position: the root is the lowest note, starting at or just above the G below middle C. Use Learn to see the notes light up, then Perform without them." : "Only the chords are shown. Tap the right chord on time. Use Learn to practise with the chords lit, then Perform without them."));
    }
    var res = mk("div", "sg-res");
    res.appendChild(mk("span", "sg-bigst", starsText(st)));
    res.appendChild(mk("span", "", SGP[song.id] ? "Best " + sgPctFmt(song.id) + " after " + SGP[song.id].tries + (SGP[song.id].tries === 1 ? " try" : " tries") + (sgPassed(song.id) ? ". Passed." : ". Pass mark is " + Math.round(sgPass(song) * 100) + "%.") : "Not played yet. Pass mark " + Math.round(sgPass(song) * 100) + "%, gold " + Math.round(sgGold(song) * 100) + "%."));
    body.appendChild(res);
    var bkc = mk("button", "chip", SG.bk ? "Backing band: on" : "Backing band: off");
    bkc.setAttribute("aria-pressed", SG.bk ? "true" : "false");
    bkc.addEventListener("click", function () { SG.bk = !SG.bk; try { localStorage.setItem("yobeat-bk", SG.bk ? "1" : "0"); } catch (e) {} sgRender(); });
    body.appendChild(bkc);
    body.appendChild(mk("h3", "sg-h", "1. Listen"));
    body.appendChild(mk("p", "sg-p", "Hear the whole piece with the band. Count along: one, two, three, four."));
    var h = mk("h3", "sg-h", "2. Learn each part");
    body.appendChild(h);
    song.secs.forEach(function (s, k) {
      var row = mk("div", "sg-row"), tx = mk("span", "sg-rt");
      tx.appendChild(mk("strong", "", s.n)); tx.appendChild(mk("small", "", s.bars + (s.bars === 1 ? " bar" : " bars")));
      var hb = mk("button", "chip small", "Hear"), lb = mk("button", "chip small", "Learn");
      hb.addEventListener("click", function () { sgListen(song, k); });
      lb.addEventListener("click", function () { sgOpenSection(song, k); });
      row.appendChild(tx); row.appendChild(hb); row.appendChild(lb);
      body.appendChild(row);
    });
    body.appendChild(mk("h3", "sg-h", "3. Perform"));
    body.appendChild(mk("p", "sg-p", "Play the whole song in time with the band. You are marked bar by bar. If a bar goes wrong, I play it for you and you try it slowly."));
    if (song.tips && song.tips.length) {
      body.appendChild(mk("h3", "sg-h", "Tips"));
      var ul = mk("ul", "sg-tips");
      song.tips.forEach(function (t) { ul.appendChild(mk("li", "", t)); });
      body.appendChild(ul);
    }
    $id("sg-listen").textContent = SG.listening ? "Playing…" : "Listen";
    $id("sg-listen").disabled = SG.listening;
  }
  function sgClose() {
    SG.view = null;
    $id("song-sheet").hidden = true;
    if ($id("lesson-sheet").hidden && $id("tutor-sheet").hidden && $id("pg-sheet").hidden && $id("ear-sheet").hidden) document.body.classList.remove("sheet-open");
    sgRenderList();
  }
  function songRefresh() { sgRenderList(); sgRender(); }

  /* ---- Level exams: perform every piece of a level once, no fixes between pieces ---- */
  var SGE = {};
  try { SGE = JSON.parse(localStorage.getItem("yobeat-exams") || "{}") || {}; } catch (e) { SGE = {}; }
  function sgExSave() { try { localStorage.setItem("yobeat-exams", JSON.stringify(SGE)); } catch (e) {} }
  function sgExKey(inst, lv) { return inst + ":" + lv; }
  function sgLevelSongs(inst, lv) { return SONGS.filter(function (s) { return s.inst === inst && s.lv === lv; }); }
  function sgExamStart(inst, lv) {
    var q = sgLevelSongs(inst, lv).map(function (s) { return s.id; });
    if (!q.length) return;
    SG.ex = { inst: inst, lv: lv, queue: q, i: 0, results: [], needEar: lv >= 9, needCmp: lv >= 10 };
    sgOpenPerform(SG_BY[q[0]], true);
  }
  function sgExamFinish(ex) {
    var songsOk = ex.results.every(function (r) { return r.ok; }) && ex.results.length === ex.queue.length, all = songsOk && (!ex.needEar || !!(ex.ear && ex.ear.pass)) && (!ex.needCmp || !!(ex.cmp && ex.cmp.pass));
    var avg = ex.results.reduce(function (t, r) { return t + r.pct; }, 0) / Math.max(1, ex.results.length), key = sgExKey(ex.inst, ex.lv), old = SGE[key];
    ex.done = { pass: all, avg: avg, songsOk: songsOk };
    var rec = old || { pass: false, avg: 0, tries: 0 };
    rec.tries++;
    if (all && (!rec.pass || avg > rec.avg)) { rec.pass = true; rec.avg = avg; rec.date = new Date().toISOString().slice(0, 10); }
    SGE[key] = rec; sgExSave();
    if (all && !(old && old.pass)) acadXp(ex.lv >= 9 ? 150 : 100, "Level " + ex.lv + " exam passed");
    if (typeof acadCheckDiplomas === "function") acadCheckDiplomas();
    if (all && ex.lv < 8) { STU.lv[ex.inst] = Math.max(STU.lv[ex.inst] || 1, ex.lv + 1); stuSave(); lrnRefresh(); }
  }
  function sgOpenExamView(inst, lv) {
    SG.view = { inst: inst, lv: lv };
    $id("song-sheet").hidden = false;
    document.body.classList.add("sheet-open");
    sgRender();
    $id("sg-body").scrollTop = 0;
  }
  function sgCert(inst, lv, pct, date) {
    var c = document.createElement("canvas"), g, i, name = (STU.name || "").trim() || "Learner", lt = sgLvTitle(inst, lv);
    c.width = 1200; c.height = 800; c.className = "sg-cert"; g = c.getContext("2d");
    g.fillStyle = "#0B1411"; g.fillRect(0, 0, 1200, 800);
    g.strokeStyle = "#DDB252"; g.lineWidth = 6; g.strokeRect(30, 30, 1140, 740); g.lineWidth = 2; g.strokeRect(48, 48, 1104, 704);
    g.strokeStyle = "rgba(221,178,82,0.28)"; g.lineWidth = 2;
    for (i = 0; i < 5; i++) { g.beginPath(); g.moveTo(110, 650 + i * 14); g.lineTo(1090, 650 + i * 14); g.stroke(); }
    g.textAlign = "center"; g.fillStyle = "#DDB252"; g.font = "700 46px Fraunces, Georgia, serif"; g.fillText("YoBeat", 600, 128);
    g.fillStyle = "#EFE8D6"; g.font = "400 30px Fraunces, Georgia, serif"; g.fillText(lv === 8 ? "Certificate of graduation" : "Certificate of achievement", 600, 184);
    g.fillStyle = "#9DB0A6"; g.font = "400 24px Figtree, Arial, sans-serif"; g.fillText("This certifies that", 600, 262);
    var fs = 76; g.font = "700 " + fs + "px Fraunces, Georgia, serif";
    while (g.measureText(name).width > 900 && fs > 36) { fs -= 4; g.font = "700 " + fs + "px Fraunces, Georgia, serif"; }
    g.fillStyle = "#FFFFFF"; g.fillText(name, 600, 360);
    g.fillStyle = "#EFE8D6"; g.font = "400 32px Figtree, Arial, sans-serif";
    g.fillText(lv === 8 ? "has completed all eight levels on the " + inst : "has passed the Level " + lv + " exam on the " + inst, 600, 448);
    g.fillStyle = "#DDB252"; g.font = "italic 400 34px Fraunces, Georgia, serif"; g.fillText("“" + lt + "”", 600, 502);
    g.fillStyle = "#9DB0A6"; g.font = "400 24px Figtree, Arial, sans-serif"; g.fillText("Average score " + Math.round(pct) + "%" + (date ? "  ·  " + date : ""), 600, 568);
    g.font = "400 20px Figtree, Arial, sans-serif"; g.fillText("Certificate ID " + acadId(name, inst, "L" + lv, date || ""), 600, 738);
    g.beginPath(); g.arc(1000, 540, 62, 0, 6.2832); g.fillStyle = "#DDB252"; g.fill();
    g.fillStyle = "#0B1411"; g.font = "700 64px Fraunces, Georgia, serif"; g.fillText(String(lv), 1000, 562);
    return c;
  }
  function sgSaveCert(c, lv) {
    c.toBlob(function (b) {
      if (!b) return;
      var a = document.createElement("a");
      a.href = URL.createObjectURL(b); a.download = "yobeat-level-" + lv + "-certificate.png";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
    });
  }
  function sgRenderExam() {
    var v = SG.view, body = $id("sg-body"), key = sgExKey(v.inst, v.lv), rec = SGE[key], songs = sgLevelSongs(v.inst, v.lv), pb = $id("sg-play"), ex = SG.ex && SG.ex.done && SG.ex.inst === v.inst && SG.ex.lv === v.lv ? SG.ex : null, thr = songs.length ? Math.round(sgPass(songs[0]) * 100) : 70;
    $id("sg-meta").textContent = (v.inst === "piano" ? "Piano" : "Guitar") + " · Level " + v.lv + " · " + sgLvTitle(v.inst, v.lv);
    $id("sg-title").textContent = "Level " + v.lv + " exam";
    $id("sg-listen").hidden = true;
    body.innerHTML = "";
    function certBlock() {
      var c = sgCert(v.inst, v.lv, rec.avg, rec.date), b = mk("button", "chip", "Save certificate image");
      body.appendChild(c);
      b.addEventListener("click", function () { sgSaveCert(c, v.lv); });
      body.appendChild(b);
      if (v.lv < 8) body.appendChild(mk("p", "sg-p", "Level " + (v.lv + 1) + " is now your current level on the Learn tab."));
    }
    if (ex) {
      body.appendChild(mk("p", "sg-blurb", ex.done.pass ? "You passed. Well played." : ex.done.songsOk && ex.ear ? ex.done.songsOk && ex.ear && !ex.ear.pass ? "Your pieces passed, but the ear and skills check came up short. You need " + Math.round(ex.ear.need * 100) + "% on it. Train in the Ear and skills section, then retake." : ex.done.songsOk && ex.cmp ? "Your pieces and ear and skills check passed, but your song scored " + ex.cmp.score + " out of 10. You need " + ex.cmp.need + ". Practise Write a song, then retake." : "Not this time." : "Not this time. You need " + thr + "% on every piece. Practise the pieces that fell short, then retake it."));
      ex.results.forEach(function (r) {
        var row = mk("div", "sg-row"), tx = mk("span", "sg-rt");
        tx.appendChild(mk("strong", "", SG_BY[r.id].title)); tx.appendChild(mk("small", "", r.pct + "%" + (r.ok ? " · passed" : " · below " + thr + "%")));
        row.appendChild(tx); row.appendChild(mk("span", "sg-st", r.ok ? "✓" : "✗"));
        body.appendChild(row);
      });
      if (ex.ear) { var er = mk("div", "sg-row"), et2 = mk("span", "sg-rt"); et2.appendChild(mk("strong", "", "Ear and skills check")); et2.appendChild(mk("small", "", Math.round(ex.ear.pct * 100) + "%" + (ex.ear.pass ? " \u00B7 passed" : " \u00B7 below " + Math.round(ex.ear.need * 100) + "%"))); er.appendChild(et2); er.appendChild(mk("span", "sg-st", ex.ear.pass ? "\u2713" : "\u2717")); body.appendChild(er); }
      if (ex.cmp) { var cr = mk("div", "sg-row"), ct = mk("span", "sg-rt"); ct.appendChild(mk("strong", "", "Write a song")); ct.appendChild(mk("small", "", ex.cmp.score + " out of 10" + (ex.cmp.pass ? " \u00B7 passed" : " \u00B7 below " + ex.cmp.need))); cr.appendChild(ct); cr.appendChild(mk("span", "sg-st", ex.cmp.pass ? "\u2713" : "\u2717")); body.appendChild(cr); }
      if (ex.done.pass && rec) certBlock();
      pb.textContent = ex.done.pass ? "Done" : "Retake exam";
      v.act = ex.done.pass ? sgClose : function () { SG.view = null; $id("song-sheet").hidden = true; sgExamStart(v.inst, v.lv); };
    } else if (rec && rec.pass) {
      body.appendChild(mk("p", "sg-blurb", "You passed this exam. Here is your certificate."));
      certBlock();
      pb.textContent = "Retake exam";
      v.act = function () { SG.view = null; $id("song-sheet").hidden = true; sgExamStart(v.inst, v.lv); };
    } else {
      body.appendChild(mk("p", "sg-blurb", "Show what you can do. You will perform every piece of Level " + v.lv + " once, with the backing band, and earn a certificate." + (v.lv >= 9 ? " After the pieces there is a short ear and skills check: intervals, chords, progressions, playing a phrase back and transposing." + (v.lv >= 10 ? " Then you write and perform a song of your own." : "") : "")));
      body.appendChild(mk("p", "sg-p", "You need " + thr + "% on every piece. There are no fixes between pieces and no retries until the end. If you do not pass, practise and retake it."));
      songs.forEach(function (s) {
        var row = mk("div", "sg-row"), tx = mk("span", "sg-rt");
        tx.appendChild(mk("strong", "", s.title)); tx.appendChild(mk("small", "", s.bars + " bars" + (SGP[s.id] ? " · best " + sgPctFmt(s.id) : " · not played yet")));
        row.appendChild(tx); row.appendChild(mk("span", "sg-st", starsText(sgSongStars(s.id))));
        body.appendChild(row);
      });
      if (v.lv >= 9) body.appendChild(mk("p", "sg-p", "Ear and skills pass mark: " + (v.lv >= 10 ? "80" : "70") + "%." + (v.lv >= 10 ? " Level 10 also asks you to write and perform a short song of your own (7 out of 10)." : "") + " Practise any time in Ear and skills training on the Songs tab."));
      body.appendChild(mk("p", "sg-p", "Tip: play each piece in practice first. Pieces you have already passed are the best ones to bet on."));
      pb.textContent = "Start exam";
      v.act = function () { SG.view = null; $id("song-sheet").hidden = true; sgExamStart(v.inst, v.lv); };
    }
  }
  function buildSongs() {
    var ic = $id("sg-inst");
    [["piano", "Piano"], ["guitar", "Guitar"]].forEach(function (x) {
      var c = mk("button", "chip", x[1]); c.setAttribute("data-i", x[0]); c.setAttribute("aria-pressed", "false");
      c.addEventListener("click", function () { SG.inst = x[0]; sgRenderList(); });
      ic.appendChild(c);
    });
    $id("sg-close").addEventListener("click", sgClose);
    $id("sg-listen").addEventListener("click", function () { if (SG.cur) sgListen(SG_BY[SG.cur]); });
    $id("sg-play").addEventListener("click", function () { if (SG.view) { if (SG.view.act) SG.view.act(); } else if (SG.cur) sgOpenPerform(SG_BY[SG.cur]); });
    sgRenderList();
  }

/* ==== 275-ear.js ==== */
  /* ---------- Ear training: intervals, chords, progressions and play-it-back ---------- */
  var EAR_INT = { 1: "Minor 2nd", 2: "Major 2nd", 3: "Minor 3rd", 4: "Major 3rd", 5: "Perfect 4th", 6: "Tritone", 7: "Perfect 5th", 8: "Minor 6th", 9: "Major 6th", 10: "Minor 7th", 11: "Major 7th", 12: "Octave" };
  var EAR_CQ = { "": "Major", m: "Minor", dim: "Diminished", aug: "Augmented", sus4: "Sus4", "7": "Dominant 7", maj7: "Major 7", m7: "Minor 7" };
  var EAR_PROG = [
    { n: "I–IV–V–I", c: ["C", "F", "G", "C"] },
    { n: "I–V–vi–IV", c: ["C", "G", "Am", "F"] },
    { n: "vi–IV–I–V", c: ["Am", "F", "C", "G"] },
    { n: "I–vi–IV–V", c: ["C", "Am", "F", "G"] },
    { n: "ii–V–I–vi", c: ["Dm7", "G7", "Cmaj7", "Am7"] },
    { n: "I–♭VII–IV–I", c: ["C", "Bb", "F", "C"] },
    { n: "I–iii–IV–V", c: ["C", "Em", "F", "G"] },
    { n: "I–IV–iv–I", c: ["C", "F", "Fm", "C"] }
  ];
  var EAR_CFG = {
    basic: { title: "Ear basics", int: 2, chord: 2, prog: 2, echo: 2, pass: 0.6, ints: [3, 4, 5, 7, 12], chords: ["", "m"], progs: [0, 1], desc: "Hear whether two notes are close or far, whether a chord sounds bright or sad, and play a short phrase back." },
    p1: { title: "Pro I ear and skills", int: 3, chord: 3, prog: 2, echo: 3, tr: 2, pass: 0.7, ints: [2, 3, 4, 5, 7, 9, 10, 12], chords: ["", "m", "dim", "7", "maj7"], progs: [0, 1, 2, 3], desc: "Intervals, seventh chords, common progressions, a five-note phrase to play back, and two transposition tasks." },
    p2: { title: "Pro II ear and skills", int: 3, chord: 3, prog: 3, echo: 3, tr: 3, pass: 0.8, ints: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], chords: ["", "m", "dim", "aug", "sus4", "7", "maj7", "m7"], progs: [1, 4, 5, 6, 7, 2], desc: "Every interval, every chord colour, jazz and borrowed-chord progressions, a seven-note chromatic phrase, and three transposition tasks in harder keys." }
  };
  var EAR_ECHO = {
    basic: { piano: ["C4", "D4", "E4", "F4", "G4"], guitar: ["2.0", "2.1", "2.3", "1.0", "1.1", "1.3"], len: 4 },
    p1: { piano: ["C4", "D4", "E4", "F4", "G4", "A4", "B4", "C5"], guitar: ["2.0", "2.1", "2.3", "1.0", "1.1", "1.3", "1.5", "1.7", "3.0", "3.2"], len: 5 },
    p2: { piano: ["C4", "C#4", "D4", "D#4", "E4", "F4", "F#4", "G4", "G#4", "A4", "A#4", "B4", "C5"], guitar: ["2.0", "2.1", "2.3", "1.0", "1.1", "1.3", "1.5", "1.7", "3.0", "3.2", "2.2", "1.2", "3.1"], len: 7 }
  };
  var EAR_REC = {}, EAR = null;
  try { EAR_REC = JSON.parse(localStorage.getItem("yobeat-ear") || "{}") || {}; } catch (e) { EAR_REC = {}; }
  function earSave() { try { localStorage.setItem("yobeat-ear", JSON.stringify(EAR_REC)); } catch (e) {} }
  function earRnd(n) { return Math.floor(Math.random() * n); }
  function earShuffle(a) { var r = a.slice(), i, j, t; for (i = r.length - 1; i > 0; i--) { j = earRnd(i + 1); t = r[i]; r[i] = r[j]; r[j] = t; } return r; }
  function earPick(pool, correct, n) {
    var others = earShuffle(pool.filter(function (x) { return x !== correct; })).slice(0, Math.max(0, n - 1));
    return earShuffle(others.concat([correct]));
  }
  function earChordNotes(name) { return sgVoice(name) || []; }
  function earPlayChord(name, t, len) { earChordNotes(name).forEach(function (m, i) { playMidi(m, t + i * 0.02, len, 0.7); }); }
  function earTranspose(name, s) {
    var m = /^([A-G][#b]?)(.*)$/.exec(name);
    return T_NAMES[(tPc(m[1]) + s) % 12] + m[2];
  }
  function earMakeInt(cfg) {
    var st = cfg.ints[earRnd(cfg.ints.length)], root = 55 + earRnd(13), opts = earPick(cfg.ints, st, 4);
    return {
      type: "int", prompt: "How far apart are these two notes?", ans: String(st),
      opts: opts.map(function (x) { return { id: String(x), text: EAR_INT[x] }; }),
      play: function () { initAudio(); var t = ctx.currentTime + 0.1; playMidi(root, t, 0.9, 0.8); playMidi(root + st, t + 0.8, 1.2, 0.8); },
      why: "That was a " + EAR_INT[st] + ", " + st + (st === 1 ? " semitone." : " semitones.")
    };
  }
  function earMakeChord(cfg) {
    var q = cfg.chords[earRnd(cfg.chords.length)], root = NOTE_NAMES[earRnd(12)], nm = root + q, opts = earPick(cfg.chords, q, 4);
    return {
      type: "chord", prompt: "What kind of chord is this?", ans: q,
      opts: opts.map(function (x) { return { id: x, text: EAR_CQ[x] }; }),
      play: function () { initAudio(); var t = ctx.currentTime + 0.1; earPlayChord(nm, t, 1.6); earChordNotes(nm).forEach(function (m, i) { playMidi(m, t + 1.9 + i * 0.35, 0.5, 0.7); }); },
      why: "That was " + nm + ", a " + EAR_CQ[q].toLowerCase() + " chord. Listen for how it sits: bright, sad, tense or open."
    };
  }
  function earMakeProg(cfg) {
    var pi = cfg.progs[earRnd(cfg.progs.length)], sh = earRnd(12), pr = EAR_PROG[pi], opts = earPick(cfg.progs, pi, 4);
    return {
      type: "prog", prompt: "Which chord progression is this?", ans: String(pi),
      opts: opts.map(function (x) { return { id: String(x), text: EAR_PROG[x].n }; }),
      play: function () { initAudio(); var t = ctx.currentTime + 0.1; pr.c.forEach(function (c, i) { earPlayChord(earTranspose(c, sh), t + i * 1.15, 1.2); }); },
      why: "That was " + pr.n + " in " + T_NAMES[sh] + ": " + pr.c.map(function (c) { return earTranspose(c, sh); }).join(", ") + "."
    };
  }
  function earMakeEcho(inst, key) {
    var cfg = EAR_ECHO[key], pool = cfg[inst], seq = [], i, pick, ev = [];
    for (i = 0; i < cfg.len; i++) {
      do { pick = pool[earRnd(pool.length)]; } while (i > 0 && pick === seq[i - 1]);
      seq.push(pick);
    }
    seq.forEach(function (tok, k) {
      if (inst === "piano") ev.push({ b: k, d: 1, kind: "n", key: tMidi(tok), label: "" });
      else { var q = tok.split("."); ev.push({ b: k, d: 1, kind: "f", key: (6 - Number(q[0])) + "-" + q[1], label: "" }); }
    });
    return { type: "echo", ev: ev };
  }
  var EAR_TRKEYS = { p1: ["G", "D", "F", "A"], p2: ["G", "D", "F", "A", "E", "Bb", "Eb", "Ab"] };
  var EAR_TRPROG = [["C", "F", "G", "C"], ["C", "G", "Am", "F"], ["C", "Am", "F", "G"], ["C", "F", "C", "G"]];
  function earMakeTr(inst, key) {
    var keys = EAR_TRKEYS[key].slice(), tk, sh, prompt, why, ev = [], degs = [0, 2, 4, 5, 7, 9, 11, 12], k;
    if (inst === "piano") {
      tk = keys[earRnd(keys.length)]; sh = tPc(tk);
      var base = sh <= 6 ? 60 + sh : 48 + sh, ph = [0], names = [], outn = [];
      while (ph.length < 5) { var d = earRnd(8); if (d !== ph[ph.length - 1]) ph.push(d); }
      ph[ph.length - 1] = 0;
      ph.forEach(function (d, i) { ev.push({ b: i, d: 1, kind: "n", key: base + degs[d], label: "" }); names.push(T_NAMES[degs[d] % 12]); outn.push(T_NAMES[(base + degs[d]) % 12]); });
      prompt = "Original in C: " + names.join(" ") + ". Play it in " + tk + ".";
      why = "In " + tk + " the notes were " + outn.join(" ") + ".";
    } else {
      var pr = EAR_TRPROG[earRnd(EAR_TRPROG.length)], ok = keys.filter(function (kk) { return pr.every(function (c) { return !!G_LIB[earTranspose(c, tPc(kk))]; }); });
      if (!ok.length) { ok = ["G"]; pr = EAR_TRPROG[0]; }
      tk = ok[earRnd(ok.length)]; sh = tPc(tk);
      var tc = pr.map(function (c) { return earTranspose(c, sh); });
      tc.forEach(function (c, i) { ev.push({ b: i * 2, d: 2, kind: "c", key: c, label: c }); });
      prompt = "Original in C: " + pr.join(" ") + ". Play it in " + tk + ".";
      why = "In " + tk + " the chords were " + tc.join(" ") + ".";
    }
    return { type: "tr", ev: ev, prompt: prompt, why: why };
  }
  function earBuild(inst, key) {
    var cfg = EAR_CFG[key], qs = [], i;
    for (i = 0; i < cfg.int; i++) qs.push(earMakeInt(cfg));
    for (i = 0; i < cfg.chord; i++) qs.push(earMakeChord(cfg));
    for (i = 0; i < cfg.prog; i++) qs.push(earMakeProg(cfg));
    qs = earShuffle(qs);
    for (i = 0; i < cfg.echo; i++) qs.push(earMakeEcho(inst, key));
    for (i = 0; i < (cfg.tr || 0); i++) qs.push(earMakeTr(inst, key));
    return qs;
  }
  function earStart(inst, key, mode, cb) {
    var qs = earBuild(inst, key);
    EAR = { inst: inst, key: key, cfg: EAR_CFG[key], mode: mode, cb: cb || null, qs: qs, i: -1, ans: [], scores: [], phase: "intro", prevMode: LS.mode };
    $id("ear-sheet").hidden = false;
    document.body.classList.add("sheet-open");
    earRender();
  }
  function earClose() {
    $id("ear-sheet").hidden = true;
    if (EAR && EAR.phase !== "result" && EAR.phase !== "done") EAR.phase = "closed";
    if (typeof CMP !== "undefined" && CMP && CMP.phase !== "result" && CMP.phase !== "done") CMP.phase = "closed";
    if ($id("lesson-sheet").hidden && $id("tutor-sheet").hidden && $id("pg-sheet").hidden && $id("song-sheet").hidden) document.body.classList.remove("sheet-open");
    if (typeof sgRenderList === "function") sgRenderList();
  }
  function earBar(body) {
    var bar = mk("div", "ear-prog");
    EAR.qs.forEach(function (q, k) {
      var s = EAR.scores[k], i = mk("i", s === undefined ? (k === EAR.i ? "on" : "") : (EAR.mode === "practice" && s < 1 ? "bad" : "on"));
      bar.appendChild(i);
    });
    body.appendChild(bar);
  }
  function earRender() {
    if (EAR.phase === "q" && EAR.i >= EAR.qs.length) { earFinish(); return; }
    var body = $id("ear-body"), q = EAR.qs[EAR.i], cfg = EAR.cfg, nMC = cfg.int + cfg.chord + cfg.prog, exam = EAR.mode === "exam";
    $id("ear-meta").textContent = (EAR.inst === "piano" ? "Piano" : "Guitar") + " · " + (exam ? "Exam" : "Practice");
    $id("ear-title").textContent = cfg.title;
    body.innerHTML = "";
    if (EAR.phase === "intro") {
      body.appendChild(mk("p", "sg-blurb", cfg.desc));
      body.appendChild(mk("p", "sg-p", nMC + " listening questions, then " + cfg.echo + " phrases to play back" + (cfg.tr ? " and " + cfg.tr + " transposition tasks" : "") + " on your on-screen " + EAR.inst + ". Pass mark " + Math.round(cfg.pass * 100) + "%. " + (exam ? "Answers are shown at the end." : "You see the answer after each question.")));
      body.appendChild(mk("p", "sg-p", "Put your headphones on or turn the volume up. You can replay each sound as often as you like. Phrases get 3 replays."));
      var go = mk("button", "cta big", "Start");
      go.addEventListener("click", function () { EAR.i = 0; EAR.phase = "q"; earRender(); });
      body.appendChild(go);
      return;
    }
    if (EAR.phase === "result") { earResult(body); return; }
    earBar(body);
    if (q.type === "tr") {
      body.appendChild(mk("h3", "ear-q", "Transpose it"));
      body.appendChild(mk("p", "sg-p", "Move a short " + (EAR.inst === "piano" ? "tune" : "progression") + " to a new key without hearing it. Every note or chord shifts by the same distance. " + q.prompt));
      var tb = mk("button", "cta big", "Start");
      tb.addEventListener("click", function () { earEcho(); });
      body.appendChild(tb);
      return;
    }
    if (q.type === "echo") {
      body.appendChild(mk("h3", "ear-q", "Play it back"));
      body.appendChild(mk("p", "sg-p", "You will hear a short phrase of " + q.ev.length + " notes. Then play the same notes in order on the " + EAR.inst + ". Wrong taps cost points."));
      var gb = mk("button", "cta big", EAR.phase === "echo" ? "Try this phrase again" : "Hear it and play");
      gb.addEventListener("click", function () { earEcho(); });
      body.appendChild(gb);
      return;
    }
    body.appendChild(mk("h3", "ear-q", "Question " + (EAR.i + 1) + " of " + EAR.qs.length));
    body.appendChild(mk("p", "sg-p", q.prompt));
    var pl = mk("button", "chip ear-play", "▶ Play the sound");
    pl.addEventListener("click", function () { q.play(); });
    body.appendChild(pl);
    var og = mk("div", "ear-opts"), fb = mk("p", "ear-fb"), nx = mk("button", "cta big", EAR.i + 1 < EAR.qs.length ? "Next" : "Continue");
    nx.hidden = true;
    q.opts.forEach(function (o) {
      var b = mk("button", "ear-opt", o.text);
      b.addEventListener("click", function () {
        var ok = o.id === q.ans;
        EAR.scores[EAR.i] = ok ? 1 : 0; EAR.ans[EAR.i] = o.id;
        if (exam) { EAR.i++; EAR.phase = "q"; earRender(); return; }
        Array.prototype.forEach.call(og.children, function (c, k) { c.disabled = true; if (q.opts[k].id === q.ans) c.classList.add("ok"); else if (c === b) c.classList.add("no"); });
        fb.textContent = (ok ? "Correct. " : "Not quite. ") + q.why;
        nx.hidden = false;
      });
      og.appendChild(b);
    });
    body.appendChild(og); body.appendChild(fb); body.appendChild(nx);
    nx.addEventListener("click", function () { EAR.i++; earRender(); });
    setTimeout(function () { if (!$id("ear-sheet").hidden && EAR.qs[EAR.i] === q && EAR.scores[EAR.i] === undefined) q.play(); }, 350);
  }
  function earEcho() {
    var q = EAR.qs[EAR.i];
    EAR.phase = "echo";
    EAR.prevMode = LS.mode;
    $id("ear-sheet").hidden = true;
    if ($id("song-sheet").hidden && $id("lesson-sheet").hidden && $id("tutor-sheet").hidden && $id("pg-sheet").hidden) document.body.classList.remove("sheet-open");
    lsOpen({ id: "ear:echo", inst: EAR.inst, name: q.type === "tr" ? "Transpose it" : "Play it back", level: "Ear test", bpm: 72, ev: q.ev, ear: true, noHear: q.type === "tr", prompt: q.type === "tr" ? q.prompt : "" });
  }
  function earAfter(l) {
    var n = l.ev.length, sc = Math.max(0, 1 - LS.wrong / n), out = { mark: true };
    if (!EAR) return null;
    EAR.scores[EAR.i] = sc; EAR.phase = "between";
    out.stars = sc >= 0.9 ? 3 : sc >= 0.6 ? 2 : sc >= 0.3 ? 1 : 0;
    var tq = EAR.qs[EAR.i].type === "tr";
    out.title = LS.wrong === 0 ? (tq ? "Transposed cleanly" : "Perfect recall") : sc >= 0.6 ? "Nicely done" : "Keep listening";
    out.detail = LS.wrong === 0 ? "You played it all without a wrong tap." : LS.wrong + " wrong " + (LS.wrong === 1 ? "tap" : "taps") + " on a " + n + "-note phrase.";
    out.coach = EAR.mode === "exam" ? "" : "Try humming the phrase before you reach for the keys. It helps you hear the shape.";
    out.next = earAdvance;
    out.nextLabel = EAR.i + 1 < EAR.qs.length ? "Next phrase" : "See result";
    lsEl.retry.hidden = EAR.mode === "exam";
    return out;
  }
  function earAdvance() {
    if (!EAR || EAR.phase !== "between") return;
    EAR.i++; EAR.phase = "q";
    $id("ear-sheet").hidden = false; document.body.classList.add("sheet-open");
    earRender();
  }
  /* Called when the stage closes: if someone left a phrase half way, bring the sheet back. */
  function earBack() {
    if (LS.lesson && LS.lesson.ear) { LS.mode = EAR && EAR.prevMode ? EAR.prevMode : LS.mode; }
    if (EAR && EAR.phase === "between") { earAdvance(); return; }
    if (EAR && EAR.phase === "echo") {
      EAR.phase = "q";
      $id("ear-sheet").hidden = false; document.body.classList.add("sheet-open");
      earRender();
    }
  }
  function earFinish() {
    var cfg = EAR.cfg, total = EAR.qs.length, sum = 0, k, byType = {}, pct, pass;
    for (k = 0; k < total; k++) { sum += EAR.scores[k] || 0; var t = EAR.qs[k].type; byType[t] = byType[t] || { s: 0, n: 0 }; byType[t].s += EAR.scores[k] || 0; byType[t].n++; }
    pct = sum / total; pass = pct >= cfg.pass;
    EAR.res = { pct: pct, pass: pass, need: cfg.pass, byType: byType };
    var rk = EAR.inst + ":" + EAR.key, rec = EAR_REC[rk] || { best: 0, tries: 0 };
    var wasOk = rec.best >= cfg.pass; rec.tries++; rec.best = Math.max(rec.best, pct); if (pass && !wasOk && EAR.mode === "practice") acadXp(40, cfg.title + " passed"); rec.date = new Date().toISOString().slice(0, 10); EAR_REC[rk] = rec; earSave();
    EAR.phase = "result"; earRender();
  }
  function earResult(body) {
    var r = EAR.res, names = { int: "Intervals", chord: "Chords", prog: "Progressions", echo: "Play it back", tr: "Transposing" }, cb = EAR.cb;
    body.appendChild(mk("p", "sg-blurb", (r.pass ? "Passed with " : "Not yet: ") + Math.floor(r.pct * 100) + "%. Pass mark " + Math.round(r.need * 100) + "%."));
    ["int", "chord", "prog", "echo", "tr"].forEach(function (t) {
      var b = r.byType[t]; if (!b) return;
      var row = mk("div", "sg-row"), tx = mk("span", "sg-rt");
      tx.appendChild(mk("strong", "", names[t])); tx.appendChild(mk("small", "", Math.round(b.s * 10) / 10 + " of " + b.n));
      row.appendChild(tx); row.appendChild(mk("span", "sg-st", b.s / b.n >= r.need ? "✓" : "✗"));
      body.appendChild(row);
    });
    if (EAR.mode === "exam") {
      /* Show what each answer should have been, so the exam still teaches. */
      var weak = EAR.qs.filter(function (q, k) { return q.type !== "echo" && (EAR.scores[k] || 0) < 1; });
      if (weak.length) { body.appendChild(mk("h3", "sg-h", "What you missed")); weak.forEach(function (q) { body.appendChild(mk("p", "sg-p", q.why)); }); }
      var go = mk("button", "cta big", "Continue");
      go.addEventListener("click", function () { $id("ear-sheet").hidden = true; EAR.phase = "done"; if (cb) cb({ pct: r.pct, pass: r.pass, need: r.need }); });
      body.appendChild(go);
    } else {
      var again = mk("button", "cta big", "Train again"), done = mk("button", "chip", "Close");
      again.addEventListener("click", function () { earStart(EAR.inst, EAR.key, "practice"); });
      done.addEventListener("click", earClose);
      body.appendChild(again); body.appendChild(done);
    }
  }
  function earRenderCards(list, inst) {
    list.appendChild(mk("h3", "sg-lv", "Ear and skills training"));
    [["basic", "Hear intervals, chords and a short phrase"], ["p1", "Used in the Level 9 exam"], ["p2", "Used in the Level 10 exam"]].forEach(function (x) {
      var c = EAR_CFG[x[0]], rec = EAR_REC[inst + ":" + x[0]], b = mk("button", "skill"), ic = mk("span", "sico" + (rec && rec.best >= c.pass ? " done" : ""), rec && rec.best >= c.pass ? "✓" : "♫"), tx = mk("span", "stx");
      tx.appendChild(mk("strong", "", c.title));
      tx.appendChild(mk("small", "", x[1] + (rec ? " · best " + Math.floor(rec.best * 100) + "%" : "")));
      b.appendChild(ic); b.appendChild(tx);
      b.addEventListener("click", function () { earStart(inst, x[0], "practice"); });
      list.appendChild(b);
    });
    if (typeof cmpRenderCard === "function") cmpRenderCard(list, inst);
  }
  function buildEar() { $id("ear-close").addEventListener("click", earClose); }

/* ==== 277-compose.js ==== */
  /* ---------- Write a song: choose chords, write a tune, perform it, get graded on a rubric ---------- */
  var CMP_KEYS = [{ n: "C", t: 60 }, { n: "G", t: 55 }, { n: "D", t: 62 }, { n: "F", t: 53 }, { n: "A", t: 57 }];
  var CMP_DEG = [0, 2, 4, 5, 7, 9, 11, 12], CMP_QUAL = ["", "m", "m", "", "", "m"], CMP_ROMAN = ["I", "ii", "iii", "IV", "V", "vi"];
  var CMP_PASS = 7, CMP = null, CMP_REC = {};
  try { CMP_REC = JSON.parse(localStorage.getItem("yobeat-compose") || "{}") || {}; } catch (e) { CMP_REC = {}; }
  function cmpSave() { try { localStorage.setItem("yobeat-compose", JSON.stringify(CMP_REC)); } catch (e) {} }
  function cmpKeyInfo(k) {
    var pc = tPc(k.n), ch = [0, 2, 4, 5, 7, 9].map(function (o, i) { return T_NAMES[(pc + o) % 12] + CMP_QUAL[i]; });
    return { pc: pc, chords: ch, bad: [T_NAMES[(pc + 1) % 12], T_NAMES[(pc + 6) % 12]] };
  }
  function cmpNoteName(m) { return T_NAMES[m % 12]; }
  /* Find a spot on the guitar for a pitch: lowest fret on the D, G, B or high e string. */
  function cmpFret(m) {
    var best = null, i, f;
    for (i = 2; i <= 5; i++) { f = m - G_LOW[i]; if (f >= 0 && f <= 10 && (!best || f < best.f)) best = { s: i, f: f }; }
    return best;
  }
  function cmpEvents() {
    var ev = [];
    CMP.mel.forEach(function (d, i) {
      var m = CMP.key.t + CMP_DEG[d];
      if (CMP.inst === "piano") ev.push({ b: i, d: 1, kind: "n", key: m, label: cmpNoteName(m) });
      else { var p = cmpFret(m) || { s: 5, f: 0 }; ev.push({ b: i, d: 1, kind: "f", key: p.s + "-" + p.f, label: cmpNoteName(m) }); }
    });
    return ev;
  }
  function cmpHear(withChords) {
    initAudio();
    var t = ctx.currentTime + 0.15, spb = 60 / 80;
    if (withChords) CMP.chords.forEach(function (c, i) { sgVoice(c).forEach(function (m, k) { playMidi(m - 12 * (m > 62 ? 1 : 0), t + i * 2 * spb + k * 0.02, 2 * spb * 0.95, 0.5); }); });
    CMP.mel.forEach(function (d, i) { playMidi(CMP.key.t + 12 + CMP_DEG[d], t + i * spb, spb * 0.9, 0.8); });
  }
  function cmpStart(inst, mode, cb) {
    CMP = { inst: inst, mode: mode, cb: cb || null, phase: "intro", key: null, info: null, chords: [], mel: [], slot: 0, perf: null };
    $id("ear-sheet").hidden = false;
    document.body.classList.add("sheet-open");
    cmpRender();
  }
  function cmpRender() {
    var body = $id("ear-body"), ph = CMP.phase, exam = CMP.mode === "exam";
    $id("ear-meta").textContent = (CMP.inst === "piano" ? "Piano" : "Guitar") + " · " + (exam ? "Exam" : "Practice");
    $id("ear-title").textContent = "Write a song";
    body.innerHTML = "";
    if (ph === "intro") {
      body.appendChild(mk("p", "sg-blurb", "Make a short song of your own in four steps: pick a key, choose four chords, write an eight-note tune, then perform it on the on-screen " + CMP.inst + "."));
      body.appendChild(mk("p", "sg-p", "You are graded out of 10 on harmony (does the chord story make sense?), melody (does the tune sit on the chords and finish properly?) and performance. Pass mark " + CMP_PASS + "."));
      var go = mk("button", "cta big", "Start"); go.addEventListener("click", function () { CMP.phase = "key"; cmpRender(); }); body.appendChild(go);
    } else if (ph === "key") {
      body.appendChild(mk("h3", "ear-q", "1. Choose a key"));
      body.appendChild(mk("p", "sg-p", "The key is your home base. Everything you write will sound best when it belongs to it."));
      var og = mk("div", "ear-opts");
      CMP_KEYS.forEach(function (k) { var b = mk("button", "ear-opt", k.n + " major"); b.addEventListener("click", function () { CMP.key = k; CMP.info = cmpKeyInfo(k); CMP.phase = "chords"; cmpRender(); }); og.appendChild(b); });
      body.appendChild(og);
    } else if (ph === "chords") {
      var info = CMP.info, pal = earShuffle(info.chords.concat(info.bad));
      body.appendChild(mk("h3", "ear-q", "2. Choose four chords in " + CMP.key.n));
      body.appendChild(mk("p", "sg-p", "Start on your home chord " + info.chords[0] + ". Use a chord that moves the song along (" + info.chords[3] + " or " + info.chords[4] + "), and land on " + info.chords[0] + " or " + info.chords[4] + ". Two of the buttons below do not belong to this key."));
      var row = mk("div", "sg-p", CMP.chords.length ? "Your chords: " + CMP.chords.join("  →  ") : "Your chords: none yet");
      body.appendChild(row);
      var pg = mk("div", "ear-opts"), nx = mk("button", "cta big", "Next: write the tune"), hr = mk("button", "chip", "Hear my chords"), un = mk("button", "chip", "Undo");
      pal.forEach(function (c) {
        var b = mk("button", "ear-opt", c);
        b.addEventListener("click", function () { if (CMP.chords.length < 4) { CMP.chords.push(c); cmpRender(); } });
        pg.appendChild(b);
      });
      nx.hidden = CMP.chords.length < 4;
      nx.addEventListener("click", function () { CMP.phase = "melody"; CMP.slot = 0; CMP.mel = []; cmpRender(); });
      hr.addEventListener("click", function () { initAudio(); var t = ctx.currentTime + 0.1; CMP.chords.forEach(function (c, i) { sgVoice(c).forEach(function (m, k) { playMidi(m, t + i * 1.2 + k * 0.02, 1.1, 0.7); }); }); });
      un.addEventListener("click", function () { CMP.chords.pop(); cmpRender(); });
      body.appendChild(pg); body.appendChild(hr); body.appendChild(un); body.appendChild(nx);
    } else if (ph === "melody") {
      var inf = CMP.info;
      body.appendChild(mk("h3", "ear-q", "3. Write an eight-note tune"));
      body.appendChild(mk("p", "sg-p", "Each chord gets two notes. Make the first note of every pair a note from that chord, step around from there, and finish on " + CMP.key.n + "."));
      var sl = mk("div", "ear-opts");
      for (var i = 0; i < 8; i++) {
        (function (i) {
          var d = CMP.mel[i], lab = (i % 2 === 0 ? CMP.chords[i / 2] + ": " : "") + (d === undefined ? "–" : cmpNoteName(CMP.key.t + CMP_DEG[d])), b = mk("button", "ear-opt", lab);
          if (i === CMP.slot) b.classList.add("ok");
          b.addEventListener("click", function () { CMP.slot = i; cmpRender(); });
          sl.appendChild(b);
        })(i);
      }
      body.appendChild(sl);
      body.appendChild(mk("p", "sg-p", "Pick the note for slot " + (CMP.slot + 1) + ":"));
      var np = mk("div", "ear-opts");
      CMP_DEG.forEach(function (o, d) {
        var b = mk("button", "ear-opt", cmpNoteName(CMP.key.t + o) + (d === 7 ? " (high)" : ""));
        b.addEventListener("click", function () { CMP.mel[CMP.slot] = d; if (CMP.slot < 7) CMP.slot++; cmpRender(); });
        np.appendChild(b);
      });
      body.appendChild(np);
      var full = true; for (var k2 = 0; k2 < 8; k2++) if (CMP.mel[k2] === undefined) full = false;
      var hh = mk("button", "chip", "Hear my song"), nn = mk("button", "cta big", "Next: perform it");
      hh.addEventListener("click", function () { cmpHear(true); });
      nn.hidden = !full; nn.addEventListener("click", function () { CMP.phase = "play"; cmpRender(); });
      body.appendChild(hh); body.appendChild(nn);
      void inf;
    } else if (ph === "play") {
      body.appendChild(mk("h3", "ear-q", "4. Perform your song"));
      body.appendChild(mk("p", "sg-p", "Chords: " + CMP.chords.join(", ") + ". Play your eight notes in order on the " + CMP.inst + ". Wrong taps cost points. You can press Hear it to listen to your tune first."));
      var pf = mk("button", "cta big", CMP.perf === null ? "Perform" : "Perform again");
      pf.addEventListener("click", function () { cmpPerform(); });
      body.appendChild(pf);
    } else if (ph === "result") cmpResult(body);
  }
  function cmpPerform() {
    var e = $id("ear-sheet");
    CMP.phase = "run";
    e.hidden = true;
    if ($id("song-sheet").hidden && $id("lesson-sheet").hidden && $id("tutor-sheet").hidden && $id("pg-sheet").hidden) document.body.classList.remove("sheet-open");
    lsOpen({ id: "cmp:perform", inst: CMP.inst, name: "Your song in " + CMP.key.n, level: "Write a song", bpm: 80, ev: cmpEvents(), cmp: true });
  }
  function cmpAfter(l) {
    var n = l.ev.length, sc = Math.max(0, 1 - LS.wrong / n), out = { mark: true };
    if (!CMP) return null;
    CMP.perf = sc; CMP.phase = "between";
    out.stars = sc >= 0.9 ? 3 : sc >= 0.6 ? 2 : 1;
    out.title = LS.wrong === 0 ? "Clean performance" : "Performed";
    out.detail = LS.wrong === 0 ? "No wrong taps." : LS.wrong + " wrong " + (LS.wrong === 1 ? "tap." : "taps.");
    out.coach = "";
    out.next = cmpAdvance; out.nextLabel = "See your grade";
    lsEl.retry.hidden = CMP.mode === "exam";
    return out;
  }
  function cmpAdvance() {
    if (!CMP || CMP.phase !== "between") return;
    CMP.phase = "result";
    $id("ear-sheet").hidden = false; document.body.classList.add("sheet-open");
    cmpGrade(); cmpRender();
  }
  function cmpBack() {
    if (!CMP) return;
    if (CMP.phase === "between") { cmpAdvance(); return; }
    if (CMP.phase === "run") { CMP.phase = "play"; $id("ear-sheet").hidden = false; document.body.classList.add("sheet-open"); cmpRender(); }
  }
  function cmpGrade() {
    var info = CMP.info, ch = CMP.chords, rub = [], pts = 0, i;
    function add(ok, pt, good, bad) { rub.push({ ok: ok, pt: pt, got: ok ? pt : 0, txt: ok ? good : bad }); if (ok) pts += pt; }
    add(ch[0] === info.chords[0], 1, "You started on your home chord.", "Start on " + info.chords[0] + ", the home chord of " + CMP.key.n + ".");
    add(ch.every(function (c) { return info.chords.indexOf(c) >= 0; }), 1, "Every chord belongs to the key.", "A chord from outside the key sneaked in. It will clash with your tune.");
    add(ch.indexOf(info.chords[3]) >= 0 || ch.indexOf(info.chords[4]) >= 0, 1, "You used a chord that moves the song (IV or V).", "Use " + info.chords[3] + " or " + info.chords[4] + " to create movement.");
    add(ch[3] === info.chords[0] || ch[3] === info.chords[4], 1, "You ended on a chord that feels like an ending or a question.", "End on " + info.chords[0] + " (finished) or " + info.chords[4] + " (still asking).");
    var okTones = 0;
    for (i = 0; i < 4; i++) { var cc = tChord(ch[i]), pc = (CMP.key.t + CMP_DEG[CMP.mel[i * 2]]) % 12; if (cc && cc.pcs.indexOf(pc) >= 0) okTones++; }
    pts += okTones * 0.5; rub.push({ ok: okTones === 4, pt: 2, got: okTones * 0.5, txt: okTones === 4 ? "The tune lands on a chord note at the start of every chord." : okTones + " of 4 chord starts were chord notes. Start each pair on a note from the chord underneath." });
    add(CMP.mel[7] === 0 || CMP.mel[7] === 7, 1, "Your tune finishes on the home note.", "Finish on " + CMP.key.n + " so the tune feels complete.");
    var leapOk = true, uniq = {}; for (i = 0; i < 8; i++) { uniq[CMP.mel[i]] = 1; if (i && Math.abs(CMP_DEG[CMP.mel[i]] - CMP_DEG[CMP.mel[i - 1]]) > 7) leapOk = false; }
    add(leapOk, 0.5, "No wild jumps: it is singable.", "A jump bigger than a fifth makes the tune hard to sing. Use steps.");
    add(Object.keys(uniq).length >= 4, 0.5, "Good variety of notes.", "Use at least four different notes so the tune has shape.");
    var pp = Math.round(CMP.perf * 4) / 2; pts += pp;
    rub.push({ ok: pp >= 1.5, pt: 2, got: pp, txt: "Performance: " + pp + " out of 2." });
    CMP.rub = rub; CMP.score = Math.round(pts * 2) / 2; CMP.pass = CMP.score >= CMP_PASS;
    var rk = CMP.inst, rec = CMP_REC[rk] || { best: 0, tries: 0 };
    var wasOk = rec.best >= CMP_PASS; rec.tries++; rec.best = Math.max(rec.best, CMP.score); if (CMP.pass && !wasOk) acadXp(60, "Song written"); CMP_REC[rk] = rec; cmpSave();
  }
  function cmpResult(body) {
    body.appendChild(mk("p", "sg-blurb", (CMP.pass ? "Passed: " : "Not yet: ") + CMP.score + " out of 10. Pass mark " + CMP_PASS + "."));
    body.appendChild(mk("p", "sg-p", "Your song in " + CMP.key.n + ": " + CMP.chords.join(" → ")));
    CMP.rub.forEach(function (r) {
      var row = mk("div", "sg-row"), tx = mk("span", "sg-rt");
      tx.appendChild(mk("strong", "", r.txt)); tx.appendChild(mk("small", "", r.got + " of " + r.pt));
      row.appendChild(tx); row.appendChild(mk("span", "sg-st", r.ok ? "✓" : "✗")); body.appendChild(row);
    });
    var hr = mk("button", "chip", "Hear my song"); hr.addEventListener("click", function () { cmpHear(true); }); body.appendChild(hr);
    if (CMP.mode === "exam") {
      var go = mk("button", "cta big", "Continue");
      go.addEventListener("click", function () { $id("ear-sheet").hidden = true; CMP.phase = "done"; if (CMP.cb) CMP.cb({ pass: CMP.pass, score: CMP.score, need: CMP_PASS }); });
      body.appendChild(go);
    } else {
      var again = mk("button", "cta big", "Write another"), cl = mk("button", "chip", "Close");
      again.addEventListener("click", function () { cmpStart(CMP.inst, "practice"); }); cl.addEventListener("click", earClose);
      body.appendChild(again); body.appendChild(cl);
    }
  }
  function cmpRenderCard(list, inst) {
    var rec = CMP_REC[inst], b = mk("button", "skill"), ic = mk("span", "sico" + (rec && rec.best >= CMP_PASS ? " done" : ""), rec && rec.best >= CMP_PASS ? "✓" : "✎"), tx = mk("span", "stx");
    tx.appendChild(mk("strong", "", "Write a song"));
    tx.appendChild(mk("small", "", "Choose chords, write a tune, perform it. Part of the Level 10 exam" + (rec ? " · best " + rec.best + "/10" : "")));
    b.appendChild(ic); b.appendChild(tx);
    b.addEventListener("click", function () { cmpStart(inst, "practice"); });
    list.appendChild(b);
  }

/* ==== 280-academy.js ==== */
  /* ---------- Academy: ranks, the daily session, unit checkpoints, level pages for Pro, diplomas ---------- */
  var ACAD_RANKS = [{ n: "Newcomer", x: 0 }, { n: "Student", x: 150 }, { n: "Player", x: 450 }, { n: "Performer", x: 1000 }, { n: "Musician", x: 2000 }, { n: "Artist", x: 3500 }, { n: "Maestro", x: 6000 }];
  var ACAD_TIERS = [
    { k: "F", n: "Foundation Diploma", short: "Foundation", lv: [1, 2, 3, 4], skills: "first notes, chords, steady rhythm and simple songs" },
    { k: "I", n: "Intermediate Diploma", short: "Intermediate", lv: [5, 6, 7, 8], skills: "playing in any key, styles and grooves, ear skills and writing your own music" },
    { k: "P", n: "Professional Diploma", short: "Professional", lv: [9, 10], skills: "professional repertoire, chart reading, transposing, ear and skills checks and an original song" }
  ];
  var ACAD_CP = null;

  function acadRank(xp) {
    var i = 0;
    while (i + 1 < ACAD_RANKS.length && xp >= ACAD_RANKS[i + 1].x) i++;
    var nx = ACAD_RANKS[i + 1], cur = ACAD_RANKS[i];
    return { i: i, name: cur.n, next: nx ? nx.n : null, from: cur.x, to: nx ? nx.x : cur.x, frac: nx ? (xp - cur.x) / (nx.x - cur.x) : 1 };
  }
  function acadXp(n, why) {
    var before = acadRank(STU.xp || 0).i;
    STU.xp = (STU.xp || 0) + n; stuSave();
    var after = acadRank(STU.xp);
    if (after.i > before) acadCelebrate("Rank up: " + after.name, "You now have " + STU.xp + " XP. " + (after.next ? "Next rank: " + after.next + "." : "You have reached the top rank."), "♫");
    else lrnToast("+" + n + " XP · " + why);
    if ($id("lrn-rank")) acadRenderRank();
  }
  function acadStars(id, delta) {
    if (id.indexOf("ear:") === 0 || id.indexOf("cmp:") === 0) return;
    acadXp(delta * (id.indexOf("song:") === 0 ? 15 : 10), id.indexOf("song:") === 0 ? "Song progress" : "Lesson progress");
  }
  function buildAcademy() {
    if (STU.xp === undefined) {
      var xp = 0;
      Object.keys(lsStars).forEach(function (k) { if (k.indexOf(":") < 0) xp += 10 * lsStars[k]; else if (k.indexOf("song:") === 0) xp += 15 * lsStars[k]; });
      Object.keys(SGE).forEach(function (k) { if (SGE[k].pass) xp += 100; });
      STU.xp = xp; stuSave();
    }
    if (!STU.cp) STU.cp = {};
    if (!STU.dip) STU.dip = {};
  }
  function acadInit() { acadCheckDiplomas(true); }

  /* ---- Celebration card ---- */
  function acadCelebrate(title, sub, glyph) {
    var old = document.getElementById("acad-cele"); if (old) old.remove();
    var ov = mk("div", "cele"), card = mk("div", "cele-card"), i;
    ov.id = "acad-cele"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-label", title);
    for (i = 0; i < 18; i++) { var n = mk("span", "cele-n", i % 3 === 0 ? "♫" : i % 3 === 1 ? "♪" : "♩"); n.style.left = (3 + i * 5.4) + "%"; n.style.animationDelay = (i % 6) * 0.18 + "s"; n.style.animationDuration = (2.4 + (i % 5) * 0.4) + "s"; ov.appendChild(n); }
    card.appendChild(mk("div", "cele-g", glyph || "★")); card.appendChild(mk("h3", "", title)); card.appendChild(mk("p", "", sub));
    var b = mk("button", "cta big", "Keep going"); b.addEventListener("click", function () { ov.remove(); });
    card.appendChild(b); ov.appendChild(card); document.body.appendChild(ov);
    setTimeout(function () { try { b.focus(); } catch (e) {} }, 60);
  }

  /* ---- Hero rank bar ---- */
  function acadRenderRank() {
    var box = $id("lrn-rank"), r = acadRank(STU.xp || 0);
    box.innerHTML = "";
    box.appendChild(mk("b", "", r.name));
    var bar = mk("div", "pbar"), fill = mk("i"); fill.style.width = Math.round(r.frac * 100) + "%"; bar.appendChild(fill); box.appendChild(bar);
    box.appendChild(mk("small", "", r.next ? (STU.xp || 0) + " / " + r.to + " XP" : (STU.xp || 0) + " XP"));
  }

  /* ---- Today's session: a warm-up, something new, and a song ---- */
  function acadPlan() {
    var inst = STU.inst, d = dayKey(), t = STU.today;
    if (t && t.d === d && t.inst === inst) return t;
    var all = curAllSkills(inst), done = all.filter(function (s) { return lrnSkillStars(s.id) > 0 && lrnLessonFor(s.id); }), wid = null, nx = lrnNextSkill(), sid = null;
    if (done.length) {
      done.sort(function (a, b) { return (lrnSkillStars(a.id) - lrnSkillStars(b.id)) || ((STU.mistakes[b.id] || 0) - (STU.mistakes[a.id] || 0)); });
      var low = done.filter(function (s) { return lrnSkillStars(s.id) === lrnSkillStars(done[0].id); });
      wid = low[Math.floor(Date.now() / 864e5) % low.length].id;
    }
    var songs = SONGS.filter(function (s) { return s.inst === inst && s.lv <= Math.max(1, STU.lv[inst] || 1); });
    var open = songs.filter(function (s) { return !sgPassed(s.id); });
    if (open.length) { var lvm = Math.max.apply(null, open.map(function (s) { return s.lv; })); var top = open.filter(function (s) { return s.lv === lvm; }); sid = top[0].id; }
    else if (songs.length) sid = songs[Math.floor(Date.now() / 864e5) % songs.length].id;
    t = STU.today = { d: d, inst: inst, wid: wid, nid: nx ? nx.id : null, sid: sid, w: wid ? 0 : 1, n: nx ? 0 : 1, s: sid ? 0 : 1, paid: 0 };
    stuSave();
    return t;
  }
  function acadMark(kind) {
    var t = acadPlan();
    if (t[kind]) return;
    t[kind] = 1;
    if (t.w && t.n && t.s && !t.paid) { t.paid = 1; stuSave(); acadXp(25, "Daily session complete"); acadCelebrate("Session complete", "Today's practice is done and your streak is safe. Come back tomorrow for a new one.", "♪"); }
    else stuSave();
    acadRenderToday();
  }
  function acadOnExercise(l, stars) {
    if (!l.skill) return;
    var t = acadPlan();
    if (l.skill === t.wid) acadMark("w");
    if (l.skill === t.nid && stars > 0) acadMark("n");
  }
  function acadRenderToday() {
    var box = $id("lrn-today");
    if (!box) return;
    if (!STU.onboarded) { box.hidden = true; return; }
    box.hidden = false;
    acadRenderRank();
    var t = acadPlan(), inst = STU.inst;
    box.innerHTML = "";
    var head = mk("div", "tdhead"), n = (t.w ? 1 : 0) + (t.n ? 1 : 0) + (t.s ? 1 : 0);
    head.appendChild(mk("span", "lbl", "Today's session"));
    head.appendChild(mk("small", "", n + " of 3 done · +25 XP when complete"));
    box.appendChild(head);
    function row(done, kind, title, sub, fn) {
      var b = mk("button", "skill tdrow"), ic = mk("span", "sico" + (done ? " done" : ""), done ? "✓" : ""), tx = mk("span", "stx");
      tx.appendChild(mk("small", "tdk", kind)); tx.appendChild(mk("strong", "", title)); tx.appendChild(mk("small", "", sub));
      b.appendChild(ic); b.appendChild(tx); b.addEventListener("click", fn); box.appendChild(b);
    }
    if (t.wid) { var w = CUR_BY_ID[t.wid]; row(!!t.w, "Warm up", w.title, "Replay a skill you have learned and beat your stars", function () { lrnOpenSkill(t.wid); }); }
    if (t.nid) { var nn = CUR_BY_ID[t.nid]; row(!!t.n, "Learn something new", nn.title, "Level " + nn.lv + " · " + nn.unit, function () { lrnOpenSkill(t.nid); }); }
    if (t.sid) { var sg = SG_BY[t.sid]; row(!!t.s, "Play a song", sg.title, sg.tag + (sgPassed(sg.id) ? " · passed, play it again" : " · Level " + sg.lv), function () { sgOpen(t.sid); }); }
    if (!t.wid && !t.nid && !t.sid) box.appendChild(mk("p", "hint", "Everything is done. Try an exam or write a song of your own."));
    void inst;
  }

  /* ---- Unit checkpoints: play the last exercise of each of the three skills, in time ---- */
  function acadCpKey(inst, lv, ui) { return inst + ":" + lv + ":" + ui; }
  function acadUnitIndex(L, u) { return L.units.indexOf(u); }
  function acadUnitFooter(card, inst, L, u) {
    var ui = acadUnitIndex(L, u), rec = (STU.cp || {})[acadCpKey(inst, L.lv, ui)], ready = u.skills.every(function (s) { return lrnSkillStars(s.id) > 0; });
    var b = mk("button", "skill sg-exam cprow"), ic = mk("span", "sico" + (rec && rec.pass ? " done" : ""), rec && rec.pass ? "✓" : "★"), tx = mk("span", "stx");
    tx.appendChild(mk("strong", "", "Unit checkpoint"));
    tx.appendChild(mk("small", "", rec && rec.pass ? "Passed · " + rec.date + " · tap to play it again" : ready ? "Play one exercise from each skill in time. You need 2 stars on all three." : "Finish the three skills above to unlock"));
    b.appendChild(ic); b.appendChild(tx);
    if (!ready && !(rec && rec.pass)) b.classList.add("lockedrow");
    b.addEventListener("click", function () { if (ready || (rec && rec.pass)) acadCpStart(inst, L.lv, ui); else lrnToast("Finish the three skills in this unit first."); });
    card.appendChild(b);
  }
  function acadCpStart(inst, lv, ui) {
    var u = CUR[inst][lv - 1].units[ui], items = [];
    u.skills.forEach(function (s) { var L = lrnLessonFor(s.id); if (L) { var it = lrnPlayable(L, L.exercises.length - 1); if (it) { it.cp = true; it.level = "Checkpoint · " + u.title; items.push(it); } } });
    if (!items.length) { lrnToast("These lessons are not ready offline yet."); return; }
    ACAD_CP = { inst: inst, lv: lv, ui: ui, items: items, i: 0, res: [] };
    lrnCloseSheet("lesson-sheet");
    LS.mode = "time";
    lsOpen(items[0]);
  }
  function acadCpAfter(l, stars) {
    var cp = ACAD_CP;
    if (!cp || cp.items[cp.i] === undefined || cp.items[cp.i].id !== l.id) return null;
    cp.res[cp.i] = stars;
    var out = { coach: "" }, last = cp.i + 1 >= cp.items.length;
    if (!last) {
      out.coach = "Checkpoint piece " + (cp.i + 1) + " of " + cp.items.length + (stars >= 2 ? ": good." : ": below the 2-star mark. You can retry it, or carry on.");
      out.next = function () { cp.i++; LS.mode = "time"; lsOpen(cp.items[cp.i]); }; out.nextLabel = "Next piece";
      return out;
    }
    var ok = cp.items.every(function (it, k) { return (cp.res[k] || 0) >= 2; }), key = acadCpKey(cp.inst, cp.lv, cp.ui), old = STU.cp[key];
    if (ok && !(old && old.pass)) { STU.cp[key] = { pass: true, date: dayKey() }; stuSave(); acadXp(50, "Checkpoint passed"); }
    out.coach = ok ? "Checkpoint passed. This unit is yours." : "Not yet: you need 2 stars on all three pieces. Replay the skills that fell short, then try again.";
    out.next = function () { showView("learn"); lrnRefresh(); }; out.nextLabel = "Back to your path";
    ACAD_CP = null;
    return out;
  }

  /* ---- Level pages: exam row for 1 to 8, the whole page for Pro levels ---- */
  function acadExamRow(inst, lv) {
    var rec = SGE[sgExKey(inst, lv)], n = sgLevelSongs(inst, lv).length;
    var b = mk("button", "skill sg-exam"), ic = mk("span", "sico" + (rec && rec.pass ? " done" : ""), rec && rec.pass ? "✓" : "★"), tx = mk("span", "stx");
    tx.appendChild(mk("strong", "", "Level " + lv + " exam"));
    tx.appendChild(mk("small", "", rec && rec.pass ? "Passed · " + Math.round(rec.avg) + "% · view your certificate" : "Perform all " + n + " pieces" + (lv >= 9 ? ", then the ear and skills check" + (lv >= 10 ? " and a song of your own" : "") : "") + " to earn your certificate"));
    b.appendChild(ic); b.appendChild(tx); b.addEventListener("click", function () { sgOpenExamView(inst, lv); });
    return b;
  }
  function acadLevelFooter(box, inst, lv) {
    var card = mk("section", "unit"); card.appendChild(mk("h4", "", "Level exam"));
    card.appendChild(acadExamRow(inst, lv));
    box.appendChild(card);
  }
  function acadProFrac(inst, lv) {
    var s = sgLevelSongs(inst, lv); if (!s.length) return 0;
    return s.filter(function (x) { return sgPassed(x.id); }).length / s.length;
  }
  function acadRenderPro(box, inst, lv) {
    var head = mk("div", "lvhead"), songs = sgLevelSongs(inst, lv);
    head.appendChild(mk("h3", "", "Level " + lv + ": " + sgLvTitle(inst, lv)));
    head.appendChild(mk("p", "", Math.round(acadProFrac(inst, lv) * 100) + "% of the pieces passed"));
    box.appendChild(head);
    var c1 = mk("section", "unit"); c1.appendChild(mk("h4", "", "Pieces"));
    songs.forEach(function (s) {
      var b = mk("button", "skill"), ic = mk("span", "sico" + (sgPassed(s.id) ? " done" : ""), sgPassed(s.id) ? "✓" : "♪"), tx = mk("span", "stx");
      tx.appendChild(mk("strong", "", s.title)); tx.appendChild(mk("small", "", s.tag + " · " + s.bars + " bars" + (SGP[s.id] ? " · best " + sgPctFmt(s.id) : "")));
      b.appendChild(ic); b.appendChild(tx); b.appendChild(mk("span", "sg-st", starsText(sgSongStars(s.id))));
      b.addEventListener("click", function () { sgOpen(s.id); });
      c1.appendChild(b);
    });
    box.appendChild(c1);
    var c2 = mk("section", "unit"); c2.appendChild(mk("h4", "", "Skills"));
    var ek = lv >= 10 ? "p2" : "p1", er = EAR_REC[inst + ":" + ek], eb = mk("button", "skill"), ei = mk("span", "sico" + (er && er.best >= EAR_CFG[ek].pass ? " done" : ""), er && er.best >= EAR_CFG[ek].pass ? "✓" : "♫"), et = mk("span", "stx");
    et.appendChild(mk("strong", "", EAR_CFG[ek].title)); et.appendChild(mk("small", "", "Practice it here. It is part of the Level " + lv + " exam" + (er ? " · best " + Math.floor(er.best * 100) + "%" : "")));
    eb.appendChild(ei); eb.appendChild(et); eb.addEventListener("click", function () { earStart(inst, ek, "practice"); }); c2.appendChild(eb);
    if (lv >= 10) {
      var cr = CMP_REC[inst], cb = mk("button", "skill"), ci = mk("span", "sico" + (cr && cr.best >= CMP_PASS ? " done" : ""), cr && cr.best >= CMP_PASS ? "✓" : "✎"), ct = mk("span", "stx");
      ct.appendChild(mk("strong", "", "Write a song")); ct.appendChild(mk("small", "", "Choose chords, write a tune and perform it" + (cr ? " · best " + cr.best + "/10" : "")));
      cb.appendChild(ci); cb.appendChild(ct); cb.addEventListener("click", function () { cmpStart(inst, "practice"); }); c2.appendChild(cb);
    }
    box.appendChild(c2);
    var c3 = mk("section", "unit"); c3.appendChild(mk("h4", "", "Level exam")); c3.appendChild(acadExamRow(inst, lv)); box.appendChild(c3);
  }

  /* ---- Diplomas ---- */
  function acadId(name, inst, tag, date) {
    var s = (name || "") + "|" + inst + "|" + tag + "|" + (date || ""), h = 2166136261, i, h2 = 5381, a, b;
    for (i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; h2 = ((h2 << 5) + h2 + s.charCodeAt(i)) >>> 0; }
    a = ("0000" + h.toString(36).toUpperCase()).slice(-4); b = ("0000" + h2.toString(36).toUpperCase()).slice(-4);
    return "YB-" + a + "-" + b;
  }
  function acadTierDone(inst, t) { return t.lv.every(function (lv) { var r = SGE[sgExKey(inst, lv)]; return r && r.pass; }); }
  function acadHasDiploma(inst, k) { return !!(STU.dip && STU.dip[inst + ":" + k]); }
  function acadCheckDiplomas(silent) {
    ["piano", "guitar"].forEach(function (inst) {
      ACAD_TIERS.forEach(function (t) {
        var key = inst + ":" + t.k;
        if (STU.dip[key] || !acadTierDone(inst, t)) return;
        var dates = t.lv.map(function (lv) { return SGE[sgExKey(inst, lv)].date || dayKey(); }).sort(), date = dates[dates.length - 1], nm = (STU.name || "").trim() || "Learner";
        STU.dip[key] = { date: date, name: nm, id: acadId(nm, inst, t.k, date) }; stuSave();
        if (!silent) { acadXp(200, t.n); acadCelebrate(t.n, "You earned the " + t.n + " on " + (inst === "piano" ? "piano" : "guitar") + ". Find it under Me, Diplomas and awards.", "★"); }
      });
    });
  }
  function acadDiplomaCanvas(inst, t, rec) {
    var c = document.createElement("canvas"), g, i, name = rec.name;
    c.width = 1200; c.height = 800; c.className = "sg-cert"; g = c.getContext("2d");
    g.fillStyle = "#0B1411"; g.fillRect(0, 0, 1200, 800);
    g.strokeStyle = "#DDB252"; g.lineWidth = 8; g.strokeRect(26, 26, 1148, 748); g.lineWidth = 2; g.strokeRect(46, 46, 1108, 708); g.strokeRect(58, 58, 1084, 684);
    g.strokeStyle = "rgba(221,178,82,0.26)"; g.lineWidth = 2;
    for (i = 0; i < 5; i++) { g.beginPath(); g.moveTo(110, 640 + i * 12); g.lineTo(1090, 640 + i * 12); g.stroke(); }
    g.textAlign = "center"; g.fillStyle = "#DDB252"; g.font = "700 44px Fraunces, Georgia, serif"; g.fillText("YoBeat Academy", 600, 130);
    g.fillStyle = "#EFE8D6"; g.font = "700 54px Fraunces, Georgia, serif"; g.fillText(t.n, 600, 210);
    g.fillStyle = "#9DB0A6"; g.font = "400 24px Figtree, Arial, sans-serif"; g.fillText("is awarded to", 600, 268);
    var fs = 78; g.font = "700 " + fs + "px Fraunces, Georgia, serif";
    while (g.measureText(name).width > 900 && fs > 36) { fs -= 4; g.font = "700 " + fs + "px Fraunces, Georgia, serif"; }
    g.fillStyle = "#FFFFFF"; g.fillText(name, 600, 360);
    g.fillStyle = "#EFE8D6"; g.font = "400 30px Figtree, Arial, sans-serif";
    g.fillText("for " + (inst === "piano" ? "piano" : "guitar") + ": levels " + t.lv[0] + " to " + t.lv[t.lv.length - 1], 600, 436);
    g.fillStyle = "#9DB0A6"; g.font = "italic 400 25px Fraunces, Georgia, serif";
    var words = ("Passed every level exam: " + t.skills + ".").split(" "), line = "", y = 492;
    words.forEach(function (w) { var test = line ? line + " " + w : w; if (g.measureText(test).width > 880) { g.fillText(line, 600, y); y += 34; line = w; } else line = test; });
    g.fillText(line, 600, y);
    g.beginPath(); g.arc(1030, 570, 58, 0, 6.2832); g.fillStyle = "#DDB252"; g.fill();
    g.fillStyle = "#0B1411"; g.font = "700 74px Fraunces, Georgia, serif"; g.fillText(t.k, 1030, 596);
    g.fillStyle = "#9DB0A6"; g.font = "400 22px Figtree, Arial, sans-serif"; g.textAlign = "left";
    g.fillText("Awarded " + rec.date, 120, 716); g.textAlign = "right"; g.fillText("Certificate ID " + rec.id, 1080, 716);
    return c;
  }
  function acadOpenDiploma(inst, t) {
    var rec = STU.dip[inst + ":" + t.k]; if (!rec) return;
    $id("ear-sheet").hidden = false; document.body.classList.add("sheet-open");
    $id("ear-meta").textContent = (inst === "piano" ? "Piano" : "Guitar") + " · Diploma"; $id("ear-title").textContent = t.n;
    var body = $id("ear-body"); body.innerHTML = "";
    var c = acadDiplomaCanvas(inst, t, rec), b = mk("button", "cta big", "Save diploma image");
    b.addEventListener("click", function () {
      c.toBlob(function (bl) { if (!bl) return; var a = document.createElement("a"); a.href = URL.createObjectURL(bl); a.download = "yobeat-" + t.short.toLowerCase() + "-diploma-" + inst + ".png"; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000); });
    });
    body.appendChild(c); body.appendChild(b);
    body.appendChild(mk("p", "sg-p", "This is a YoBeat certificate, not an accredited qualification. The ID is unique to you and the date it was earned."));
  }
  function acadRenderAwards() {
    var box = $id("me-awards"); if (!box) return;
    box.innerHTML = "";
    ["piano", "guitar"].forEach(function (inst) {
      box.appendChild(mk("h4", "aw-h", inst === "piano" ? "Piano" : "Guitar"));
      ACAD_TIERS.forEach(function (t) {
        var got = acadHasDiploma(inst, t.k), n = t.lv.filter(function (lv) { var r = SGE[sgExKey(inst, lv)]; return r && r.pass; }).length;
        var b = mk("button", "skill awrow" + (got ? " got" : "")), ic = mk("span", "sico" + (got ? " done" : ""), got ? "★" : t.k), tx = mk("span", "stx");
        tx.appendChild(mk("strong", "", t.n)); tx.appendChild(mk("small", "", got ? "Earned " + STU.dip[inst + ":" + t.k].date + " · tap to view" : n + " of " + t.lv.length + " level exams passed"));
        b.appendChild(ic); b.appendChild(tx);
        b.addEventListener("click", function () { if (got) acadOpenDiploma(inst, t); else lrnToast("Pass the level exams for levels " + t.lv[0] + " to " + t.lv[t.lv.length - 1] + " to earn it."); });
        box.appendChild(b);
      });
    });
    var lv = mk("p", "hint", "Level certificates are on each level's exam, in the Learn tab and the Songs tab.");
    box.appendChild(lv);
  }

/* ==== 285-guide.js ==== */
/* ---------- Guide: an offline teaching assistant that explains the app and operates it while you watch ----------
   It has three parts: a runner that performs steps (move the pointer, tap, play notes, talk), a topic list with scripts
   (286-guide-topics.js) and a matcher that turns what the person types or says into a topic. Nothing here needs a network. */
var GD = { pace: 1, expect: null, open: false, run: null, seq: 0, voice: true, el: {}, fast: false, missing: [], listening: false, hist: [], lastTopic: null };
var GD_STOP = { stop: true };

function gdEsc(s) { return String(s).replace(/[&<>]/g, function (c) { return c === "&" ? "&amp;" : c === "<" ? "&lt;" : "&gt;"; }); }
function gdVisible(el) {
  if (!el || !el.getClientRects || !el.getClientRects().length) return false;
  var r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return false;
  for (var n = el; n && n.nodeType === 1; n = n.parentNode) { if (n.hidden) return false; }
  return true;
}
/* a target is a CSS selector, "selector|text it contains", a function, or an element */
function gdFind(sel) {
  if (!sel) return null;
  if (typeof sel === "function") { try { return sel(); } catch (e) { return null; } }
  if (sel.nodeType) return sel;
  var p = String(sel).split("|"), list = document.querySelectorAll(p[0]), want = p[1] ? p[1].toLowerCase() : "", i;
  for (i = 0; i < list.length; i++) if (gdVisible(list[i]) && (!want || list[i].textContent.toLowerCase().indexOf(want) >= 0)) return list[i];
  return null;
}
function gdSleep(ms) {
  var run = GD.run;
  if (GD.fast) ms = Math.min(ms, 30); else ms = ms * GD.pace;
  return new Promise(function (res) {
    var t = setTimeout(done, ms);
    function done() { clearTimeout(t); if (run) { var k = run.skips.indexOf(done); if (k >= 0) run.skips.splice(k, 1); } res(); }
    if (run) run.skips.push(done);
  }).then(gdGate);
}
function gdGate() {
  var run = GD.run;
  if (!run) return Promise.resolve();
  if (run.stop) return Promise.reject(GD_STOP);
  if (!run.paused) return Promise.resolve();
  return new Promise(function (res) { run.resume = res; }).then(gdGate);
}
/* on a phone the Studio keeps some controls behind its More button: open it the way a person would */
async function gdReveal(sel) {
  sGuideReveal(sel);
  if (typeof sel !== "string" || typeof SU === "undefined" || !SU.open || !SU.el || SU.el.classList.contains("more")) return;
  var raw = document.querySelector(sel.split("|")[0]), more = document.getElementById("st-more");
  if (!raw || !raw.closest || !raw.closest(".st-x") || !gdVisible(more)) return;
  gdCaption("On a phone, More shows the rest of the controls.", 0, 0);
  await gdPoint(more); await gdTap(more); await gdSleep(300);
}
async function gdFindWait(sel, ms) {
  var el = gdFind(sel);
  if (!el) await gdReveal(sel);
  var end = Date.now() + (GD.fast ? 900 : (ms || 1600));
  el = el || gdFind(sel);
  while (!el && Date.now() < end) { await gdSleep(60); el = gdFind(sel); }
  if (!el) GD.missing.push(typeof sel === "function" ? "(function)" : String(sel));
  return el;
}

/* ---- voice out ---- */
function gdPickVoice() {
  if (!window.speechSynthesis) return null;
  var vs = speechSynthesis.getVoices() || [], lang = (navigator.language || "en").slice(0, 2), best = null, i;
  for (i = 0; i < vs.length; i++) {
    var v = vs[i]; if (v.lang.slice(0, 2) !== lang) continue;
    if (!best || (v.localService && !best.localService) || (/natural|premium|enhanced|google/i.test(v.name) && !/natural|premium|enhanced|google/i.test(best.name) && v.localService === best.localService)) best = v;
  }
  return best;
}
function gdSpeak(text) {
  return new Promise(function (res) {
    if (!GD.voice || GD.fast || !window.speechSynthesis || !window.SpeechSynthesisUtterance) { res(); return; }
    var done = false, u = new SpeechSynthesisUtterance(text.replace(/[*_`#]/g, "")), v = gdPickVoice();
    function fin() { if (done) return; done = true; clearTimeout(guard); var run = GD.run; if (run) { var k = run.skips.indexOf(fin); if (k >= 0) run.skips.splice(k, 1); } res(); }
    if (v) { u.voice = v; u.lang = v.lang; }
    u.rate = GD.pace > 1.8 ? 0.7 : GD.pace > 1.2 ? 0.85 : 1; u.onend = fin; u.onerror = fin;
    var guard = setTimeout(fin, (1500 + text.length * 80) * GD.pace);
    if (GD.run) GD.run.skips.push(fin);
    try { speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) { fin(); }
  });
}
function gdSilence() { try { if (window.speechSynthesis) speechSynthesis.cancel(); } catch (e) {} }

/* ---- overlay: spotlight, pointer, caption bar ---- */
/* the full-screen instrument hides everything outside itself, so the overlay moves in with it */
function gdHost() {
  var host = document.fullscreenElement || document.body;
  [GD.el.ov, GD.el.sheet].forEach(function (n) { if (n && n.parentNode !== host) host.appendChild(n); });
}
function gdOverlay(on) {
  gdHost();
  var o = GD.el.ov; o.hidden = !on;
  if (!on) { GD.el.spot.style.opacity = "0"; GD.el.ptr.style.opacity = "0"; GD.ptrAt = null; }
}
function gdCaption(text, step, total) {
  GD.el.txt.textContent = text;
  GD.el.cnt.textContent = total ? step + " of " + total : "";
  GD.el.ttl.textContent = GD.run ? GD.run.title : "";
}
function gdPlaceBar(rect) {
  var low = rect && (rect.top + rect.height / 2) > window.innerHeight * 0.5;
  GD.el.bar.classList.toggle("top", !!low);
}
async function gdPoint(el, o) {
  o = o || {};
  if (!el) { GD.el.spot.style.opacity = "0"; GD.el.ptr.style.opacity = "0"; GD.ptrAt = null; return; }
  try { el.scrollIntoView({ block: "center", inline: "center", behavior: "auto" }); } catch (e) {}
  await gdSleep(GD.fast ? 0 : 90);
  var r = el.getBoundingClientRect(), pad = o.pad == null ? 6 : o.pad, s = GD.el.spot, p = GD.el.ptr;
  s.style.opacity = "1";
  s.style.left = (r.left - pad) + "px"; s.style.top = (r.top - pad) + "px"; s.style.width = (r.width + pad * 2) + "px"; s.style.height = (r.height + pad * 2) + "px";
  s.style.borderRadius = Math.min(18, Math.max(8, r.height / 3)) + "px";
  var x = r.left + Math.min(r.width * 0.6, r.width - 4), y = r.top + Math.min(r.height * 0.6, r.height - 4);
  p.style.opacity = "1"; p.style.transform = "translate(" + Math.round(x) + "px," + Math.round(y) + "px)";
  GD.ptrAt = { x: x, y: y };
  gdPlaceBar(r);
  await gdSleep(o.quick ? 260 : 720);
}
async function gdPulse() {
  var p = GD.el.ptr; p.classList.add("tap"); await gdSleep(220); p.classList.remove("tap");
}
/* a real tap: the same events a finger would send, so the app reacts exactly as it does for the person */
function gdActivate(el) {
  var r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
  function pe(type) { try { el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 91, pointerType: "touch", isPrimary: true, button: 0, buttons: type === "pointerup" ? 0 : 1, clientX: x, clientY: y })); } catch (e) {} }
  if (el.hasAttribute("data-midi") || el.hasAttribute("data-chord") || el.classList.contains("gc")) { pe("pointerdown"); return function () { pe("pointerup"); }; }
  el.click(); return function () {};
}
async function gdTap(el, hold) {
  await gdPulse();
  var rel = gdActivate(el);
  if (hold) { await gdSleep(hold); }
  rel();
}
function gdSetValue(el, v) {
  if (el.tagName === "SELECT") {
    var i, hit = -1; for (i = 0; i < el.options.length; i++) if (el.options[i].value === String(v) || el.options[i].textContent === String(v)) { hit = i; break; }
    if (hit < 0) return false; el.selectedIndex = hit;
  } else el.value = v;
  el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true }));
  return true;
}

/* ---- the steps ---- */
var GD_VIEW_LABEL = { learn: "Learn", songs: "Songs", play: "Play", tools: "Tools", me: "Me" };
function gdUi(fn) { try { return fn(); } catch (e) { return null; } }
async function gdEnsureStage(mode) {
  if (typeof SU !== "undefined" && SU.open) { sClose(); await gdSleep(200); }
  if (!PL.open) { openStage(mode); await gdSleep(GD.fast ? 250 : 500); } else if (PL.mode !== mode) { setMode(mode); await gdSleep(GD.fast ? 250 : 300); }
  await gdSleep(GD.fast ? 150 : 250);
}
async function gdEnsureStudio() {
  if (PL.open) { closeStage(); await gdSleep(200); }
  if (!SU.open) { sOpen(); await gdSleep(GD.fast ? 120 : 900); var m = document.getElementById("st-modal"); if (m && !m.hidden) { m.hidden = true; try { localStorage.setItem("yobeat-studio-tour", "1"); } catch (e) {} } }
}
function gdNoteMidi(n) { return typeof n === "number" ? n : tMidi(n); }

async function gdStep(s, run, i, n) {
  await gdGate();
  if (s.studioPath) { if (!SU.open) { var sp = gdStudioPath(); for (var a = 0; a < sp.length; a++) await gdStep(sp[a], run, i, n); } return; }
  if (s.stagePath) {
    if (PL.open) { await gdEnsureStage(s.stagePath); return; }
    var gp = gdStagePath(s.stagePath); for (var b = 0; b < gp.length; b++) await gdStep(gp[b], run, i, n); return;
  }
  if (s.unless && gdFind(s.unless)) return;
  if (s.when && !gdFind(s.when)) return;
  var said = null, target = null;
  if (s.cap !== undefined || s.say !== undefined) { var txt = s.say || s.cap; gdCaption(txt, i + 1, n); }
  /* places to be */
  if (s.view) {
    var tab = document.getElementById("tab-" + s.view);
    if (typeof SU !== "undefined" && SU.open) { sClose(); await gdSleep(200); }
    if (PL.open) { closeStage(); await gdSleep(200); }
    if (s.say) said = gdSpeak(s.say);
    await gdPoint(tab, { quick: true }); await gdPulse(); showView(s.view); await gdSleep(300);
    if (said) await said; else if (s.say === undefined) await gdSleep(200);
    return;
  }
  if (s.stage) { await gdEnsureStage(s.stage); }
  if (s.studio) { await gdEnsureStudio(); }
  if (s.closeStage && PL.open) { closeStage(); await gdSleep(200); }
  if (s.closeStudio && SU.open) { sClose(); await gdSleep(200); }
  var sel = s.tap || s.point || s.you || s.set;
  if (sel) {
    target = await gdFindWait(sel);
    if (s.say) said = gdSpeak(s.say);
    if (target) await gdPoint(target, { pad: s.pad });
  } else if (s.say) {
    GD.el.spot.style.opacity = "0"; GD.el.ptr.style.opacity = "0"; GD.ptrAt = null;
    said = gdSpeak(s.say);
  }
  /* actions on the target */
  if (target && s.tap) { await gdTap(target, s.hold); }
  if (target && s.set) { await gdPulse(); gdSetValue(target, s.value); await gdSleep(200); }
  if (s.you && target) {
    GD.el.txt.textContent = (s.say || "") + (s.say ? "  " : "") + "Your turn: do it yourself, or press Next to let me.";
    await new Promise(function (res) {
      function done() { target.removeEventListener("click", done, true); target.removeEventListener("pointerdown", done, true); res(); }
      target.addEventListener("click", done, true); target.addEventListener("pointerdown", done, true);
      run.skips.push(function () { done(); if (s.tapOnSkip !== false) gdActivate(target)(); });
      if (GD.fast) setTimeout(done, 20);
    });
    await gdGate();
  }
  /* playing music through the real instruments */
  if (s.play) { await gdPlayAct(s.play); }
  if (s.keys) { await gdKeys(s.keys, s.gap || 520, s.hold || 380); }
  if (s.chords) { await gdChordTaps(s.chords, s.gap || 1300); }
  if (s.gfrets) { await gdFretTaps(s.gfrets, s.gap || 520); }
  if (s.light) { await gdLight(s.light); }
  if (s.together) { await gdTogether(s.together); }
  if (s.expect) { await gdExpect(s.expect, s, run); }
  if (s.fn) { await s.fn(run); }
  if (s.wait) await gdSleep(s.wait);
  if (said) await said;
  await gdSleep(GD.fast ? 0 : (s.pause == null ? 250 : s.pause));
}
function gdPlayAct(a) {
  if (a.chord) { try { tutShow({ chord: a.chord }); tutPlay({ chord: a.chord }); } catch (e) {} return gdSleep(1500); }
  if (a.notes) { try { tutShow({ notes: a.notes }); tutPlay({ notes: a.notes }); } catch (e) {} return gdSleep(Math.min(5000, 500 * a.notes.length + 600)); }
  return Promise.resolve();
}
async function gdKeys(names, gap, hold) {
  var mids = names.map(gdNoteMidi);
  if (PL.open && PL.mode === "piano") { try { lrnFitPiano(mids); } catch (e) {} await gdSleep(GD.fast ? 0 : 350); }
  for (var i = 0; i < mids.length; i++) {
    var el = plKeys[mids[i]]; if (!el) continue;
    await gdPoint(el, { quick: true, pad: 2 }); await gdTap(el, hold); await gdSleep(Math.max(0, gap - hold - 480));
  }
}
async function gdChordTaps(names, gap) {
  for (var i = 0; i < names.length; i++) {
    var el = plEl.chords.querySelector('[data-chord="' + names[i] + '"]'); if (!el) { GD.missing.push("chord " + names[i]); continue; }
    await gdPoint(el, { quick: true }); await gdTap(el, 450); await gdSleep(gap - 700);
  }
}
async function gdFretTaps(list, gap) {
  for (var i = 0; i < list.length; i++) {
    var el = plEl.board.querySelector('.gc[data-str="' + list[i][0] + '"][data-fret="' + list[i][1] + '"]'); if (!el) { GD.missing.push("fret " + list[i]); continue; }
    await gdPoint(el, { quick: true, pad: 2 }); await gdTap(el, 260); await gdSleep(Math.max(0, gap - 740));
  }
}
/* notes sounding at the same moment, with the keys lit */
async function gdTogether(names) {
  try { tutShow({ notes: names }); } catch (e) {}
  initAudio(); try { lrnVoice("piano"); } catch (e) {}
  var t = ctx.currentTime + 0.05; names.forEach(function (n) { playMidi(tMidi(n), t, 1.8, 0.8); });
  await gdSleep(2000);
}
function gdNoteName(m) { return ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"][((m % 12) + 12) % 12]; }
/* "your turn": listen to what the person plays on the real instrument, guide them, and move on when they get it */
function gdExpect(x, s, run) {
  return new Promise(function (res) {
    var need = [];
    if (x.notes) x.notes.forEach(function (n) { need.push({ k: "n", m: gdNoteMidi(n) }); });
    if (x.chords) x.chords.forEach(function (c) { need.push({ k: "c", name: c }); });
    if (x.chord) need.push({ k: "c", name: x.chord });
    var E = { need: need, i: 0, found: {}, any: x.any !== false, order: x.order !== false, wrong: 0, last: 0, done: false };
    function finish(skipped) {
      if (E.done) return; E.done = true; GD.expect = null;
      var k = run.skips.indexOf(skip); if (k >= 0) run.skips.splice(k, 1);
      if (!skipped) { var praise = x.praise || "Yes, that's it. Well done."; GD.el.txt.textContent = praise; gdSpeak(praise); gdSleep(1500).then(res, res); } else res();
    }
    function skip() { finish(true); }
    GD.expect = E; E.finish = finish; E.hint = function () { gdExpectHint(E); };
    run.skips.push(skip);
    GD.el.txt.textContent = (s.say ? s.say + "  " : "") + "Your turn. Play it yourself on the instrument, or press Next to skip.";
    gdExpectHint(E);
    if (GD.fast) setTimeout(function () { finish(false); }, 30);
  });
}
function gdExpectHint(E) {
  if (E.done || GD.fast) return;
  var n = E.order ? E.need[E.i] : E.need.filter(function (q, i) { return !E.found[i]; })[0]; if (!n) return;
  var el = n.k === "n" ? (typeof plKeys !== "undefined" ? plKeys[n.m] : null) : (plEl && plEl.chords ? plEl.chords.querySelector('[data-chord="' + n.name + '"]') : null);
  if (el && gdVisible(el)) gdPoint(el, { quick: true, pad: 2 }).catch(function () {});
}
/* called from the instruments (via lessonHit) for every note or chord the person plays */
function gdHit(kind, key) {
  var E = GD.expect; if (!E || E.done) return;
  var hit = -1, i;
  function same(n) { return kind === "n" ? n.k === "n" && (E.any ? ((Number(key) - n.m) % 12 + 12) % 12 === 0 : Number(key) === n.m) : kind === "c" && n.k === "c" && n.name === key; }
  if (E.order) { if (E.need[E.i] && same(E.need[E.i])) hit = E.i; }
  else for (i = 0; i < E.need.length; i++) if (!E.found[i] && same(E.need[i])) { hit = i; break; }
  if (hit >= 0) {
    E.found[hit] = 1; if (E.order) E.i++; E.wrong = 0;
    var left = E.need.length - Object.keys(E.found).length;
    if (!left) { E.finish(false); return; }
    GD.el.txt.textContent = "Good. " + left + " more to go."; E.hint();
  } else if (kind === "n" || kind === "c") {
    var now = Date.now(); if (now - E.last < 1400) return; E.last = now; E.wrong++;
    var got = kind === "n" ? gdNoteName(Number(key)) : key, want = E.order ? E.need[E.i] : E.need.filter(function (q, j) { return !E.found[j]; })[0];
    var wn = want ? (want.k === "n" ? gdNoteName(want.m) : want.name) : "";
    var msg = "That was " + got + ". " + (E.wrong > 1 ? "Follow the glowing " : "Look for ") + wn + ".";
    GD.el.txt.textContent = msg; gdSpeak(msg); E.hint();
  }
}
function gdLight(a) { try { tutShow(a); } catch (e) {} return gdSleep(900); }

/* ---- running a script ---- */
async function gdRun(script, title, arg) {
  if (GD.run) { gdStopRun(); await new Promise(function (r) { setTimeout(r, 40); }); }
  var steps = typeof script === "function" ? script(arg) : script, run = { id: ++GD.seq, title: title || "Guide", stop: false, paused: false, resume: null, skips: [], cleanup: [] };
  GD.run = run; GD.missing = [];
  gdSheet(false); gdOverlay(true); GD.el.pause.textContent = "Pause"; GD.el.bar.hidden = false; document.body.classList.add("gd-run");
  var ok = true;
  try {
    for (var i = 0; i < steps.length; i++) { run.index = i; await gdStep(steps[i], run, i, steps.length); }
  } catch (e) { if (e !== GD_STOP) { ok = false; try { console.error(e); } catch (x) {} } }
  run.cleanup.forEach(function (f) { try { f(); } catch (e) {} });
  if (GD.run === run) {
    GD.run = null; gdSilence(); gdOverlay(false); GD.el.bar.hidden = true; document.body.classList.remove("gd-run");
    if (!run.stop) gdFinished(run.title, ok);
    else if (run.byUser) { gdSay("Stopped. Ask me anything else, or pick a topic."); gdSheet(true); }
  }
}
function gdStopRun() {
  var run = GD.run; if (!run) return;
  run.stop = true; if (run.resume) run.resume(); run.skips.slice().forEach(function (f) { f(); }); gdSilence();
}
function gdStopUser() {
  var run = GD.run; if (!run) return;
  /* stop whatever the guide started */
  try { if (typeof SU !== "undefined" && SU.open && ST.playing) stStop(); } catch (e) {}
  try { if (typeof BEAT !== "undefined" && BEAT.on) beatStop(); } catch (e) {}
  run.byUser = true; gdStopRun();
}
function gdPauseToggle() {
  var run = GD.run; if (!run) return;
  run.paused = !run.paused; GD.el.pause.textContent = run.paused ? "Continue" : "Pause";
  if (!run.paused && run.resume) { var r = run.resume; run.resume = null; r(); }
  if (run.paused) { try { if (window.speechSynthesis) speechSynthesis.pause(); } catch (e) {} } else { try { if (window.speechSynthesis) speechSynthesis.resume(); } catch (e) {} }
}
function gdNext() { var run = GD.run; if (!run) return; if (run.paused) gdPauseToggle(); run.skips.slice().forEach(function (f) { f(); }); gdSilence(); }
function gdFinished(title, ok) {
  gdSay(ok ? "That's the end of \"" + title + "\". Want to see it again or learn something else?" : "Something got in the way of that lesson, so I stopped. Try it again, or ask me something else.", [["Show it again", function () { gdRunTopic(GD.lastTopic); }], ["More topics", function () { gdTopicsList(); }]]);
  gdSheet(true);
}

/* ---- the matcher: what did the person ask for? ---- */
var GD_STOPW = "a an the is are am to of in on at for and or do does did i me my you your can how what where when why which it its this that with be have has just please want need like some any about into from there here would could should will tell show teach explain help us we get got mean means".split(" ");
function gdStem(w) {
  if (w.length > 5 && /ing$/.test(w)) w = w.slice(0, -3); else if (w.length > 4 && /ed$/.test(w)) w = w.slice(0, -2); else if (w.length > 4 && /es$/.test(w)) w = w.slice(0, -2); else if (w.length > 3 && /s$/.test(w)) w = w.slice(0, -1);
  if (w.length > 3 && /([^aeiou])\1$/.test(w) && !/ll$|ss$/.test(w)) w = w.slice(0, -1);
  return w;
}
function gdTokens(text, keepStop) {
  return String(text).toLowerCase().replace(/[^a-z0-9#\s]/g, " ").split(/\s+/).filter(function (w) { return w && (keepStop || GD_STOPW.indexOf(w) < 0); }).map(gdStem);
}
var GD_IDX = null;
function gdIndex() {
  if (GD_IDX) return GD_IDX;
  var df = {}, N = GD_TOPICS.length;
  GD_TOPICS.forEach(function (t) {
    t._toks = {}; gdTokens(t.t + " " + t.k).forEach(function (w) { t._toks[w] = 1; });
    t._tt = {}; gdTokens(t.t).forEach(function (w) { t._tt[w] = 1; });
    t._ph = String(t.k).split(",").map(function (p) { return gdTokens(p); }).filter(function (p) { return p.length > 1; });
    Object.keys(t._toks).forEach(function (w) { df[w] = (df[w] || 0) + 1; });
  });
  GD_IDX = { df: df, N: N }; return GD_IDX;
}
function gdScore(q) {
  var ix = gdIndex(), qt = gdFuzz(gdTokens(q)), qs = {}, out = [], concept = /^\s*(what|explain|define|meaning|why)\b/i.test(q);
  qt.forEach(function (w) { qs[w] = 1; });
  GD_TOPICS.forEach(function (t) {
    var sc = 0, hit = 0;
    qt.forEach(function (w) { if (t._toks[w]) { sc += Math.log(1 + ix.N / ix.df[w]) * (t._tt[w] ? 1.6 : 1); hit++; } });
    t._ph.forEach(function (p) { if (p.every(function (w) { return qs[w]; })) sc += 2.2 * p.length; });
    if (hit && qt.length) sc *= 0.7 + 0.3 * (hit / qt.length);
    if (concept && (t.g === "theory" || t.g === "sound")) sc *= 1.35;
    out.push({ t: t, s: sc });
  });
  out.sort(function (a, b) { return b.s - a.s; });
  return out;
}
/* things that are not fixed topics: a chord name, a note, a tempo */
function gdDynamic(q) {
  var low = q.toLowerCase(), m;
  var chordWord = /chord|play|show|how|finger/.test(low);
  if (chordWord && typeof G_LIB !== "undefined") {
    var words = q.replace(/[^A-Za-z0-9#]/g, " ").split(/\s+/), i, pick = null;
    for (i = 0; i < words.length; i++) if (/^chords?$/i.test(words[i + 1] || "") && G_LIB[words[i].charAt(0).toUpperCase() + words[i].slice(1)] && !/^(a|i)$/.test(words[i])) { pick = words[i].charAt(0).toUpperCase() + words[i].slice(1); break; }
    if (!pick) for (i = 0; i < words.length; i++) if (/^[A-G]/.test(words[i]) && G_LIB[words[i]] && !(i === 0 && words[i] === "A")) { pick = words[i]; break; }
    if (!pick && /chord/.test(low)) for (i = 0; i < words.length; i++) if (words[i] === "A" && i > 0 && /chord/.test(low) && /(play|show|how).*\bA\b.*chord|chord.*\bA\b/.test(q) && !/ a \w+ chord/.test(" " + q + " ")) { pick = "A"; break; }
    if (pick) return { id: "chord:" + pick, t: "The " + pick + " chord", a: "Here is how to play " + pick + " on the guitar.", s: gdChordScript(pick) };
  }
  if ((m = /(?:metronome|tempo|bpm|speed)\D{0,16}(\d{2,3})/.exec(low)) || (m = /(\d{2,3})\s*(?:bpm|beats)/.exec(low))) {
    var bpm = Math.max(30, Math.min(240, Number(m[1])));
    return { id: "metro:" + bpm, t: "Metronome at " + bpm, a: "Setting the metronome to " + bpm + " beats per minute.", s: [{ view: "tools", say: "Opening Tools." }, { point: "#mt-bpm", say: "I'll set the metronome to " + bpm + ".", fn: function () { toolMetSet(bpm); } }, { tap: "#mt-go", say: "And start it. Press it again to stop." }, { wait: 2500 }, { tap: "#mt-go", say: "Stopped." }] };
  }
  if (!/chord/.test(low) && (/\b(where|find|locate|which|show)\b/.test(low) || /\bnote\b/.test(low))) {
    var nm = null; m = /middle\s+c\b/i.exec(q);
    if (m) nm = "C"; else { m = /(?:^|\s)([A-G])(#|\s*sharp|\s*flat)?(?=\s|$|\?|\.)/.exec(q.replace(/^A\s/, "")); if (m) nm = m[1] + (m[2] ? (/#|sharp/.test(m[2]) ? "#" : "b") : ""); }
    if (nm && tMidi(nm + "4") > 0) return { id: "note:" + nm, t: "Where is " + nm + "?", a: "Let me show you every " + nm + " on the piano.", s: gdNoteScript(nm) };
  }
  return null;
}
function gdChordScript(name) {
  return [
    { view: "play", say: "Let's open the guitar from the Play tab." },
    { tap: ".lcard[data-inst=guitar]", say: "Tap Guitar." },
    { wait: 500 },
    { say: "This is the " + name + " chord. The dots on the neck show where your fingers go, and the strings you strum are the ones with a dot.", fn: function () { tutShow({ chord: name }); } },
    { wait: 2500 },
    { tap: "#pl-chords [data-chord=\"" + name + "\"]", say: "Tap the chord button on the right to strum it. Listen.", hold: 400 },
    { wait: 1400 },
    { tap: "#pl-chords [data-chord=\"" + name + "\"]", say: "Once more, slowly. Press the dotted frets, then strum from the thickest string down.", hold: 400 },
    { wait: 1500 },
    { say: "Try it on your own guitar now, and press Next when you're ready." }
  ];
}
function gdNoteScript(nm) {
  return [
    { view: "play", say: "To find notes, we open the piano." },
    { tap: ".lcard[data-inst=piano]", say: "Tap Piano." },
    { wait: 500 },
    { say: "Every " + nm + " is the same note at a different height. Watch them glow.", light: { notes: [nm + "3", nm + "4", nm + "5"] } },
    { keys: [nm + "4", nm + "3", nm + "5"], gap: 1000, say: "Low to high: the left ones are lower." },
    { say: "The letter is printed on the white keys. Black keys are sharps and flats of their neighbours." }
  ];
}
/* run it */
function gdRunTopic(t, arg) {
  if (!t) return;
  GD.lastTopic = t; gdRun(t.s, t.t, arg);
}
function gdAsk(q) {
  q = String(q || "").trim(); if (!q) return;
  gdUser(q);
  var low = q.toLowerCase();
  if (GD.run) {
    if (/^(stop|cancel|quit|enough|exit)/.test(low)) { gdStopUser(); return; }
    if (/^(pause|wait|hold on)/.test(low)) { gdPauseToggle(); return; }
    if (/^(next|skip|continue|go on)/.test(low)) { gdNext(); return; }
  }
  if (gdBrain(q, low)) return;
  if (/^(hi|hello|hey|yo)\b/.test(low) && low.length < 14) { gdSay("Hello! I can show you how anything in YoBeat works, and I'll do it on screen while I explain. What do you want to learn?"); gdTopicChips(); return; }
  if (/^(thanks|thank you|cool|nice|great)/.test(low)) { gdSay("You're welcome! Ask me anything else about the guitar, the piano, the Studio or the rest of the app."); return; }
  if (/(what can you do|help me|what do you know|topics|menu)/.test(low) && low.length < 40) { gdTopicsList(); return; }
  var dyn = gdDynamic(q);
  if (dyn) { GD.lastTopic = dyn; gdSay(dyn.a); gdRunTopic(dyn); return; }
  var res = gdScore(q), top = res[0], second = res[1];
  var strong = top.s >= 3.2 && (top.s >= second.s * 1.12 || top.s >= 7);
  var wants = /\b(show|teach|walk|take me|guide|demonstrate|let'?s|lead me|do it|open|go to|make|create|build|set up|how (do|can|to)|how'?s)\b/.test(low);
  if (top.s >= 2.4 && (strong || !second || top.s - second.s > 0.8)) {
    var t = top.t; GD.lastTopic = t;
    if (wants && t.s) { gdSay(t.a); gdRunTopic(t); }
    else gdSay(t.a, t.s ? [["Show me", function () { gdRunTopic(t); }]].concat(res.slice(1, 3).filter(function (r) { return r.s > 2.4; }).map(function (r) { return [r.t.t, function () { gdSay(r.t.a, r.t.s ? [["Show me", function () { gdRunTopic(r.t); }]] : null); }]; })) : null);
    return;
  }
  var near = res.slice(0, 3).filter(function (r) { return r.s > 1.2; });
  if (near.length) gdSay("I'm not completely sure what you mean. Is it one of these?", near.map(function (r) { return [r.t.t, function () { gdSay(r.t.a, r.t.s ? [["Show me", function () { gdRunTopic(r.t); }]] : null); if (wants && r.t.s) gdRunTopic(r.t); }]; }).concat(gdOnlineBtn(q)));
  else gdSay("I only know how things work inside YoBeat, and I couldn't match that. Try a topic below" + (navigator.onLine === false ? "." : ", or ask the online tutor."), gdOnlineBtn(q));
  if (!near.length) gdTopicChips();
}
function gdOnlineBtn(q) {
  if (navigator.onLine === false) return [];
  return [["Ask the online tutor", function () { gdSheet(false); try { ttOpen(); ttSend(q); } catch (e) {} }]];
}

/* ---- the panel ---- */
function gdUser(text) { var m = document.createElement("div"); m.className = "gdm me"; m.textContent = text; GD.el.log.appendChild(m); GD.el.log.scrollTop = GD.el.log.scrollHeight; }
function gdSay(text, buttons) {
  var m = document.createElement("div"); m.className = "gdm bot"; var p = document.createElement("p"); p.textContent = text; m.appendChild(p);
  if (buttons && buttons.length) { var r = document.createElement("div"); r.className = "gdb"; buttons.forEach(function (b) { var c = document.createElement("button"); c.className = "chip small"; c.textContent = b[0]; c.onclick = function () { b[1](); }; r.appendChild(c); }); m.appendChild(r); }
  GD.el.log.appendChild(m); GD.el.log.scrollTop = GD.el.log.scrollHeight;
  if (GD.open && GD.voice && !GD.fast && !GD.run) gdSpeak(text);
  return m;
}
var GD_GROUPS = [["Getting started", ["tour", "learn", "switch-inst", "progress"]], ["Piano", ["piano-basics", "piano-notes", "piano-sounds", "piano-options", "piano-keys"]], ["Guitar", ["guitar-basics", "guitar-chords", "guitar-strum"]], ["Play along", ["beat", "songs", "ear"]], ["Tools", ["tuner", "metronome", "finder"]], ["Studio", ["studio-intro", "studio-make-song", "studio-chords", "studio-loops", "studio-mixer", "studio-export"]]];
function gdTopic(id) { for (var i = 0; i < GD_TOPICS.length; i++) if (GD_TOPICS[i].id === id) return GD_TOPICS[i]; return null; }
function gdTopicChips() {
  var box = GD.el.chips; box.innerHTML = "";
  var c = gdContext(), lab = document.createElement("small"); lab.className = "gdcl"; lab.textContent = "You're in " + c.label + ". Try:"; box.appendChild(lab);
  c.ids.concat(["quiz"]).forEach(function (id) {
    var b = document.createElement("button"); b.className = "chip small";
    if (id === "quiz") { b.textContent = "Quiz me"; b.onclick = function () { gdQuiz(); }; }
    else { var t = gdTopic(id); if (!t) return; b.textContent = t.t; b.onclick = function () { gdAsk(t.t); }; }
    box.appendChild(b);
  });
  var all = document.createElement("button"); all.className = "chip small"; all.textContent = "All topics"; all.onclick = gdTopicsList; box.appendChild(all);
}
function gdTopicsList() {
  var m = document.createElement("div"); m.className = "gdm bot"; var p = document.createElement("p"); p.textContent = "Pick anything. I'll show you on screen and explain as I go."; m.appendChild(p);
  GD_GROUPS.forEach(function (g) {
    var h = document.createElement("b"); h.className = "gdg"; h.textContent = g[0]; m.appendChild(h);
    var r = document.createElement("div"); r.className = "gdb";
    g[1].forEach(function (id) { var t = gdTopic(id); if (!t) return; var c = document.createElement("button"); c.className = "chip small"; c.textContent = t.t; c.onclick = function () { gdUser(t.t); gdSay(t.a); gdRunTopic(t); }; r.appendChild(c); });
    m.appendChild(r);
  });
  GD.el.log.appendChild(m); GD.el.log.scrollTop = GD.el.log.scrollHeight;
}
function gdSheet(on) {
  var sh = GD.el.sheet; if (!sh) return;
  gdHost();
  if (on === undefined) on = sh.hidden;
  sh.hidden = !on; GD.open = on;
  document.body.classList.toggle("gd-open", on);
  if (on) { gdTopicChips(); if (!GD.el.log.children.length) { gdSay("Hi" + (STU.name ? " " + STU.name : "") + "! I'm your guide. Ask me how anything in YoBeat works, such as the guitar, the piano, the tools or the Studio, and I'll show you on screen while I explain. I can even play and make music for you as I teach."); gdTopicChips(); } try { GD.el.input.focus(); } catch (e) {} }
  else { gdSilence(); if (GD.listening) gdListen(false); }
}
function gdListen(on) {
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition; if (!SR) return;
  if (!on) { GD.listening = false; GD.el.mic.setAttribute("aria-pressed", "false"); try { if (GD.rec) GD.rec.stop(); } catch (e) {} return; }
  var r = new SR(); GD.rec = r; r.lang = navigator.language || "en-US"; r.interimResults = false; r.maxAlternatives = 1;
  r.onresult = function (e) { var t = e.results[0][0].transcript; GD.el.input.value = ""; gdAsk(t); };
  r.onend = function () { GD.listening = false; GD.el.mic.setAttribute("aria-pressed", "false"); };
  r.onerror = function (e) { GD.listening = false; GD.el.mic.setAttribute("aria-pressed", "false"); gdSay(e && e.error === "not-allowed" ? "The microphone is blocked. Allow it in your browser, or type your question." : "I couldn't hear you. Try again, or type it. Voice input needs an internet connection on most phones."); };
  try { r.start(); GD.listening = true; GD.el.mic.setAttribute("aria-pressed", "true"); } catch (e) {}
}
function buildGuide() {
  if (GD.el.sheet) return;
  var d = document, e = GD.el;
  function mk(tag, cls, html) { var n = d.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html; return n; }
  e.fab = mk("button", "gd-fab", "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z\"/><path d=\"M18 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z\"/></svg><span>Guide</span>");
  e.fab.id = "gd-fab"; e.fab.setAttribute("aria-label", "Open the guide");
  e.sheet = mk("section", "gd-sheet"); e.sheet.id = "gd-sheet"; e.sheet.hidden = true; e.sheet.setAttribute("role", "dialog"); e.sheet.setAttribute("aria-label", "Guide");
  e.sheet.innerHTML = "<header class=\"gd-head\"><div><b>Guide</b><small>Shows you how, step by step. Works offline.</small></div><button class=\"gd-ic\" id=\"gd-voice\" aria-pressed=\"true\" aria-label=\"Speak answers\" title=\"Speak answers\">&#128266;</button><button class=\"gd-ic\" id=\"gd-close\" aria-label=\"Close the guide\">&#10005;</button></header><div class=\"gd-log\" id=\"gd-log\" aria-live=\"polite\"></div><div class=\"gd-chips\" id=\"gd-chips\"></div><form class=\"gd-form\" id=\"gd-form\"><button type=\"button\" class=\"gd-ic\" id=\"gd-mic\" aria-pressed=\"false\" aria-label=\"Speak your question\" title=\"Speak your question\">&#127908;</button><input id=\"gd-input\" type=\"text\" autocomplete=\"off\" placeholder=\"Ask: how do I...?\" aria-label=\"Ask the guide\"><button class=\"cta\" id=\"gd-send\" type=\"submit\">Ask</button></form>";
  e.ov = mk("div", "gd-ov"); e.ov.id = "gd-ov"; e.ov.hidden = true;
  e.spot = mk("div", "gd-spot"); e.ptr = mk("div", "gd-ptr", "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M5 3l14 8-6 1.6L10.4 19z\"/></svg><i></i>");
  e.bar = mk("div", "gd-bar"); e.bar.hidden = true; e.bar.setAttribute("role", "status");
  e.bar.innerHTML = "<div class=\"gd-bt\"><small id=\"gd-ttl\"></small><small id=\"gd-cnt\"></small></div><p id=\"gd-txt\"></p><div class=\"gd-bb\"><button class=\"chip small\" id=\"gd-pause\">Pause</button><button class=\"chip small\" id=\"gd-skip\">Next</button><button class=\"chip small\" id=\"gd-pace\">Speed 1x</button><button class=\"chip small\" id=\"gd-stop\">Stop</button></div>";
  e.ov.appendChild(e.spot); e.ov.appendChild(e.ptr); e.ov.appendChild(e.bar);
  d.body.appendChild(e.fab); d.body.appendChild(e.sheet); d.body.appendChild(e.ov);
  e.log = d.getElementById("gd-log"); e.chips = d.getElementById("gd-chips"); e.input = d.getElementById("gd-input"); e.mic = d.getElementById("gd-mic");
  e.txt = d.getElementById("gd-txt"); e.ttl = d.getElementById("gd-ttl"); e.cnt = d.getElementById("gd-cnt"); e.pause = d.getElementById("gd-pause");
  try { GD.voice = localStorage.getItem("yobeat-guide-voice") !== "0"; } catch (x) {}
  var vb = d.getElementById("gd-voice"); vb.setAttribute("aria-pressed", GD.voice ? "true" : "false"); vb.innerHTML = GD.voice ? "&#128266;" : "&#128263;";
  vb.onclick = function () { GD.voice = !GD.voice; vb.setAttribute("aria-pressed", GD.voice ? "true" : "false"); vb.innerHTML = GD.voice ? "&#128266;" : "&#128263;"; try { localStorage.setItem("yobeat-guide-voice", GD.voice ? "1" : "0"); } catch (x) {} if (!GD.voice) gdSilence(); };
  d.getElementById("gd-close").onclick = function () { gdSheet(false); };
  e.fab.onclick = function () { gdSheet(true); };
  d.getElementById("gd-form").onsubmit = function (ev) { ev.preventDefault(); var q = e.input.value; e.input.value = ""; gdAsk(q); };
  e.mic.onclick = function () { gdListen(!GD.listening); };
  if (!(window.SpeechRecognition || window.webkitSpeechRecognition)) e.mic.hidden = true;
  e.pause.onclick = gdPauseToggle; d.getElementById("gd-skip").onclick = gdNext; d.getElementById("gd-pace").onclick = function () { gdSetPace(GD.pace < 1.2 ? 1.6 : GD.pace < 2 ? 2.4 : 1); }; d.getElementById("gd-stop").onclick = gdStopUser;
  d.addEventListener("keydown", function (ev) {
    if (ev.key === "Escape" && GD.run) { ev.preventDefault(); gdStopUser(); }
    else if (ev.key === "Escape" && GD.open) gdSheet(false);
  });
  var pop = d.getElementById("pl-pop");
  if (pop) { var gb = mk("button", "chip", "Ask the guide how this works"); gb.id = "pl-guide"; gb.onclick = function () { var m = d.getElementById("pl-more"); if (m && gdVisible(d.getElementById("pl-opts"))) m.click(); gdSheet(true); }; pop.appendChild(gb); }
  d.addEventListener("fullscreenchange", gdHost);
  if (window.speechSynthesis) { try { speechSynthesis.getVoices(); } catch (x) {} }
}

/* ==== 286-guide-topics.js ==== */
/* ---------- Guide topics: what the guide knows, and the scripts it performs on screen ----------
   t: title, k: keywords (comma separated phrases also count), a: the answer in words, s: steps to act out.
   Steps: {view}, {stage:"piano|guitar"}, {studio:true}, {tap|point|you|set: target, say, value, hold}, {say}, {keys}, {chords}, {gfrets},
   {play:{chord|notes}}, {light}, {fn}, {wait}. A target is a CSS selector, "selector|text it contains" or a function. */

/* paths are worked out when the lesson runs, so a guide started inside the Studio doesn't walk back out of it */
function gdToStudio() { return [{ studioPath: true }]; }
function gdStudioPath() { return [{ view: "play", say: "The Studio lives on the Play tab." }, { tap: "#open-studio", say: "Tap Studio to open it." }, { studio: true, wait: 300 }]; }
function gdToStage(inst) { return [{ stagePath: inst }]; }
function gdStagePath(inst) { return [{ view: "play", say: "Free play lives on the Play tab." }, { tap: ".lcard[data-inst=" + inst + "]", say: "Tap " + (inst === "piano" ? "Piano" : "Guitar") + " to open it full screen." }, { stage: inst, wait: 300 }]; }
/* chord and pattern tools need an instrument track selected */
function gdInstTrack() {
  var t = stTrack(ST.sel), ok = function (x) { return x && x.kind !== "audio" && x.kind !== "drums" && x.kind !== "bass"; };
  if (ok(t)) return;
  var f = ST.proj.tracks.filter(ok)[0];
  if (f) { ST.sel = f.id; sHeads(); sPanel(); } else sAddTrack("piano");
}
function gdStTab(tab, say) { return { tap: "#studio [data-tab=" + tab + "]", say: say }; }
function gdStMenu(label) { return [{ tap: ".st-add", say: "Tap Add track." }, { tap: "#st-menu button|" + label, say: "Choose " + label + "." }]; }

var GD_TOPICS = [
  /* ---------------- getting started ---------------- */
  { id: "tour", t: "A tour of the app", g: "start", k: "tour, overview, what is this app, how does it work, getting started, begin, start here, tabs, navigate, menu, around the app, introduce",
    a: "YoBeat has five tabs: Learn for lessons, Songs for pieces to perform, Play for free play and the Studio, Tools for the tuner and metronome, and Me for progress and settings.",
    s: [{ view: "learn", say: "Welcome to YoBeat. This is the Learn tab, your path of short practical lessons for piano or guitar." },
      { point: "#lrn-path", say: "Every skill here is a lesson. You play it on the instrument, and it lights up where to put your fingers." },
      { view: "songs", say: "Songs has real pieces to listen to and perform, with a score at the end." },
      { view: "play", say: "Play opens the piano or guitar full screen, and the Studio where you make your own music." },
      { point: "#open-studio", say: "This card is the Studio, a small recording studio inside the app." },
      { view: "tools", say: "Tools has a tuner, a metronome and a chord finder." },
      { view: "me", say: "Me shows your progress and awards, and holds Settings and Help." },
      { view: "learn", say: "Press the Guide button any time and ask me how to do something. I'll show you on screen." }] },
  { id: "learn", t: "How lessons work", g: "start", k: "lesson, skill, level, star, path, learn, practise, practice, exercise, progress, unlock, next lesson, how do i learn",
    a: "Each level has six skills. Open a skill, tap Practise, and the instrument lights up where to play. Finish the exercises to earn stars and unlock the next skill.",
    s: [{ view: "learn", say: "Lessons are on the Learn tab." }, { point: "#lrn-level", say: "Your level is a list of skills. Each skill is a short lesson." },
      { tap: "#lrn-level .skill", say: "Tap a skill to open it." }, { point: "#sh-body", say: "Read the short note only when you need it. The playing is the lesson." },
      { point: "#sh-practice", say: "Practise opens the instrument and lights up the keys or frets. Wait for me pauses until you play the right note." },
      { tap: "#sh-close", say: "Close it with the arrow. You can open any skill at any time." }] },
  { id: "switch-inst", t: "Switch between piano and guitar", g: "start", k: "change instrument, switch instrument, guitar or piano, which instrument, change to guitar, change to piano, choose instrument",
    a: "On the Learn tab, use the Piano and Guitar buttons under your name. Each instrument keeps its own level.",
    s: [{ view: "learn", say: "On the Learn tab" }, { point: "#lrn-inst", say: "these two buttons choose your instrument. Each one keeps its own level and stars." }] },
  { id: "progress", t: "Stars, levels, streaks and XP", g: "start", k: "stars, xp, streak, rank, level up, points, score, progress, how do i level up, rank, badge",
    a: "You earn stars on every exercise, XP for each one, and a streak for practising on consecutive days. Ranks rise as your XP grows.",
    s: [{ view: "learn", say: "Your progress is at the top of Learn." }, { point: "#lrn-hero", say: "Your streak and rank are here. Practise a little every day to keep the streak going." },
      { view: "me", say: "The Me tab shows everything in detail." }, { point: "#me-prog", say: "Your progress per level." }, { point: "#me-awards", say: "And your diplomas and awards, once you earn them." }] },
  { id: "today", t: "Today's session", g: "start", k: "today, daily, session, what should i practise, what should i practice, plan, daily goal, recommendation",
    a: "Today's session is a short plan of up to three things: a warm-up, a new skill and a song. Finish all three for bonus XP.",
    s: [{ view: "learn", say: "Today's session is on the Learn tab." }, { point: "#lrn-today", say: "It picks a warm-up, a new skill and a piece for you. Finish all three for bonus XP." }] },
  { id: "exams", t: "Exams and certificates", g: "start", k: "exam, certificate, diploma, award, checkpoint, test, graduate, qualification, pass, final",
    a: "Each unit ends with a checkpoint and each level with an exam. Pass the exams to earn diplomas you can view and keep.",
    s: [{ view: "learn", say: "Exams sit at the end of each unit and level on the Learn tab." }, { point: "#lrn-level", say: "Scroll down a level to find the unit checkpoint and the level exam." },
      { view: "me", say: "Diplomas you earn are kept on the Me tab." }, { point: "#me-awards", say: "Tap one to view it." }] },
  { id: "tutor", t: "The online tutor", g: "start", k: "tutor, ai, ask question, chatbot, generate lesson, new lesson, extra lesson, online help",
    a: "The Ask tutor button opens an AI tutor that writes extra lessons and answers any question. It needs an internet connection. I work offline and know the app.",
    s: [{ view: "learn", say: "The tutor needs the internet." }, { point: "#tutor-fab", say: "This button opens the AI tutor. It writes extra lessons and answers any music question. I, the guide, work offline and know how the app works." }] },

  /* ---------------- piano ---------------- */
  { id: "piano-basics", t: "Piano basics", g: "piano", k: "piano, keys, white keys, black keys, keyboard, how to play piano, start piano, first notes, learn piano, layout, octave, open piano",
    a: "White keys are named A to G and repeat. Black keys come in groups of two and three. The note C is the white key just left of the two black keys. Slide your finger along the strip to move around.",
    s: gdToStage("piano").concat([
      { say: "This is the piano. The white keys are named with letters from A to G, and then they repeat." },
      { say: "Black keys come in groups of two and three. That pattern is how you find your way around.", light: { notes: ["C#4", "D#4", "F#4", "G#4", "A#4"] } },
      { say: "C is the white key just to the left of every group of two black keys. Watch them light up.", light: { notes: ["C3", "C4", "C5"] } },
      { keys: ["C4", "D4", "E4", "F4", "G4"], gap: 600, say: "Now I'll play five white keys in a row, C D E F G. Each step to the right is a higher sound." },
      { point: "#pl-strip", say: "This small strip is the whole keyboard. Drag the window on it to move to lower or higher notes." },
      { point: "#pl-left", say: "Or use the arrows to jump an octave at a time." },
      { say: "Tap lower on a key for a louder note. Now you try, and press Next when you're ready." }]) },
  { id: "piano-notes", t: "Where is a note on the piano?", g: "piano", k: "find note, where is c, where is the note, note names, names of notes, c d e f g a b, sharps, flats, middle c, locate note",
    a: "Ask me like this: where is F sharp? I'll light up every one on the piano. Middle C is the C near the middle of the keyboard.",
    s: gdToStage("piano").concat([{ say: "Middle C is the C near the middle of the keyboard, just left of the group of two black keys.", light: { notes: ["C4"] } }, { keys: ["C4"], say: "Here it is. Press it." },
      { say: "Ask me 'where is F sharp' or any other note, and I'll find it for you." }]) },
  { id: "piano-sounds", t: "Change the piano sound", g: "piano", k: "sound, instrument sound, change sound, organ, electric piano, strings, different sound, tone, voice, keys sound, e-piano",
    a: "Use the Sound menu at the top of the piano screen to switch between the grand piano and other sounds.",
    s: gdToStage("piano").concat([{ point: "#pl-sound", say: "The sound menu is here at the top." },
      { point: "#pl-sound", say: "I'll pick a different sound and it plays three notes so you can hear it.", fn: function () { var s = document.getElementById("pl-sound"); if (s && s.options.length > 1) { s.selectedIndex = 1; s.dispatchEvent(new Event("change", { bubbles: true })); } } },
      { wait: 1500 },
      { fn: function () { var s = document.getElementById("pl-sound"); if (s) { s.selectedIndex = 0; s.dispatchEvent(new Event("change", { bubbles: true })); } }, say: "And back to the grand piano.", wait: 1500 }]) },
  { id: "piano-options", t: "Piano options: note names, sustain, chords, big keys", g: "piano", k: "options, settings piano, note names, key guide, sustain, pedal, chord mode, big keys, left handed, left-handed, key letters, accessibility, bigger keys, hide letters",
    a: "Tap the three dots at the top of the stage. There you can turn note names and the key guide on or off, hold notes with Sustain, play whole chords with one finger, enlarge the keys, and switch to left-handed.",
    s: gdToStage("piano").concat([{ tap: "#pl-more", unless: "#pl-opts", say: "Tap the three dots to open the options." },
      { point: "#pl-opts", say: "Key guide lights the notes your lesson wants. Note names prints the letters on the keys." },
      { point: "#pl-opts .chip|Sustain", say: "Sustain keeps the notes ringing, like the pedal on a piano." },
      { tap: "#pl-opts .chip|Chords", say: "Chords turns every key into a full chord. Let me try it." }, { tap: "#pl-more", when: "#pl-opts", say: "Closing the menu." },
      { keys: ["C4"], say: "One key now plays three notes at once." }, { wait: 800 },
      { tap: "#pl-more", unless: "#pl-opts" }, { tap: "#pl-opts .chip|Chords", say: "Turning it off again." }, { tap: "#pl-more", when: "#pl-opts" },
      { say: "Big keys and Left-handed are there too if they help your hands." }]) },
  { id: "piano-keys", t: "Play the piano with the computer keyboard", g: "piano", k: "computer keyboard, keyboard shortcut, laptop keys, type to play, shortcut keys, qwerty, play with keys, pc keyboard",
    a: "On a computer, the letters Z to slash play the lower octave, Q to the right bracket play the upper octave, and the number row plays the black keys. Turn on Key letters in the options to see them on the keys.",
    s: gdToStage("piano").concat([{ tap: "#pl-more", unless: "#pl-opts", say: "Open the options." }, { tap: "#pl-opts .chip|Key letters", say: "Key letters prints the computer key on each piano key." }, { tap: "#pl-more", when: "#pl-opts" },
      { say: "Now the bottom row of letters, Z to slash, plays the lower octave. The row above, Q to the right bracket, plays the upper octave, and the numbers are the black keys." }]) },

  /* ---------------- guitar ---------------- */
  { id: "guitar-basics", t: "Guitar basics", g: "guitar", k: "strings called, names of the strings, guitar strings called, guitar, strings, frets, how to play guitar, learn guitar, start guitar, open guitar, neck, fretboard, string names, tuning, e a d g b e",
    a: "A guitar has six strings. From the thickest to the thinnest they are E, A, D, G, B and E. A fret number tells you which fret to press; zero means the open string.",
    s: gdToStage("guitar").concat([
      { say: "This is the guitar. It has six strings. From the thickest at the top to the thinnest at the bottom they are E, A, D, G, B and E." },
      { gfrets: [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [5, 0]], gap: 650, say: "Here are the six open strings, one by one." },
      { say: "Pressing a string just behind a fret makes the note higher. Each fret is one step up." },
      { gfrets: [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4]], gap: 650, say: "Watch the low E string climb one fret at a time." },
      { point: "#pl-chords", say: "On the right are chord buttons. Tap one to strum a whole chord." }, { say: "Drag across the strings to strum them yourself. Now you try." }]) },
  { id: "guitar-chords", t: "Guitar chords", g: "guitar", k: "chord, chords, strum chord, am, c chord, g chord, d chord, e chord, em, finger positions, chord shapes, learn chords, open chords",
    a: "Tap any chord button on the right of the guitar to strum it and see the finger dots. Ask me for a specific one, like 'how do I play G'.",
    s: gdToStage("guitar").concat([{ say: "The ten everyday chords are on the right.", point: "#pl-chords" },
      { chords: ["C"], say: "C. The dots show where your fingers go." }, { play: { chord: "G" }, say: "And G. Notice the dots move." },
      { chords: ["Am", "Em"], gap: 1700, say: "A minor and E minor are the easiest two to start with." },
      { say: "Ask me 'how do I play F' or any other chord name, and I'll show you." }]) },
  { id: "guitar-strum", t: "Strumming", g: "guitar", k: "strum, strumming, rhythm, strumming pattern, down up, play rhythm, hit the strings, drag strings, pick",
    a: "Drag your finger across the strings to strum them, down and up, in time with the beat. Start slowly with four down strums per bar, then add up strums between them.",
    s: gdToStage("guitar").concat([{ chords: ["Am", "Am", "Am", "Am"], gap: 1100, say: "Here are four even down strums on A minor. Count one, two, three, four." },
      { chords: ["G", "G", "G", "G"], gap: 700, say: "Now faster. Keep your wrist loose and let it swing." },
      { say: "Turn the backing beat on to practise strumming in time. Ask me how." }]) },

  /* ---------------- play along ---------------- */
  { id: "beat", t: "Backing beat: play with a drummer", g: "play", k: "beat, backing beat, drums, drummer, backing track, play along, accompaniment, bass and chords, tempo, rhythm, band, metronome beat",
    a: "On the instrument screen, tap Beat. Choose a style, set the speed, and press Start. You can add a bass and chords in the key you choose.",
    s: gdToStage("piano").concat([{ tap: "#pl-beat", say: "The Beat button opens the backing band." }, { point: "#pl-beatpop [data-style=rock]", say: "Pick a style. There's rock, pop, funk, reggae, jazz and more." },
      { tap: "#pl-beatpop [data-style=pop]", say: "I'll choose Pop." }, { point: "#bt-tempo", say: "This sets the speed." },
      { tap: "#pl-beatpop [data-opt=acc]", say: "Add bass and chords gives you a full band in the key you pick." }, { point: "#bt-prog", say: "And the chord progression." },
      { tap: "#bt-go", say: "Start beat. It counts you in first." }, { keys: ["C4", "E4", "G4", "E4"], gap: 800, say: "Now I play along." }, { wait: 3000 },
      { tap: "#bt-go", say: "Stop it with the same button." }]) },
  { id: "songs", t: "Songs to perform", g: "play", k: "songs, song, piece, perform, listen, play a song, music pieces, tune, repertoire, play along song",
    a: "The Songs tab has pieces for your instrument. Tap one, listen, then perform it. Notes scroll toward you and you are scored on notes and timing.",
    s: [{ view: "songs", say: "Songs are real pieces for your instrument." }, { point: "#sg-inst", say: "Choose piano or guitar here." }, { tap: "#sg-list .skill", say: "Tap a piece to open it." },
      { point: "#sg-listen", say: "Listen plays it for you first." }, { point: "#sg-play", say: "Perform lets you play it yourself and gives you a score." }, { tap: "#sg-close", say: "Close it with the arrow." }] },
  { id: "ear", t: "Ear training", g: "play", k: "ear training, ear, listen, hear notes, identify, interval, recognise chord, pitch, aural, train my ear",
    a: "Ear training is inside each level's list of skills. You hear a sound and pick what it was. It is part of the level exams.",
    s: [{ view: "learn", say: "Ear training lives inside the levels on the Learn tab." }, { point: "#lrn-level", say: "Scroll to the Skills part of a level and you'll find it. You hear a sound and choose what it was." }] },

  /* ---------------- tools ---------------- */
  { id: "tuner", t: "Tune your guitar", g: "tools", k: "tuner, tune, tuning, out of tune, tune guitar, tune piano, pitch, microphone, string sharp flat, how to tune",
    a: "Open Tools, tap the tuner, play one string at a time, and turn the peg until the needle is in the middle. Allow the microphone when asked.",
    s: [{ view: "tools", say: "The tuner is on the Tools tab." }, { point: "#tool-tuner", say: "It listens through your microphone. Play one string at a time and hold it." },
      { point: "#tn-strings", say: "Pick the string you want to tune." }, { point: "#tn-needle", say: "The needle shows if you're flat, to the left, or sharp, to the right. Turn the peg until it sits in the middle." },
      { point: "#tn-btn", say: "Press Start to begin listening. The sound is analysed on your device and never recorded." }] },
  { id: "metronome", t: "The metronome", g: "tools", k: "metronome, tempo, bpm, click, keep time, beat count, speed, slow down, steady, timing",
    a: "The metronome clicks at a steady speed so you keep time. Set the beats per minute, choose the beats per bar, and press Start. Tap tempo copies a speed you tap.",
    s: [{ view: "tools", say: "The metronome is on the Tools tab." }, { point: "#mt-bpm", say: "This is the speed in beats per minute. Lower is slower." },
      { tap: "#mt-down", say: "Minus makes it slower." }, { point: "#mt-beats", say: "Choose how many beats are in a bar." }, { point: "#mt-tap", say: "Tap tempo copies a speed you tap with your finger." },
      { tap: "#mt-go", say: "Press Start." }, { wait: 3000 }, { tap: "#mt-go", say: "And press it again to stop." }] },
  { id: "finder", t: "Chord and scale finder", g: "tools", k: "chord finder, scale finder, find chord, which notes, notes in chord, chord notes, chord library, look up chord",
    a: "The chord finder shows the notes of any chord on a piano and a guitar neck. Choose the root note and the type, and tap Hear it.",
    s: [{ view: "tools", say: "The chord finder is on the Tools tab." }, { point: "#tool-find", say: "Choose a root note and a chord type." }, { point: "#fd-keys", say: "The notes light up on a piano." },
      { point: "#fd-neck", say: "And a guitar neck shows one way to play it." }, { tap: "#fd-hear", say: "Hear it plays the chord." }] },

  /* ---------------- the rest of the app ---------------- */
  { id: "settings", t: "Settings", g: "app", k: "settings, volume, name, change name, theme, dark mode, light mode, reset, delete data, options, preferences, app volume, clear progress",
    a: "Me, then Settings. You can change your name, the volume, the theme between light and dark, and clear your data.",
    s: [{ view: "me", say: "Settings are on the Me tab." }, { tap: ".menurow[data-page=settings]", say: "Tap Settings." }, { point: "#pg-body", say: "Here you can change your name, the app volume and the theme between light, dark and automatic." },
      { tap: "#pg-close", say: "Close it with the arrow." }] },
  { id: "offline", t: "Using the app offline", g: "app", k: "offline, no internet, no wifi, without internet, airplane mode, download, saved lessons, install, add to home screen, pwa, install app",
    a: "After the first visit, everything except the online tutor works offline: lessons, instruments, tools, songs, the Studio and me. Install it from your browser menu to open it like an app.",
    s: [{ view: "me", say: "After your first visit, YoBeat works without internet." }, { point: "#me-net", say: "This shows your connection." }, { point: "#install-panel", say: "To install it, use Add to Home Screen on iPhone or Install app in the browser menu on Android and desktop." },
      { point: "#me-lib", say: "Lessons from the online tutor can be saved here to use offline." }] },
  { id: "help", t: "Help and troubleshooting", g: "app", k: "help, problem, not working, no sound, cant hear, can't hear, silent, bug, broken, mic not working, too small, error, fix",
    a: "No sound? Check the volume and silent mode, and tap a key once, because browsers start sound after a tap. Tuner not hearing you? Allow the microphone in your browser. Instrument too small? Turn the phone sideways.",
    s: [{ view: "me", say: "The Help page answers common problems." }, { tap: ".menurow[data-page=help]", say: "Tap Help and how it works." }, { point: "#pg-body", say: "No sound? Check your volume and silent mode, and tap a key once. Tuner not hearing you? Allow the microphone. Instrument too small? Turn the phone sideways." },
      { tap: "#pg-close", say: "Close it with the arrow." }] },
  { id: "privacy", t: "Privacy", g: "app", k: "privacy, data, tracking, ads, account, private, safe, personal information, who sees my data",
    a: "YoBeat has no accounts, no ads and no tracking. Your progress stays on your device. Only the online tutor sends your message to an AI service.",
    s: [{ view: "me", say: "Your data stays on your device." }, { tap: ".menurow[data-page=privacy]", say: "The Privacy page explains everything." }, { point: "#pg-body", say: "No accounts, no ads and no tracking. Only the online tutor sends what you type to an AI service." }, { tap: "#pg-close", say: "Closing it." }] },

  /* ---------------- the Studio ---------------- */
  { id: "studio-intro", t: "What the Studio is", g: "studio", k: "studio, what is the studio, record music, make music, produce, daw, recording studio, music studio, overview studio, studio layout, studio tour",
    a: "The Studio is a recording studio inside the app. You add tracks, play or record into them, edit the notes, mix, add effects, tune voices and export your song.",
    s: gdToStudio().concat([
      { point: "#st-heads", say: "This is the Studio. On the left are your tracks, one row each." },
      { point: "#st-scroll", say: "The timeline is in the middle. Notes and recordings appear here, and the playhead moves along it." },
      { point: ".st-top", say: "The top bar has play, record, the speed, the key, and Export." },
      { point: ".st-tabs", say: "The tabs underneath hold the tools: Edit, Mixer, Effects, Keyboard, Record, Chords, Loops, Automate and Voice." },
      { point: "#st-play", say: "Play starts your song, and the space bar does too." }, { point: "#st-export", say: "Export saves your song as a WAV, MP3, separate stems or a MIDI file." },
      { say: "Ask me to make a song in the Studio and I'll build one while you watch." }]) },
  { id: "studio-make-song", t: "Make a song in the Studio (watch me)", g: "studio", k: "make a song, make a beat, create song, create music, build a song, compose, write a song, produce a beat, make a track, make music in the studio, make a beat in the studio, new song, start a song, demo, make me a song",
    a: "I'll build a short song from scratch in the Studio: a chord progression, a drum groove, a bass line and a melody, then play it back. Watch what I tap.",
    s: gdToStudio().concat([
      { say: "Let's build a song from nothing. First, a fresh project." },
      { tap: "#st-proj", say: "Songs holds all your projects." }, { tap: "#sm-blank", say: "A new blank song. Your other songs are safe, they're saved." },
      { set: "#st-bpm", value: 96, say: "I'll set a relaxed speed, 96 beats per minute." },
      gdStTab("chords", "Now the Chords tab. This is where a song gets its harmony."),
      { set: ".st-panel select", value: "Pop (I V vi IV)", say: "I'll pick a progression. This is the one behind hundreds of pop songs: one, five, six, four." },
      { tap: ".st-panel .chip|Arpeggio (eighths)", say: "And I'll play those chords on the piano as a flowing arpeggio." },
      gdStTab("loops", "Next, drums. The Loops tab has ready-made grooves."),
      { tap: ".st-panel .chip|Pop", say: "Pop groove. It adds a new drum track." },
      { tap: ".st-add", say: "Now a bass line. Add track." }, { tap: "#st-menu button|Bass", say: "Bass." },
      gdStTab("chords", "Back to Chords."), { tap: ".st-panel .chip|Root and fifth", say: "Root and fifth gives a simple, solid bass that follows the chords." },
      gdStTab("loops", "Finally a melody."), { tap: ".st-panel .chip|Rising line", say: "A riff written to fit our key, played on a synth lead." },
      { tap: "#st-play", say: "Now listen to what we made." }, { wait: 9000, say: "That's a piano, drums, bass and a lead, all made from a few taps." },
      { tap: "#st-play", say: "Stop it." },
      { say: "Everything is editable. Tap a track and use the Edit tab to change notes, or the Mixer to balance the sound. Save it with Export." }]) },
  { id: "studio-tracks", t: "Tracks: add, mute, solo, record-arm", g: "studio", k: "track, tracks, add track, new track, mute, solo, arm, r m s, delete track, duplicate track, rename track, track types, instruments in studio",
    a: "Tap Add track and choose an instrument: audio, piano, guitar, e-piano, bass, drums, strings pad, synth lead, organ, marimba or 808 sub bass. R arms a track for recording, M mutes it and S plays only that track.",
    s: gdToStudio().concat([{ tap: ".st-add", say: "Add track opens the list of instruments." }, { point: "#st-menu", say: "Audio is for your voice or imported sound. The others are instruments you play or draw notes for." }, { tap: "#st-menu button|Synth lead", say: "I'll add a synth lead." },
      { point: ".st-h.sel .rarm", say: "R means record-arm. The armed track is the one that records." }, { point: ".st-h.sel [data-a=mute]", say: "M mutes the track." }, { point: ".st-h.sel [data-a=solo]", say: "S plays only this track, so you can hear it alone." },
      { tap: ".st-h.sel [data-a=menu]", say: "The three dots let you duplicate, clear or delete the track." }]) },
  { id: "studio-record", t: "Record your voice or an instrument", g: "studio", k: "record, recording, record voice, sing, microphone, mic, record guitar, record vocals, take, overdub, punch in, count in, lead in",
    a: "Add an audio track, arm it with R, press the red Record button, and sing or play. A count-in and click keep you on the beat. Use headphones if you turn on monitoring.",
    s: gdToStudio().concat([gdStTab("rec", "The Record tab sets up your microphone."), { point: "#st-inm", say: "Press Test input to check your level. The bar should reach the middle, not the red." },
      { point: ".st-panel .chip|Hear myself", say: "Monitoring lets you hear yourself, but use headphones or it will feed back." },
      { point: "#st-count", say: "Count-in gives you a bar of clicks before recording starts." }, { point: "#st-metro", say: "Click is the metronome." },
      { point: "#st-rec", say: "Arm an audio track with R, then press this red button. Press it again to stop. Each take appears on the track." },
      { point: ".st-panel .chip|Punch", say: "Punch lets you re-record only one section." }]) },
  { id: "studio-keyboard", t: "Play and record notes", g: "studio", k: "play notes, record notes, studio keyboard, midi keyboard, piano roll record, record piano, play piano in studio, live notes, midi, usb keyboard",
    a: "Select an instrument track and open the Keyboard tab. Play the on-screen keys or your computer keyboard. Arm the track and press Record to capture what you play as notes. A MIDI keyboard also works where the browser supports it.",
    s: gdToStudio().concat([gdStTab("keys", "The Keyboard tab is an on-screen keyboard for the selected track."), { point: ".st-panel", say: "Play it with your finger, or with your computer keys, the same layout as the piano screen." },
      { point: ".st-h.sel .rarm", say: "To record, arm this track with R." }, { point: "#st-rec", say: "Then press Record and play. What you play is captured as notes you can edit." }]) },
  { id: "studio-edit", t: "Edit notes (piano roll)", g: "studio", k: "edit notes, piano roll, move note, delete note, draw note, quantize, transpose, fix notes, note editing, change notes, select notes, velocity",
    a: "Select an instrument track and open Edit. Tap the grid to add a note, drag to move or stretch it, and press Delete to remove it. Drums have one lane per drum.",
    s: gdToStudio().concat([{ tap: ".st-h", say: "Select a track by tapping it." }, gdStTab("edit", "The Edit tab shows the notes of the selected track."), { point: ".st-panel", say: "Tap the grid to add a note. Drag a note to move it, or drag its edge to make it longer. Select a note and press Delete to remove it." },
      { say: "The Edit tab also has buttons to snap notes to the grid, transpose them and change their loudness." }]) },
  { id: "studio-chords", t: "Chords, progressions and patterns", g: "studio", k: "chord progression, chords tab, harmony, generate chords, chord track, suggest chords, what chord next, play chords, accompaniment, bass line, arpeggio, strum pattern, comp",
    a: "The Chords tab lets you choose a ready progression or build your own with suggestions for what usually comes next. Then pick a style and it writes the notes on the selected track.",
    s: gdToStudio().concat([{ fn: gdInstTrack }, gdStTab("chords", "The Chords tab writes music from chords."), { point: ".st-panel select", say: "Choose a ready-made progression here, or build your own below." },
      { set: ".st-panel select", value: "Sad (vi IV I V)", say: "I'll pick a sad one." }, { point: ".st-chords", say: "These are the chords of your song, one per bar. Tap one to hear it." },
      { point: ".st-panel h4|what usually comes", say: "And these buttons suggest what usually comes next after the last chord." },
      { tap: ".st-panel .chip|Held chords", say: "Now a style. Held chords plays each chord for a whole bar." }, { point: ".st-panel .chip|Arpeggio", say: "Arpeggio plays the chord notes one at a time." },
      { tap: "#st-play", say: "Listen." }, { wait: 5000 }, { tap: "#st-play", say: "Stop." }]) },
  { id: "studio-loops", t: "Loops, riffs and sound effects", g: "studio", k: "loops, loop library, drum loop, riff, melody, sound effects, sfx, riser, impact, snare roll, vinyl, samples, groove, drum pattern",
    a: "The Loops tab drops in drum grooves, melody riffs that fit your key, and sound effects such as risers and impacts. Each one lands on a new track at the playhead.",
    s: gdToStudio().concat([gdStTab("loops", "The Loops tab is a library."), { point: ".st-panel .chip|Rock", say: "Drum grooves, in many styles." }, { tap: ".st-panel .chip|Funk", say: "I'll add a funk groove." },
      { point: ".st-panel .chip|Scale run", say: "Melody riffs are written to fit your key." }, { point: ".st-panel .chip|Riser", say: "Sound effects such as risers and snare rolls build energy into a drop. They are made inside the app." },
      { say: "Everything here is original, so it's safe to use in your own music." }]) },
  { id: "studio-feel", t: "Arpeggiator, swing and humanize", g: "studio", k: "arpeggiator, arpeggio, swing, humanize, groove feel, make it human, robotic, timing feel, shuffle",
    a: "On the Chords tab, the arpeggiator turns chords into runs of single notes. Swing makes off-beat notes bouncy. Humanize adds small timing and loudness slips so it sounds played, not programmed.",
    s: gdToStudio().concat([{ fn: gdInstTrack }, gdStTab("chords", "These tools are at the bottom of the Chords tab."), { point: ".st-panel .cta|Arpeggiate", say: "Arpeggiate spreads each chord into single notes. Choose the rate and direction first." },
      { point: ".st-panel .st-sl", say: "Swing slides the off-beat notes later for a bouncy feel. Humanize adds small human mistakes." }]) },
  { id: "studio-mixer", t: "The mixer: volume and pan", g: "studio", k: "mixer, volume, level, pan, balance, loudness, fader, group bus, master volume, mix, too loud, too quiet, stereo",
    a: "The Mixer has one strip per track with a volume fader and a pan knob that moves the sound left or right. Group buses let several tracks share a channel, and the master strip controls the whole song.",
    s: gdToStudio().concat([gdStTab("mixer", "The Mixer shows one strip per track."), { point: ".st-mix", say: "Each strip has a volume fader and a pan control, which places the sound left or right." },
      { point: ".st-addbus", say: "A group bus lets you mix, say, all the drums together." }, { say: "Keep the loudest part below the red so the sound doesn't distort." }]) },
  { id: "studio-fx", t: "Effects: reverb, echo, EQ, compressor", g: "studio", k: "add reverb, how do i add reverb, effects, fx, reverb, echo, delay, eq, equalizer, compressor, chorus, distortion, drive, deesser, phaser, flanger, insert effect, make it sound better, sound professional, polish",
    a: "The Effects tab has reverb, echo, EQ and a compressor for each track, plus insert effects like chorus, drive and a de-esser, and a master chain with a limiter for the whole song.",
    s: gdToStudio().concat([gdStTab("fx", "The Effects tab shapes the sound of the selected track."), { point: ".st-panel", say: "Reverb adds space, as if in a room. Echo repeats the sound. The EQ boosts or cuts low, middle and high. The compressor evens out loud and quiet." },
      { say: "Insert effects like chorus, drive and de-esser stack in a chain. Pick a ready preset to start, and use Measure to check your levels." }]) },
  { id: "studio-auto", t: "Automation", g: "studio", k: "automation, automate, fade in, fade out, volume change over time, draw curve, change over time, pan automation, swell",
    a: "Automation records how volume, pan, reverb or echo change over time. Pick a parameter and draw a curve on the track, for example to fade a part out.",
    s: gdToStudio().concat([gdStTab("auto", "Automation changes a setting over time."), { point: ".st-ascroll", say: "Pick what to change, like volume, then click on the timeline to add points and drag them to draw a curve." }, { say: "A line that slopes down at the end is a fade-out." }]) },
  { id: "studio-voice", t: "Auto-tune and voice tools", g: "studio", k: "auto tune, autotune, how do i autotune, pitch correction, voice, vocal, harmony, double, thicken, sing in tune, fix pitch, vocals, formant, voice character",
    a: "Record a voice, select its clip, and open the Voice tab. Snap pitches to your key for auto-tune, move single notes by hand, add harmonies, thicken it with a double, or change its character.",
    s: gdToStudio().concat([gdStTab("pitch", "The Voice tab works on a recorded clip."), { point: ".st-panel", say: "Select a recording first. The tool finds each sung note and shows it as a block. Snap all moves every note onto the nearest note of your song's key, which is auto-tune." },
      { say: "You can also drag a block to retune one note, add a harmony a third above, thicken it with a double, or change the voice character." }]) },
  { id: "studio-export", t: "Save and share your song", g: "studio", k: "export, save, download, share, wav, mp3, midi, stems, backup, send song, bounce, render, file, open project",
    a: "Tap Export. You can save a WAV or MP3, every track separately as stems, a MIDI file, or a backup file that you can open again later. Songs also save automatically on this device.",
    s: gdToStudio().concat([{ tap: "#st-export", say: "Export has everything you need to share your music." }, { point: "#st-menu", say: "WAV is the best quality, MP3 is small enough to send, stems give you each track separately, MIDI gives you the notes, and a backup file lets you open the song again later, even on another device." },
      { tap: "#st-proj", say: "Your songs also save automatically, and this button lists them all." }, { tap: "#sm-x", say: "Closing it." }]) },
  { id: "studio-blocks", t: "Music blocks: move, repeat, split", g: "studio", k: "block, blocks, move part, move a section of a track, repeat part, copy part, split block, delete block, drag music, rearrange, arrange track, loop a part",
    a: "Notes on an instrument track are grouped into blocks. Tap a block to select it, drag it to move it, and use the buttons that appear to Repeat it, Split it at the playhead, or Delete it.",
    s: gdToStudio().concat([{ point: "#st-scroll", say: "On an instrument track the notes sit inside blocks. Tap a block to select it." },
      { say: "Drag a selected block along the track to move it. Buttons appear for Repeat, which copies it right after itself, Split at playhead, which cuts it in two, and Delete block." },
      { say: "Everything is undoable, so try things freely." }]) },
  { id: "studio-sections", t: "Sections: repeat or move whole bars", g: "studio", k: "section, sections, select bars, repeat bars, move bars, delete bars, arrange song, copy chorus, repeat chorus, reorder song, song structure, verse chorus, cut bars",
    a: "Tap Sections, then drag on the ruler to choose some bars. Then you can Repeat them, move them Earlier or Later, or Delete them, and every track follows together.",
    s: gdToStudio().concat([{ tap: ".st-secbtn", say: "The Sections button lets you choose whole bars across every track." },
      { point: "#st-scroll", say: "Now tap or drag along the ruler at the top of the timeline to choose the bars, for example your chorus." },
      { say: "Buttons appear: Repeat copies those bars right after themselves, Earlier and Later move them, and Delete bars removes them. All tracks, chords and automation travel together, so your song structure stays in sync." },
      { tap: ".st-secbtn", say: "Press Sections again to go back to normal editing." }]) },
  { id: "studio-undo", t: "Undo, redo and shortcuts", g: "studio", k: "undo, redo, mistake, shortcut, keyboard shortcut, space bar, spacebar, escape, delete key, home key, hotkey, oops",
    a: "The arrows at the top undo and redo. Space plays and stops, Home goes back to the start, Delete removes the selected note or clip, and Escape closes menus and the Studio.",
    s: gdToStudio().concat([{ point: "#st-undo", say: "Undo takes back your last change." }, { point: "#st-redo", say: "And redo brings it back." }, { point: "#st-play", say: "On a computer, the space bar plays and stops, Home goes back to the start, and Delete removes the selected note or clip. Escape closes menus." }]) },
  { id: "studio-tempo", t: "Tempo, key and loop", g: "studio", k: "tempo studio, bpm studio, change speed, change key, key signature, scale, loop section, repeat, loop playback, count in, click, metronome studio, time",
    a: "At the top, set the BPM speed and the key and scale of your song. Loop repeats a section you choose by Shift-dragging on the ruler. Click is the metronome and Count-in plays a bar before recording.",
    s: gdToStudio().concat([{ point: "#st-bpm", say: "BPM is the speed of your song." }, { point: "#st-key", say: "Key and scale tell the Studio which notes belong. Chord suggestions and riffs follow them." },
      { point: "#st-loop", say: "Loop repeats a section. Shift-drag on the ruler to choose which part." }, { point: "#st-metro", say: "Click is a metronome that plays while you record." }]) },
  { id: "studio-songs", t: "Your Studio songs: save, open, new", g: "studio", k: "projects, my songs, open song, new song studio, delete song, rename song, load project, switch song, saved songs, where are my songs",
    a: "The Songs button lists every project. Open one, start a new blank song or a starter beat, or delete one. Name your song with the box at the top. Everything saves automatically.",
    s: gdToStudio().concat([{ point: "#st-song", say: "Name your song here." }, { tap: "#st-proj", say: "The Songs button lists every project." }, { point: "#sm-pop", say: "Start a new song with a starter beat..." }, { point: "#sm-blank", say: "...or a blank one." }, { point: "#sm-list", say: "Your saved songs are listed here. Open or delete them." }, { tap: "#sm-x", say: "Closing it." }]) }
];

/* ==== 287-guide-brain.js ==== */
/* ---------- Guide, round two: theory teacher with playable examples, everything the first round missed,
   awareness of the current screen, follow-ups, lesson finder, quiz and tolerance for typing mistakes ---------- */

function gdP() { return gdToStage("piano"); }
function gdG() { return gdToStage("guitar"); }
var GD_CMAJ = ["C4", "D4", "E4", "F4", "G4", "A4", "B4", "C5"];

GD_TOPICS.push.apply(GD_TOPICS, [
  /* ================= music theory, taught with sound ================= */
  { id: "th-note", t: "What is a note?", g: "theory", k: "note, what is a note, musical note, pitch, high low sound, tone, notes names, what are notes",
    a: "A note is one musical sound with a pitch, which means how high or low it is. There are only twelve different notes, and they repeat higher and higher. The white keys are named A to G.",
    s: gdP().concat([{ say: "A note is one sound with a pitch, how high or low it is. Each piano key is a different note." }, { keys: ["C4", "G4"], gap: 1100, say: "This is C. And this is G, which is higher." },
      { say: "Only seven letters are used, A to G, and then they start again.", light: { notes: ["A3", "B3", "C4", "D4", "E4", "F4", "G4"] } }, { expect: { notes: ["E4"], any: false }, say: "Find E, two white keys right of C, and play it." }]) },
  { id: "th-octave", t: "What is an octave?", g: "theory", k: "octave, same note higher, c to c, low c high c, register, eight notes",
    a: "An octave is the distance from one note to the next note with the same name, for example from one C to the next C. They sound like the same note, one higher.",
    s: gdP().concat([{ say: "An octave is the gap from a note to the next note with the same name." }, { keys: ["C3", "C4", "C5"], gap: 1300, say: "Three Cs. They sound like the same note at different heights, a low C, a middle C, and a high C." },
      { say: "Twelve keys, white and black, fit inside one octave.", light: { notes: ["C4", "C#4", "D4", "D#4", "E4", "F4", "F#4", "G4", "G#4", "A4", "A#4", "B4", "C5"] } }]) },
  { id: "th-sharpflat", t: "Sharps and flats", g: "theory", k: "sharp, flat, black keys names, c sharp, b flat, accidental, semitone, half step, why black keys, enharmonic",
    a: "A sharp raises a note by one small step, a flat lowers it by one. The black keys are the sharps and flats, so the black key above C is C sharp, and it is also D flat. The smallest step is called a semitone.",
    s: gdP().concat([{ keys: ["C4", "C#4", "D4"], gap: 1100, say: "C, then C sharp, then D. Each step is one semitone, the smallest step in music." },
      { say: "The black key between C and D has two names. Called C sharp when we climb, and D flat when we come down.", light: { notes: ["C#4"] } }, { say: "E to F and B to C have no black key between them, because those pairs are already a semitone apart." }]) },
  { id: "th-scale", t: "What is a scale?", g: "theory", k: "scale, major scale, c scale, do re mi, scale notes, play a scale, what is a scale, scales, notes in order, ladder",
    a: "A scale is a set of notes in order, climbing step by step. The major scale sounds bright and happy. On a piano, the C major scale is just the white keys from C to the next C.",
    s: gdP().concat([{ say: "A scale is a ladder of notes. This one is C major, the white keys from C to C." }, { keys: GD_CMAJ, gap: 620, say: "Listen as I climb it." },
      { keys: ["C5", "B4", "A4", "G4", "F4", "E4", "D4", "C4"], gap: 520, say: "And down again." }, { expect: { notes: ["C4", "D4", "E4", "F4", "G4"], any: false }, say: "Now you play the first five notes, C D E F G.", praise: "Nice. That's the first half of a scale." }]) },
  { id: "th-key", t: "What is a key?", g: "theory", k: "key, key of c, key signature, which key, what key, home note, tonic, key of g, song key",
    a: "The key of a song tells you its home note and which notes belong to it. A song in the key of C uses mostly the white keys and feels finished when it lands on C.",
    s: gdP().concat([{ say: "The key is the home of a song. Its home note feels like the place where everything rests." }, { keys: ["E4", "D4", "C4"], gap: 700, say: "Hear how ending on C feels finished?" }, { keys: ["D4", "E4", "D4"], gap: 700, say: "Now this one ends on D, away from home, and it feels like it wants to go on." },
      { say: "In the Studio, setting the key tells the chord suggestions and riffs which notes to use." }]) },
  { id: "th-interval", t: "Intervals: the distance between notes", g: "theory", k: "interval, intervals, distance between notes, third, fifth, second, fourth, sixth, seventh interval, perfect fifth, major third",
    a: "An interval is the distance between two notes. A second is a neighbour, a third skips one note, a fifth is the sound of a power chord, and an octave is the same note higher.",
    s: gdP().concat([{ say: "An interval is the distance between two notes. I'll play some from C." }, { keys: ["C4", "D4"], gap: 800, say: "A second, a close neighbour." }, { keys: ["C4", "E4"], gap: 800, say: "A third, warm and sweet." }, { keys: ["C4", "G4"], gap: 800, say: "A fifth, open and strong." },
      { keys: ["C4", "C5"], gap: 800, say: "And an octave, the same note higher." }]) },
  { id: "th-chord", t: "What is a chord?", g: "theory", k: "chord, what is a chord, chords meaning, triad, notes together, play together, three notes, harmony chord",
    a: "A chord is three or more notes played together. The simplest is a triad: a note, the note two steps above it and the note two more steps above that. C, E and G make the C major chord.",
    s: gdP().concat([{ say: "A chord is notes sounding together. Here's the C major chord." }, { together: ["C4", "E4", "G4"], say: "C, E and G at the same time. A note, skip one, skip one more." },
      { say: "Chords are the backbone of songs. Strum or play them under a melody." }, { expect: { notes: ["C4", "E4", "G4"], any: true, order: false }, say: "Now you build it. Play C, E and G, in any order.", praise: "That's a C major chord. Well done." }]) },
  { id: "th-majorminor", t: "Major and minor: happy and sad", g: "theory", k: "major, minor, happy sad, major vs minor, minor chord, major chord, sad chord, happy chord, difference major minor, mood",
    a: "Major chords sound bright and happy, minor chords sound darker and sadder. The difference is one note: the middle note of a minor chord is one step lower.",
    s: gdP().concat([{ say: "Listen to C major first." }, { together: ["C4", "E4", "G4"], say: "Bright and open." }, { say: "Now I lower the middle note by one step, and it becomes C minor." }, { together: ["C4", "D#4", "G4"], say: "Darker and sadder. Only one note changed." },
      { say: "This tiny change is behind much of the mood in songs." }]) },
  { id: "th-progression", t: "Chord progressions", g: "theory", k: "progression, chord progression, chord sequence, one five six four, i v vi iv, four chords, pop progression, chords that go together, chord order",
    a: "A chord progression is the order of chords in a song. The most famous in pop is I, V, vi, IV, which in the key of C is C, G, A minor, F.",
    s: gdP().concat([{ say: "A progression is a journey through chords. This one is C, G, A minor, F." }, { together: ["C4", "E4", "G4"], say: "C." }, { together: ["B3", "D4", "G4"], say: "G." }, { together: ["C4", "E4", "A4"], say: "A minor." }, { together: ["C4", "F4", "A4"], say: "F." },
      { say: "Thousands of songs use those four. In the Studio's Chords tab you can build and hear any progression." }]) },
  { id: "th-arpeggio", t: "Arpeggios (broken chords)", g: "theory", k: "arpeggio, broken chord, play chord notes one by one, arpeggiate, rolled chord",
    a: "An arpeggio plays the notes of a chord one after another instead of together. It sounds flowing and is used under many melodies.",
    s: gdP().concat([{ say: "Same notes as a chord, but one at a time." }, { keys: ["C4", "E4", "G4", "C5", "G4", "E4"], gap: 550, say: "That's a C major arpeggio, up and back down." }, { say: "The Studio's arpeggiator can do this for you on any chord." }]) },
  { id: "th-melody", t: "Melody and harmony", g: "theory", k: "melody, harmony, tune, lead line, accompaniment, difference melody harmony, tune and chords, countermelody",
    a: "The melody is the tune you hum. The harmony is the chords underneath that support it. Most songs are a melody on top of harmony.",
    s: gdP().concat([{ say: "The melody is the part you sing or hum. I'll play a simple one." }, { keys: ["E4", "E4", "F4", "G4", "G4", "F4", "E4", "D4"], gap: 450, say: "A tune built from neighbouring notes." }, { say: "Harmony supports it. Now the chords underneath." }, { together: ["C4", "E4", "G4"], say: "A chord warms any melody." }]) },
  { id: "th-rhythm", t: "Beat, rhythm and time signature", g: "theory", k: "rhythm, beat, bar, measure, time signature, four four, three four, counting, count the beat, steady beat, pulse, how to keep time",
    a: "The beat is the steady pulse you tap your foot to. Beats are grouped into bars, usually four at a time, written 4/4. Rhythm is the pattern of long and short notes on top of the beat.",
    s: gdP().concat([{ say: "The beat is the steady pulse. Count with me, one, two, three, four." }, { keys: ["C4", "C4", "C4", "C4"], gap: 900, say: "Four even beats make one bar of four four." },
      { keys: ["C4", "C4", "C4", "C4", "C4"], gap: 450, say: "Rhythm is the pattern. Same note, but now short and long mixed." }, { say: "Use the metronome in Tools to keep your beat steady. Ask me to show it." }]) },
  { id: "th-tempo", t: "Tempo and BPM", g: "theory", k: "tempo, bpm, beats per minute, fast slow, speed of music, how fast, allegro, ritardando, 60 bpm",
    a: "Tempo is how fast the beat is, counted in beats per minute, BPM. 60 BPM is one beat per second, a calm walk. 120 is a brisk march. Ballads sit around 70, pop around 100 to 120.",
    s: [{ view: "tools", say: "Tempo is the speed of the beat, counted in BPM." }, { point: "#mt-bpm", say: "Here it is on the metronome. First, a slow 60.", fn: function () { toolMetSet(60); } }, { tap: "#mt-go", say: "One click every second." }, { wait: 3500 },
      { point: "#mt-bpm", say: "Now double it to 120.", fn: function () { toolMetSet(120); } }, { wait: 3000 }, { tap: "#mt-go", say: "Stopped. Slow songs sit near 70, pop near 100 to 120." }] },
  { id: "th-dynamics", t: "Loud and soft (dynamics)", g: "theory", k: "dynamics, loud, soft, volume of notes, velocity, piano forte, expression, play louder, press harder, how hard to press",
    a: "Dynamics are how loud or soft you play. On the on-screen piano, tap lower on a key for a louder note and higher on it for a softer one. Real expression comes from changing loudness inside a phrase.",
    s: gdP().concat([{ say: "Loud and soft are part of the music. I'll play the same note softly, then loudly." }, { fn: function () { initAudio(); lrnVoice("piano"); var t = ctx.currentTime + 0.05; playMidi(60, t, 0.9, 0.3); playMidi(60, t + 1, 0.9, 0.95); }, wait: 2200, say: "Soft, then loud." },
      { say: "On the on-screen piano, tap near the bottom of a key to play louder and near the top to play softer." }]) },
  { id: "th-pentatonic", t: "The pentatonic scale", g: "theory", k: "pentatonic, five note scale, improvise, solo, minor pentatonic, always sounds good, blues scale",
    a: "The pentatonic scale has only five notes and almost nothing sounds wrong with it, which makes it perfect for improvising. A minor pentatonic is A, C, D, E and G.",
    s: gdP().concat([{ say: "Five notes that always sound good together: A, C, D, E, G." }, { keys: ["A3", "C4", "D4", "E4", "G4", "A4"], gap: 600, say: "Listen." }, { say: "Try making up your own melody with only these. Start the backing beat and play along." }, { expect: { notes: ["A3", "C4", "D4", "E4", "G4"], any: true, order: false }, say: "Play each of the five notes, A, C, D, E, G, in any order.", praise: "Those five are all you need to improvise." }]) },
  { id: "th-blues", t: "The 12-bar blues", g: "theory", k: "blues, twelve bar blues, 12 bar blues, blues progression, blues chords, blues form, shuffle",
    a: "The 12-bar blues is a pattern of twelve bars using three chords: I, IV and V. In A, those are A, D and E. It is the basis of rock and roll, jazz and much more.",
    s: gdG().concat([{ say: "The twelve bar blues uses three chords. In A they are A, D and E. I'll play the pattern, four bars on A first." }, { chords: ["A", "A", "A", "A"], gap: 1000 }, { say: "Then two bars on D, back to A, then E, D, and home to A." }, { chords: ["D", "D", "A", "A"], gap: 1000 }, { chords: ["E", "D", "A", "E"], gap: 1000, say: "That's the turnaround." }]) },
  { id: "th-seventh", t: "Seventh chords", g: "theory", k: "seventh chord, 7th chord, dominant seventh, major seventh, maj7, g7, c7, am7, jazz chord, extended chord, colour chord",
    a: "A seventh chord adds a fourth note, which gives it more colour. A dominant seventh like G7 sounds bluesy and wants to move on. A major seventh like Cmaj7 sounds dreamy.",
    s: gdP().concat([{ say: "Plain C major first." }, { together: ["C4", "E4", "G4"], say: "C." }, { say: "Add the B on top and it becomes C major seventh. Dreamy." }, { together: ["C4", "E4", "G4", "B4"], say: "C major seventh." }, { say: "Now lower it to B flat, and it becomes C seven. Bluesy." }, { together: ["C4", "E4", "G4", "A#4"], say: "C seven." }]) },
  { id: "th-chordnames", t: "What chord names mean (Am, G7, Cmaj7)", g: "theory", k: "7 in a chord name, chord names, chord symbols, what does am mean, what does m mean, sus4, dim, aug, read chord, chord letters, slash chord",
    a: "The letter is the root note. A small m means minor, 7 adds a seventh, maj7 adds a major seventh, sus4 swaps the third for a fourth, and dim is a tense diminished chord. No extra letters means a plain major chord.",
    s: [{ say: "A chord name tells you the recipe. The capital letter is the root. Nothing after it means major, like G or C." }, { say: "A small m means minor, so Am is A minor. A seven adds a seventh note, so G7 is bluesy. Maj7 adds a dreamy major seventh. Sus4 swaps the middle note, and dim is a tense chord." },
      { say: "In the Tools tab, the chord finder lets you try any of them." }] },
  { id: "th-transpose", t: "Transposing and the capo", g: "theory", k: "transpose, transposing, capo, change key, move to another key, too high to sing, shift key, raise the key",
    a: "Transposing means moving a whole song up or down so every note keeps the same relationships, for example to suit your voice. On a guitar, a capo clamps across the neck and does the same thing without changing your chord shapes.",
    s: [{ say: "Transposing slides everything up or down together. A song in C moved up two steps is in D." }, { say: "A capo on the second fret turns the shapes you know into chords two steps higher. In the Studio, choose a different key at the top and new chords and riffs follow it." }] },
  { id: "th-barre", t: "Barre chords", g: "theory", k: "barre chord, barre, bar chord, f chord hard, bm, index finger across, full barre",
    a: "A barre chord uses your first finger flat across all the strings like a movable capo, so the same shape can slide up the neck to make a different chord. F and B minor are the classic ones. Press close behind the fret and keep your wrist relaxed.",
    s: gdG().concat([{ say: "The F chord is a barre chord. Your first finger lies across all six strings.", light: { chord: "F" } }, { chords: ["F"], say: "Here it sounds." }, { say: "It's hard at first. Press right behind the fret, roll your finger slightly onto its bony side, and give it a few minutes a day." }]) },
  { id: "th-tab", t: "Reading guitar tab and chord diagrams", g: "theory", k: "tab, tablature, read tab, chord diagram, chord box, dots on neck, numbers on lines, how to read guitar music",
    a: "Tab shows six lines, one per string, with the thinnest at the bottom. A number is the fret to press, and zero is an open string. A chord diagram shows the neck with dots where your fingers go.",
    s: gdG().concat([{ say: "Guitar tab has six lines for the six strings, thickest at the top here. A number tells you which fret to press on that string. Zero means open." }, { gfrets: [[0, 0], [0, 3], [1, 0], [1, 2]], gap: 700, say: "These are four notes, open low E, third fret, open A, second fret." },
      { say: "In this app the glowing dots on the neck are your chord diagram." }]) },
  { id: "th-practice", t: "How to practise well", g: "theory", k: "practice, practise, how to practice, how long, get better, improve faster, learn faster, routine, practice tips, daily practice, stuck, plateau",
    a: "Short and regular beats long and rare. Fifteen focused minutes a day is better than two hours on Sunday. Play slowly with the metronome until it is clean, then speed up. Repeat the hard bar, not the whole song.",
    s: [{ say: "Fifteen focused minutes a day beats two hours once a week." }, { say: "Start slow, so slow it feels easy, and with the metronome. Make it clean before you make it fast. Repeat the hard bar, not the whole piece." }, { view: "learn", say: "Today's session on the Learn tab plans a short practice for you." }, { point: "#lrn-today", say: "Warm up, learn something new, then play a piece." }] },

  /* ================= sound and recording concepts ================= */
  { id: "au-reverb", t: "What is reverb?", g: "sound", k: "reverb, what is reverb, echo of a room, space, hall sound, wet dry, reverberation, room sound",
    a: "Reverb is the sound of a space: the countless tiny echoes you hear in a hall or bathroom. A little makes a recording feel natural, a lot makes it dreamy and distant. Ask me to let you hear the difference and I will play it.",
    s: gdToStudio().concat([{ say: "Reverb is the sound of a room. A little makes things feel natural, a lot makes them dreamy." }, gdStTab("fx", "On the Effects tab, each track has a reverb amount."), { point: ".st-panel", say: "Raise the reverb slider to put the sound in a bigger space. Vocals like some, bass usually likes none." }]) },
  { id: "au-eq", t: "What is EQ?", g: "sound", k: "what does an eq do, what does eq do to a sound, what is an equalizer for, eq, equalizer, equaliser, bass treble, boost cut, frequencies, low mid high, tone control, muddy, harsh",
    a: "EQ is a tone control. It makes the low, middle or high part of a sound louder or quieter. Cut low rumble from voices, cut muddy mids from a crowded mix, and add a little top for sparkle. Ask me to let you hear the difference and I will play it.",
    s: gdToStudio().concat([gdStTab("fx", "EQ is on the Effects tab."), { point: ".st-panel", say: "Low is the rumble and warmth, mid is the body, high is the air and sparkle. Lowering one that's too much is usually better than raising the others." }]) },
  { id: "au-compression", t: "What is a compressor?", g: "sound", k: "compressor, compression, evens out volume, dynamics processor, squash, limiter, loud and quiet parts, glue, punch",
    a: "A compressor turns down the loudest parts so loud and quiet parts sit closer together. That makes a voice steady and a drum punchy. A limiter is a very strict compressor that stops the whole song from distorting. Ask me to let you hear the difference and I will play it.",
    s: gdToStudio().concat([gdStTab("fx", "The compressor is on the Effects tab."), { point: ".st-panel", say: "More compression makes the volume more even. It's great on vocals and bass. Use the Master effects for a limiter on the whole song." }]) },
  { id: "au-pan", t: "What is panning?", g: "sound", k: "pan, panning, left right, stereo, stereo image, wide, centre, balance left right",
    a: "Panning places a sound between your left and right ears. Put the kick, bass and vocal in the centre and spread guitars, keys and percussion to the sides to make room for everything.",
    s: gdToStudio().concat([gdStTab("mixer", "Pan is on the Mixer."), { point: ".st-mix", say: "Each track has a pan control. Centre is the middle, and turning it moves the sound to one side." }]) },
  { id: "au-mixing", t: "How to mix a song", g: "sound", k: "mixing, how to mix, mix a song, balance tracks, mix tips, make it sound professional, mixing basics, finish a song, mastering, mastering basics",
    a: "Mixing is balancing all the tracks so every part is heard. Start with the drums and bass, set levels so nothing is clipping, pan things apart, cut what clashes with EQ, then add reverb for space. Finish with the master limiter.",
    s: gdToStudio().concat([{ say: "Here's a simple order for mixing." }, gdStTab("mixer", "One. Set levels in the Mixer. Start with drums and bass, then add the rest until everything is clear. Leave the loudest part just under the red."), { point: ".st-mix", say: "Two. Pan things apart so they don't fight." },
      gdStTab("fx", "Three. Use EQ to cut what clashes, and a little reverb for space."), { say: "Four. On the master section, use the limiter to keep the whole song from distorting. Then Export." }]) },
  { id: "au-quantize", t: "Quantize and timing", g: "sound", k: "quantize, quantise, snap to grid, tidy timing, fix timing, timing correction, in time, off beat, grid",
    a: "Quantize moves notes onto the nearest grid line so sloppy timing becomes exact. It makes music tight, but too much sounds robotic, so humanize it afterwards.",
    s: gdToStudio().concat([gdStTab("edit", "Tidy timing is on the Edit tab."), { point: ".st-panel .stb|Tidy timing", say: "Tidy timing snaps your notes to the grid chosen next to it." }, { say: "If it sounds too stiff, the Chords tab has Humanize to bring back a little human looseness." }]) },
  { id: "au-midi", t: "MIDI vs audio", g: "sound", k: "midi, audio vs midi, what is midi, midi file, notes vs recording, instrument tracks, why two kinds of tracks",
    a: "An audio track holds a real recording, like a voice, as a sound wave. An instrument track holds notes as data. You can change them freely, move them to another key or swap the sound. A MIDI file is those notes, which any music program can open.",
    s: [{ say: "Audio is a recording of real sound, like your voice. An instrument track is just notes, like sheet music, that the app plays with a sound." }, { say: "Notes are easy to change: move them, change the key, or swap the instrument. Recordings can be trimmed, faded and tuned, but not rewritten." }, { say: "Export gives you a MIDI file of the notes, or WAV and MP3 for the final sound." }] },
  { id: "au-formats", t: "WAV, MP3 and MIDI: which to save?", g: "sound", k: "wav or mp3, which format, file format, audio format, difference wav mp3, best quality, small file, share song format",
    a: "WAV is full quality and large, good for archiving or more editing. MP3 is small enough to send and share. MIDI saves only the notes. A project file lets you reopen the whole song in the Studio.",
    s: gdToStudio().concat([{ tap: "#st-export", say: "Export offers each of them." }, { point: "#st-menu", say: "WAV for the best quality, MP3 for sharing, stems for each track separately, MIDI for just the notes, and a backup file to reopen the song later." }, { tap: "#st-export", when: "#st-menu" }]) },
  { id: "au-latency", t: "Delay when recording (latency)", g: "sound", k: "latency, delay, lag, out of sync recording, bluetooth delay, echo when recording, hear myself late, monitoring delay, headphones, feedback",
    a: "Latency is the small delay between playing and hearing. Bluetooth headphones add a lot of it. Use wired headphones when you record, and use headphones, not speakers, when you monitor yourself, or the microphone will pick up the speakers and squeal.",
    s: gdToStudio().concat([gdStTab("rec", "Record settings are here."), { point: ".st-panel", say: "Wired headphones give the least delay. If you hear yourself with speakers, the mic feeds back, so always monitor with headphones." }]) },
  { id: "au-autotune", t: "How does auto-tune work?", g: "sound", k: "autotune, how auto tune works, how does autotune work, what is auto tune, pitch correction explained, pitch detection, snap to note, tune a voice",
    a: "Auto-tune measures the pitch of every sung note, finds the nearest note of your song's key, and gently moves the sound to it without changing its speed or tone. The Voice tab does this for you.",
    s: [{ say: "The app listens to your recording and works out the pitch of each sung note. Then it finds the closest note of your key, and nudges the voice onto it, keeping the same speed and tone." }, { say: "Set the correct key first, because the corrected notes follow the key. Then use the Voice tab." }] },

  /* ================= samples and demos ================= */
  { id: "demo-ode", t: "Play me a sample song: Ode to Joy", g: "demo", k: "play me a song, sample song, demo song, play something, play ode to joy, play a tune, listen to a song, sample, example song, play me something, hear a song",
    a: "I'll play the opening of Beethoven's Ode to Joy on the piano, which is in the public domain, and show you which keys I use.",
    s: gdP().concat([{ say: "This is the opening of Ode to Joy by Beethoven. Watch which keys I press." }, { keys: ["E4", "E4", "F4", "G4", "G4", "F4", "E4", "D4", "C4", "C4", "D4", "E4", "E4", "D4", "D4"], gap: 480 },
      { say: "That's it. Only the white keys, mostly stepping up and down. Want to try the first four notes yourself?" }, { expect: { notes: ["E4", "E4", "F4", "G4"], any: false }, say: "Play E, E, F, G.", praise: "That's how Ode to Joy begins." }]) },
  { id: "demo-twinkle", t: "Play me Twinkle Twinkle", g: "demo", k: "twinkle twinkle, twinkle, little star, nursery rhyme, baby song, play twinkle, simple song, easy song",
    a: "I'll play Twinkle, Twinkle, Little Star, a traditional tune that is free to use.",
    s: gdP().concat([{ say: "Twinkle, Twinkle. The first line only uses three different notes, C, G and A." }, { keys: ["C4", "C4", "G4", "G4", "A4", "A4", "G4", "F4", "F4", "E4", "E4", "D4", "D4", "C4"], gap: 520 }, { say: "The big jump from C up to G in the first two notes is called a fifth." }]) },
  { id: "demo-guitar", t: "Play me a guitar sample", g: "demo", k: "guitar sample, play guitar, demo guitar, strum for me, guitar example, listen to guitar, chords demo guitar",
    a: "I'll strum a four-chord loop on the guitar, G, C, D, and E minor, one of the most-used patterns in popular music.",
    s: gdG().concat([{ say: "Four chords, G, E minor, C and D. Watch the chord buttons." }, { chords: ["G", "Em", "C", "D", "G", "Em", "C", "D"], gap: 1500 }, { say: "These four chords can play hundreds of songs. Try the pattern yourself." }]) },
  { id: "demo-styles", t: "Hear the backing band styles", g: "demo", k: "hear styles, listen to beats, demo beat, backing styles, sample beats, drum styles demo, show beat styles, all beats, rock vs reggae",
    a: "I'll play a few of the backing styles one after the other, so you can hear how different they feel.",
    s: gdP().concat([{ tap: "#pl-beat", unless: "#bt-go", say: "Open the beat panel." }, { tap: "#pl-beatpop [data-style=rock]", say: "Rock." }, { tap: "#bt-go", say: "Start." }, { wait: 4000 }, { tap: "#pl-beatpop [data-style=reggae]", say: "Now reggae, with the beat on the off-beats." }, { wait: 4000 },
      { tap: "#pl-beatpop [data-style=funk]", say: "Funk, busy and tight." }, { wait: 4000 }, { tap: "#bt-go", say: "Stop." }]) },
  { id: "demo-studio", t: "Play me a Studio sample", g: "demo", k: "studio sample, demo studio, play a song from the studio, show me what the studio can do, studio example, hear studio",
    a: "I'll build a short song in the Studio and play it so you hear what it can do.",
    s: function () { return gdTopic("studio-make-song").s; } },

  /* ================= things the first round missed ================= */
  { id: "lesson-practice", t: "Practising a lesson: Wait for me and Keep time", g: "learn", k: "practise lesson, practice lesson, wait for me, keep time, start lesson, play the lesson, hear it, lesson modes, how do i practise, practice mode, timing test, stars for lesson",
    a: "Tap Practise on a lesson. In Wait for me, the lesson waits until you play the right glowing note. In Keep time, notes arrive on a beat and you are scored for timing. Press Hear to listen first, and finish clean to earn up to three stars.",
    s: [{ view: "learn", say: "Let's open a lesson." }, { tap: "#lrn-level .skill", say: "I'll tap a skill." }, { tap: "#sh-practice", say: "Then Practise." }, { stage: "piano", wait: 200 },
      { point: "#ls-bar", say: "This is the lesson bar. The glowing keys show what to play." }, { point: "#ls-mode", say: "Wait for me pauses until you play the right note. Keep time moves along with a beat and scores your timing." },
      { point: "#ls-hear", say: "Hear plays it to you first." }, { point: "#ls-start", say: "Press Start when you're ready. Finish clean and you earn stars." }, { tap: "#ls-exit", say: "I'll leave the lesson for now." }] },
  { id: "lesson-sheet", t: "Inside a lesson: explain, show, hear, quiz", g: "learn", k: "lesson page, lesson sheet, explain this lesson, more detail, quick check, quiz in lesson, exercises, hear exercise, show exercise, next exercise, save for offline, lesson tutor, lesson buttons",
    a: "A lesson has a short explanation, exercises you can Hear, Show or Play, a quick check question, and More detail if you want it. Save for offline keeps a tutor lesson on your device.",
    s: [{ view: "learn", say: "Opening a lesson." }, { tap: "#lrn-level .skill", say: "Tap a skill." }, { point: "#sh-body", say: "Here is the goal, a short explanation, and the exercises." }, { point: "#sh-body .mini|Hear", say: "Hear plays the exercise to you." }, { point: "#sh-body .mini|Show", say: "Show lights it up on the instrument." },
      { point: "#sh-body .mini|Play", say: "Play opens it so you can try. In this one the lesson waits for you." }, { point: "#sh-ask", say: "Ask tutor opens the online tutor with this lesson, when you have internet." }, { tap: "#sh-close", say: "Closing it." }] },
  { id: "diplomas", t: "Diplomas and levels", g: "learn", k: "what diplomas are there, how many diplomas, types of diploma, diploma, foundation diploma, intermediate diploma, professional diploma, levels, how many levels, pro level, level 9, level 10, graduate, complete the course, level exam",
    a: "There are eight levels from first sounds to creating your own music, then two Pro levels. Passing level exams earns diplomas: Foundation for the first four levels, Intermediate for the next four, and Professional for the two Pro levels.",
    s: [{ view: "learn", say: "There are ten levels." }, { point: "#lrn-path", say: "One to eight take you from your first sound to writing and performing your own music. Nine and ten are the Pro levels." }, { view: "me", say: "Passing the level exams earns diplomas." },
      { point: "#me-awards", say: "Foundation covers levels one to four, Intermediate five to eight, and Professional the two Pro levels. Tap one to see or share it." }] },
  { id: "reset", t: "Reset my progress or delete saved lessons", g: "app", k: "reset progress, delete progress, start over, clear data, erase, delete saved lessons, wipe, begin again, remove my data, new user",
    a: "In Me, Settings, you can delete the lessons you saved for offline use or reset all your progress. Both ask you to confirm, and resetting can't be undone.",
    s: [{ view: "me", say: "Progress and saved data are managed in Settings." }, { tap: ".menurow[data-page=settings]", say: "Open Settings." }, { point: "#pg-body .chip|Reset my progress", say: "Reset my progress erases your levels and stars. It asks you to confirm first." }, { tap: "#pg-close", say: "Closing." }] },
  { id: "about", t: "About YoBeat and terms", g: "app", k: "about, terms, terms of use, credits, licence, license, who made, version, open source, legal",
    a: "The About page explains the app and credits the open-source pieces it uses. The Terms page has the rules for using it.",
    s: [{ view: "me", say: "These pages are at the bottom of Me." }, { tap: ".menurow[data-page=about]", say: "About." }, { point: "#pg-body", say: "It credits everything the app uses." }, { tap: "#pg-close", say: "Closing." }] },
  { id: "beat-styles", t: "Backing beat styles and settings", g: "play", k: "beat styles, drum styles, ballad, disco, afrobeat, hip hop, jazz swing, waltz, click only, drum fills, beat volume, beat tempo, beat speed, backing options, what styles are there",
    a: "The beat has styles from rock, pop and funk to reggae, disco, Afrobeat, hip-hop, jazz swing, a waltz in three, and a plain click. You can set the speed and the volume, and turn Drum fills on for little flourishes.",
    s: gdP().concat([{ tap: "#pl-beat", unless: "#bt-go", say: "Open the beat panel." }, { point: "#pl-beatpop [data-style=rock]", say: "Styles are listed here: rock, pop, funk, reggae, disco, Afrobeat, hip-hop, jazz swing, ballad, waltz and a plain click." }, { point: "#bt-tempo", say: "This is the speed, with minus and plus to nudge it." },
      { point: "#bt-vol", say: "This sets how loud the band is." }, { point: "#pl-beatpop .chip|Drum fills", say: "Drum fills adds little drum flourishes now and then." }, { tap: "#bt-x", say: "Close the panel." }]) },
  { id: "songs-perform", t: "How performing a song is scored", g: "play", k: "score, scoring, perform song, song stars, how am i scored, accuracy, timing score, pass mark, perform, song exam, level exam songs, parts of a song",
    a: "In Perform the notes come to you in time and you are scored on getting the right notes at the right moment. Reach the pass mark to earn stars. Level exams ask you to perform every piece of that level once.",
    s: [{ view: "songs", say: "Songs are listed by level." }, { tap: "#sg-list .skill", say: "Open a piece." }, { point: "#sg-body", say: "Here you see the chords or notes and the parts of the piece." }, { point: "#sg-listen", say: "Listen first, so you know how it goes." }, { point: "#sg-play", say: "Perform plays along with a beat and scores your notes and timing. A good run earns stars, and the level exam needs every piece at the pass mark." }, { tap: "#sg-close", say: "Closing it." }] },
  { id: "tuner-modes", t: "Tuner: guitar strings or any note", g: "tools", k: "tuner any note, tune any instrument, tune piano, tuner modes, tune one string, string buttons, any note mode, tuning all strings",
    a: "In the tuner, tap a string to tune to that string, or choose Any note to tune anything, like a piano or a voice. The needle shows sharp or flat.",
    s: [{ view: "tools", say: "The tuner has a button for each guitar string." }, { point: "#tn-strings", say: "Tap a string to tune it, for example the thick E at the top." }, { point: "#tool-tuner button|Any note", say: "Any note works for a piano, a ukulele, or your voice." }, { point: "#tn-btn", say: "Press Start tuner and play the note." }] },
  { id: "studio-transport", t: "Studio transport: play, rewind, position, zoom", g: "studio", k: "rewind, go to start, transport, position, time display, bar beat, zoom, zoom in, zoom out, bigger timeline, scroll timeline, playhead, bar counter",
    a: "Rewind sends the playhead to the start, Play and Stop control playback, and the counter shows the bar and beat. Zoom changes how wide the timeline is, and you can click the ruler to put the playhead anywhere.",
    s: gdToStudio().concat([{ point: "#st-rew", say: "Rewind jumps back to the start." }, { point: "#st-play", say: "Play and stop. The space bar does the same." }, { point: "#st-time", say: "The counter shows the bar and beat, then the time." }, { point: "#st-zoom", when: gdWide, say: "Zoom makes the timeline wider or narrower." }, { point: "#st-scroll", say: "Tap the ruler on top to place the playhead anywhere." }]) },
  { id: "studio-snap", t: "Snap, note length and grid", g: "studio", k: "snap, grid, note length, 1/16, 1/8, sixteenth, eighth, quarter, grid size, snap to grid, draw longer notes, note duration, resolution",
    a: "Snap decides which grid line notes stick to, and Note length is the length of a new note. A grid of one sixteenth is detailed, one eighth or one quarter is simpler. Choose a finer grid for fast notes.",
    s: gdToStudio().concat([gdStTab("edit", "These settings are on the Edit tab."), { point: ".st-panel select", say: "Snap sets how finely notes line up. Note length sets how long a new note is. Sixteenths are good for fast patterns, quarters for slow ones." }]) },
  { id: "studio-presets", t: "Effect presets and adding effects", g: "studio", k: "preset, presets, clean vocal, warm vocal, radio, telephone, big hall, vocal polish, guitar crunch, dreamy keys, add effect, delay time, chorus, de-esser, effect list",
    a: "Presets are ready-made effect settings, such as Clean vocal, Warm vocal, Radio, Telephone, Big hall, Vocal polish, Guitar crunch and Dreamy keys. Add effect puts more effects in a chain, and you can adjust each one.",
    s: gdToStudio().concat([gdStTab("fx", "Presets are on the Effects tab."), { point: ".st-panel .chip|Warm vocal", say: "Pick a preset to set up the track in one tap." }, { point: ".st-panel select|Parametric", say: "Add effect lets you build your own chain, like EQ, compressor, de-esser, chorus and more." }, { say: "Each effect has its own controls, and you can switch it off to compare." }]) },
  { id: "studio-bus", t: "Group buses and master effects", g: "studio", k: "group bus, bus, master fx, master effects, group tracks, submix, drums bus, master limiter, loudness, final mix, whole song effect",
    a: "A group bus lets several tracks share one channel, so you can set the volume and effects of all the drums together. Master FX works on the whole song, with a limiter that stops it from distorting.",
    s: gdToStudio().concat([gdStTab("mixer", "Both live on the Mixer."), { point: ".st-panel .st-addbus", say: "Add a group bus, then send tracks to it. Now one fader controls all of them." }, { point: ".st-panel .stb|Master FX", say: "Master FX processes the whole song: EQ, compressor and a limiter." }]) },
  { id: "studio-pads", t: "Drum pads and the on-screen keyboard", g: "studio", k: "drum pads, play drums, kick snare, pads, octave up down, finger drumming, play drums in the studio, beat box, tap drums",
    a: "On a drum track, the Keyboard tab becomes a set of pads: Kick, Snare, Closed hat, Open hat, Tom, Crash, Clap and Shaker. On an instrument track you see keys, with Octave minus and plus to reach lower or higher notes.",
    s: gdToStudio().concat([{ fn: function () { var d = ST.proj.tracks.filter(function (t) { return t.kind === "drums"; })[0]; if (d) { ST.sel = d.id; sHeads(); sPanel(); } else sAddTrack("drums"); } }, gdStTab("keys", "With a drum track selected, the Keyboard tab shows pads."), { point: ".st-panel", say: "Kick, snare, hi-hats, tom, crash, clap and shaker. Tap them to play, and arm the track to record your beat." }]) },
  { id: "studio-steps", t: "Step sequencer for drums", g: "studio", k: "step sequencer, steps, drum steps, grid, drum grid, make a drum pattern, program drums, beat pattern, steps or grid, drum machine",
    a: "A drum track can be edited as Steps, a row of buttons for each drum where you tap a step to turn the hit on, or as a Grid, the piano-roll style view. Steps is easiest on a phone. Tap Play and the pattern loops while you edit.",
    s: gdToStudio().concat([{ fn: function () { var d = ST.proj.tracks.filter(function (t) { return t.kind === "drums"; })[0]; if (d) { ST.sel = d.id; sHeads(); sPanel(); } else sAddTrack("drums"); } }, gdStTab("edit", "Drum patterns are edited on the Edit tab."), { point: ".st-modes .stb|Steps", when: ".st-modes", say: "Steps shows one row per drum. Tap a square to add or remove a hit." }, { point: ".st-modes .stb|Grid", when: ".st-modes", say: "Grid is the piano-roll view, for finer timing." }]) },
  { id: "studio-stretch", t: "Tempo changes and recordings", g: "studio", k: "change tempo recording, stretch, time stretch, recording follows tempo, speed up recording, slow down recording, bpm and recordings, pitch stays",
    a: "When you change the tempo, your recordings follow it without changing pitch. Each recording remembers its original sound, so you can change the tempo again and again and it never gets damaged.",
    s: gdToStudio().concat([{ point: "#st-bpm", say: "Change the BPM here. Instruments follow instantly, and recordings are stretched to match, with the pitch unchanged." }]) },
  { id: "studio-guide", t: "The Guide button in the Studio", g: "studio", k: "guide button studio, ask guide in studio, help in studio, studio help, where is the guide, get help while making music",
    a: "The Guide button on the Studio's top bar is always there. Tap it any time, ask how something works and I'll show you on screen without leaving your song.",
    s: gdToStudio().concat([{ point: "#st-guide", say: "This Guide button opens me right here in the Studio. Your song stays exactly as it is." }]) },
  { id: "studio-views", t: "Phone views: Arrange, Edit, Mix and Sounds", g: "studio", k: "phone views, arrange edit mix sounds, bottom bar, bottom navigation, switch views, studio on phone, studio on a small screen, tabs on phone",
    a: "On a phone the Studio has four views along the bottom. Arrange is the timeline. Edit has notes, keyboard, chords, voice and recording. Mix has the mixer, effects and automation. Sounds has loops, riffs and sound effects.",
    s: gdToStudio().concat([{ point: ".st-nav", when: gdNarrow, say: "On a phone these four buttons switch the view." }, { say: "Arrange is the timeline. Edit is for notes and recording. Mix is for levels and effects. Sounds is your library of loops and riffs. On a bigger screen the same things are the tabs under the timeline." }]) },
  { id: "studio-sounds", t: "Sounds: loops, riffs and sound effects", g: "studio", k: "sounds tab, search sounds, find a sound, sound library, loops library, sound effects, riser, impact, downlifter, vinyl crackle, melody riffs, drum grooves, add a loop, add riff, where do loops land, call and answer",
    a: "The Loops tab, called Sounds on a phone, is your library. Drum grooves make a drum track in one tap. Melody riffs are written by scale degree, so they always fit your key. Sound effects like risers and impacts are made inside the app. Everything lands at the playhead on a new track, and there is a search box to find sounds fast.",
    s: gdToStudio().concat([gdStTab("loops", "Loops and riffs live here."), { point: ".st-find", say: "Type here to search the sounds." }, { point: ".st-panel .chip|Rising line", when: ".st-panel .chip|Rising line", say: "Tap a riff and it becomes a new track, in your song's key." }, { say: "Drum grooves, riffs and sound effects all land at the playhead, on their own track, so you can move, mute or delete them freely." }]) },
  { id: "studio-notetools", t: "Snap, tidy timing and copy notes", g: "studio", k: "snap, note length, tidy timing, copy to next bar, delete selected notes, duplicate notes, fix timing, quantise notes, repeat a bar, copy a pattern, clean up notes",
    a: "On the Edit tab, Snap sets how notes line up to the beat and Note length sets how long new notes are. Tidy timing pulls the selected notes onto the beat. Copy to next bar repeats a pattern. Delete selected removes notes. With nothing selected, they work on the whole track.",
    s: gdToStudio().concat([{ fn: gdInstTrack }, gdStTab("edit", "These tools are on the Edit tab."), { point: ".st-panel .stb|Tidy timing", say: "Tidy timing moves the notes onto the beat. It uses your Snap setting." }, { point: ".st-panel .stb|Copy to next bar", say: "Copy to next bar repeats what you selected. Great for building a loop quickly." }, { point: ".st-panel .stb|Delete selected", say: "And this deletes the selected notes. You can always undo." }]) },
  { id: "studio-punch", t: "Punch in, takes and comping", g: "studio", k: "punch in, punch out, re-record a part, fix a mistake in recording, takes, comp, keep old take, replace take, loop recording, overdub section, record again",
    a: "Punch lets you record over only a chosen section, to fix one line without redoing the whole thing. When you record over something, you can keep the old take muted or replace it.",
    s: gdToStudio().concat([gdStTab("rec", "Punch and takes are on the Record tab."), { point: ".st-panel .chip|Punch", say: "Turn Punch on, set the in and out points on the ruler, and record. Only that part is replaced." }, { point: ".st-panel select|Keep", say: "Choose whether the old take is kept, muted underneath, or replaced." }]) },
  { id: "studio-autowrite", t: "Automation: write with the fader and edit points", g: "studio", k: "write with fader, automation points, delete point, clear lane, reverb send, echo send, automate volume while playing, record fader moves, automation lane",
    a: "Pick what to automate: volume, pan, reverb send or echo send. Draw points on the timeline, or press Write with fader, play, and move the fader while the song plays. Delete point and Clear lane tidy up.",
    s: gdToStudio().concat([gdStTab("auto", "Automation is on its own tab."), { point: ".st-panel .chip|Volume", say: "Choose what to change: volume, pan, reverb or echo." }, { point: ".st-panel .chip|Write with fader", say: "Write with fader records your fader moves while the song plays." }, { point: ".st-panel .chip|Clear lane", say: "Clear lane removes everything for that setting, and Delete point removes just one." }]) },
  { id: "studio-layout", t: "Studio layout and the phone view", g: "studio", k: "hide panel, show panel, more button, phone layout, small screen, studio too small, make timeline bigger, full screen studio, close studio, exit studio, back to app",
    a: "Hide panel gives the timeline the whole screen, and Show panel brings the tools back. On a phone, the More button reveals the extra controls like key, scale, loop and help. The arrow at the top left closes the Studio and returns to the app.",
    s: gdToStudio().concat([{ point: "#st-fold", when: gdWide, say: "Hide panel gives the timeline the whole screen." }, { point: "#st-more", when: "#st-more", say: "On a phone, More shows the extra controls." }, { point: "#st-back", say: "The arrow in the corner closes the Studio and returns to the app. Your song is already saved." }]) }
]);

/* =========================================================================================
   The brain: context, follow-ups, lesson finder, quiz, small helpers
   ========================================================================================= */
/* some Studio controls only exist on a wide screen */
function gdWide() { return window.innerWidth > 640 ? document.body : null; }
function gdNarrow() { return window.innerWidth <= 640 ? document.body : null; }
function gdSetPace(p) {
  GD.pace = p; var b = document.getElementById("gd-pace"); if (b) b.textContent = "Speed " + (p < 1.2 ? "1x" : p < 2 ? "0.6x" : "0.4x");
}
var GD_TABNAME = { edit: "Edit", mixer: "Mixer", fx: "Effects", keys: "Keyboard", rec: "Record", chords: "Chords", loops: "Loops", auto: "Automate", pitch: "Voice" };
var GD_CTX_TAB = { edit: ["studio-edit", "studio-snap", "au-quantize"], mixer: ["studio-mixer", "diff-comp", "studio-bus"], fx: ["studio-fx", "diff-reverb", "diff-eq"], keys: ["studio-keyboard", "studio-pads"], rec: ["studio-record", "studio-punch", "au-latency"], chords: ["studio-chords", "diff-arp", "diff-prog"], loops: ["studio-loops", "recipes", "studio-make-song"], auto: ["studio-auto", "studio-autowrite"], pitch: ["studio-voice", "au-autotune"] };
function gdContext() {
  var lessonOn = typeof LS !== "undefined" && LS.on;
  if (typeof SU !== "undefined" && SU.open) return { id: "studio", label: "the Studio" + (GD_TABNAME[SU.tab] ? ", " + GD_TABNAME[SU.tab] + " tab" : ""), ids: (GD_CTX_TAB[SU.tab] || ["studio-intro", "recipes", "diffs"]).slice(0, 3) };
  if (lessonOn) return { id: "lesson", label: "a lesson", ids: ["lesson-practice", "th-practice", "beat"] };
  if (PL.open && PL.mode === "guitar") return { id: "guitar", label: "the guitar", ids: ["guitar-basics", "guitar-chords", "beat"] };
  if (PL.open) return { id: "piano", label: "the piano", ids: ["piano-basics", "piano-options", "th-chord"] };
  var v = document.body.getAttribute("data-view") || "learn";
  var m = { learn: ["learn", "lesson-practice", "exams"], songs: ["songs", "songs-perform"], play: ["piano-basics", "guitar-basics", "studio-intro"], tools: ["tuner", "metronome", "finder"], me: ["progress", "settings", "diplomas"] };
  var lab = { learn: "the Learn tab", songs: "the Songs tab", play: "the Play tab", tools: "the Tools tab", me: "the Me tab" };
  return { id: v, label: lab[v] || "the app", ids: m[v] || ["tour"] };
}
/* find a lesson by what it teaches */
function gdSkillFind(q) {
  var qt = gdTokens(q), best = null, bs = 0, df = {}, all = [];
  Object.keys(CUR_BY_ID).forEach(function (id) { var sk = CUR_BY_ID[id]; sk._t = {}; gdTokens(sk.title + " " + sk.goal + " " + sk.unit).forEach(function (w) { sk._t[w] = 1; df[w] = (df[w] || 0) + 1; }); sk._tt = {}; gdTokens(sk.title).forEach(function (w) { sk._tt[w] = 1; }); all.push(sk); });
  var n = all.length;
  all.forEach(function (sk) {
    var sc = 0, hit = 0; qt.forEach(function (w) { if (sk._t[w]) { sc += Math.log(1 + n / df[w]) * (sk._tt[w] ? 1.5 : 1); hit++; } });
    if (hit && qt.length) sc *= 0.6 + 0.4 * (hit / qt.length);
    if (sc > bs) { bs = sc; best = sk; }
  });
  return best ? { sk: best, s: bs } : null;
}
function gdSkillScript(sk) {
  var instName = sk.inst === "piano" ? "piano" : "guitar";
  return [{ view: "learn", say: "That lesson is in the " + instName + " course, Level " + sk.lv + "." },
    { tap: "#lrn-inst [data-i=" + sk.inst + "]", when: "#lrn-inst [data-i=" + (sk.inst === "piano" ? "guitar" : "piano") + "][aria-pressed=true]", say: "First I switch to " + instName + "." },
    { tap: "#lrn-path [data-lv=\"" + sk.lv + "\"]", say: "Level " + sk.lv + ": " + CUR[sk.inst][sk.lv - 1].title + "." },
    { tap: ".skill[data-skill=\"" + sk.id + "\"]", say: "Here it is: " + sk.title + ". " + sk.goal },
    { point: "#sh-practice", say: "Tap Practise to try it on the instrument. I'll leave it open for you." }];
}
var GD_FOLLOW = {
  again: /^(again|repeat|replay|once more|one more time|do that again|show (me )?(it )?again|run it again|play (it )?again)\b/,
  slower: /\b(slower|slow down|too fast|more slowly|go slow)\b/,
  faster: /\b(faster|speed up|too slow|quicker)\b/,
  next: /^(what next|what'?s next|next topic|what else|what now|more topics|anything else|then what)\b/,
  more: /^(more|tell me more|explain (it )?(more|again|better)|why|go deeper|more detail|i don'?t understand|what do you mean|huh)\b/,
  here: /\b(where am i|what is this (screen|page|tab)?|what can i do here|help me here|what is this|help with this|this screen|this page|i'?m lost|i am lost|help$)/,
  quiz: /\b(quiz|test me|test my knowledge|ask me (a )?question|challenge me)\b/,
  yes: /^(yes|yeah|yep|sure|ok|okay|go ahead|please do|do it)\b/
};
function gdNextTopics(t) {
  var same = GD_TOPICS.filter(function (x) { return x.g === t.g && x.id !== t.id && x.s; }), i = GD_TOPICS.indexOf(t), out = [];
  same.forEach(function (x) { if (GD_TOPICS.indexOf(x) > i && out.length < 3) out.push(x); });
  same.forEach(function (x) { if (out.length < 3 && out.indexOf(x) < 0) out.push(x); });
  return out;
}
function gdOffer(list) { return list.map(function (x) { return [x.t, function () { gdUser(x.t); gdSay(x.a); gdRunTopic(x); }]; }); }
/* returns true when the question was handled here */
function gdBrain(q, low) {
  var t = GD.lastTopic, F = GD_FOLLOW, c;
  if (F.again.test(low)) { if (t) { gdSay("Sure, once more."); gdRunTopic(t); } else gdSay("I haven't shown anything yet. Ask me how to do something!"); return true; }
  if (F.slower.test(low) && low.length < 40) { gdSetPace(GD.pace < 1.2 ? 1.6 : 2.4); gdSay("I'll go slower."); if (t && t.s) gdRunTopic(t); return true; }
  if (F.faster.test(low) && low.length < 40) { gdSetPace(1); gdSay("Back to normal speed."); return true; }
  if (F.quiz.test(low)) { gdQuiz(); return true; }
  if (F.here.test(low) && low.length < 45) {
    c = gdContext(); var opts = c.ids.map(gdTopic).filter(Boolean);
    gdSay("You're in " + c.label + ". Here's what I can show you here.", gdOffer(opts)); return true;
  }
  if (t && F.next.test(low)) { var nx = gdNextTopics(t); gdSay(nx.length ? "Good ones to learn next:" : "Ask me anything, or open the list of topics.", nx.length ? gdOffer(nx) : null); return true; }
  if (t && F.more.test(low) && low.length < 30) {
    gdSay(t.x || (t.a + " " + (t.g === "studio" ? "Want to see it again, or try a related tool?" : "Want me to show it again, or play an example?")), (t.s ? [["Show it again", function () { gdRunTopic(t); }]] : []).concat(gdOffer(gdNextTopics(t).slice(0, 2)))); return true;
  }
  if (t && F.yes.test(low) && low.length < 24 && t.s) { gdRunTopic(t); return true; }
  /* lessons by name */
  if (/\b(lesson|skill|exercise|level|where (do|can) i (learn|find)|take me to|open the lesson)\b/.test(low) && typeof CUR_BY_ID !== "undefined") {
    var f = gdSkillFind(q); if (f && f.s >= 2.4) { gdOfferSkill(f.sk); return true; }
  }
  return false;
}
function gdOfferSkill(sk) {
  var tp = { id: "skill:" + sk.id, t: sk.title, a: "I found a lesson: \"" + sk.title + "\" in " + (sk.inst === "piano" ? "Piano" : "Guitar") + ", Level " + sk.lv + ". " + sk.goal, s: gdSkillScript(sk) };
  GD.lastTopic = tp; gdSay(tp.a, [["Take me there", function () { gdRunTopic(tp); }]]); gdRunTopic(tp);
}
/* typing mistakes: a word the guide has never seen is matched to the nearest word it knows */
function gdLev(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  var prev = [], i, j; for (j = 0; j <= b.length; j++) prev[j] = j;
  for (i = 1; i <= a.length; i++) { var cur = [i], best = i; for (j = 1; j <= b.length; j++) { var v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1)); cur[j] = v; if (v < best) best = v; } if (best > max) return max + 1; prev = cur; }
  return prev[b.length];
}
function gdFuzz(toks) {
  var ix = gdIndex(), vocab = Object.keys(ix.df);
  return toks.map(function (w) {
    if (ix.df[w] || w.length < 5 || /\d/.test(w)) return w;
    var max = w.length >= 9 ? 2 : 1, best = w, bd = max + 1;
    vocab.forEach(function (v) { if (v.length < 4) return; var d = gdLev(w, v, max); if (d < bd) { bd = d; best = v; } });
    return best;
  });
}

/* ---- quiz ---- */
var GD_QUIZ = [
  ["Which key is the note C on the piano?", ["The white key just left of the two black keys", "The black key between F and G", "The last white key on the right", "The white key between E and F"], 0, "piano-basics", "C sits just left of each group of two black keys."],
  ["What makes a chord minor instead of major?", ["Its middle note is one step lower", "It is played louder", "It has four notes", "It uses only black keys"], 0, "th-majorminor", "Lowering the middle note by one step turns major into minor."],
  ["What does BPM stand for?", ["Beats per minute", "Bass pitch meter", "Bars per measure", "Best practice mode"], 0, "th-tempo", "Tempo is counted in beats per minute."],
  ["How many strings does a standard guitar have?", ["Six", "Four", "Five", "Eight"], 0, "guitar-basics", "From thickest to thinnest: E A D G B e."],
  ["What is an octave?", ["The next note with the same name, higher or lower", "A chord of eight notes", "A very loud note", "A broken chord"], 0, "th-octave", "C to the next C is an octave."],
  ["In the Studio, what does the R button on a track do?", ["Arms it for recording", "Repeats it", "Removes it", "Reverses it"], 0, "studio-tracks", "R is record-arm."],
  ["Which Studio tab writes notes from chords?", ["Chords", "Mixer", "Automate", "Voice"], 0, "studio-chords", "The Chords tab has progressions and pattern styles."],
  ["What does a limiter on the master do?", ["Stops the whole song from distorting", "Makes the song slower", "Adds reverb", "Cuts the bass"], 0, "au-compression", "A limiter is a strict compressor."],
  ["Which chord progression is the famous pop one in the key of C?", ["C G Am F", "C D E F", "Am Bm C D", "F G A B"], 0, "th-progression", "I V vi IV."],
  ["What does zero mean in guitar tab?", ["An open string", "Stop playing", "The thickest string", "A muted note"], 0, "th-tab", "Zero means play the string open."],
  ["Which feature fixes an out-of-tune voice recording?", ["Voice tab, snap pitches to the key", "The metronome", "Loops tab", "Export menu"], 0, "studio-voice", "The Voice tab corrects pitch."],
  ["For the least delay when recording, what should you use?", ["Wired headphones", "Bluetooth headphones", "Speakers", "No headphones"], 0, "au-latency", "Bluetooth adds delay."],
  ["How many notes does the pentatonic scale have?", ["Five", "Seven", "Twelve", "Three"], 0, "th-pentatonic", "Penta means five."],
  ["What does a sharp do to a note?", ["Raises it by one small step", "Lowers it by one step", "Makes it shorter", "Makes it louder"], 0, "th-sharpflat", "A semitone higher."],
  ["Where does the app keep your progress?", ["On your own device", "On a public server", "In the cloud account", "Nowhere"], 0, "privacy", "There are no accounts and no tracking."],
  ["Which file saves just the notes of your song?", ["MIDI", "MP3", "WAV", "ZIP"], 0, "au-formats", "MIDI holds notes, not sound."]
];
function gdQuiz() {
  var pool = GD_QUIZ.slice().sort(function () { return Math.random() - 0.5; }).slice(0, 5), i = 0, score = 0, miss = [];
  gdUser("Quiz me"); gdSay("Five quick questions. Tap the answer you think is right.");
  function ask() {
    if (i >= pool.length) {
      var msg = "You got " + score + " of " + pool.length + (score === pool.length ? ". Perfect!" : score >= 3 ? ". Nicely done." : ". Good start, let's review.");
      var back = miss.map(function (q) { var t = gdTopic(q[3]); return t ? [t.t, function () { gdUser(t.t); gdSay(t.a); gdRunTopic(t); }] : null; }).filter(Boolean);
      gdSay(msg + (back.length ? " Here's what to review:" : ""), back.concat([["Quiz me again", gdQuiz]])); return;
    }
    var q = pool[i], order = q[1].map(function (o, k) { return k; }).sort(function () { return Math.random() - 0.5; }), btns = [];
    order.forEach(function (k) {
      btns.push([q[1][k], function () {
        if (k === q[2]) { score++; gdSay("Correct! " + q[4]); } else { miss.push(q); gdSay("Not quite. " + q[4]); }
        i++; setTimeout(ask, 500);
      }]);
    });
    gdSay((i + 1) + ". " + q[0], btns);
  }
  ask();
}

/* ==== 288-guide-recipes.js ==== */
/* ---------- Guide: song recipes and "hear the difference" demos ----------
   Every recipe is built live in the Studio with real taps, so the learner sees exactly which buttons make each part.
   All progressions, grooves and riffs here are generic building blocks or the app's own original material. */

function gdSlider(name) {
  return function () {
    var l = Array.prototype.slice.call(document.querySelectorAll(".st-panel .st-sl")).filter(function (x) { return x.textContent.indexOf(name) === 0; })[0];
    return l ? l.querySelector("input") : null;
  };
}
function gdPlayFor(ms, say) {
  return [{ tap: "#st-rew", say: say || "Back to the start." }, { tap: "#st-play", say: "Listen." }, { wait: ms || 6000 }, { tap: "#st-play", say: "Stop." }];
}
function gdNewSong(bpm, key, scale) {
  var s = [{ tap: "#st-proj", say: "Songs holds all your projects." }, { tap: "#sm-blank", say: "A fresh blank song. Your other songs are safe." }, { set: "#st-bpm", value: bpm, say: "Tempo: " + bpm + " beats per minute." }];
  if (key !== undefined) s.push({ set: "#st-key", value: key, say: "The key sets which notes and chords fit together." });
  if (scale) s.push({ set: "#st-scale", value: scale });
  return s;
}
function gdChordLayer(prog, style, say) {
  return [gdStTab("chords", say || "Chords tab."), { set: ".st-panel select", value: prog, say: "Progression: " + prog.replace(/ \(.*/, "") + "." }, { tap: ".st-panel .chip|" + style, say: style + "." }];
}
function gdAddLayer(menu, prog, style, say) {
  return [{ tap: ".st-add", say: say || "Add a track." }, { tap: "#st-menu button|" + menu, say: menu + "." }, gdStTab("chords", "Chords tab."), { tap: ".st-panel .chip|" + style, say: style + "." }];
}
function gdDrumLayer(name, say) { return [gdStTab("loops", "Loops tab, for drums."), { tap: ".st-panel .chip|" + name, say: say || (name + " groove.") }]; }
function gdRiffLayer(riff, on, say) {
  var a = [gdStTab("loops", "Loops tab again, for a melody.")];
  if (on) a.push({ set: ".st-panel select|on a marimba", value: on, say: "Played by " + on.replace("on a ", "a ").replace("on an ", "an ") + "." });
  a.push({ tap: ".st-panel .chip|" + riff, say: riff + ": " + (say || "a ready-made melody in your key.") });
  return a;
}

/* ---------- song recipes ---------- */
var GD_RECIPES = [
  { id: "afro", name: "Afrobeat", k: "afrobeat, afro beat, afro, afrobeats, african groove, afro pop", bpm: 102, key: 5, scale: "major",
    a: "Afrobeat leans on bouncing, off-beat rhythm. I'll build one: a simple I-IV-V-IV progression, chopped off the beat, an Afrobeat drum groove, a funky bass and a syncopated hook.",
    s: function () { return [{ say: "Here's an Afrobeat song, built from nothing. Watch each layer." }].concat(gdNewSong(102, 5, "major"),
      gdChordLayer("Anthem (I IV V IV)", "Offbeat chops", "Afrobeat rests on rhythm more than harmony, so the chords are simple and chopped between the beats."),
      gdDrumLayer("Afrobeat", "The Afrobeat groove: the kick and hats play against each other."),
      gdAddLayer("Bass", null, "Funk 16ths", "A bass track. Busy sixteenth notes keep the groove moving."),
      gdRiffLayer("Syncopated hook", "on a marimba", "a hook that lands between the beats, with a bright plucked sound."),
      [{ say: "Four parts: chords, drums, bass and a hook. Here it is." }], gdPlayFor(9000)); } },
  { id: "hiphop", name: "Hip-hop", k: "hip hop, hiphop, rap beat, trap beat, boom bap, make a rap beat", bpm: 88, key: 0, scale: "minor",
    a: "Hip-hop is built on a heavy beat and a deep bass. I'll use a dark minor progression, the Hip-hop drum groove, an 808 sub bass and a bouncing line on top.",
    s: function () { return [{ say: "A hip-hop beat, built live. The mood is dark and heavy." }].concat(gdNewSong(88, 0, "minor"),
      gdChordLayer("Dark (i VI III VII)", "Held chords", "A minor progression gives the dark mood. Held chords leave plenty of room for the beat."),
      gdDrumLayer("Hip-hop", "The hip-hop groove: a heavy kick and a snare on two and four."),
      gdAddLayer("808 sub bass", null, "Root notes", "The 808, a deep bass you feel more than hear. One long root note per chord is all it needs."),
      gdRiffLayer("Octave bounce", "on a synth lead", "a bouncing line that jumps an octave."),
      [{ say: "Chords, drums, 808 and a bounce. Listen." }], gdPlayFor(9000)); } },
  { id: "lofi", name: "Lo-fi chill", k: "lofi, lo fi, lo-fi, chill beat, chillhop, study beat, relaxing beat, jazzy beat", bpm: 76, key: 7, scale: "major",
    a: "Lo-fi is slow, jazzy and cozy. I'll use jazz chords, broken-chord piano, a lazy shuffle, simple bass, and vinyl crackle on top.",
    s: function () { return [{ say: "A lo-fi chill beat. Slow and warm." }].concat(gdNewSong(76, 7, "major"),
      gdChordLayer("Jazz (ii V I I)", "Broken chord", "Jazz chords, two five one, give that mellow, floating sound. Broken chords play the notes one after another."),
      gdDrumLayer("Shuffle", "A lazy shuffle. The off-beat notes are a little late, which feels relaxed."),
      gdAddLayer("Bass", null, "Root notes", "A quiet bass that just holds the roots."),
      [gdStTab("loops", "And now the secret of lo-fi."), { tap: ".st-panel .chip|Vinyl crackle", say: "Vinyl crackle. Old-record noise is half of the lo-fi sound." }],
      gdPlayFor(9000)); } },
  { id: "ballad", name: "Ballad", k: "ballad, slow song, love song, slow ballad, emotional song, piano ballad", bpm: 68, key: 0, scale: "major",
    a: "A ballad is slow and emotional. I'll use a long eight-chord progression, a flowing arpeggio, soft strings, a gentle bass, a ballad drum pattern, and long melody notes.",
    s: function () { return [{ say: "A slow ballad. Space and feeling matter more than speed." }].concat(gdNewSong(68, 0, "major"),
      gdChordLayer("Ballad (I V vi iii IV I IV V)", "Arpeggio (eighths)", "Eight chords before it repeats, so the song keeps moving. The arpeggio makes the piano flow."),
      gdAddLayer("Strings pad", null, "Held chords", "A strings pad. Held chords add warmth under the piano."),
      gdDrumLayer("Ballad", "A soft ballad drum pattern with a rim click instead of a hard snare."),
      gdAddLayer("Bass", null, "Root and fifth", "A gentle bass."),
      gdRiffLayer("Long notes", "on a piano", "long, singing notes, the tune of the song."),
      gdPlayFor(11000)); } },
  { id: "gospel", name: "Gospel", k: "gospel, church song, praise song, worship, worship song, hymn feel, choir feel", bpm: 84, key: 7, scale: "major",
    a: "Gospel feels uplifting and full. I'll use the classic gospel progression, organ, a rolling piano, a walking bass, and a shuffle groove.",
    s: function () { return [{ say: "A gospel feel: warm, full and uplifting." }].concat(gdNewSong(84, 7, "major"),
      gdChordLayer("Gospel (I iii IV V)", "Quarter pulse", "The gospel progression climbs step by step. The piano pulses on every beat."),
      gdAddLayer("Organ", null, "Held chords", "The organ, the sound of gospel. Held chords fill all the space."),
      gdDrumLayer("Shuffle", "A shuffle groove. It swings, so it sounds like clapping."),
      gdAddLayer("Bass", null, "Walking", "A walking bass that steps from chord to chord."),
      gdPlayFor(10000)); } },
  { id: "dance", name: "Pop and dance", k: "pop song, dance, dance song, edm, club beat, disco, party beat, four on the floor, house beat", bpm: 122, key: 9, scale: "major",
    a: "Dance music has a steady kick on every beat. I'll use the classic pop progression, a disco groove, a pumping bass, a rising melody and a riser sound effect that builds energy.",
    s: function () { return [{ say: "A pop and dance track. The kick lands on every beat, so people want to move." }].concat(gdNewSong(122, 9, "major"),
      gdChordLayer("Pop (I V vi IV)", "Offbeat chops", "The most used progression in pop. The chops hit between the beats, which is the dance feel."),
      gdDrumLayer("Disco", "Four on the floor: a kick on every beat."),
      gdAddLayer("Bass", null, "Octave disco", "The classic octave bass."),
      gdRiffLayer("Rising line", "on a synth lead", "a line that climbs, to lift the energy."),
      [gdStTab("loops", "One more thing for the drop."), { tap: ".st-panel .chip|Riser", say: "A riser. It builds tension, then the song drops into the groove." }],
      gdPlayFor(10000)); } },
  { id: "blues", name: "Blues shuffle", k: "blues, blues song, blues shuffle, rhythm and blues, twelve bar, 12 bar blues", bpm: 92, key: 9, scale: "major",
    a: "The blues is about the shuffle feel. I'll use a three-chord progression, an oom-pah piano, a shuffle beat, a walking bass and a guitar riff.",
    s: function () { return [{ say: "A blues shuffle. Three chords and a lazy, swinging feel." }].concat(gdNewSong(92, 9, "major"),
      gdChordLayer("Anthem (I IV V IV)", "Oom-pah", "Blues uses the one, four and five chords. Oom-pah plays bass note, chord, bass note, chord."),
      gdDrumLayer("Shuffle", "The shuffle is the heart of the blues."),
      gdAddLayer("Bass", null, "Walking", "A walking bass, one note on each beat."),
      gdRiffLayer("Call and answer", "on a guitar", "a short phrase and its reply, like a conversation."),
      gdPlayFor(10000)); } }
];

/* one topic per recipe */
GD_RECIPES.forEach(function (r) {
  GD_TOPICS.push({ id: "recipe-" + r.id, t: "Make a " + r.name + " song", g: "recipes",
    k: "make a " + r.name.toLowerCase() + " song, " + r.name.toLowerCase() + " recipe, build a " + r.name.toLowerCase() + " beat, " + r.k,
    a: r.a, s: gdToStudio().concat(r.s()) });
});
GD_TOPICS.push({ id: "recipes", t: "Song recipes: songs I can build for you", g: "recipes",
  k: "what kinds of songs can you make, kinds of songs, what songs can you make, song recipes, recipes, what songs can you make, what styles, which genres, genres, styles of music you can make, show me different songs, more songs, different kinds of songs, examples of songs, sample songs",
  a: "I can build these songs live in the Studio so you can watch how each one is made: Afrobeat, Hip-hop, Lo-fi chill, Ballad, Gospel, Pop and dance, and Blues shuffle. Say one, like make an Afrobeat song.",
  s: [{ say: "Seven styles: Afrobeat, Hip-hop, Lo-fi chill, Ballad, Gospel, Pop and dance, and Blues shuffle. Ask for any one, for example, make a gospel song, and I'll build it in the Studio." }] });

/* ---------- hear the difference ---------- */
function gdDemoBase(prog, style, bpm) {
  return gdNewSong(bpm || 100, 0, "major").concat(gdChordLayer(prog || "Pop (I V vi IV)", style || "Arpeggio (eighths)", "A short part to experiment on."));
}
var GD_DIFFS = [
  { id: "diff-reverb", t: "Hear the difference: reverb", k: "reverb difference, hear reverb, what does reverb sound like, dry and wet, reverb demo, reverb example, with and without reverb",
    a: "Reverb adds the sound of a space. I'll play a piano part with none, then add reverb so you can hear the difference.",
    s: function () { return gdDemoBase().concat([gdStTab("fx", "The Effects tab."), { set: gdSlider("Reverb"), value: 0, say: "First with no reverb at all. This is called dry. It sounds close and flat." }], gdPlayFor(6000),
      [{ set: gdSlider("Reverb"), value: 0.65, say: "Now lots of reverb. Same notes." }], gdPlayFor(7000), [{ say: "Hear how it sounds like a bigger room? Use a little on most things, and a lot for dreamy parts." }]); } },
  { id: "diff-echo", t: "Hear the difference: echo", k: "echo difference, hear echo, delay demo, echo example, what does echo sound like, with and without echo",
    a: "Echo repeats the sound. I'll play a part without it and then with it.",
    s: function () { return gdDemoBase("Pop (I V vi IV)", "Arpeggio (eighths)").concat([gdStTab("fx", "The Effects tab."), { set: gdSlider("Echo"), value: 0, say: "No echo first." }], gdPlayFor(6000),
      [{ set: gdSlider("Echo"), value: 0.6, say: "Now with echo. Each note repeats and fades." }], gdPlayFor(7000), [{ say: "Echo makes a part feel wider and more rhythmic. Too much blurs the notes, so keep it low on busy parts." }]); } },
  { id: "diff-eq", t: "Hear the difference: EQ and filters", k: "eq difference, hear eq, equalizer demo, telephone effect, radio effect, what does eq do, filter demo, eq example",
    a: "EQ changes how much bass, middle and treble you hear. I'll play a part flat, then through a Telephone setting that removes most of the bass and treble.",
    s: function () { return gdDemoBase().concat([gdStTab("fx", "The Effects tab has presets."), { tap: ".st-panel .chip|Flat", say: "Flat: nothing changed." }], gdPlayFor(6000),
      [{ tap: ".st-panel .chip|Telephone", say: "Telephone. This cuts the lows hard and boosts the middle." }], gdPlayFor(6000),
      [{ tap: ".st-panel .chip|Big hall", say: "And Big hall for comparison, which adds a lot of space." }], gdPlayFor(6000),
      [{ say: "Same notes, three completely different characters. That's what EQ and presets do." }]); } },
  { id: "diff-comp", t: "Hear the difference: compression", k: "compression difference, hear compression, compressor demo, what does a compressor do, loud and quiet evened, squash, punch, compressor example",
    a: "A compressor evens out loud and quiet. I'll play a drum groove with none and then with lots of compression. Listen for the quiet hits coming up.",
    s: function () { return gdNewSong(96, 0, "major").concat(gdDrumLayer("Hip-hop", "A drum groove."), [gdStTab("fx", "The Effects tab."), { set: gdSlider("Compressor"), value: 0, say: "No compression: loud hits and soft hits are very different." }], gdPlayFor(6000),
      [{ set: gdSlider("Compressor"), value: 0.9, say: "Heavy compression. The loud hits are pushed down and the soft hits come up." }], gdPlayFor(6000),
      [{ say: "It sounds thicker and more even. A little compression makes things sound professional. Too much squashes the life out of it." }]); } },
  { id: "diff-arp", t: "Hear the difference: block chords and arpeggio", k: "how do chord patterns change the sound, chord patterns change the sound, patterns change the sound, arpeggio difference, hear arpeggio, block chords vs arpeggio, chord styles demo, chord styles, strum demo, held chords vs arpeggio",
    a: "The same chords can sound very different depending on the pattern. I'll play held chords, then offbeat chops, then an arpeggio.",
    s: function () { return gdNewSong(100, 0, "major").concat(gdChordLayer("Pop (I V vi IV)", "Held chords", "Held chords: each chord rings for a whole bar."), gdPlayFor(6000),
      [{ tap: ".st-panel .chip|Offbeat chops", say: "Offbeat chops: short stabs between the beats. Energetic." }], gdPlayFor(6000),
      [{ tap: ".st-panel .chip|Arpeggio (eighths)", say: "Arpeggio: the chord played note by note. Flowing." }], gdPlayFor(6000),
      [{ say: "Same four chords, three feelings. The pattern is half of the style." }]); } },
  { id: "diff-swing", t: "Hear the difference: swing", k: "swing difference, hear swing, swing demo, straight vs swing, what does swing sound like, bouncy feel, shuffle demo",
    a: "Swing delays the off-beat notes to make a bouncy feel. I'll play a part straight, then swung.",
    s: function () { return gdDemoBase("Pop (I V vi IV)", "Arpeggio (eighths)", 108).concat(gdPlayFor(6000, "First, straight timing. Every eighth note is exactly even."),
      [gdStTab("chords", "The swing tool is at the bottom of the Chords tab."), { set: gdSlider("Swing"), value: 70, say: "Swing at seventy percent." }, { tap: ".st-panel .chip|Apply swing", say: "Apply swing." }], gdPlayFor(6000, "Back to the start."),
      [{ say: "Hear the bounce? The off-beat notes now lean late. It's the heart of jazz and blues." }]); } },
  { id: "diff-human", t: "Hear the difference: humanize", k: "humanize difference, hear humanize, robotic vs human, human feel demo, make it sound played, humanize demo",
    a: "Programmed music can sound stiff. Humanize adds small timing and loudness slips, like a real player. I'll play both.",
    s: function () { return gdDemoBase("Sad (vi IV I V)", "Arpeggio (eighths)", 92).concat(gdPlayFor(6000, "First exactly as programmed. Every note is perfectly even, like a machine."),
      [gdStTab("chords", "Now the humanize tool."), { set: gdSlider("Humanize"), value: 60, say: "Humanize at sixty percent." }, { tap: ".st-panel .chip|Apply humanize", say: "Apply." }], gdPlayFor(6000, "Back to the start."),
      [{ say: "Small slips in timing and loudness. It sounds like someone is playing it. Very subtle, but it changes the feel." }]); } },
  { id: "diff-bass", t: "Hear the difference: bass styles", k: "bass difference, hear bass styles, bass styles demo, bass patterns demo, walking bass demo, bass examples, which bass should i use",
    a: "The bass pattern changes the whole feel of a song. I'll play the same chords with root notes, then a walking bass, then an octave disco bass.",
    s: function () { return gdDemoBase("Pop (I V vi IV)", "Held chords").concat(gdAddLayer("Bass", null, "Root notes", "Root notes: the simplest. One long note per chord."), gdPlayFor(6000),
      [{ tap: ".st-panel .chip|Walking", say: "Walking: one note on every beat, stepping between chords. Jazzy." }], gdPlayFor(6000),
      [{ tap: ".st-panel .chip|Octave disco", say: "Octave disco: bouncing up and down. Dance music." }], gdPlayFor(6000),
      [{ say: "The same chords, but the bass turns it from calm to jazzy to dance." }]); } },
  { id: "diff-prog", t: "Hear the difference: chord progressions and mood", k: "progression difference, hear progressions, mood of chords, happy and sad chords, chord mood demo, sad chords vs happy chords, how chords change mood, progression demo",
    a: "Different chord progressions give different moods. I'll play a happy pop progression, then a sad one, then a dark one.",
    s: function () { return gdNewSong(96, 0, "major").concat(gdChordLayer("Pop (I V vi IV)", "Arpeggio (eighths)", "A happy, bright progression."), gdPlayFor(7000),
      [{ set: ".st-panel select", value: "Sad (vi IV I V)", say: "Now the sad one. It starts on the minor chord." }], gdPlayFor(7000),
      [{ set: ".st-panel select", value: "Gospel (I iii IV V)", say: "And the gospel progression, which climbs and feels hopeful." }], gdPlayFor(7000),
      [{ say: "You can feel the mood just from the order of the chords. When you write a song, choose the mood first." }]); } }
];
GD_DIFFS.forEach(function (d) {
  GD_TOPICS.push({ id: d.id, t: d.t, g: "recipes", k: d.k, a: d.a, s: gdToStudio().concat(d.s()) });
});
GD_TOPICS.push({ id: "diffs", t: "Hear the difference demos", g: "recipes",
  k: "hear the difference, demos, compare sounds, before and after, with and without, show me examples, sound examples, samples, sample demos, what can you demonstrate",
  a: "I can play a before and after for reverb, echo, EQ, compression, chord patterns, swing, humanize, bass styles and chord moods. Say, for example, hear the difference with reverb.",
  s: [{ say: "I have before and after demos for: reverb, echo, EQ, compression, chord patterns, swing, humanize, bass styles and chord moods. Ask for any, for example, hear the difference with reverb." }] });

/* ==== 300-studio-core.js ==== */
  /* =====================================================================
     STUDIO: a multitrack studio inside YoBeat. This file is the engine:
     project data, saving, mixing graph, playback, recording, pitch correction, WAV export.
     The screens are in 310-studio-ui.js. Nothing here changes the rest of the app.
     ===================================================================== */
  var ST = {
    proj: null, sel: null, pos: 0, playing: false, rec: false, loop: false, metro: true, count: true,
    zoom: 48, latency: 0, monitor: false, monVol: 0.8, inGain: 1, inDev: null, inKeep: false, inp: null, punch: false, punchA: null, punchB: null, preroll: 1, takeMode: "keep", undo: [], redo: [], dirty: false, ready: false,
    g: null, chans: {}, active: [], next: 0, nextT: 0, timer: 0, recState: null, abuf: {}, listeners: []
  };
  var ST_COL = ["#E8502B", "#E69210", "#D83C86", "#12998F", "#3A74E0", "#7C52DC", "#2A9A58", "#B8602C"];
  var ST_KINDS = {
    audio: { n: "Audio", inst: null }, piano: { n: "Grand piano", inst: "piano" }, guitar: { n: "Guitar", inst: "guitar" },
    keys: { n: "E-piano", inst: "keys" }, bass: { n: "Bass", inst: null }, drums: { n: "Drums", inst: null },
    pad: { n: "Strings pad", inst: null, syn: "pad" }, lead: { n: "Synth lead", inst: null, syn: "lead" }, organ: { n: "Organ", inst: null, syn: "organ" },
    pluck: { n: "Marimba pluck", inst: null, syn: "pluck" }, sub: { n: "808 sub bass", inst: null, syn: "sub" },
    sampler: { n: "Sampler", inst: null, smp: true }
  };
  var ST_DRUM = ["Kick", "Snare", "Closed hat", "Open hat", "Tom", "Crash", "Clap", "Shaker"];
  var ST_SCALES = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], pent: [0, 2, 4, 7, 9], blues: [0, 3, 5, 6, 7, 10], chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] };
  var ST_NOTE = ["C", "C\u266F", "D", "D\u266F", "E", "F", "F\u266F", "G", "G\u266F", "A", "A\u266F", "B"];
  var ST_PRESETS = {
    "Clean vocal": { hp: 90, eq: [-2, 1, 3], comp: 0.45, rev: 0.12, dly: 0 },
    "Warm vocal": { hp: 70, eq: [3, 0, -1], comp: 0.5, rev: 0.18, dly: 0.05 },
    "Radio": { hp: 220, eq: [-6, 4, 2], comp: 0.8, rev: 0, dly: 0 },
    "Telephone": { hp: 500, eq: [-12, 6, -8], comp: 0.6, rev: 0, dly: 0 },
    "Big hall": { hp: 100, eq: [0, 0, 2], comp: 0.3, rev: 0.55, dly: 0.1 },
    "Echo": { hp: 100, eq: [0, 0, 0], comp: 0.3, rev: 0.15, dly: 0.45 },
    "Flat": { hp: 20, eq: [0, 0, 0], comp: 0, rev: 0, dly: 0 }
  };
  function stId() { return Math.random().toString(36).slice(2, 9); }
  function stNewTrack(kind) {
    var n = ST.proj.tracks.filter(function (t) { return t.kind === kind; }).length + 1;
    return {
      id: stId(), name: ST_KINDS[kind].n + (n > 1 ? " " + n : ""), kind: kind, color: ST_COL[ST.proj.tracks.length % ST_COL.length],
      vol: 0.8, pan: 0, mute: false, solo: false, arm: false, fx: { hp: 20, eq: [0, 0, 0], comp: 0, rev: 0, dly: 0, dlyT: 0.5 }, notes: [], clips: []
    };
  }
  function stNewProject(name) {
    var p = { id: stId(), name: name || "My song", bpm: 100, key: 0, scale: "major", bars: 16, master: 0.9, tracks: [], made: Date.now() };
    return p;
  }
  function stTrack(id) { for (var i = 0; i < ST.proj.tracks.length; i++) if (ST.proj.tracks[i].id === id) return ST.proj.tracks[i]; return null; }
  function stSpb() { return 60 / ST.proj.bpm; }
  function stEmit(what) { ST.listeners.forEach(function (f) { try { f(what); } catch (e) {} }); }

  /* ---------- saving: projects in IndexedDB, recordings stored as raw samples ---------- */
  var stDBp = null;
  function stDB() {
    if (stDBp) return stDBp;
    stDBp = new Promise(function (ok, no) {
      if (!window.indexedDB) { no(new Error("no db")); return; }
      var rq = indexedDB.open("yobeat-studio", 1);
      rq.onupgradeneeded = function () { var d = rq.result; d.createObjectStore("projects", { keyPath: "id" }); d.createObjectStore("audio"); };
      rq.onsuccess = function () { ok(rq.result); };
      rq.onerror = function () { no(rq.error); };
    });
    return stDBp;
  }
  function stTx(store, mode, fn) {
    return stDB().then(function (db) {
      return new Promise(function (ok, no) {
        var tx = db.transaction(store, mode), r = fn(tx.objectStore(store));
        tx.oncomplete = function () { ok(r && r.result); };
        tx.onerror = tx.onabort = function () { no(tx.error); }; /* a full disk aborts the transaction */
      });
    });
  }
  function stSave() {
    if (!ST.proj) return Promise.resolve();
    ST.proj.saved = Date.now();
    var p = JSON.parse(JSON.stringify(ST.proj)), ids = {}, bufs = ST.abuf;
    p.tracks.forEach(function (t) { stTrackBufs(t).forEach(function (id) { ids[id] = 1; }); });
    return stTx("projects", "readwrite", function (s) { return s.put(p); }).then(function () {
      return Promise.all(Object.keys(ids).map(function (k) {
        var b = bufs[k];
        if (!b || b.saved) return null;
        var chs = []; for (var c = 0; c < b.numberOfChannels; c++) chs.push(b.getChannelData(c).slice());
        return stTx("audio", "readwrite", function (s) { return s.put({ sr: b.sampleRate, ch: chs }, p.id + ":" + k); }).then(function () { b.saved = true; });
      }));
    }).then(function () { ST.dirty = false; ST.saveFailed = false; stEmit("saved"); }).catch(function () { ST.saveFailed = true; stEmit("savefail"); });
  }
  var stSaveT = 0;
  function stChanged(skipUndo) {
    ST.dirty = true;
    clearTimeout(stSaveT); stSaveT = setTimeout(stSave, 1500);
  }
  function stList() { return stTx("projects", "readonly", function (s) { return s.getAll(); }).then(function (a) { return (a || []).sort(function (x, y) { return (y.saved || 0) - (x.saved || 0); }); }); }
  function stDelete(id) {
    return stTx("projects", "readwrite", function (s) { return s.delete(id); }).then(function () {
      return stDB().then(function (db) {
        return new Promise(function (ok) {
          var tx = db.transaction("audio", "readwrite"), st = tx.objectStore("audio"), rq = st.openCursor();
          rq.onsuccess = function () { var c = rq.result; if (c) { if (String(c.key).indexOf(id + ":") === 0) c.delete(); c.continue(); } };
          tx.oncomplete = ok; tx.onerror = ok;
        });
      });
    });
  }
  function stLoadProject(p) {
    stStop();
    ST.proj = p; ST.sel = p.tracks.length ? p.tracks[0].id : null; ST.pos = 0; ST.undo = []; ST.redo = []; ST.abuf = {};
    var need = [];
    p.tracks.forEach(function (t) { stTrackBufs(t).forEach(function (id) { if (need.indexOf(id) < 0) need.push(id); }); });
    return Promise.all(need.map(function (k) {
      return stTx("audio", "readonly", function (s) { return s.get(p.id + ":" + k); }).then(function (d) {
        if (!d) return;
        stEnsure();
        var b = ctx.createBuffer(d.ch.length, d.ch[0].length, d.sr);
        d.ch.forEach(function (a, i) { b.getChannelData(i).set(a); });
        b.saved = true; ST.abuf[k] = b;
      });
    })).then(function () { stRebuild(); stEmit("load"); stClean(p.id, need, ST.abuf); });
  }
  /* Free the space taken by audio this song no longer uses. Runs only when a song is opened,
     because Undo history is empty then; anything recorded since (in bufs) is kept. */
  function stClean(id, need, bufs) {
    var pre = id + ":";
    stTx("audio", "readwrite", function (s) {
      var rq = s.getAllKeys();
      rq.onsuccess = function () {
        rq.result.forEach(function (key) {
          var k = String(key).slice(pre.length);
          if (String(key).indexOf(pre) === 0 && need.indexOf(k) < 0 && !bufs[k]) s.delete(key);
        });
      };
      return rq;
    }).catch(function () {}); /* cleaning up is never urgent */
  }

  /* ---------- undo: snapshots of the project without the recordings themselves ---------- */
  function stSnap() { return JSON.stringify(ST.proj); }
  function stPush() {
    var snap = ST.pre != null ? ST.pre : stSnap();
    if (ST.undo[ST.undo.length - 1] !== snap) { ST.undo.push(snap); if (ST.undo.length > 60) ST.undo.shift(); }
    ST.redo = []; stChanged(); stEmit("history");
  }
  /* record one undo step for a drag that has finished, only if it really changed something */
  function stCommit(before) {
    if (before == null || stSnap() === before) return;
    ST.pre = before; stPush(); ST.pre = null;
  }
  function stRestore(js) {
    var keepSel = ST.sel; ST.proj = JSON.parse(js);
    if (!stTrack(keepSel)) keepSel = ST.proj.tracks.length ? ST.proj.tracks[0].id : null;
    ST.sel = keepSel; stRebuild(); stChanged(); stEmit("load");
  }
  function stUndo() { if (!ST.undo.length) return; ST.redo.push(stSnap()); stRestore(ST.undo.pop()); }
  function stRedo() { if (!ST.redo.length) return; ST.undo.push(stSnap()); stRestore(ST.redo.pop()); }

  /* ---------- the mixing graph: every track has EQ, compressor, pan, volume and sends ---------- */
  var ST_ROOMS = {
    room: { n: "Room", d: 0.7, k: 2.2, damp: 2.2, pre: 0.004 }, plate: { n: "Plate", d: 1.7, k: 2.0, damp: 0.7, pre: 0.01 },
    hall: { n: "Hall", d: 2.6, k: 2.6, damp: 1.6, pre: 0.02 }, cathedral: { n: "Cathedral", d: 5.2, k: 2.2, damp: 1.2, pre: 0.04 }
  };
  function stMfx() {
    var p = ST.proj; if (!p.mfx) p.mfx = { eq: [0, 0, 0], comp: 0, ceil: -3, room: "hall", size: 1, fb: 0.38 };
    return p.mfx;
  }
  function stBuses() { var p = ST.proj; if (!p.buses) p.buses = []; return p.buses; }
  function stImpulse(c, room, size) {
    var r = ST_ROOMS[room] || ST_ROOMS.hall, sr = c.sampleRate, len = Math.floor(sr * r.d * (size || 1)), pre = Math.floor(sr * r.pre), b = c.createBuffer(2, len + pre, sr);
    for (var ch = 0; ch < 2; ch++) {
      var d = b.getChannelData(ch), y = 0;
      for (var i = 0; i < len; i++) {
        var x = (Math.random() * 2 - 1) * Math.pow(1 - i / len, r.k), a = Math.max(0.04, 1 - r.damp * i / len * 0.9);
        y += a * (x - y); d[pre + i] = y * (1 + r.damp * 0.15);
      }
    }
    return b;
  }
  function stBuildMaster(c, dest) {
    var g = { c: c };
    g.master = c.createGain(); g.master.gain.value = ST.proj.master;
    g.lim = c.createDynamicsCompressor(); g.lim.threshold.value = -3; g.lim.knee.value = 0; g.lim.ratio.value = 20; g.lim.attack.value = 0.003; g.lim.release.value = 0.1;
    g.an = c.createAnalyser(); g.an.fftSize = 1024;
    g.mlo = c.createBiquadFilter(); g.mlo.type = "lowshelf"; g.mlo.frequency.value = 120;
    g.mmi = c.createBiquadFilter(); g.mmi.type = "peaking"; g.mmi.frequency.value = 1200; g.mmi.Q.value = 0.8;
    g.mhi = c.createBiquadFilter(); g.mhi.type = "highshelf"; g.mhi.frequency.value = 7000;
    g.mcp = c.createDynamicsCompressor(); g.mcp.knee.value = 18; g.mcp.attack.value = 0.03; g.mcp.release.value = 0.25;
    g.master.connect(g.mlo); g.mlo.connect(g.mmi); g.mmi.connect(g.mhi); g.mhi.connect(g.mcp); g.mcp.connect(g.lim);
    /* final safety clipper: nothing can go above the ceiling, even a fast peak the limiter missed */
    g.cin = c.createGain(); g.clip = c.createWaveShaper(); g.cout = c.createGain();
    var cv = new Float32Array(4096); for (var ci = 0; ci < cv.length; ci++) { var cx = ci * 2 / (cv.length - 1) - 1, ax = Math.abs(cx); cv[ci] = (ax < 0.85 ? ax : 0.85 + 0.15 * Math.tanh((ax - 0.85) / 0.15)) * (cx < 0 ? -1 : 1); }
    g.clip.curve = cv; g.clip.oversample = "2x";
    g.lim.connect(g.cin); g.cin.connect(g.clip); g.clip.connect(g.cout); g.cout.connect(g.an); g.an.connect(dest);
    g.rev = c.createConvolver(); g.revKey = "";
    g.revIn = c.createGain(); g.revOut = c.createGain(); g.revOut.gain.value = 0.9;
    g.revIn.connect(g.rev); g.rev.connect(g.revOut); g.revOut.connect(g.master);
    g.dly = c.createDelay(2); g.dly.delayTime.value = stSpb() * 0.5;
    g.dlyFb = c.createGain(); g.dlyFb.gain.value = 0.38; g.dlyLp = c.createBiquadFilter(); g.dlyLp.type = "lowpass"; g.dlyLp.frequency.value = 3200;
    g.dlyIn = c.createGain(); g.dlyOut = c.createGain(); g.dlyOut.gain.value = 0.8;
    g.dlyIn.connect(g.dly); g.dly.connect(g.dlyLp); g.dlyLp.connect(g.dlyFb); g.dlyFb.connect(g.dly); g.dlyLp.connect(g.dlyOut); g.dlyOut.connect(g.master);
    stMasterSet(g);
    return g;
  }
  /* master section: 3-band EQ, glue compressor, limiter ceiling, reverb room and echo repeats */
  function stMasterSet(g) {
    var m = stMfx();
    g.master.gain.value = ST.proj.master;
    g.mlo.gain.value = m.eq[0]; g.mmi.gain.value = m.eq[1]; g.mhi.gain.value = m.eq[2];
    g.mcp.threshold.value = -4 - 26 * m.comp; g.mcp.ratio.value = 1 + 3.5 * m.comp;
    g.lim.threshold.value = m.ceil - 1; var cl = Math.pow(10, m.ceil / 20); g.cin.gain.value = 1 / cl; g.cout.gain.value = cl;
    g.dlyFb.gain.value = m.fb;
    var key = m.room + ":" + m.size;
    if (g.revKey !== key) { g.rev.buffer = stImpulse(g.c, m.room, m.size); g.revKey = key; }
  }
  function stBuildChan(c, g, tr, chans) {
    var h = {};
    h.in = c.createGain(); h.pm = c.createGain();
    h.hp = c.createBiquadFilter(); h.hp.type = "highpass"; h.hp.Q.value = 0.7;
    h.lo = c.createBiquadFilter(); h.lo.type = "lowshelf"; h.lo.frequency.value = 120;
    h.mi = c.createBiquadFilter(); h.mi.type = "peaking"; h.mi.frequency.value = 1100; h.mi.Q.value = 0.9;
    h.hi = c.createBiquadFilter(); h.hi.type = "highshelf"; h.hi.frequency.value = 6500;
    h.cp = c.createDynamicsCompressor(); h.cp.knee.value = 12; h.cp.attack.value = 0.008; h.cp.release.value = 0.16;
    h.pan = c.createStereoPanner ? c.createStereoPanner() : c.createGain();
    h.vol = c.createGain(); h.av = c.createGain();
    h.rs = c.createGain(); h.ds = c.createGain();
    h.in.connect(h.pm); h.pm.connect(h.hp); h.hp.connect(h.lo); h.lo.connect(h.mi); h.mi.connect(h.hi); h.hi.connect(h.cp); h.ins = c.createGain(); h.inso = c.createGain(); h.insNodes = []; h.cp.connect(h.ins); h.inso.connect(h.pan); h.pan.connect(h.av); h.av.connect(h.vol);
    h.rs.connect(g.revIn); h.ds.connect(g.dlyIn);
    stWireOut(h, g, tr, chans);
    stBuildIns(c, h, tr.fx.ins);
    stSetChan(h, tr, true);
    return h;
  }
  /* ---------- insert effects: a chain per track, group bus or master send ---------- */
  function stLfo(c, rate, type) { var o = c.createOscillator(); o.type = type || "sine"; o.frequency.value = rate; o.start(); return o; }
  function stCurve(k) { var n = 2048, a = new Float32Array(n); for (var i = 0; i < n; i++) { var x = i * 2 / (n - 1) - 1; a[i] = Math.tanh(k * x) / Math.tanh(k); } return a; }
  var ST_FX = {
    eq4: { n: "Parametric EQ", def: { lf: 120, lg: 0, af: 400, ag: 0, bf: 2500, bg: 0, hf: 8000, hg: 0 },
      params: [["lf", "Low freq", 40, 400, 5, "Hz"], ["lg", "Low gain", -15, 15, 0.5, "dB"], ["af", "Mid 1 freq", 150, 1500, 10, "Hz"], ["ag", "Mid 1 gain", -15, 15, 0.5, "dB"], ["bf", "Mid 2 freq", 800, 6000, 50, "Hz"], ["bg", "Mid 2 gain", -15, 15, 0.5, "dB"], ["hf", "High freq", 3000, 16000, 100, "Hz"], ["hg", "High gain", -15, 15, 0.5, "dB"]],
      build: function (c) {
        var lo = c.createBiquadFilter(), a = c.createBiquadFilter(), b = c.createBiquadFilter(), hi = c.createBiquadFilter();
        lo.type = "lowshelf"; a.type = "peaking"; b.type = "peaking"; hi.type = "highshelf"; a.Q.value = 1.1; b.Q.value = 1.1;
        lo.connect(a); a.connect(b); b.connect(hi);
        return { in: lo, out: hi, set: function (p) { lo.frequency.value = p.lf; lo.gain.value = p.lg; a.frequency.value = p.af; a.gain.value = p.ag; b.frequency.value = p.bf; b.gain.value = p.bg; hi.frequency.value = p.hf; hi.gain.value = p.hg; } };
      } },
    comp2: { n: "Compressor", def: { th: -24, ratio: 4, at: 10, rl: 160, mk: 4 },
      params: [["th", "Threshold", -60, 0, 1, "dB"], ["ratio", "Ratio", 1, 20, 0.5, "x"], ["at", "Attack", 1, 100, 1, "ms"], ["rl", "Release", 20, 800, 10, "ms"], ["mk", "Make-up gain", 0, 18, 0.5, "dB"]],
      build: function (c) {
        var k = c.createDynamicsCompressor(), g = c.createGain(); k.knee.value = 8; k.connect(g);
        return { in: k, out: g, set: function (p) { k.threshold.value = p.th; k.ratio.value = p.ratio; k.attack.value = p.at / 1000; k.release.value = p.rl / 1000; g.gain.value = Math.pow(10, p.mk / 20); } };
      } },
    deesser: { n: "De-esser", def: { f: 6500, amt: 0.6 },
      params: [["f", "Sibilance freq", 4000, 10000, 100, "Hz"], ["amt", "Amount", 0, 1, 0.05, "%"]],
      build: function (c) {
        var i = c.createGain(), o = c.createGain(), l1 = c.createBiquadFilter(), l2 = c.createBiquadFilter(), h1 = c.createBiquadFilter(), h2 = c.createBiquadFilter(), k = c.createDynamicsCompressor();
        l1.type = l2.type = "lowpass"; h1.type = h2.type = "highpass"; l1.Q.value = l2.Q.value = h1.Q.value = h2.Q.value = 0.7071;
        k.knee.value = 6; k.attack.value = 0.001; k.release.value = 0.06;
        i.connect(l1); l1.connect(l2); l2.connect(o); i.connect(h1); h1.connect(h2); h2.connect(k); k.connect(o);
        return { in: i, out: o, set: function (p) { [l1, l2, h1, h2].forEach(function (f) { f.frequency.value = p.f; }); k.threshold.value = -16 - 30 * p.amt; k.ratio.value = 2 + 10 * p.amt; } };
      } },
    chorus: { n: "Chorus", def: { rate: 0.8, depth: 0.5, mix: 0.5 },
      params: [["rate", "Speed", 0.1, 6, 0.1, "Hz"], ["depth", "Depth", 0, 1, 0.05, "%"], ["mix", "Mix", 0, 1, 0.05, "%"]],
      build: function (c) {
        var i = c.createGain(), o = c.createGain(), dry = c.createGain(), wet = c.createGain(), d1 = c.createDelay(0.1), d2 = c.createDelay(0.1), l1 = stLfo(c, 0.8), l2 = stLfo(c, 0.9), g1 = c.createGain(), g2 = c.createGain();
        d1.delayTime.value = 0.018; d2.delayTime.value = 0.027; l1.connect(g1); g1.connect(d1.delayTime); l2.connect(g2); g2.connect(d2.delayTime);
        i.connect(dry); dry.connect(o); i.connect(d1); i.connect(d2); d1.connect(wet); d2.connect(wet); wet.connect(o);
        return { in: i, out: o, stop: function () { l1.stop(); l2.stop(); }, set: function (p) { l1.frequency.value = p.rate; l2.frequency.value = p.rate * 1.13; g1.gain.value = g2.gain.value = p.depth * 0.006; wet.gain.value = p.mix * 0.8; dry.gain.value = 1 - p.mix * 0.3; } };
      } },
    flanger: { n: "Flanger", def: { rate: 0.25, depth: 0.7, fb: 0.5, mix: 0.5 },
      params: [["rate", "Speed", 0.05, 5, 0.05, "Hz"], ["depth", "Depth", 0, 1, 0.05, "%"], ["fb", "Feedback", 0, 0.9, 0.05, "%"], ["mix", "Mix", 0, 1, 0.05, "%"]],
      build: function (c) {
        var i = c.createGain(), o = c.createGain(), dry = c.createGain(), wet = c.createGain(), d = c.createDelay(0.05), fb = c.createGain(), l = stLfo(c, 0.25), lg = c.createGain();
        d.delayTime.value = 0.004; l.connect(lg); lg.connect(d.delayTime); i.connect(dry); dry.connect(o); i.connect(d); d.connect(wet); wet.connect(o); d.connect(fb); fb.connect(d);
        return { in: i, out: o, stop: function () { l.stop(); }, set: function (p) { l.frequency.value = p.rate; lg.gain.value = p.depth * 0.003; fb.gain.value = p.fb; wet.gain.value = p.mix; } };
      } },
    phaser: { n: "Phaser", def: { rate: 0.4, depth: 0.7, mix: 0.6 },
      params: [["rate", "Speed", 0.05, 5, 0.05, "Hz"], ["depth", "Depth", 0, 1, 0.05, "%"], ["mix", "Mix", 0, 1, 0.05, "%"]],
      build: function (c) {
        var i = c.createGain(), o = c.createGain(), dry = c.createGain(), wet = c.createGain(), l = stLfo(c, 0.4), lg = c.createGain(), prev = i, fs = [];
        for (var k = 0; k < 4; k++) { var f = c.createBiquadFilter(); f.type = "allpass"; f.frequency.value = 700 + k * 350; f.Q.value = 0.8; lg.connect(f.detune); prev.connect(f); prev = f; fs.push(f); }
        l.connect(lg); i.connect(dry); dry.connect(o); prev.connect(wet); wet.connect(o);
        return { in: i, out: o, stop: function () { l.stop(); }, set: function (p) { l.frequency.value = p.rate; lg.gain.value = p.depth * 1600; wet.gain.value = p.mix; dry.gain.value = 1; } };
      } },
    drive: { n: "Distortion", def: { drive: 0.4, tone: 6000, mix: 1, lvl: -4 },
      params: [["drive", "Drive", 0, 1, 0.05, "%"], ["tone", "Tone", 800, 12000, 100, "Hz"], ["mix", "Mix", 0, 1, 0.05, "%"], ["lvl", "Level", -18, 6, 0.5, "dB"]],
      build: function (c) {
        var i = c.createGain(), o = c.createGain(), dry = c.createGain(), pre = c.createGain(), ws = c.createWaveShaper(), lp = c.createBiquadFilter(), wet = c.createGain();
        ws.oversample = "4x"; lp.type = "lowpass"; lp.Q.value = 0.7;
        i.connect(dry); dry.connect(o); i.connect(pre); pre.connect(ws); ws.connect(lp); lp.connect(wet); wet.connect(o);
        return { in: i, out: o, set: function (p) { var k = 1 + p.drive * 24; ws.curve = stCurve(k); pre.gain.value = 1 + p.drive * 3; lp.frequency.value = p.tone; wet.gain.value = p.mix * Math.pow(10, p.lvl / 20) * 0.7; dry.gain.value = 1 - p.mix; } };
      } },
    trem: { n: "Tremolo", def: { rate: 5, depth: 0.6 },
      params: [["rate", "Speed", 0.5, 15, 0.1, "Hz"], ["depth", "Depth", 0, 1, 0.05, "%"]],
      build: function (c) {
        var g = c.createGain(), l = stLfo(c, 5), lg = c.createGain(); l.connect(lg); lg.connect(g.gain);
        return { in: g, out: g, stop: function () { l.stop(); }, set: function (p) { l.frequency.value = p.rate; g.gain.value = 1 - p.depth / 2; lg.gain.value = p.depth / 2; } };
      } },
    wide: { n: "Stereo widener", def: { ms: 14, mix: 0.6 },
      params: [["ms", "Width", 1, 30, 1, "ms"], ["mix", "Mix", 0, 1, 0.05, "%"]],
      build: function (c) {
        var i = c.createGain(), o = c.createGain(), dry = c.createGain(), wide = c.createGain(), m = c.createChannelMerger(2), d = c.createDelay(0.05), dl = c.createGain(), dr = c.createGain();
        dl.channelCount = 1; dl.channelCountMode = "explicit"; dr.channelCount = 1; dr.channelCountMode = "explicit";
        i.connect(dry); dry.connect(o); i.connect(dl); i.connect(d); d.connect(dr); dl.connect(m, 0, 0); dr.connect(m, 0, 1); m.connect(wide); wide.connect(o);
        return { in: i, out: o, set: function (p) { d.delayTime.value = p.ms / 1000; wide.gain.value = p.mix; dry.gain.value = 1 - p.mix; } };
      } }
  };
  var ST_CHAINS = {
    "Vocal polish": [["deesser", { f: 6500, amt: 0.5 }], ["comp2", { th: -22, ratio: 3, at: 12, rl: 180, mk: 4 }], ["eq4", { hg: 2.5, hf: 10000, lg: -2, lf: 100 }]],
    "Guitar crunch": [["drive", { drive: 0.5, tone: 4500, mix: 1, lvl: -5 }], ["chorus", { rate: 0.7, depth: 0.35, mix: 0.3 }]],
    "Dreamy keys": [["chorus", { rate: 0.5, depth: 0.7, mix: 0.6 }], ["phaser", { rate: 0.25, depth: 0.5, mix: 0.4 }]],
    "Telephone": [["eq4", { lg: -15, lf: 400, hg: -15, hf: 3400, ag: 5, af: 1200 }], ["drive", { drive: 0.25, tone: 3000, mix: 0.6, lvl: -2 }]]
  };
  function stFxVals(e) { var d = ST_FX[e.type]; return Object.assign({}, d.def, e.p || {}); }
  function stDropIns(h) {
    if (!h) return;
    try { h.ins.disconnect(); } catch (e) {}
    (h.insNodes || []).forEach(function (x) { if (x.n.stop) { try { x.n.stop(); } catch (e) {} } try { x.n.out.disconnect(); } catch (e) {} });
    h.insNodes = [];
  }
  function stBuildIns(c, h, list) {
    stDropIns(h); var prev = h.ins;
    (list || []).forEach(function (e) {
      var d = ST_FX[e.type]; if (!d || e.on === false) return;
      var n = d.build(c); n.set(stFxVals(e)); prev.connect(n.in); prev = n.out; h.insNodes.push({ id: e.id, n: n });
    });
    prev.connect(h.inso);
  }
  function stInsRewire(tr) { var h = ST.chans[tr.id]; if (h) stBuildIns(ctx, h, tr.fx.ins); }
  function stInsSet(tr, e) { var h = ST.chans[tr.id]; if (!h) return; var x = h.insNodes.filter(function (n) { return n.id === e.id; })[0]; if (x) x.n.set(stFxVals(e)); }
  function stAddIns(tr, type, vals) { var e = { id: stId(), type: type, on: true, p: Object.assign({}, vals || {}) }; if (!tr.fx.ins) tr.fx.ins = []; tr.fx.ins.push(e); return e; }
  function stMeasure(buf) {
    var pk = 0, sum = 0, n = 0;
    for (var c = 0; c < buf.numberOfChannels; c++) { var d = buf.getChannelData(c); for (var i = 0; i < d.length; i++) { var v = Math.abs(d[i]); if (v > pk) pk = v; sum += v * v; n++; } }
    return { peak: 20 * Math.log10(pk || 1e-6), rms: 10 * Math.log10(sum / Math.max(1, n) || 1e-12) };
  }

  function stWireOut(h, g, tr, chans) {
    try { h.vol.disconnect(); } catch (e) {}
    var bus = tr.out && chans && chans[tr.out];
    h.vol.connect(bus ? bus.in : g.master); h.vol.connect(h.rs); h.vol.connect(h.ds);
  }
  function stReroute(tr) { var h = ST.chans[tr.id]; if (h && ST.g) stWireOut(h, ST.g, tr, ST.chans); }
  function stAnySolo() { return ST.proj.tracks.some(function (t) { return t.solo; }); }
  function stSetChan(h, tr, now) {
    var f = tr.fx, any = stAnySolo(), audible = !tr.mute && (tr.kind === "bus" || !any || tr.solo);
    h.hp.frequency.value = Math.max(20, f.hp || 20);
    h.lo.gain.value = f.eq[0]; h.mi.gain.value = f.eq[1]; h.hi.gain.value = f.eq[2];
    h.cp.threshold.value = -6 - 34 * f.comp; h.cp.ratio.value = 1 + 9 * f.comp;
    if (h.pan.pan) h.pan.pan.value = tr.pan;
    h.vol.gain.value = audible ? tr.vol * tr.vol * 1.25 : 0;
    h.rs.gain.value = f.rev; h.ds.gain.value = f.dly;
  }
  function stEnsure() {
    initAudio(); beatLoad();
    if (!ST.g) {
      ST.g = stBuildMaster(ctx, ctx.destination);
    }
    return ST.g;
  }
  function stRebuild() {
    if (!ctx || !ST.proj) return;
    stEnsure();
    Object.keys(ST.chans).forEach(function (k) { try { stDropIns(ST.chans[k]); ST.chans[k].vol.disconnect(); ST.chans[k].in.disconnect(); } catch (e) {} });
    ST.chans = {};
    stBuses().forEach(function (b) { ST.chans[b.id] = stBuildChan(ctx, ST.g, b, ST.chans); });
    ST.proj.tracks.forEach(function (t) { ST.chans[t.id] = stBuildChan(ctx, ST.g, t, ST.chans); });
    stMasterSet(ST.g);
    ST.g.dly.delayTime.value = stSpb() * 0.5;
    stMonRefresh();
  }
  function stFx(tr) {
    if (!ST.chans[tr.id]) return;
    stSetChan(ST.chans[tr.id], tr);
    if (ST.g) { ST.g.dly.delayTime.value = stSpb() * (tr.fx.dlyT || 0.5); stMasterSet(ST.g); }
  }
  function stFxAll() { stBuses().forEach(stFx); ST.proj.tracks.forEach(stFx); }

  /* ---------- sounds: instruments, bass and drums all play into a track's input ---------- */
  function stBass(m, t, len, vel) {
    var o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), lp = ctx.createBiquadFilter(), og = ctx.createGain(), f = midiFreq(m);
    o.type = "triangle"; o.frequency.value = f; o2.type = "sine"; o2.frequency.value = f * 2;
    lp.type = "lowpass"; lp.frequency.setValueAtTime(950, t); lp.frequency.exponentialRampToValueAtTime(280, t + 0.28);
    og.gain.value = 0.18; o2.connect(og); og.connect(lp); o.connect(lp);
    var d = Math.max(0.12, len);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.9 * vel, t + 0.012); g.gain.setValueAtTime(0.9 * vel, t + d * 0.85); g.gain.exponentialRampToValueAtTime(0.001, t + d + 0.12);
    lp.connect(g); g.connect(cur); o.start(t); o2.start(t); o.stop(t + d + 0.2); o2.stop(t + d + 0.2);
    return { off: function (when) { o.stop(when); o2.stop(when); } };
  }
  function stDrumHit(lane, t, vel) {
    var file = ["kick-01", "snare-01", "hihat-closed", "hihat-open", "tom-01", "crash-01"][lane], b = file && BEAT.buf[file];
    if (b) {
      var s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; g.gain.value = vel * (lane === 3 ? 0.8 : lane === 2 ? 0.8 : 1);
      s.connect(g); g.connect(cur); s.start(t);
      if (lane === 3) { g.gain.setValueAtTime(vel * 0.8, t); g.gain.setTargetAtTime(0, t + 0.45, 0.08); }
      return;
    }
    if (lane === 6) { noise(t, 0.2, "bandpass", 1500, 1, 0.6 * vel, 0.14); noise(t + 0.011, 0.2, "bandpass", 1500, 1, 0.6 * vel, 0.12); noise(t + 0.022, 0.25, "bandpass", 1400, 1, 0.8 * vel, 0.16); }
    else if (lane === 7) noise(t, 0.08, "highpass", 6500, 0.7, 0.55 * vel, 0.06);
    else if (lane === 0) { var o = ctx.createOscillator(), og = ctx.createGain(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.12); og.gain.setValueAtTime(vel, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.3); o.connect(og); og.connect(cur); o.start(t); o.stop(t + 0.32); }
    else noise(t, 0.15, "highpass", 5000, 0.7, 0.4 * vel, 0.1);
  }
  function stPlayNote(tr, n, t, ch) {
    var spb = stSpb(), g = ctx.createGain(), len = Math.max(0.05, n.d * spb);
    g.gain.value = n.v == null ? 0.8 : n.v; g.connect(ch.in); cur = g;
    if (tr.kind === "drums") { if (n.m === 6 || n.m === 7) { stDrumHit(n.m, t, 1); } else stDrumHit(n.m, t, 1); }
    else if (tr.kind === "bass") return { g: g, h: stBass(n.m, t, len, 1) };
    else if (tr.kind === "sampler") return { g: g, h: stSamplePlay(tr, n.m, t, len) };
    else if (ST_KINDS[tr.kind].syn) return { g: g, h: stSynth(ST_KINDS[tr.kind].syn, n.m, t, len, 1) };
    else return { g: g, h: (INSTR[ST_KINDS[tr.kind].inst] || INSTR.piano)(midiFreq(n.m), t, len) };
    return { g: g };
  }
  /* a clip plays with short fades at both ends (no clicks), longer ones you set, and takes can be muted */
  var ST_MINFADE = 0.006;
  function stClipEnv(clip, x) {
    var fi = Math.max(ST_MINFADE, clip.fi || 0), fo = Math.max(ST_MINFADE, clip.fo || 0), d = clip.dur, g = 1;
    if (fi + fo > d) { fi = fo = d / 2; }
    if (x < fi) g = Math.sin(Math.PI / 2 * Math.max(0, x) / fi);
    if (x > d - fo) g = Math.min(g, Math.cos(Math.PI / 2 * Math.min(1, (x - (d - fo)) / fo)));
    return g;
  }
  function stPlayClip(clip, when, off, ch) {
    if (clip.mute) return null;
    var b = ST.abuf[clip.buf];
    if (!b) return null;
    var dur = clip.dur - off; if (dur <= 0.001) return null;
    var s = ctx.createBufferSource(), g = ctx.createGain(), base = clip.gain == null ? 1 : clip.gain, t0 = Math.max(when, ctx.currentTime);
    s.buffer = b; s.connect(g); g.connect(ch.in);
    var fi = Math.max(ST_MINFADE, clip.fi || 0), fo = Math.max(ST_MINFADE, clip.fo || 0);
    if (fi + fo > clip.dur) { fi = fo = clip.dur / 2; }
    function curve(x0, x1) { var n = 24, a = new Float32Array(n); for (var i = 0; i < n; i++) a[i] = base * stClipEnv(clip, x0 + (x1 - x0) * i / (n - 1)); return a; }
    g.gain.setValueAtTime(base * stClipEnv(clip, off), t0);
    try {
      if (off < fi) g.gain.setValueCurveAtTime(curve(off, fi), t0, Math.max(0.002, fi - off));
      var foStart = clip.dur - fo;
      if (foStart > off + 0.002) g.gain.setValueCurveAtTime(curve(foStart, clip.dur), t0 + (foStart - off), fo);
      else if (off < clip.dur) g.gain.setValueCurveAtTime(curve(off, clip.dur), t0, Math.max(0.002, clip.dur - off));
    } catch (e) {}
    s.start(t0, clip.off + off, dur);
    return s;
  }
  /* cutting, comping and crossfading clips */
  function stSplitClip(tr, c, beat) {
    var at = (beat - c.start) * stSpb();
    if (at <= 0.003 || at >= c.dur - 0.003) return null;
    var c2 = { id: stId(), buf: c.buf, start: beat, off: c.off + at, dur: c.dur - at, gain: c.gain, mute: c.mute, fi: 0, fo: c.fo || 0, orig: c.orig, st: c.st && Object.assign({}, c.st) };
    c.dur = at; c.fo = 0; tr.clips.push(c2); return c2;
  }
  function stClipEnd(c) { return c.start + c.dur / stSpb(); }
  /* make clip S the active take over its time range: everything else under it is cut out and muted (not deleted) */
  function stPromote(tr, S) {
    var a = S.start, b = stClipEnd(S), made = [];
    tr.clips.slice().forEach(function (O) {
      if (O === S) return;
      var oa = O.start, ob = stClipEnd(O);
      if (ob <= a + 1e-6 || oa >= b - 1e-6) return;
      var mid = O;
      if (oa < a - 1e-6) mid = stSplitClip(tr, O, a) || O;
      if (stClipEnd(mid) > b + 1e-6) stSplitClip(tr, mid, b);
      mid.mute = true; made.push(mid);
    });
    S.mute = false; return made;
  }
  /* overlap two neighbouring clips into a smooth crossfade */
  function stCrossfade(tr, A) {
    var spb = stSpb(), best = null;
    tr.clips.forEach(function (B) {
      if (B === A || B.mute || A.mute) return;
      var first = B.start < A.start ? B : A, second = first === A ? B : A, ov = (stClipEnd(first) - second.start) * spb;
      if (ov > 0.002 && (!best || ov > best.ov)) best = { first: first, second: second, ov: ov };
    });
    if (!best) return false;
    best.first.fo = best.ov; best.second.fi = best.ov; return true;
  }
  function stClick(t, accent) {
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = accent ? 1600 : 1100;
    g.gain.setValueAtTime(accent ? 0.5 : 0.32, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    o.connect(g); g.connect(ST.g.master); o.start(t); o.stop(t + 0.06);
  }

  /* ---------- automation: volume, pan and effect sends that change over the song ---------- */
  var ST_AUTO = {
    vol: { n: "Volume", min: 0, max: 1.5, def: 1, fmt: function (v) { return Math.round(v * 100) + "%"; } },
    pan: { n: "Pan", min: -1, max: 1, def: 0, fmt: function (v) { return v === 0 ? "C" : (v < 0 ? "L" : "R") + Math.round(Math.abs(v) * 100); } },
    rev: { n: "Reverb send", min: 0, max: 1, def: 0, fmt: function (v) { return Math.round(v * 100) + "%"; } },
    dly: { n: "Echo send", min: 0, max: 1, def: 0, fmt: function (v) { return Math.round(v * 100) + "%"; } }
  };
  function stAutoPts(tr, k) { return tr.auto && tr.auto[k] ? tr.auto[k] : null; }
  function stAutoBase(tr, k) { return k === "pan" ? tr.pan : k === "rev" ? tr.fx.rev : k === "dly" ? tr.fx.dly : 1; }
  function stAutoVal(pts, beat, def) {
    if (!pts || !pts.length) return def;
    if (beat <= pts[0].t) return pts[0].v;
    for (var i = 1; i < pts.length; i++) if (beat <= pts[i].t) { var a = pts[i - 1], b = pts[i], d = b.t - a.t; return d <= 0 ? b.v : a.v + (b.v - a.v) * (beat - a.t) / d; }
    return pts[pts.length - 1].v;
  }
  function stAutoParam(ch, k) { return k === "vol" ? ch.av.gain : k === "pan" ? (ch.pan.pan || null) : k === "rev" ? ch.rs.gain : ch.ds.gain; }
  /* schedule the automation between two beats; beat a plays at audio time t0 */
  function stAutoChunk(tr, ch, a, b, t0, spb) {
    if (!tr.auto) return;
    Object.keys(ST_AUTO).forEach(function (k) {
      var pts = tr.auto[k]; if (!pts || !pts.length) return;
      var pr = stAutoParam(ch, k); if (!pr) return;
      pr.setValueAtTime(stAutoVal(pts, Math.max(0, a), 0), t0);
      pts.forEach(function (q) { if (q.t > a && q.t < b) pr.linearRampToValueAtTime(q.v, t0 + (q.t - a) * spb); });
      pr.linearRampToValueAtTime(stAutoVal(pts, b, 0), t0 + (b - a) * spb);
    });
  }
  function stAutoFull(tr, ch, spb) {
    if (!tr.auto) return;
    Object.keys(ST_AUTO).forEach(function (k) {
      var pts = tr.auto[k]; if (!pts || !pts.length) return;
      var pr = stAutoParam(ch, k); if (!pr) return;
      pr.setValueAtTime(pts[0].v, 0);
      pts.forEach(function (q) { pr.linearRampToValueAtTime(q.v, Math.max(0.001, q.t * spb)); });
    });
  }
  function stAutoAdd(tr, k, beat, v) {
    if (!tr.auto) tr.auto = {};
    var pts = tr.auto[k] || (tr.auto[k] = []), d = ST_AUTO[k];
    v = Math.max(d.min, Math.min(d.max, v));
    for (var i = 0; i < pts.length; i++) if (Math.abs(pts[i].t - beat) < 0.01) { pts[i].v = v; return pts[i]; }
    var q = { t: Math.max(0, beat), v: v }; pts.push(q); pts.sort(function (x, y) { return x.t - y.t; }); return q;
  }

  /* ---------- transport: schedules notes and recordings a little ahead of time ---------- */
  var ST_CHUNK = 0.25;
  function stLoopRange() {
    var p = ST.proj, end = p.bars * stBpb();
    return ST.loop && ST.loopA != null && ST.loopB > ST.loopA ? [ST.loopA, ST.loopB] : (ST.loop ? [0, end] : null);
  }
  function stSchedChunk(a, t0) {
    var spb = stSpb(), b = a + ST_CHUNK;
    ST.proj.tracks.forEach(function (tr) {
      var ch = ST.chans[tr.id]; if (!ch) return;
      stAutoChunk(tr, ch, a, b, t0, spb);
      if (tr.kind !== "audio") {
        tr.notes.forEach(function (n) { if (n.t >= a - 1e-6 && n.t < b - 1e-6) { var f = stFeel(tr, n); stPlayNote(tr, f.n, t0 + (n.t + f.dt - a) * spb, ch); } });
      } else {
        tr.clips.forEach(function (c) {
          if (c.start >= a - 1e-6 && c.start < b - 1e-6) { var s = stPlayClip(c, t0 + (c.start - a) * spb, 0, ch); if (s) ST.active.push(s); }
        });
      }
    });
    if (ST.metro && (ST.rec || ST.metroAlways !== false)) {
      var cs = stClickStep();
      for (var bt = Math.ceil(a / cs - 1e-6) * cs; bt < b - 1e-6; bt += cs) stClick(t0 + (bt - a) * spb, stOnBar(bt));
    }
  }
  function stSpanning(beat, when) {
    var spb = stSpb();
    ST.proj.tracks.forEach(function (tr) {
      var ch = ST.chans[tr.id]; if (!ch || tr.kind !== "audio") return;
      tr.clips.forEach(function (c) {
        var cl = c.dur / spb;
        if (c.start < beat - 1e-6 && c.start + cl > beat) { var s = stPlayClip(c, when, (beat - c.start) * spb, ch); if (s) ST.active.push(s); }
      });
    });
  }
  function stPunchOk() { return ST.punch && ST.punchA != null && ST.punchB != null && ST.punchB > ST.punchA + 1e-6; }
  function stTick() {
    if (!ST.playing) return;
    if (ST.rec && ST.recState && ST.recState.looper) stLooperLap();
    if (ST.rec && stPunchOk() && stPosNow() >= ST.punchB + 0.05) { stStop(true); return; }
    var spb = stSpb(), end = ST.proj.bars * stBpb(), lr = stLoopRange();
    while (ST.nextT < ctx.currentTime + 0.35) { /* enough headroom for a slow phone */
      if (ST.next >= 0) {
        if (lr && ST.next >= lr[1] - 1e-6) { ST.next = lr[0]; stSpanning(ST.next, ST.nextT); }
        else if (!lr && ST.next >= end + 2) { stStop(true); return; }
        stSchedChunk(ST.next, ST.nextT);
      } else if (ST.metro) {
        for (var bt = Math.ceil(ST.next / stClickStep() - 1e-6) * stClickStep(); bt < ST.next + ST_CHUNK - 1e-6 && bt < 0; bt += stClickStep()) stClick(ST.nextT + (bt - ST.next) * spb, stOnBar(bt));
      }
      ST.next += ST_CHUNK; ST.nextT += ST_CHUNK * spb;
    }
  }
  function stPosNow() {
    if (!ST.playing) return ST.pos;
    var spb = stSpb(), p = ST.next - (ST.nextT - (ctx.currentTime - (ST.outLat || 0))) / spb;
    return p;
  }
  var stWorker = null;
  function stTimerStart() {
    stTimerStop();
    try {
      if (!stWorker) { stWorker = new Worker("tick-worker.js"); stWorker.onmessage = stTick; stWorker.onerror = function () { stWorker = false; if (ST.playing) stTimerStart(); }; }
    } catch (e) { stWorker = false; }
    if (stWorker) stWorker.postMessage(25);
    ST.timer = setInterval(stTick, 25); /* backup: some browsers and app wrappers never deliver worker timers */
  }
  function stTimerStop() { clearInterval(ST.timer); if (stWorker) stWorker.postMessage(0); }
  function stPlay(from, withRec) {
    stEnsure(); if (ST.playing) stStop(true);
    stRebuild();
    var spb = stSpb(), start = from == null ? ST.pos : from;
    /* after the song has ended the playhead rests at the end: play from the top, not the last sliver */
    if (!stLoopRange() && !withRec && start >= ST.proj.bars * stBpb() - 0.25) start = 0;
    var pre = withRec && ST.count ? -stBpb() : 0;
    ST.outLat = (ctx.outputLatency || 0) + (ctx.baseLatency || 0);
    ST.startBeat = start; ST.playing = true;
    ST.next = start + pre; ST.nextT = ctx.currentTime + 0.12; ST.active = [];
    if (pre === 0) stSpanning(start, ST.nextT);
    ST.pos = start;
    stTimerStart(); stTick();
    stEmit("transport");
  }
  function stStop(keepPos) {
    var wasRec = ST.rec;
    if (ST.rec) stRecFinish();
    if (!ST.playing && !wasRec) { if (!keepPos) ST.pos = 0; stEmit("transport"); return; }
    var p = stPosNow();
    ST.playing = false; stTimerStop();
    ST.active.forEach(function (s) { try { s.stop(); } catch (e) {} }); ST.active = [];
    if (ctx && ST.proj) stRebuild();
    ST.pos = keepPos === true ? Math.max(0, Math.min(p, ST.proj.bars * stBpb())) : (ST.startBeat || 0);
    stEmit("transport");
  }

  /* ---------- recording: voice from the microphone (raw samples, so timing stays exact) and played notes ---------- */
  /* the track the keyboard plays: the one being recorded, else the selected one */
  function stLiveTrack() {
    if (!ST.proj) return null;
    var a = ST.proj.tracks.filter(function (t) { return t.arm && t.kind !== "audio"; })[0], s = stTrack(ST.sel);
    if (ST.rec && a) return a;
    return s && s.kind !== "audio" ? s : (a || null);
  }
  function stArmed() { return ST.proj.tracks.filter(function (t) { return t.arm; }); }
  /* ---------- microphone input: device, level meter, trim and monitoring ---------- */
  function stInputOpen() {
    if (ST.inp && ST.inp.stream.active && ST.inp.ctx === ctx) return stWorkletReady().then(function () { return ST.inp; });
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return Promise.reject(new Error("This browser cannot use a microphone."));
    var cons = { echoCancellation: false, noiseSuppression: false, autoGainControl: false };
    if (ST.inDev) cons.deviceId = { exact: ST.inDev };
    return navigator.mediaDevices.getUserMedia({ audio: cons }).then(function (stream) {
      initAudio();
      var inp = { stream: stream, ctx: ctx };
      inp.src = ctx.createMediaStreamSource(stream);
      inp.gain = ctx.createGain(); inp.gain.gain.value = ST.inGain;
      inp.an = ctx.createAnalyser(); inp.an.fftSize = 1024;
      inp.src.connect(inp.gain); inp.gain.connect(inp.an);
      ST.inp = inp; stMonRefresh(); stEmit("input");
      return stWorkletReady().then(function () { return inp; });
    });
  }
  var stWorklet = null; /* promise of true when the audio-thread recorder can be used */
  function stWorkletReady() {
    if (!stWorklet) stWorklet = ctx.audioWorklet && window.AudioWorkletNode
      ? ctx.audioWorklet.addModule("rec-worklet.js").then(function () { ST.hasWorklet = true; return true; }).catch(function () { stWorklet = null; return false; })
      : Promise.resolve(false);
    return stWorklet;
  }
  function stInputClose() {
    var inp = ST.inp; if (!inp) return;
    try { if (inp.mon) inp.mon.disconnect(); inp.src.disconnect(); inp.gain.disconnect(); } catch (e) {}
    inp.stream.getTracks().forEach(function (t) { t.stop(); });
    ST.inp = null; stEmit("input");
  }
  function stInputDevices() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return Promise.resolve([]);
    return navigator.mediaDevices.enumerateDevices().then(function (a) { return a.filter(function (d) { return d.kind === "audioinput"; }); });
  }
  function stSetInGain(v) { ST.inGain = v; if (ST.inp) ST.inp.gain.gain.value = v; }
  /* hear yourself through the armed track's effects (wear headphones) */
  function stMonRefresh() {
    var inp = ST.inp; if (!inp) return;
    try { if (inp.mon) inp.mon.disconnect(); } catch (e) {}
    inp.mon = null;
    if (!ST.monitor || !ST.proj) return;
    var tr = ST.proj.tracks.filter(function (t) { return t.arm && t.kind === "audio"; })[0], ch = tr && ST.chans[tr.id];
    if (!ch) return;
    inp.mon = ctx.createGain(); inp.mon.gain.value = ST.monVol;
    inp.gain.connect(inp.mon); inp.mon.connect(ch.hp);
  }
  function stSetMonitor(on) { ST.monitor = on; stMonRefresh(); }

  function stRecStart() {
    var arm = stArmed();
    if (!arm.length) return Promise.reject(new Error("Arm a track first (the red R button)."));
    stEnsure();
    var audioTr = arm.filter(function (t) { return t.kind === "audio"; })[0];
    var go = function (inp) {
      var spb = stSpb();
      ST.rec = true;
      ST.recState = { track: audioTr || null, notes: {}, newNotes: [], chunks: [], inp: inp || null, t0: 0 };
      if (stPunchOk()) ST.pos = Math.max(0, ST.punchA - stBpb() * (ST.preroll || 0));
      if (ST.looper && stLoopRange()) { ST.pos = stLoopRange()[0]; Object.assign(ST.recState, { looper: true, lap: 0, layers: [], pushed: true }); stPush(); }
      if (inp) {
        var sp, z = ctx.createGain(); z.gain.value = 0;
        var keep = function (t, d, timed) { if (ST.recState && ST.rec) ST.recState.chunks.push({ t: t, d: d, timed: timed }); };
        if (ST.hasWorklet) {
          sp = new AudioWorkletNode(ctx, "yobeat-recorder", { channelCount: 1, channelCountMode: "explicit" });
          sp.port.onmessage = function (e) { keep(e.data.t, e.data.d, true); };
        } else { /* older browsers */
          sp = ctx.createScriptProcessor(4096, 1, 1);
          sp.onaudioprocess = function (e) { keep(e.playbackTime, new Float32Array(e.inputBuffer.getChannelData(0))); };
        }
        inp.gain.connect(sp); sp.connect(z); z.connect(ctx.destination);
        ST.recState.sp = sp; ST.recState.z = z;
      }
      stPlay(ST.pos, true);
      ST.recState.startBeat = ST.startBeat;
      ST.recState.t0 = ST.count ? ST.nextT + stBpb() * spb : ST.nextT;
      if (audioTr && ST.chans[audioTr.id] && !ST.looper) {
        /* the old take under the one being recorded is silenced (the whole track, or only between punch in and out) */
        var pm = ST.chans[audioTr.id].pm.gain, t0 = ST.recState.t0;
        if (stPunchOk()) { pm.setValueAtTime(1, 0); pm.setValueAtTime(0, t0 + (ST.punchA - ST.startBeat) * spb); pm.setValueAtTime(1, t0 + (ST.punchB - ST.startBeat) * spb); }
        else pm.value = 0;
      }
      stMonRefresh();
      stEmit("transport");
    };
    if (audioTr) return stInputOpen().then(go);
    go(null); return Promise.resolve();
  }
  function stRecNote(m, vel, down) {
    var rs = ST.recState; if (!ST.rec || !rs || !ST.playing) return;
    if (rs.looper && ctx.currentTime - (ST.outLat || 0) < rs.t0) return; /* still counting in */
    var beat = stRecBeat();
    if (beat < rs.startBeat) return;
    if (stPunchOk() && down && (beat < ST.punchA || beat >= ST.punchB)) return;
    var tr = stArmed().filter(function (t) { return t.kind !== "audio"; })[0]; if (!tr) return;
    if (down) rs.notes[m] = { m: m, t: beat, v: vel, tr: tr };
    else if (rs.notes[m]) { var n = rs.notes[m]; delete rs.notes[m]; rs.newNotes.push({ tr: n.tr, n: { id: stId(), m: n.m, t: n.t, d: Math.max(0.0625, beat - n.t), v: n.v } }); }
  }
  function stRecFinish() {
    var rs = ST.recState; if (!rs) { ST.rec = false; return; }
    ST.rec = false; var spb = stSpb(), endBeat = stRecBeat();
    Object.keys(rs.notes).forEach(function (k) { var n = rs.notes[k]; rs.newNotes.push({ tr: n.tr, n: { id: stId(), m: n.m, t: n.t, d: Math.max(0.0625, endBeat - n.t), v: n.v } }); });
    var changed = false;
    if (!rs.pushed && (rs.newNotes.length || (rs.track && rs.chunks.length))) stPush();
    rs.newNotes.forEach(function (x) { if (stPunchOk()) x.n.d = Math.max(0.0625, Math.min(x.n.d, ST.punchB - x.n.t)); x.tr.notes.push(x.n); changed = true; });
    if (rs.inp) {
      try { rs.sp.disconnect(); rs.z.disconnect(); } catch (e) {}
      if (!ST.inKeep) stInputClose();
      if (rs.track && rs.chunks.length) {
        var sr = ctx.sampleRate, total = 0, first = rs.chunks[0].t;
        rs.chunks.forEach(function (c) { c.at = c.timed ? Math.round((c.t - first) * sr) : total; total = c.at + c.d.length; });
        var all = new Float32Array(total); rs.chunks.forEach(function (c) { all.set(c.d, c.at); });
        var t00 = rs.chunks[0].t, lat = (ST.latency || 0) / 1000 + (ctx.baseLatency || 0) + (ctx.outputLatency || 0);
        var skip = Math.round((rs.t0 - t00 + lat) * sr), take = all.subarray(Math.max(0, Math.min(skip, all.length)));
        if (skip < 0) { take = new Float32Array(all.length - skip); take.set(all, -skip); } /* a negative timing fix moves the take later */
        if (rs.looper) { if (stLooperAudio(rs, take, sr)) changed = true; }
        else if (take.length > sr * 0.05) {
          var b = ctx.createBuffer(1, take.length, sr); b.getChannelData(0).set(take);
          var id = stId(); ST.abuf[id] = b;
          var cs = rs.startBeat, off = 0, dur = b.duration;
          if (stPunchOk()) { off = Math.max(0, (ST.punchA - rs.startBeat) * spb); cs = Math.max(ST.punchA, rs.startBeat); dur = Math.min(b.duration - off, (ST.punchB - cs) * spb); }
          if (dur > 0.03) {
            var clip = { id: stId(), buf: id, start: cs, off: off, dur: dur, gain: 1, fi: 0, fo: 0 };
            rs.track.clips.push(clip);
            var cut = stPromote(rs.track, clip);
            if (ST.takeMode === "replace") cut.forEach(function (m) { rs.track.clips.splice(rs.track.clips.indexOf(m), 1); });
            changed = true;
          }
        }
      }
    }
    ST.recState = null; if (ST.looper) stEmit("looper");
    if (changed) { stChanged(); stEmit("load"); }
  }

  /* ---------- Web MIDI: a real MIDI keyboard plays the selected track ---------- */
  function stMidiInit() {
    if (ST.midi || !navigator.requestMIDIAccess) return;
    ST.midi = true;
    navigator.requestMIDIAccess().then(function (acc) {
      var hook = function (inp) {
        inp.onmidimessage = function (e) {
          var s = e.data[0] & 0xf0, m = e.data[1], v = e.data[2];
          if (s === 0x90 && v > 0) stLive(m, v / 127, true);
          else if (s === 0x80 || (s === 0x90 && v === 0)) stLive(m, 0, false);
          else if (s === 0xb0 && m === 64) stSustain(v >= 64); /* sustain pedal */
        };
      };
      acc.inputs.forEach(hook);
      acc.onstatechange = function () { acc.inputs.forEach(hook); stEmit("midi"); };
      ST.midiAcc = acc; stEmit("midi");
    }).catch(function () { ST.midi = false; });
  }
  /* live playing: a note sounds for as long as the key is held (or the sustain pedal is down) */
  var stHeld = {}, stPedal = false;
  /* how long each sound may ring while held, and how fast it dies on release (seconds) */
  var ST_HOLD = { piano: [Infinity, 0.25], guitar: [4, 0.2], keys: [2, 0.2], bass: [8, 0.1], pad: [30, 0.6], lead: [30, 0.16], organ: [30, 0.08], sub: [6, 0.2], pluck: [0.5, 0], sampler: [60, 0.06] };
  function stLive(m, vel, down) {
    if (!ST.proj) return;
    if (!down) {
      var h = stHeld[m]; if (!h) return;
      h.key = false;
      if (!stPedal) stRelease(m);
      return;
    }
    var tr = stLiveTrack(); if (!tr) return;
    stEnsure();
    if (!ST.chans[tr.id]) stRebuild();
    if (stHeld[m]) { if (stHeld[m].key) return; stRelease(m); } /* struck again while the pedal holds it */
    var lane = tr.kind === "drums" ? (m % 8) : m, v = 0.4 + 0.6 * vel, hold = ST_HOLD[tr.kind];
    /* a sampled piano note takes "Infinity"; its synth stand-in needs a real number */
    var len = hold ? hold[0] : 0.5; if (len === Infinity && smpNear(m) < 0) len = 4;
    var note = stPlayNote(tr, { m: lane, t: 0, d: len / stSpb(), v: v }, ctx.currentTime + 0.005, ST.chans[tr.id]);
    stHeld[m] = { key: true, lane: lane, note: note, rel: tr.kind === "sampler" && !(tr.smp && tr.smp.mode === "gate") ? 0 : hold ? hold[1] : 0 };
    stRecNote(lane, v, true);
    stEmit("live:" + m + ":1");
  }
  function stRelease(m) {
    var h = stHeld[m]; if (!h) return;
    delete stHeld[m];
    if (h.rel && h.note) { /* drums and plucks just ring out */
      var now = ctx.currentTime + 0.006, g = h.note.g.gain;
      g.cancelScheduledValues(now); g.setTargetAtTime(0, now, h.rel / 4);
      if (h.note.h && h.note.h.off) { try { h.note.h.off(now + h.rel * 1.5, h.rel); } catch (e) {} }
    }
    stRecNote(h.lane, 0, false);
    stEmit("live:" + m + ":0");
  }
  function stSustain(on) {
    stPedal = on;
    if (!on) Object.keys(stHeld).forEach(function (m) { if (!stHeld[m].key) stRelease(Number(m)); });
  }
  function stAllOff() { stPedal = false; Object.keys(stHeld).forEach(function (m) { stRelease(Number(m)); }); }

  /* ---------- audio tools: tune a voice to a key, clean up, fade, normalise ---------- */
  function stMono(b) {
    var n = b.length, out = new Float32Array(n);
    for (var c = 0; c < b.numberOfChannels; c++) { var d = b.getChannelData(c); for (var i = 0; i < n; i++) out[i] += d[i] / b.numberOfChannels; }
    return out;
  }
  /* pitch of each short frame (YIN method on a down-sampled copy) */
  function stPitch(x, sr, hop) {
    var dec = 4, srd = sr / dec, W = 512, n = Math.floor(x.length / dec), xd = new Float32Array(n);
    for (var i = 0; i < n; i++) { var s = 0; for (var k = 0; k < dec; k++) s += x[i * dec + k]; xd[i] = s / dec; }
    var tmin = Math.floor(srd / 900), tmax = Math.min(Math.floor(srd / 70), W), frames = Math.floor(x.length / hop), f0 = new Float32Array(frames), df = new Float32Array(tmax + 1), cm = new Float32Array(tmax + 1);
    for (var fI = 0; fI < frames; fI++) {
      var c0 = Math.floor(fI * hop / dec) - (W >> 1); f0[fI] = 0;
      if (c0 < 0 || c0 + W + tmax >= n) continue;
      var e = 0; for (var j = 0; j < W; j++) e += xd[c0 + j] * xd[c0 + j];
      if (e / W < 1e-5) continue;
      for (var tau = 1; tau <= tmax; tau++) { var sum = 0; for (var q = 0; q < W; q++) { var d1 = xd[c0 + q] - xd[c0 + q + tau]; sum += d1 * d1; } df[tau] = sum; }
      var run = 0; cm[0] = 1;
      for (var t2 = 1; t2 <= tmax; t2++) { run += df[t2]; cm[t2] = run ? df[t2] * t2 / run : 1; }
      var best = -1;
      for (var t3 = tmin; t3 <= tmax; t3++) { if (cm[t3] < 0.16) { while (t3 + 1 <= tmax && cm[t3 + 1] < cm[t3]) t3++; best = t3; break; } }
      if (best < 0) continue;
      var a = cm[best - 1] || cm[best], bb = cm[best], cc = cm[best + 1] || cm[best], den = a - 2 * bb + cc, off = den ? 0.5 * (a - cc) / den : 0;
      f0[fI] = srd / (best + off);
    }
    return f0;
  }
  function stNearestNote(midi, key, scale) {
    var sc = ST_SCALES[scale] || ST_SCALES.chromatic, best = null, bd = 99;
    for (var m = Math.floor(midi) - 2; m <= Math.ceil(midi) + 2; m++) {
      var pc = ((m - key) % 12 + 12) % 12;
      if (sc.indexOf(pc) < 0) continue;
      var d = Math.abs(m - midi); if (d < bd) { bd = d; best = m; }
    }
    return best == null ? midi : best;
  }
  /* ---------- voice tools ---------- */
  /* analyse a recording once: the pitch of every frame (median-smoothed) */
  function stAnalyze(buf) {
    var sr = buf.sampleRate, x = stMono(buf), hop = 256, f0 = stPitch(x, sr, hop), F = f0.length, med = new Float32Array(F);
    for (var i = 0; i < F; i++) { var w = []; for (var k = -2; k <= 2; k++) if (f0[i + k] > 0) w.push(f0[i + k]); w.sort(function (a, b) { return a - b; }); med[i] = w.length >= 3 ? w[w.length >> 1] : 0; }
    return { sr: sr, x: x, N: x.length, hop: hop, F: F, med: med };
  }
  function stMidiOf(f) { return 69 + 12 * Math.log(f / 440) / Math.LN2; }
  /* Pitch-synchronous overlap-add: moves pitch by shift[frame] semitones (and can stretch time) without changing the voice colour */
  function stPsola(an, shift, stretch) {
    stretch = stretch || 1;
    var x = an.x, N = an.N, sr = an.sr, hop = an.hop, F = an.F, med = an.med, M = Math.max(1, Math.floor(N * stretch));
    /* one analysis mark per pitch period, always on the same feature of the wave (same-sign peak) so grains line up */
    var marks = [], pos = 0, T0 = 0, last = -1, sign = 1;
    function f0At(p) { var fi = Math.min(F - 1, Math.max(0, Math.round(p / hop))); return med[fi]; }
    while (pos < N) {
      var fr = f0At(pos);
      if (fr > 0) {
        T0 = sr / fr; var bp, bv = -1e9, lo, hi;
        if (last >= 0) {
          lo = Math.max(0, Math.floor(last + 0.72 * T0)); hi = Math.min(N - 1, Math.floor(last + 1.28 * T0)); bp = Math.min(N - 1, Math.round(last + T0));
          for (var s1 = lo; s1 <= hi; s1++) { var v1 = sign * x[s1]; if (v1 > bv) { bv = v1; bp = s1; } }
        } else {
          lo = Math.floor(pos); hi = Math.min(N - 1, Math.floor(pos + T0)); bp = lo;
          for (var s2 = lo; s2 <= hi; s2++) { var v = Math.abs(x[s2]); if (v > bv) { bv = v; bp = s2; sign = x[s2] >= 0 ? 1 : -1; } }
        }
        marks.push(bp); last = bp; pos = bp + Math.max(8, T0 * 0.6);
      } else { last = -1; pos += hop; }
    }
    var out = new Float32Array(M), wsum = new Float32Array(M), ts = 0, mi = 0;
    while (ts < M) {
      var sp = ts / stretch, fi2 = Math.min(F - 1, Math.floor(sp / hop)), fr2 = med[fi2];
      if (fr2 > 0 && marks.length) {
        var T = sr / fr2, rho = Math.pow(2, (shift[fi2] || 0) / 12);
        while (mi + 1 < marks.length && Math.abs(marks[mi + 1] - sp) <= Math.abs(marks[mi] - sp)) mi++;
        while (mi > 0 && Math.abs(marks[mi - 1] - sp) < Math.abs(marks[mi] - sp)) mi--;
        var m0 = marks[mi], R = Math.max(16, Math.round(T));
        for (var q = -R; q < R; q++) {
          var si = m0 + q, oi = Math.round(ts) + q; if (si < 0 || si >= N || oi < 0 || oi >= M) continue;
          var wv = 0.5 * (1 + Math.cos(Math.PI * q / R)); out[oi] += x[si] * wv; wsum[oi] += wv;
        }
        ts += T / rho;
      } else {
        var H = 128, c0 = Math.round(sp);
        for (var q2 = -H; q2 < H; q2++) {
          var oi2 = Math.round(ts) + q2, si2 = c0 + q2; if (oi2 < 0 || oi2 >= M || si2 < 0 || si2 >= N) continue;
          var wv2 = 0.5 * (1 + Math.cos(Math.PI * q2 / H)); out[oi2] += x[si2] * wv2; wsum[oi2] += wv2;
        }
        ts += H;
      }
    }
    var res = ctx.createBuffer(1, M, sr), od = res.getChannelData(0);
    for (var z = 0; z < M; z++) od[z] = wsum[z] > 0.25 ? out[z] / wsum[z] : (z < N ? x[z] : 0);
    return res;
  }
  /* automatic pitch correction to the song key */
  function stAutoTune(buf, o) {
    var an = stAnalyze(buf), F = an.F, med = an.med, shift = new Float32Array(F), cur2 = 0, alpha = o.speed <= 0 ? 1 : Math.max(0.03, 1 - o.speed * 0.97);
    for (var j = 0; j < F; j++) {
      var tgt = 0;
      if (med[j] > 0) { var midi = stMidiOf(med[j]); tgt = (stNearestNote(midi, o.key, o.scale) - midi) * o.strength; }
      cur2 += (tgt - cur2) * (med[j] > 0 ? alpha : 0.5); shift[j] = med[j] > 0 ? cur2 : 0;
      if (med[j] <= 0) cur2 *= 0.5;
    }
    return stPsola(an, shift, 1);
  }
  /* split a recording into sung notes: stretches of steady pitch */
  function stSegments(an) {
    var med = an.med, F = an.F, segs = [], cur = null, gap = 0;
    for (var f = 0; f < F; f++) {
      if (med[f] > 0) {
        var m = stMidiOf(med[f]);
        if (cur && Math.abs(m - cur.rm) < 0.9) { cur.b = f; cur.n++; cur.ms.push(m); cur.rm += (m - cur.rm) * 0.15; gap = 0; continue; }
        if (cur) segs.push(cur);
        cur = { a: f, b: f, n: 1, ms: [m], rm: m }; gap = 0;
      } else if (cur) { gap++; if (gap > 8) { segs.push(cur); cur = null; } }
    }
    if (cur) segs.push(cur);
    return segs.filter(function (s) { return s.n >= 5; }).map(function (s) {
      var a = s.ms.slice().sort(function (x, y) { return x - y; }), md = a[a.length >> 1];
      return { a: s.a, b: s.b, med: md, tgt: md };
    });
  }
  /* turn the edited note targets into a per-frame shift curve.
     flatten 0..1: 0 keeps the natural wobble (vibrato), 1 holds the note dead straight. speed: ms to glide to the new note. */
  function stSegShift(an, segs, flatten, speedMs) {
    var F = an.F, tg = new Float32Array(F), has = new Uint8Array(F), sh = new Float32Array(F), fd = an.hop / an.sr, alpha = 1 - Math.exp(-fd / Math.max(0.002, speedMs / 1000));
    segs.forEach(function (sg) {
      for (var f = sg.a; f <= sg.b && f < F; f++) if (an.med[f] > 0) { tg[f] = (sg.tgt - sg.med) + flatten * (sg.med - stMidiOf(an.med[f])); has[f] = 1; }
    });
    var cur2 = 0;
    for (var i = 0; i < F; i++) { cur2 += (tg[i] - cur2) * (has[i] ? alpha : 0.5); sh[i] = has[i] ? cur2 : 0; }
    return sh;
  }
  /* note a number of scale steps away (3rd = 2 steps, 5th = 4, octave = 7) */
  function stDiatonic(m, key, scale, steps) {
    var sc = ST_SCALES[scale]; if (!sc || sc.length !== 7) { sc = ST_SCALES.major; scale = "major"; }
    var n0 = stNearestNote(m, key, scale), pc = ((n0 - key) % 12 + 12) % 12, idx = sc.indexOf(pc), base = n0 - sc[idx], tot = idx + steps, oct = Math.floor(tot / 7), i2 = ((tot % 7) + 7) % 7;
    return base + oct * 12 + sc[i2];
  }
  function stHarmony(buf, an, segs, steps, key, scale) {
    var hs = segs.map(function (sg) { return { a: sg.a, b: sg.b, med: sg.med, tgt: steps === 7 ? sg.med + 12 : steps === -7 ? sg.med - 12 : stDiatonic(sg.med, key, scale, steps) + (sg.med - Math.round(sg.med)) * 0 }; });
    return stPsola(an, stSegShift(an, hs, 0, 40), 1);
  }
  /* a "double": the same take, a touch out of tune and drifting, to thicken a voice */
  function stDouble(an, dir, seed) {
    var F = an.F, sh = new Float32Array(F), ph = seed || 1.3;
    for (var i = 0; i < F; i++) sh[i] = dir * 0.1 + 0.06 * Math.sin(i * 0.011 * ph + ph) + 0.03 * Math.sin(i * 0.037 * ph);
    return stPsola(an, sh, 1);
  }
  function stResample(buf, r) {
    var x = stMono(buf), n = Math.floor(x.length / r), b = ctx.createBuffer(1, n, buf.sampleRate), o = b.getChannelData(0);
    for (var i = 0; i < n; i++) { var p = i * r, i0 = Math.floor(p), fr = p - i0; o[i] = (x[i0] || 0) * (1 - fr) + (x[i0 + 1] || 0) * fr; }
    return b;
  }
  /* change the voice character (formants) without changing the pitch: -4 deeper ... +4 brighter / smaller */
  function stFormantShift(buf, st) {
    if (!st) return buf;
    var r = Math.pow(2, st / 12), rb = stResample(buf, r), an = stAnalyze(rb), sh = new Float32Array(an.F).fill(-st);
    var out = stPsola(an, sh, r);
    if (out.length !== buf.length) { var fix = ctx.createBuffer(1, buf.length, buf.sampleRate); fix.getChannelData(0).set(out.getChannelData(0).subarray(0, buf.length)); return fix; }
    return out;
  }
  function stMapBuf(b, fn) {
    var o = ctx.createBuffer(b.numberOfChannels, b.length, b.sampleRate);
    for (var c = 0; c < b.numberOfChannels; c++) o.getChannelData(c).set(fn(b.getChannelData(c).slice(), c));
    return o;
  }
  function stNormalize(b) {
    var pk = 0; for (var c = 0; c < b.numberOfChannels; c++) { var d = b.getChannelData(c); for (var i = 0; i < d.length; i++) pk = Math.max(pk, Math.abs(d[i])); }
    var g = pk > 0 ? 0.95 / pk : 1;
    return stMapBuf(b, function (a) { for (var i = 0; i < a.length; i++) a[i] *= g; return a; });
  }
  function stFade(b, secIn, secOut) {
    var sr = b.sampleRate;
    return stMapBuf(b, function (a) {
      var fi = Math.floor(secIn * sr), fo = Math.floor(secOut * sr);
      for (var i = 0; i < fi && i < a.length; i++) a[i] *= i / fi;
      for (var j = 0; j < fo && j < a.length; j++) a[a.length - 1 - j] *= j / fo;
      return a;
    });
  }
  function stReverse(b) { return stMapBuf(b, function (a) { return a.reverse(); }); }
  /* noise gate: quiet gaps between phrases are silenced smoothly */
  function stGate(b, thrDb) {
    var thr = Math.pow(10, thrDb / 20), sr = b.sampleRate, win = Math.floor(sr * 0.02);
    return stMapBuf(b, function (a) {
      var env = new Float32Array(a.length), g = 0;
      for (var i = 0; i < a.length; i += win) {
        var s = 0, n = Math.min(win, a.length - i); for (var k = 0; k < n; k++) s += a[i + k] * a[i + k];
        var rms = Math.sqrt(s / n), want = rms > thr ? 1 : 0;
        for (var k2 = 0; k2 < n; k2++) { g += (want - g) * (want ? 0.02 : 0.004); env[i + k2] = g; }
      }
      for (var j = 0; j < a.length; j++) a[j] *= env[j];
      return a;
    });
  }
  function stReplaceBuf(clip, nb) {
    var old = ST.abuf[clip.buf], id = stId(); ST.abuf[id] = nb; clip.buf = id; delete clip.st;
    if (!old || old.length !== nb.length) { clip.off = 0; clip.dur = nb.duration; }
  }

  /* ---------- exporting: render the whole song faster than real time and save a WAV ---------- */
  function stEncodeWav(b) {
    var ch = b.numberOfChannels, n = b.length, sr = b.sampleRate, ab = new ArrayBuffer(44 + n * ch * 2), v = new DataView(ab);
    function ws(o, s) { for (var i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); }
    ws(0, "RIFF"); v.setUint32(4, 36 + n * ch * 2, true); ws(8, "WAVE"); ws(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true);
    v.setUint16(22, ch, true); v.setUint32(24, sr, true); v.setUint32(28, sr * ch * 2, true); v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true); ws(36, "data"); v.setUint32(40, n * ch * 2, true);
    var data = []; for (var c = 0; c < ch; c++) data.push(b.getChannelData(c));
    var o2 = 44; for (var i2 = 0; i2 < n; i2++) for (var c2 = 0; c2 < ch; c2++) { var s = Math.max(-1, Math.min(1, data[c2][i2])); v.setInt16(o2, s < 0 ? s * 0x8000 : s * 0x7fff, true); o2 += 2; }
    return new Blob([ab], { type: "audio/wav" });
  }
  function stRender(opts) {
    stEnsure(); opts = opts || {};
    var p = ST.proj, spb = stSpb(), lastBeat = 0;
    p.tracks.forEach(function (t) {
      t.notes.forEach(function (n) { lastBeat = Math.max(lastBeat, n.t + n.d); });
      t.clips.forEach(function (c) { lastBeat = Math.max(lastBeat, c.start + c.dur / spb); });
    });
    var secs = lastBeat * spb + 3.5, sr = 44100, off = new OfflineAudioContext(2, Math.ceil(secs * sr), sr);
    var real = ctx, realCur = cur, realChans = ST.chans, realG = ST.g;
    ctx = off;
    try {
      var g = stBuildMaster(off, off.destination), chans = {};
      ST.g = g;
      stBuses().forEach(function (b) { chans[b.id] = stBuildChan(off, g, b, chans); });
      p.tracks.forEach(function (t) { chans[t.id] = stBuildChan(off, g, t, chans); });
      p.tracks.forEach(function (t) {
        var ch = chans[t.id]; if (opts.only && opts.only !== t.id) return;
        t.notes.forEach(function (n) { var f = stFeel(t, n); stPlayNote(t, f.n, (n.t + f.dt) * spb, ch); });
        t.clips.forEach(function (c) { stPlayClip(c, c.start * spb, 0, ch); });
        stAutoFull(t, ch, spb);
      });
    } finally { ctx = real; cur = realCur; ST.g = realG; ST.chans = realChans; }
    return off.startRendering();
  }

/* ==== 305-studio-compose.js ==== */
/* Studio: composing tools (chords, patterns, arpeggiator, feel, loops, sound effects), extra instrument sounds,
   project files, stems and MP3 export. Plain engine code, no screens. */

/* ---------- chords ---------- */
var ST_Q = {
  maj: { n: "", iv: [0, 4, 7] }, min: { n: "m", iv: [0, 3, 7] }, dim: { n: "dim", iv: [0, 3, 6] }, aug: { n: "aug", iv: [0, 4, 8] },
  dom7: { n: "7", iv: [0, 4, 7, 10] }, maj7: { n: "maj7", iv: [0, 4, 7, 11] }, min7: { n: "m7", iv: [0, 3, 7, 10] }, m7b5: { n: "m7\u266D5", iv: [0, 3, 6, 10] }, sus4: { n: "sus4", iv: [0, 5, 7] }
};
function stChords() { var p = ST.proj; if (!p.chords) p.chords = []; return p.chords; }
function stChordName(c) { return ST_NOTE[c.root] + ST_Q[c.q].n; }
/* the seven chords that belong to the song's key */
function stDiatonicChords(key, scale, sevenths) {
  var sc = ST_SCALES[scale]; if (!sc || sc.length !== 7) sc = scale === "minor" ? ST_SCALES.minor : ST_SCALES.major;
  var minorish = sc[2] === 3, roman = minorish ? ["i", "ii\u00B0", "III", "iv", "v", "VI", "VII"] : ["I", "ii", "iii", "IV", "V", "vi", "vii\u00B0"], out = [];
  for (var i = 0; i < 7; i++) {
    function up(k) { var d = sc[(i + k) % 7] - sc[i]; return d < 0 ? d + 12 : d; }
    var th = up(2), fi = up(4), se = up(6), q = "maj";
    if (th === 3 && fi === 7) q = "min"; else if (th === 3 && fi === 6) q = "dim"; else if (th === 4 && fi === 8) q = "aug";
    if (sevenths) { if (q === "maj") q = se === 11 ? "maj7" : "dom7"; else if (q === "min") q = "min7"; else if (q === "dim") q = "m7b5"; }
    out.push({ deg: i, roman: roman[i], root: (key + sc[i]) % 12, q: q });
  }
  return out;
}
/* what usually comes next (by scale degree) */
var ST_NEXT = { 0: [3, 4, 5, 1], 1: [4, 6, 3], 2: [5, 3], 3: [4, 0, 1], 4: [0, 5, 3], 5: [3, 1, 4], 6: [0] };
function stSuggestNext(prev, key, scale) {
  var dc = stDiatonicChords(key, scale, false), cur = null;
  dc.forEach(function (c) { if (prev && c.root === prev.root) cur = c; });
  var degs = cur ? ST_NEXT[cur.deg] : [0, 3, 4, 5];
  return degs.map(function (d) { return dc[d]; });
}
var ST_PROGS = {
  "Pop (I V vi IV)": [0, 4, 5, 3], "Sad (vi IV I V)": [5, 3, 0, 4], "Fifties (I vi IV V)": [0, 5, 3, 4], "Gospel (I iii IV V)": [0, 2, 3, 4],
  "Jazz (ii V I I)": [1, 4, 0, 0], "Ballad (I V vi iii IV I IV V)": [0, 4, 5, 2, 3, 0, 3, 4], "Anthem (I IV V IV)": [0, 3, 4, 3], "Dark (i VI III VII)": [0, 5, 2, 6]
};
/* put a progression into the chord track, one chord per bar (or two per bar) from a start bar */
function stSetProgression(degs, perBar, sevenths) {
  var dc = stDiatonicChords(ST.proj.key, ST.proj.scale, sevenths), list = stChords(), total = ST.proj.bars * stBpb(), step = perBar === 2 ? stBpb() / 2 : stBpb(), t = 0, i = 0;
  list.length = 0;
  while (t < total) { var c = dc[degs[i % degs.length]]; list.push({ t: t, root: c.root, q: c.q }); t += step * (degs.length * step <= 8 && perBar !== 2 ? 1 : 1); i++; }
  return list;
}
function stChordSpans() {
  var list = stChords().slice().sort(function (a, b) { return a.t - b.t; }), total = ST.proj.bars * stBpb();
  return list.map(function (c, i) { var end = i + 1 < list.length ? list[i + 1].t : total; return { t: c.t, d: Math.max(0, end - c.t), root: c.root, q: c.q }; }).filter(function (s) { return s.d > 0; });
}
function stVoicing(root, q, lowest) {
  var base = ((root - (lowest || 53)) % 12 + 12) % 12 + (lowest || 53);
  return ST_Q[q].iv.map(function (i) { return base + i; });
}
function stBassNote(root, o) { return ((root - (o || 33)) % 12 + 12) % 12 + (o || 33); }

/* ---------- pattern generator: turns the chord track into notes ---------- */
var ST_CSTYLES = [["block", "Held chords"], ["pulse", "Quarter pulse"], ["offbeat", "Offbeat chops"], ["arp8", "Arpeggio (eighths)"], ["arp16", "Arpeggio up and down"], ["broken", "Broken chord"], ["oompah", "Oom-pah"], ["strum", "Guitar strum"]];
var ST_BSTYLES = [["roots", "Root notes"], ["rootfifth", "Root and fifth"], ["pump8", "Pumping eighths"], ["octave", "Octave disco"], ["walking", "Walking"], ["funk", "Funk 16ths"], ["offbeat", "Reggae offbeat"]];
function stIsBassKind(k) { return k === "bass" || k === "sub"; }
function stGenerate(tr, style) {
  var spans = stChordSpans(); if (!spans.length) return 0;
  var out = [], bass = stIsBassKind(tr.kind);
  function emit(t, m, d, v) { out.push({ id: stId(), m: m, t: Math.round(t * 1000) / 1000, d: Math.max(0.06, Math.round(d * 1000) / 1000), v: v }); }
  spans.forEach(function (sp, si) {
    var next = spans[(si + 1) % spans.length], ch = stVoicing(sp.root, sp.q, 55), r = stBassNote(sp.root, 33), fifth = r + 7, third = r + (ST_Q[sp.q].iv[1]);
    for (var bar = 0; bar * stBpb() < sp.d - 1e-6; bar++) {
      var t0 = sp.t + bar * stBpb(), room = Math.min(stBpb(), sp.d - bar * stBpb());
      function at(off, m, d, v) { if (off < room - 1e-6) emit(t0 + off, m, Math.min(d, room - off), v); }
      if (bass) {
        if (style === "roots") at(0, r, room * 0.95, 0.85);
        else if (style === "rootfifth") { at(0, r, 1.9, 0.85); at(2, fifth, 1.9, 0.75); }
        else if (style === "pump8") for (var e = 0; e < 8; e++) at(e * 0.5, r, 0.45, e % 2 ? 0.65 : 0.85);
        else if (style === "octave") for (var e2 = 0; e2 < 8; e2++) at(e2 * 0.5, e2 % 2 ? r + 12 : r, 0.4, e2 % 2 ? 0.65 : 0.85);
        else if (style === "walking") { var ap = stBassNote(next.root, 33), appr = ap - 1; [r, third, fifth, appr].forEach(function (m, i) { at(i, m, 0.9, i === 0 ? 0.85 : 0.72); }); }
        else if (style === "funk") [[0, r, 0.5], [0.75, r, 0.25], [1.5, r + 12, 0.25], [2, r, 0.5], [2.75, fifth, 0.25], [3.5, r, 0.4]].forEach(function (x) { at(x[0], x[1], x[2], 0.8); });
        else if (style === "offbeat") { at(0, r, 1.5, 0.85); at(2.5, r, 0.7, 0.75); at(3.5, fifth, 0.4, 0.7); }
        continue;
      }
      if (style === "block") ch.forEach(function (m) { at(0, m, room * 0.95, 0.7); });
      else if (style === "pulse") for (var b = 0; b < 4; b++) ch.forEach(function (m) { at(b, m, 0.9, b === 0 ? 0.75 : 0.6); });
      else if (style === "offbeat") for (var b2 = 0; b2 < 4; b2++) ch.forEach(function (m) { at(b2 + 0.5, m, 0.4, 0.65); });
      else if (style === "arp8") for (var a = 0; a < 8; a++) at(a * 0.5, ch[a % ch.length] + (a % (ch.length * 2) >= ch.length ? 12 : 0), 0.48, a % 4 === 0 ? 0.75 : 0.6);
      else if (style === "arp16") { var seq = ch.concat(ch.slice(1, -1).reverse()); for (var a2 = 0; a2 < 16; a2++) at(a2 * 0.25, seq[a2 % seq.length] + (a2 % 8 >= 4 ? 12 : 0), 0.23, a2 % 4 === 0 ? 0.7 : 0.55); }
      else if (style === "broken") { var pat = [0, 2, 1, 2, 0, 2, 1, 2]; for (var a3 = 0; a3 < 8; a3++) at(a3 * 0.5, ch[Math.min(ch.length - 1, pat[a3])] + (pat[a3] === 2 && a3 % 4 === 3 ? 12 : 0), 0.48, a3 % 2 ? 0.55 : 0.72); }
      else if (style === "oompah") { at(0, ch[0] - 12, 0.9, 0.8); ch.slice(1).forEach(function (m) { at(1, m, 0.9, 0.6); at(3, m, 0.9, 0.6); }); at(2, ch[0] - 5, 0.9, 0.75); }
      else if (style === "strum") for (var s = 0; s < 4; s++) { var dn = s % 2 === 0; (dn ? ch : ch.slice().reverse()).forEach(function (m, i) { at(s + i * 0.025, m, 0.9, dn ? 0.7 : 0.55); }); }
    }
  });
  tr.notes = out;
  return out.length;
}

/* ---------- arpeggiator: spreads chords already on a track into runs of single notes ---------- */
function stArpeggiate(tr, o) {
  var rate = o.rate || 0.5, notes = tr.notes.slice().sort(function (a, b) { return a.t - b.t || a.m - b.m; }), groups = [], seed = 7;
  function rnd() { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; }
  notes.forEach(function (n) { var g = groups[groups.length - 1]; if (g && Math.abs(g.t - n.t) < 0.06) g.n.push(n); else groups.push({ t: n.t, n: [n] }); });
  var out = [], used = 0;
  groups.forEach(function (g) {
    if (g.n.length < 2) { out.push.apply(out, g.n); return; }
    used++;
    var dur = Math.min.apply(null, g.n.map(function (n) { return n.d; })), tones = g.n.map(function (n) { return n.m; }), v = g.n[0].v == null ? 0.7 : g.n[0].v, pool = tones.slice();
    for (var oc = 1; oc < (o.oct || 1); oc++) pool = pool.concat(tones.map(function (m) { return m + 12 * oc; }));
    var seq = pool.slice();
    if (o.pat === "down") seq.reverse(); else if (o.pat === "updown") seq = pool.concat(pool.slice(1, -1).reverse());
    var steps = Math.max(1, Math.round(dur / rate));
    for (var i = 0; i < steps; i++) {
      var m = o.pat === "random" ? pool[Math.floor(rnd() * pool.length)] : seq[i % seq.length];
      out.push({ id: stId(), m: m, t: Math.round((g.t + i * rate) * 1000) / 1000, d: Math.max(0.06, rate * (o.gate || 0.9)), v: i % 4 === 0 ? Math.min(1, v + 0.08) : v });
    }
  });
  tr.notes = out; return used;
}
/* feel: swing pushes the off-beat eighths late, humanize adds small human errors */
function stSwing(tr, amt) {
  var c = 0; tr.notes.forEach(function (n) { var f = n.t - Math.floor(n.t); if (Math.abs(f - 0.5) < 0.07) { n.t = Math.round((Math.floor(n.t) + 0.5 + amt * 0.17) * 1000) / 1000; c++; } }); return c;
}
function stHumanize(tr, amt) {
  var seed = 11; function r() { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296 * 2 - 1; }
  tr.notes.forEach(function (n) { n.t = Math.max(0, Math.round((n.t + r() * 0.03 * amt) * 1000) / 1000); n.v = Math.max(0.2, Math.min(1, (n.v == null ? 0.8 : n.v) + r() * 0.12 * amt)); });
  return tr.notes.length;
}

/* ---------- loop library: drum grooves, melodic riffs, sound effects ---------- */
function stDrumStyles() { return BEAT_STYLES.filter(function (s) { return !s.click && s.n / s.sp === 4; }); }
function stDrumLoop(styleId, bars, start) {
  var st = BEAT_STYLES.filter(function (s) { return s.id === styleId; })[0]; if (!st) return [];
  var lane = { k: 0, s: 1, r: 1, h: 2, o: 3, c: 6, g: 7, d: 2, f: 2, b: 4 }, vel = { X: 1, x: 0.75, o: 0.55 }, out = [], stepB = 1 / st.sp;
  for (var bar = 0; bar < bars; bar++) Object.keys(lane).forEach(function (key) {
    var pat = st[key]; if (typeof pat !== "string") return;
    for (var i = 0; i < st.n; i++) { var ch = pat.charAt(i); if (ch === "." || !vel[ch]) continue; var t = start + bar * 4 + i * stepB, v = vel[ch] * (key === "r" ? 0.6 : key === "g" ? 0.55 : 1);
      out.push({ id: stId(), m: lane[key], t: Math.round(t * 1000) / 1000, d: 0.25, v: Math.min(1, v) }); }
  });
  return out;
}
/* riffs: [step in sixteenths, scale degree (7 = octave up), length in sixteenths] */
var ST_RIFFS = [
  { n: "Rising line", bars: 2, s: [[0, 0, 2], [2, 1, 2], [4, 2, 2], [6, 4, 2], [8, 2, 4], [12, 1, 2], [14, 0, 2], [16, 0, 2], [18, 2, 2], [20, 4, 2], [22, 5, 2], [24, 4, 6]] },
  { n: "Call and answer", bars: 2, s: [[0, 4, 3], [4, 4, 1], [6, 2, 2], [8, 0, 6], [16, 2, 3], [20, 2, 1], [22, 1, 2], [24, 0, 6]] },
  { n: "Syncopated hook", bars: 2, s: [[0, 0, 1], [3, 0, 1], [6, 2, 2], [10, 4, 2], [12, 2, 1], [14, 1, 2], [16, 0, 1], [19, 0, 1], [22, 4, 2], [26, 5, 2], [28, 4, 4]] },
  { n: "Scale run", bars: 1, s: [[0, 0, 2], [2, 1, 2], [4, 2, 2], [6, 3, 2], [8, 4, 2], [10, 3, 2], [12, 2, 2], [14, 1, 2]] },
  { n: "Long notes", bars: 2, s: [[0, 4, 8], [8, 2, 8], [16, 3, 8], [24, 1, 8]] },
  { n: "Octave bounce", bars: 1, s: [[0, 0, 2], [2, 7, 2], [4, 0, 2], [6, 7, 2], [8, 2, 2], [10, 9, 2], [12, 2, 2], [14, 9, 2]] }
];
function stRiff(idx, start, key, scale) {
  var r = ST_RIFFS[idx], sc = ST_SCALES[scale]; if (!sc || sc.length === 12) sc = ST_SCALES.pent;
  return r.s.map(function (x) {
    var deg = x[1], m = 60 + key + sc[deg % sc.length] + 12 * Math.floor(deg / sc.length);
    return { id: stId(), m: m, t: start + x[0] / 4, d: Math.max(0.1, x[2] / 4 * 0.92), v: x[0] % 4 === 0 ? 0.8 : 0.65 };
  });
}
var ST_SFX = [["riser", "Riser (builds up)"], ["downlifter", "Downlifter (falls away)"], ["impact", "Impact boom"], ["snareroll", "Snare roll"], ["vinyl", "Vinyl crackle"]];
function stSfxBuffer(kind, beats) {
  var sr = 44100, spb = stSpb(), len = Math.floor(sr * spb * beats), b = ctx.createBuffer(2, len, sr), seed = 5;
  function rnd() { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296 * 2 - 1; }
  for (var c = 0; c < 2; c++) {
    var d = b.getChannelData(c), y = 0, y2 = 0;
    if (kind === "riser" || kind === "downlifter") {
      for (var i = 0; i < len; i++) { var p = i / len, q = kind === "riser" ? p : 1 - p, fc = 300 * Math.pow(30, q), a = 1 - Math.exp(-2 * Math.PI * fc / sr); y += a * (rnd() - y); y2 += a * (y - y2); d[i] = y2 * (0.15 + 3.2 * q * q) * Math.min(1, i / 800, (len - i) / (kind === "riser" ? 200 : 4000)); }
    } else if (kind === "impact") {
      var n = Math.min(len, sr * 2.5), ph = 0;
      for (var j = 0; j < n; j++) { var t = j / sr, f = 35 + 60 * Math.exp(-t * 14); ph += 2 * Math.PI * f / sr; var nz = rnd() * Math.exp(-t * 9) * 0.5; y += 0.15 * (nz - y); d[j] = Math.tanh(1.4 * Math.sin(ph) * Math.exp(-t * 1.9) + y * 2) * 0.9; }
    } else if (kind === "snareroll") {
      var pos = 0, k = 0;
      while (pos < len) { var prog = pos / len, gap = Math.floor(sr * spb * (0.5 - 0.4 * prog) * 0.5); var amp = 0.25 + 0.7 * prog, hl = Math.floor(sr * 0.09); for (var h = 0; h < hl && pos + h < len; h++) { var e = Math.exp(-h / (sr * 0.03)), nz2 = rnd(); y += 0.55 * (nz2 - y); d[pos + h] += (nz2 - y * 0.6) * e * amp + Math.sin(2 * Math.PI * 190 * h / sr) * e * amp * 0.4; } pos += Math.max(sr * 0.03, gap); k++; }
    } else if (kind === "vinyl") {
      for (var v = 0; v < len; v++) { y += 0.02 * (rnd() - y); var click = Math.random() < 0.0009 ? rnd() * 0.5 : 0; d[v] = y * 0.1 + click; }
    }
  }
  var pk = 0; for (var ch = 0; ch < 2; ch++) { var dd = b.getChannelData(ch); for (var z = 0; z < len; z++) pk = Math.max(pk, Math.abs(dd[z])); }
  if (pk > 0) for (var ch2 = 0; ch2 < 2; ch2++) { var d3 = b.getChannelData(ch2); for (var z2 = 0; z2 < len; z2++) d3[z2] *= 0.8 / pk; }
  return b;
}

/* ---------- more instrument sounds (all built-in, no downloads) ---------- */
function stSynth(syn, m, t, len, vel) {
  var f = midiFreq(m), g = ctx.createGain(), end = t + Math.max(0.08, len), v = 0.9 * vel;
  function osc(type, freq, dest, detune) { var o = ctx.createOscillator(); o.type = type; o.frequency.value = freq; if (detune) o.detune.value = detune; o.connect(dest); o.start(t); return o; }
  var stops = [];
  if (syn === "pad") {
    var lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 1700; lp.Q.value = 0.5; lp.connect(g);
    var og = ctx.createGain(); og.gain.value = 0.16; og.connect(lp);
    [-9, 0, 9].forEach(function (c) { stops.push(osc("sawtooth", f, og, c)); }); stops.push(osc("sine", f / 2, og, 0));
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.32); g.gain.setValueAtTime(v, end); g.gain.linearRampToValueAtTime(0.0001, end + 0.6); end += 0.65;
  } else if (syn === "lead") {
    var lp2 = ctx.createBiquadFilter(); lp2.type = "lowpass"; lp2.Q.value = 3; lp2.frequency.setValueAtTime(5200, t); lp2.frequency.exponentialRampToValueAtTime(1700, t + 0.25); lp2.connect(g);
    var og2 = ctx.createGain(); og2.gain.value = 0.22; og2.connect(lp2);
    var a = osc("sawtooth", f, og2, -6), b2 = osc("square", f, og2, 7); stops.push(a, b2);
    var lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 5.2; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(14, t + 0.4); lfo.connect(lg); lg.connect(a.detune); lg.connect(b2.detune); lfo.start(t); stops.push(lfo);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.012); g.gain.setValueAtTime(v * 0.85, end); g.gain.exponentialRampToValueAtTime(0.0008, end + 0.16); end += 0.2;
  } else if (syn === "organ") {
    var og3 = ctx.createGain(); og3.gain.value = 0.2; og3.connect(g);
    [[0.5, 0.35], [1, 0.5], [2, 0.38], [3, 0.2], [4, 0.14]].forEach(function (x) { var gg = ctx.createGain(); gg.gain.value = x[1]; gg.connect(og3); stops.push(osc("sine", f * x[0], gg, 0)); });
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.012); g.gain.setValueAtTime(v, end); g.gain.linearRampToValueAtTime(0.0001, end + 0.07); end += 0.1;
  } else if (syn === "pluck") {
    var g1 = ctx.createGain(); g1.gain.setValueAtTime(0.5, t); g1.gain.exponentialRampToValueAtTime(0.001, t + 0.9); g1.connect(g);
    var g2 = ctx.createGain(); g2.gain.setValueAtTime(0.28, t); g2.gain.exponentialRampToValueAtTime(0.001, t + 0.18); g2.connect(g);
    stops.push(osc("sine", f, g1, 0), osc("sine", f * 4, g2, 0), osc("triangle", f * 2, g2, 3));
    g.gain.setValueAtTime(v, t); end = t + 1.0;
  } else if (syn === "sub") {
    var o = ctx.createOscillator(); o.type = "sine"; o.frequency.setValueAtTime(f * 2.2, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.06); o.start(t); stops.push(o);
    var sh = ctx.createWaveShaper(), cv = new Float32Array(512); for (var i = 0; i < 512; i++) cv[i] = Math.tanh(2.2 * (i / 255.5 - 1)); sh.curve = cv; o.connect(sh); sh.connect(g);
    var hold = Math.max(0.3, len); g.gain.setValueAtTime(v * 0.9, t); g.gain.setValueAtTime(v * 0.9, t + hold * 0.5); g.gain.exponentialRampToValueAtTime(0.001, t + hold + 0.25); end = t + hold + 0.3;
  }
  g.connect(cur);
  stops.forEach(function (o) { try { o.stop(end + 0.05); } catch (e) {} });
  return { off: function (when) { stops.forEach(function (o) { try { o.stop(when); } catch (e) {} }); } };
}

/* ---------- project files: one .yobeatstudio file holds the song and its recordings (a zip) ---------- */
var ST_CRC = null;
function stCrc(u8) {
  if (!ST_CRC) { ST_CRC = new Uint32Array(256); for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; ST_CRC[n] = c >>> 0; } }
  var crc = 0xFFFFFFFF; for (var i = 0; i < u8.length; i++) crc = ST_CRC[(crc ^ u8[i]) & 255] ^ (crc >>> 8); return (crc ^ 0xFFFFFFFF) >>> 0;
}
/* files: [{name, data: Uint8Array}] -> Blob (stored, no compression) */
function stZip(files) {
  var parts = [], central = [], off = 0, enc = new TextEncoder();
  files.forEach(function (f) {
    var nm = enc.encode(f.name), crc = stCrc(f.data), h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true); h.setUint32(14, crc, true); h.setUint32(18, f.data.length, true); h.setUint32(22, f.data.length, true); h.setUint16(26, nm.length, true);
    parts.push(h.buffer, nm, f.data);
    var c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint32(16, crc, true); c.setUint32(20, f.data.length, true); c.setUint32(24, f.data.length, true); c.setUint16(28, nm.length, true); c.setUint32(42, off, true);
    central.push(c.buffer, nm); off += 30 + nm.length + f.data.length;
  });
  var csz = 0; central.forEach(function (x) { csz += x.byteLength || x.length; });
  var e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, csz, true); e.setUint32(16, off, true);
  return new Blob(parts.concat(central, [e.buffer]), { type: "application/zip" });
}
function stUnzip(buf) {
  var v = new DataView(buf), u8 = new Uint8Array(buf), out = {}, dec = new TextDecoder(), i = u8.length - 22;
  while (i >= 0 && v.getUint32(i, true) !== 0x06054b50) i--;
  if (i < 0) throw new Error("This is not a YoBeat Studio file.");
  var n = v.getUint16(i + 10, true), p = v.getUint32(i + 16, true);
  for (var k = 0; k < n; k++) {
    if (v.getUint32(p, true) !== 0x02014b50) throw new Error("The file is damaged.");
    var method = v.getUint16(p + 10, true), size = v.getUint32(p + 24, true), nl = v.getUint16(p + 28, true), el = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), lo = v.getUint32(p + 42, true), name = dec.decode(u8.subarray(p + 46, p + 46 + nl));
    if (method !== 0) throw new Error("This file was made by another program.");
    var lnl = v.getUint16(lo + 26, true), lel = v.getUint16(lo + 28, true), st = lo + 30 + lnl + lel;
    out[name] = u8.subarray(st, st + size); p += 46 + nl + el + cl;
  }
  return out;
}
function stProjectBlob() {
  var files = [], enc = new TextEncoder(), meta = {}, used = {};
  ST.proj.tracks.forEach(function (t) { stTrackBufs(t).forEach(function (id) { used[id] = 1; }); });
  Object.keys(used).forEach(function (id) {
    var b = ST.abuf[id]; if (!b) return;
    var ch = b.numberOfChannels, n = b.length, pcm = new Int16Array(n * ch);
    for (var c = 0; c < ch; c++) { var d = b.getChannelData(c); for (var i = 0; i < n; i++) pcm[i * ch + c] = Math.max(-32768, Math.min(32767, Math.round(d[i] * 32767))); }
    meta[id] = { sr: b.sampleRate, ch: ch, len: n }; files.push({ name: "audio/" + id + ".pcm", data: new Uint8Array(pcm.buffer) });
  });
  files.unshift({ name: "project.json", data: enc.encode(JSON.stringify({ app: "yobeat-studio", v: 1, project: ST.proj, audio: meta })) });
  return stZip(files);
}
function stProjectFromBuffer(buf) {
  var z = stUnzip(buf), js = z["project.json"]; if (!js) throw new Error("This is not a YoBeat Studio file.");
  var doc = JSON.parse(new TextDecoder().decode(js)); if (doc.app !== "yobeat-studio") throw new Error("This is not a YoBeat Studio file.");
  initAudio(); var map = {};
  Object.keys(doc.audio || {}).forEach(function (id) {
    var m = doc.audio[id], raw = z["audio/" + id + ".pcm"]; if (!raw) return;
    var pcm = new Int16Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)), b = ctx.createBuffer(m.ch, m.len, m.sr);
    for (var c = 0; c < m.ch; c++) { var d = b.getChannelData(c); for (var i = 0; i < m.len; i++) d[i] = pcm[i * m.ch + c] / 32767; }
    map[id] = b;
  });
  return { project: doc.project, buffers: map };
}

/* ---------- stems and MP3 ---------- */
/* one WAV per track, played alone, before the master section */
function stRenderStems(progress) {
  stEnsure(); var p = ST.proj, saveMfx = p.mfx, list = p.tracks.slice(), out = [], i = 0;
  p.mfx = { eq: [0, 0, 0], comp: 0, ceil: -1, room: stMfx().room, size: stMfx().size, fb: stMfx().fb };
  return new Promise(function (res, rej) {
    function next() {
      if (i >= list.length) { p.mfx = saveMfx; res(out); return; }
      var t = list[i++]; if (progress) progress(i, list.length, t.name);
      stRender({ only: t.id }).then(function (b) { out.push({ name: t.name, buf: b }); setTimeout(next, 0); }, function (e) { p.mfx = saveMfx; rej(e); });
    }
    next();
  });
}
var ST_LAME = null;
function stLoadLame() {
  if (window.lamejs) return Promise.resolve();
  if (ST_LAME) return ST_LAME;
  ST_LAME = new Promise(function (res, rej) { var s = document.createElement("script"); s.src = "vendor/lame.min.js"; s.onload = res; s.onerror = function () { ST_LAME = null; rej(new Error("The MP3 encoder could not be loaded. Connect once to download it.")); }; document.head.appendChild(s); });
  return ST_LAME;
}
function stEncodeMp3(buf, kbps, progress) {
  return stLoadLame().then(function () {
    var ch = Math.min(2, buf.numberOfChannels), enc = new window.lamejs.Mp3Encoder(ch, buf.sampleRate, kbps || 192), L = buf.getChannelData(0), R = ch > 1 ? buf.getChannelData(1) : null, out = [], pos = 0, blk = 1152 * 20;
    function toI16(a, s, e) { var o = new Int16Array(e - s); for (var i = s; i < e; i++) o[i - s] = Math.max(-32768, Math.min(32767, Math.round(a[i] * 32767))); return o; }
    return new Promise(function (res) {
      function step() {
        var e = Math.min(L.length, pos + blk), d = R ? enc.encodeBuffer(toI16(L, pos, e), toI16(R, pos, e)) : enc.encodeBuffer(toI16(L, pos, e));
        if (d.length) out.push(new Uint8Array(d)); pos = e; if (progress) progress(pos / L.length);
        if (pos < L.length) setTimeout(step, 0); else { var f = enc.flush(); if (f.length) out.push(new Uint8Array(f)); res(new Blob(out, { type: "audio/mpeg" })); }
      }
      step();
    });
  });
}

/* ==== 307-studio-stretch.js ==== */
  /* ---------- time-stretch: recordings follow the tempo without changing pitch ----------
     Each clip remembers its untouched audio (st.buf) and the tempo it belongs to (st.bpm),
     so repeated tempo changes always start from the original and never pile up damage. */
  function stStretch(buf, k) { /* k = new length / old length (overlap-add with waveform alignment) */
    var N = 2048, H = 1024, S = 512, len = buf.length, out = Math.max(1, Math.round(len * k)), ch = buf.numberOfChannels;
    var nb = ctx.createBuffer(ch, out, buf.sampleRate), src = [], dst = [], win = new Float32Array(N), prev = 0;
    for (var c = 0; c < ch; c++) { src.push(buf.getChannelData(c)); dst.push(nb.getChannelData(c)); }
    for (var i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N);
    var m = src[0];
    for (var o = 0; o < out; o += H) {
      var pos = Math.round(o / k);
      if (o) { /* pick the nearby grain that best continues the last one */
        var want = prev + H, best = -Infinity, at = pos;
        for (var p = Math.max(0, pos - S); p <= pos + S && p < len; p += 2) {
          var x = 0, e = 1e-9;
          for (var j = 0; j < H; j += 4) { var a = m[p + j] || 0; x += a * (m[want + j] || 0); e += a * a; }
          var score = x / Math.sqrt(e); if (score > best) { best = score; at = p; }
        }
        pos = at;
      }
      for (var c2 = 0; c2 < ch; c2++) for (var n = 0; n < N && o + n < out; n++) dst[c2][o + n] += (src[c2][pos + n] || 0) * (!o && n < H ? 1 : win[n]);
      prev = pos;
    }
    return nb;
  }
  function stStretched(id, k) {
    if (!id || Math.abs(k - 1) < 0.001) return id;
    var key = id + "@" + k.toFixed(4);
    if (!ST.abuf[key] && ST.abuf[id]) ST.abuf[key] = stStretch(ST.abuf[id], k);
    return ST.abuf[key] ? key : id;
  }
  /* call after ST.proj.bpm has changed from oldBpm */
  function stRetime(oldBpm) {
    ST.proj.tracks.forEach(function (t) {
      t.clips.forEach(function (c) {
        var s = c.st || { buf: c.buf, orig: c.orig, bpm: oldBpm, k: 1 }, k = s.bpm / ST.proj.bpm, r = k / s.k;
        if (!ST.abuf[s.buf]) return;
        c.buf = stStretched(s.buf, k); if (s.orig) c.orig = stStretched(s.orig, k);
        c.off *= r; c.dur *= r; c.fi = (c.fi || 0) * r; c.fo = (c.fo || 0) * r;
        c.st = { buf: s.buf, orig: s.orig, bpm: s.bpm, k: k };
      });
    });
  }
  function stClipBufs(c) { return [c.buf, c.orig, c.st && c.st.buf, c.st && c.st.orig].filter(Boolean); }

/* ==== 308-studio-blocks.js ==== */
  /* ---------- music blocks: movable sections on instrument tracks ----------
     Notes keep their absolute times (playback and export are unchanged). A block is a span of beats
     that owns the notes starting inside it. Songs saved without blocks get them when first drawn. */
  function stInBlock(n, b) { return n.t >= b.start - 1e-6 && n.t < b.start + b.len - 1e-6; }
  function stBlockNotes(t, b) { return t.notes.filter(function (n) { return stInBlock(n, b); }); }
  function stBlockFree(t, start, len, except) {
    return start >= 0 && !(t.blocks || []).some(function (b) { return b !== except && start < b.start + b.len - 1e-6 && start + len > b.start + 1e-6; });
  }
  /* cover any loose notes: whole bars, at most four bars to a new block */
  function stBlocks(t) {
    var list = t.blocks || (t.blocks = []);
    t.notes.filter(function (n) { return !list.some(function (b) { return stInBlock(n, b); }); })
      .sort(function (a, b) { return a.t - b.t; })
      .forEach(function (n) {
        var bar = Math.max(0, Math.floor(n.t / stBpb()) * stBpb()), last = list.filter(function (b) { return stInBlock(n, b); })[0];
        if (last) return;
        var prev = list.filter(function (b) { return b.auto && b.start <= bar && bar < b.start + 4 * stBpb() && b.start + b.len >= bar; })[0];
        if (prev && stBlockFree(t, prev.start, bar + stBpb() - prev.start, prev)) { prev.len = bar + stBpb() - prev.start; return; }
        var start = bar, end = bar + stBpb();
        list.forEach(function (b) { if (b.start + b.len <= n.t + 1e-6) start = Math.max(start, b.start + b.len); else if (b.start > n.t) end = Math.min(end, b.start); });
        list.push({ id: stId(), start: start, len: end - start, auto: true });
      });
    return list;
  }
  function stBlockMove(t, b, start) {
    if (start === b.start || !stBlockFree(t, start, b.len, b)) return false;
    var d = start - b.start;
    stBlockNotes(t, b).forEach(function (n) { n.t += d; });
    b.start = start; delete b.auto; return true;
  }
  function stBlockCopy(t, b) {
    var at = b.start + b.len;
    while (!stBlockFree(t, at, b.len)) at += stBpb();
    if (Math.ceil((at + b.len) / stBpb()) > 128) return null;
    var notes = stBlockNotes(t, b).map(function (n) { return { id: stId(), m: n.m, t: n.t + at - b.start, d: n.d, v: n.v }; });
    var c = { id: stId(), start: at, len: b.len };
    delete b.auto; t.blocks.push(c); t.notes = t.notes.concat(notes);
    ST.proj.bars = Math.max(ST.proj.bars, Math.ceil((at + b.len) / stBpb()));
    return c;
  }
  function stBlockSplit(t, b, at) {
    if (at <= b.start || at >= b.start + b.len) return null;
    var c = { id: stId(), start: at, len: b.start + b.len - at };
    b.len = at - b.start; delete b.auto; t.blocks.push(c); return c;
  }
  function stBlockDelete(t, b) {
    t.notes = t.notes.filter(function (n) { return !stInBlock(n, b); });
    t.blocks.splice(t.blocks.indexOf(b), 1);
  }
  function sBlockSel() {
    var t = ST.proj && stTrack(ST.sel);
    return t && t.kind !== "audio" ? (t.blocks || []).filter(function (b) { return b.id === SU.selBlk; })[0] || null : null;
  }
  function sBlockDo(what) {
    var t = stTrack(ST.sel), b = sBlockSel(); if (!b) return;
    var before = stSnap(), ok = true;
    if (what === "copy") { var c = stBlockCopy(t, b); ok = !!c; if (c) SU.selBlk = c.id; }
    else if (what === "split") { ok = !!stBlockSplit(t, b, Math.round(stPosNow())); if (!ok) sToast("Move the playhead inside the block first."); }
    else { stBlockDelete(t, b); SU.selBlk = null; }
    if (ok) stCommit(before);
    sSize(); sPanel(); sNeed();
  }
  function sBlockBar() {
    var bar = sQ(".st-blockbar"); bar.hidden = !sBlockSel(); bar.innerHTML = "";
    bar.appendChild(sEl("b", "", "Block"));
    [["Repeat", "copy"], ["Split at playhead", "split"], ["Delete block", "del"]].forEach(function (x) {
      var btn = sEl("button", "stb sm wd", x[0]); btn.setAttribute("data-blk", x[1]); btn.onclick = function () { sBlockDo(x[1]); }; bar.appendChild(btn);
    });
  }

/* ==== 309-studio-sections.js ==== */
  /* ---------- sections: a range of whole bars across every track ----------
     Everything is cut at the range edges, then positions (in beats) are re-mapped:
     notes, blocks, recordings, chords and automation all travel together. */
  function stSectionCut(x) {
    if (x <= 0) return;
    ST.proj.tracks.forEach(function (t) {
      if (t.kind === "audio") t.clips.slice().forEach(function (c) { stSplitClip(t, c, x); });
      else {
        t.notes.forEach(function (n) { if (n.t < x && n.t > x - 0.1) n.t = x; }); /* a slightly early (humanized) note stays with its bar */
        stBlocks(t).slice().forEach(function (b) { stBlockSplit(t, b, x); });
      }
      Object.keys(t.auto || {}).forEach(function (k) {
        var pts = t.auto[k]; if (!pts || !pts.length) return;
        var v = stAutoVal(pts, x, 0), before = stAutoVal(pts, x - 0.001, 0);
        t.auto[k] = pts.filter(function (q) { return Math.abs(q.t - x) > 0.002; }).concat([{ t: x - 0.001, v: before }, { t: x, v: v }]).sort(function (p, q) { return p.t - q.t; });
      });
    });
    var ch = stChords(), last = null;
    ch.forEach(function (c) { if (c.t <= x && (!last || c.t > last.t)) last = c; });
    if (last && last.t < x) ch.push({ t: x, root: last.root, q: last.q });
  }
  /* op: "copy" (insert a repeat after), "del" (remove and close the gap), "left" / "right" (swap with the neighbour) */
  function stSection(op, a, b) {
    var L = b - a, end = ST.proj.bars * stBpb();
    if (op === "left" && a < L) return null;
    if (op === "right" && b >= end) return null;
    if (op === "copy" && (end + L) / stBpb() > 128) return null;
    stSectionCut(a); stSectionCut(b);
    if (op === "left") stSectionCut(a - L);
    if (op === "right") stSectionCut(b + L);
    function map(p) {
      var inside = p >= a && p < b;
      if (op === "copy") return inside ? [p, p + L] : [p >= b ? p + L : p];
      if (op === "del") return inside ? [] : [p >= b ? p - L : p];
      if (op === "left") return [inside ? p - L : p >= a - L && p < a ? p + L : p];
      return [inside ? p + L : p >= b && p < b + L ? p - L : p];
    }
    function remap(list, key) {
      var out = [];
      (list || []).forEach(function (o) {
        map(o[key]).forEach(function (p, i) {
          var c = i ? Object.assign({}, o) : o; if (i && c.id) c.id = stId();
          c[key] = p; out.push(c);
        });
      });
      return out.sort(function (x, y) { return x[key] - y[key]; });
    }
    ST.proj.tracks.forEach(function (t) {
      t.notes = remap(t.notes, "t"); t.clips = remap(t.clips, "start");
      if (t.blocks) t.blocks = remap(t.blocks, "start");
      Object.keys(t.auto || {}).forEach(function (k) { t.auto[k] = remap(t.auto[k], "t"); });
    });
    ST.proj.chords = remap(stChords(), "t");
    ST.proj.marks = remap(ST.proj.marks, "t");
    if (op === "copy") ST.proj.bars += L / stBpb();
    if (op === "del") ST.proj.bars = Math.max(1, ST.proj.bars - L / stBpb());
    if (op === "right") ST.proj.bars = Math.max(ST.proj.bars, (b + L) / stBpb());
    return op === "copy" ? [b, b + L] : op === "left" ? [a - L, a] : op === "right" ? [a + L, b + L] : [];
  }
  function sSectionDo(op) {
    if (!SU.sec) { sToast("Drag along the bar numbers to choose bars first."); return; }
    if (ST.rec) return;
    if (ST.playing) stStop(true);
    var before = stSnap(), r = stSection(op, SU.sec[0], SU.sec[1]);
    if (!r) { sToast(op === "copy" ? "The song is at its longest." : "There is nothing on that side to swap with."); return; }
    stCommit(before);
    SU.sec = r.length ? r : null; SU.selBlk = null; SU.selClip = null; SU.selNotes = {};
    ST.pos = Math.min(ST.pos, ST.proj.bars * stBpb()); stRebuild(); sSize(); sPanel(); sSectionBar(); sNeed();
  }
  function sSectionBar() {
    var bar = sQ(".st-secbar");
    bar.hidden = !SU.secOn;
    var btn = sQ(".st-secbtn"); if (btn) btn.setAttribute("aria-pressed", SU.secOn ? "true" : "false");
    bar.querySelector("b").textContent = !SU.sec ? "Drag along the bar numbers" : SU.sec[1] - SU.sec[0] === stBpb() ? "Bar " + (SU.sec[0] / stBpb() + 1) : "Bars " + (SU.sec[0] / stBpb() + 1) + "\u2013" + SU.sec[1] / stBpb();
  }
  function sSectionToggle() { SU.secOn = !SU.secOn; SU.sec = null; sSectionBar(); sSize(); sNeed(); }
  function sSectionBuild() {
    var bar = sEl("div", "st-secbar"); bar.hidden = true; bar.appendChild(sEl("b", ""));
    [["Repeat", "copy"], ["\u2190 Earlier", "left"], ["Later \u2192", "right"], ["Delete bars", "del"], ["Done", "done"]].forEach(function (x) {
      var b = sEl("button", "stb sm wd", x[0]); b.setAttribute("data-sec", x[1]);
      b.onclick = function () { if (x[1] === "done") sSectionToggle(); else sSectionDo(x[1]); }; bar.appendChild(b);
    });
    var sel = sEl("select"); sel.setAttribute("aria-label", "Name this section");
    ["Name\u2026", "Intro", "Verse", "Chorus", "Bridge", "Outro", "No name"].forEach(function (n) { var o = sEl("option", "", n); o.value = n; sel.appendChild(o); });
    sel.onchange = function () {
      var n = sel.value; sel.selectedIndex = 0;
      if (!SU.sec) { sToast("Drag along the bar numbers to choose bars first."); return; }
      stPush(); ST.proj.marks = (ST.proj.marks || []).filter(function (m) { return m.t !== SU.sec[0]; });
      if (n !== "No name") ST.proj.marks.push({ t: SU.sec[0], name: n });
      stChanged(); sNeed();
    };
    bar.insertBefore(sel, bar.children[1]);
    SU.el.insertBefore(bar, sQ(".st-tabs"));
  }

/* ==== 310-studio-ui.js ==== */
  /* =====================================================================
     STUDIO screens: top bar, timeline, track list, piano roll, mixer, effects, keyboard, projects.
     ===================================================================== */
  var SU = { el: null, open: false, tab: "edit", lh: 70, selNotes: {}, selClip: null, snap: 0.25, oct: 3, raf: 0, need: true, scrollX: 0, scrollY: 0, rz: 64, rl: 0.25, peaks: {} };
  function sEl(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function sQ(sel) { return SU.el.querySelector(sel); }
  function sBeatTxt(b) {
    var bar = Math.floor(b / stBpb()) + 1, bt = Math.floor(b % stBpb()) + 1, sub = Math.floor((b % 1) * 4) + 1;
    return (b < 0 ? "-" : "") + Math.abs(bar) + "." + bt + "." + sub;
  }
  function sTimeTxt(b) { var s = Math.max(0, b * stSpb()), m = Math.floor(s / 60); return m + ":" + ("0" + (s % 60).toFixed(1)).slice(-4); }
  function sToast(msg) {
    var t = sQ(".st-toast"); t.textContent = msg; t.classList.add("show");
    clearTimeout(sToast.t); sToast.t = setTimeout(function () { t.classList.remove("show"); }, 2400);
  }
  function sNeed() { SU.need = true; }

  /* ---------- templates ---------- */
  function sTemplate(kind, name) {
    var p = stNewProject(name || (kind === "blank" ? "New song" : "My first song"));
    ST.proj = p;
    if (kind === "blank") { p.tracks.push(stNewTrack("piano")); return p; }
    var dr = stNewTrack("drums"), bs = stNewTrack("bass"), pn = stNewTrack("piano");
    p.bars = 8; p.bpm = 100;
    var prog = [[0, [0, 4, 7]], [7, [0, 4, 7]], [9, [0, 3, 7]], [5, [0, 4, 7]]];
    for (var bar = 0; bar < 8; bar++) {
      var b0 = bar * 4, ch = prog[bar % 4];
      [[0, 0], [2, 0], [2.5, 0]].forEach(function (x, i) { if (i < 2 || bar % 2) dr.notes.push({ id: stId(), m: 0, t: b0 + x[0] + (i === 1 ? 0.5 : 0), d: 0.25, v: 0.95 }); });
      dr.notes.push({ id: stId(), m: 1, t: b0 + 1, d: 0.25, v: 0.9 }, { id: stId(), m: 1, t: b0 + 3, d: 0.25, v: 0.9 });
      for (var h = 0; h < 8; h++) dr.notes.push({ id: stId(), m: 2, t: b0 + h * 0.5, d: 0.25, v: h % 2 ? 0.5 : 0.75 });
      var root = 36 + ch[0];
      bs.notes.push({ id: stId(), m: root, t: b0, d: 1.5, v: 0.9 }, { id: stId(), m: root, t: b0 + 2, d: 1, v: 0.8 }, { id: stId(), m: root + 7, t: b0 + 3, d: 0.9, v: 0.75 });
      ch[1].forEach(function (x) { pn.notes.push({ id: stId(), m: 60 + ch[0] + x, t: b0, d: 3.6, v: 0.55 }); });
    }
    dr.fx.comp = 0.3; bs.fx.comp = 0.4; pn.fx.rev = 0.2; pn.vol = 0.65; bs.vol = 0.75; dr.vol = 0.7;
    p.tracks.push(dr, bs, pn);
    p.tracks.forEach(function (t, i) { t.color = ST_COL[i]; });
    return p;
  }

  /* ---------- building the screen ---------- */
  function buildStudio() {
    var card = sEl("button", "lcard", "<div class=\"lart studio\"></div>Studio<small>Record, edit and mix</small>");
    card.id = "open-studio"; card.style.setProperty("--vc", "var(--c-clap)");
    var launch = document.getElementById("launch");
    if (launch) { launch.appendChild(card); card.addEventListener("click", sOpen); }
    var e = sEl("section", "st"); e.id = "studio"; e.hidden = true; e.setAttribute("role", "dialog"); e.setAttribute("aria-label", "Studio");
    e.innerHTML =
      "<div class=\"st-top\">" +
      "<button class=\"stb\" id=\"st-back\" aria-label=\"Close studio\">&#8592;</button>" +
      "<button class=\"stb\" id=\"st-guide\" aria-label=\"Ask the guide\">Guide</button>" +
      "<input class=\"st-name\" id=\"st-song\" aria-label=\"Song name\" maxlength=\"40\">" +
      "<button class=\"stb\" id=\"st-proj\">Songs</button>" +
      "<button class=\"stb\" id=\"st-undo\" aria-label=\"Undo\">&#8630;</button><button class=\"stb\" id=\"st-redo\" aria-label=\"Redo\">&#8631;</button>" +
      "<span class=\"st-sp st-break\"></span>" +
      "<button class=\"stb\" id=\"st-rew\" aria-label=\"Back to start\">&#9198;</button>" +
      "<button class=\"stb play\" id=\"st-play\" aria-label=\"Play\">&#9654;</button>" +
      "<button class=\"stb rec\" id=\"st-rec\" aria-label=\"Record\" aria-pressed=\"false\">&#9679;</button>" +
      "<div class=\"st-clock\"><b id=\"st-pos\">1.1.1</b><small id=\"st-time\">0:00.0</small></div>" +
      "<label class=\"st-f st-x\">BPM<input id=\"st-bpm\" type=\"number\" min=\"40\" max=\"220\" value=\"100\"></label>" +
      "<label class=\"st-f st-x\">Time<select id=\"st-sig\" aria-label=\"Time signature\"></select></label><label class=\"st-f st-x\">Key<select id=\"st-key\"></select><select id=\"st-scale\"></select></label>" +
      "<button class=\"stb st-x\" id=\"st-loop\" aria-pressed=\"false\">Loop</button><button class=\"stb st-x\" id=\"st-looper\" aria-pressed=\"false\" title=\"Record layer after layer over the loop\">Looper</button><button class=\"stb st-x\" id=\"st-lundo\" hidden>Undo layer</button><button class=\"stb st-x\" id=\"st-punch\" aria-pressed=\"false\" title=\"Punch in and out: re-record only a section\">Punch</button>" +
      "<button class=\"stb st-x\" id=\"st-metro\" aria-pressed=\"true\">Click</button>" +
      "<button class=\"stb st-x\" id=\"st-count\" aria-pressed=\"true\">Count-in</button>" +
      "<canvas class=\"st-x\" id=\"st-meter\" width=\"60\" height=\"28\" aria-label=\"Output level\"></canvas>" +
      "<button class=\"stb\" id=\"st-export\">Export</button><button class=\"stb\" id=\"st-more\" aria-expanded=\"false\">More</button><button class=\"stb st-x\" id=\"st-help\" aria-label=\"How the Studio works\">?</button>" +
      "</div>" +
      "<div class=\"st-main\"><div class=\"st-heads\" id=\"st-heads\"><div class=\"st-hin\" id=\"st-hin\"></div></div>" +
      "<div class=\"st-scroll\" id=\"st-scroll\"><div class=\"st-ghost\" id=\"st-ghost\"></div><canvas id=\"st-cv\"></canvas></div></div>" +
      "<div class=\"st-tabs\" role=\"tablist\"><button data-tab=\"edit\">Edit</button><button data-tab=\"mixer\">Mixer</button><button data-tab=\"fx\">Effects</button><button data-tab=\"keys\">Keyboard</button><button data-tab=\"rec\">Record</button><button data-tab=\"chords\">Chords</button><button data-tab=\"loops\">Loops</button><button data-tab=\"auto\">Automate</button><button data-tab=\"pitch\">Voice</button><span class=\"st-sp\"></span><button class=\"stb sm\" id=\"st-fold\" aria-expanded=\"true\">Hide panel</button><label class=\"st-f\">Zoom<input id=\"st-zoom\" type=\"range\" min=\"16\" max=\"140\" value=\"48\"></label></div>" +
      "<div class=\"st-panel\" id=\"st-panel\"></div>" +
      "<div class=\"st-toast\" role=\"status\"></div><div class=\"st-modal\" id=\"st-modal\" hidden></div>";
    document.body.appendChild(e); SU.el = e; sSectionBuild(); sNavBuild(); sSigBuild();
    ST_NOTE.forEach(function (n, i) { var o = sEl("option", "", n); o.value = i; sQ("#st-key").appendChild(o); });
    Object.keys(ST_SCALES).forEach(function (k) { var o = sEl("option", "", { major: "Major", minor: "Minor", pent: "Pentatonic", blues: "Blues", chromatic: "Chromatic" }[k]); o.value = k; sQ("#st-scale").appendChild(o); });
    sWire();
  }
  function sWire() {
    var q = sQ;
    q("#st-back").onclick = sClose;
    q("#st-more").onclick = function () { var on = SU.el.classList.toggle("more"); q("#st-more").setAttribute("aria-expanded", on ? "true" : "false"); sSize(); sNeed(); };
    q("#st-play").onclick = function () { if (ST.playing) stStop(true); else stPlay(); };
    q("#st-rew").onclick = function () { var was = ST.playing; stStop(); ST.pos = 0; if (was) stPlay(0); sNeed(); };
    q("#st-rec").onclick = function () {
      if (ST.rec) { stStop(true); return; }
      stRecStart().catch(function (err) { sToast(err && err.message ? (err.name === "NotAllowedError" ? "Microphone blocked. Allow it in the browser to record your voice." : err.message) : "Could not start recording."); });
    };
    q("#st-undo").onclick = stUndo; q("#st-redo").onclick = stRedo;
    q("#st-song").onchange = function (e) { ST.proj.name = e.target.value.trim() || "My song"; stChanged(); };
    q("#st-bpm").onchange = function (e) {
      var v = Math.max(40, Math.min(220, Number(e.target.value) || 100)), old = ST.proj.bpm; e.target.value = v;
      if (v === old || ST.rec) { e.target.value = old; return; }
      if (ST.playing) stStop(true);
      var audio = ST.proj.tracks.some(function (t) { return t.clips.length; });
      function apply() { stPush(); ST.proj.bpm = v; stRetime(old); SU.pa = null; stFxAll(); stChanged(); sSize(); sPanel(); sNeed(); }
      if (audio) { sToast("Fitting your recordings to " + v + " BPM\u2026"); setTimeout(apply, 60); } else apply();
    };
    q("#st-key").onchange = function (e) { ST.proj.key = Number(e.target.value); stChanged(); sNeed(); sPanel(); };
    q("#st-scale").onchange = function (e) { ST.proj.scale = e.target.value; stChanged(); sNeed(); sPanel(); };
    q("#st-loop").onclick = function () { ST.loop = !ST.loop; sFlags(); sNeed(); };
    q("#st-looper").onclick = sLooperToggle; q("#st-lundo").onclick = function () { stLooperUndo(); sNeed(); };
    q("#st-punch").onclick = function () {
      ST.punch = !ST.punch;
      if (ST.punch && !(ST.punchA != null && ST.punchB > ST.punchA)) {
        var lr = stLoopRange();
        if (ST.loopA != null && ST.loopB > ST.loopA) { ST.punchA = ST.loopA; ST.punchB = ST.loopB; }
        else { ST.punchA = stBpb(); ST.punchB = 2 * stBpb(); sToast("Punch range set to bar 2. Change it with Alt + drag on the ruler, or in the Record tab."); }
        void lr;
      }
      sFlags(); sNeed(); if (SU.tab === "rec") sPanel();
    };
    q("#st-metro").onclick = function () { ST.metro = !ST.metro; sFlags(); };
    q("#st-count").onclick = function () { ST.count = !ST.count; sFlags(); };
    q("#st-proj").onclick = sProjects;
    q("#st-export").onclick = sExportMenu;
    q("#st-zoom").oninput = function (e) { ST.zoom = Number(e.target.value); sSize(); sNeed(); };
    SU.el.querySelectorAll(".st-tabs [data-tab]").forEach(function (b) { b.onclick = function () { SU.tab = b.getAttribute("data-tab"); if (SU.el.classList.contains("fold")) sFold(false); sPanel(); }; });
    q("#st-guide").onclick = function () { gdSheet(true); };
    q("#st-fold").onclick = function () { sFold(!SU.el.classList.contains("fold")); };
    q("#st-help").onclick = function () { sTour(); };
    var sc = q("#st-scroll");
    sc.addEventListener("scroll", function () { SU.scrollX = sc.scrollLeft; SU.scrollY = sc.scrollTop; q("#st-hin").style.transform = "translateY(" + (-sc.scrollTop) + "px)"; sNeed(); });
    sTimelinePointer(q("#st-cv"));
    window.addEventListener("resize", function () { if (SU.open) { sSize(); sPanel(true); } });
    document.addEventListener("keydown", sKey);
    document.addEventListener("keyup", sKeyUp);
    window.addEventListener("blur", stAllOff);
    document.addEventListener("visibilitychange", function () { if (document.hidden && SU.open) { stAllOff(); if (ST.dirty) stSave(); } });
    ST.listeners.push(function (w) {
      if (!SU.open) return;
      if (w === "load") { if (SU.sec && SU.sec[1] > ST.proj.bars * stBpb()) SU.sec = null; sSectionBar(); sHeads(); sSize(); sPanel(); sFlags(); sNeed(); sSigShow(); }
      else if (w === "transport") { sFlags(); sNeed(); }
      else if (w === "history") sFlags();
      else if (w === "looper") { sLooperUI(); sNeed(); }
      else if (w === "saved") { sSaveState(false); sRemember(); }
      else if (w === "savefail") sSaveState(true);
      else if (w.indexOf("live:") === 0) sLiveKey(w);
    });
  }
  function sSaveState(failed) {
    var b = sQ("#st-proj"), was = b.classList.contains("warn");
    b.classList.toggle("warn", failed); b.textContent = failed ? "Not saved!" : "Songs";
    if (failed && !was) sToast("Could not save. The device may be out of space. Export a backup now, then free some space.");
  }
  /* phones show one job at a time; wider screens keep the split layout and ignore the view */
  var ST_VIEWS = { arrange: [], edit: ["edit", "keys", "chords", "pitch", "rec"], mix: ["mixer", "fx", "auto"], sounds: ["loops"] };
  function sViewOf(tab) { return Object.keys(ST_VIEWS).filter(function (v) { return ST_VIEWS[v].indexOf(tab) >= 0; })[0]; }
  function sViewSync() {
    if (!SU.view) SU.view = "arrange";
    if (SU.view !== "arrange") SU.view = sViewOf(SU.tab) || SU.view;
    SU.el.setAttribute("data-view", SU.view);
    SU.el.querySelectorAll(".st-nav button").forEach(function (b) { b.setAttribute("aria-current", b.getAttribute("data-view") === SU.view ? "page" : "false"); });
  }
  function sView(v) {
    SU.view = v;
    if (v !== "arrange" && ST_VIEWS[v].indexOf(SU.tab) < 0) SU.tab = ST_VIEWS[v][0];
    sViewSync(); sPanel(); sSize(); sNeed();
  }
  function sNavBuild() {
    var nav = sEl("nav", "st-nav");
    ["arrange", "edit", "mix", "sounds"].forEach(function (v) {
      var b = sEl("button", "", v.charAt(0).toUpperCase() + v.slice(1)); b.setAttribute("data-view", v); b.onclick = function () { sView(v); }; nav.appendChild(b);
    });
    SU.el.appendChild(nav);
    var bar = sEl("div", "st-blockbar"); bar.hidden = true; SU.el.insertBefore(bar, sQ(".st-tabs"));
  }
  /* lets the guide bring a hidden control into view before pointing at it */
  function sGuideReveal(sel) {
    if (!SU.open || typeof sel !== "string") return;
    if (/st-r(scroll|cv|wrap)/.test(sel) && SU.drum === "steps") { SU.drum = "grid"; sPanel(); }
    if (window.innerWidth > 640) return;
    var el = null; try { el = SU.el.querySelector(sel.split("|")[0]); } catch (e) {}
    if (!el) return;
    var v = el.hasAttribute("data-tab") ? sViewOf(el.getAttribute("data-tab")) : el.closest(".st-panel") ? sViewOf(SU.tab) : el.closest(".st-main, .st-secbar") ? "arrange" : null;
    if (v && v !== SU.view) sView(v);
  }
  /* a level meter beside each mixer fader */
  function sMeters() {
    var list = SU.el.querySelectorAll(".st-lvl"); if (!SU.open || !list.length) { SU.metering = false; return; }
    list.forEach(function (m) {
      var ch = m.dataset.id && ST.chans[m.dataset.id]; if (!ch || !ch.vol) return;
      if (!ch.an) { ch.an = ctx.createAnalyser(); ch.an.fftSize = 512; ch.data = new Float32Array(512); }
      ch.vol.connect(ch.an); ch.an.getFloatTimeDomainData(ch.data);
      var peak = 0; for (var i = 0; i < ch.data.length; i++) peak = Math.max(peak, Math.abs(ch.data[i]));
      m.firstChild.style.height = Math.max(0, Math.min(100, 100 + 100 * Math.log10(peak + 1e-6) / 2.4)) + "%"; /* -48 dB to 0 */
    });
    requestAnimationFrame(sMeters);
  }
  function sFold(on) {
    SU.el.classList.toggle("fold", on); var b = sQ("#st-fold"); b.textContent = on ? "Show panel" : "Hide panel"; b.setAttribute("aria-expanded", on ? "false" : "true"); setTimeout(function () { sSize(); sNeed(); }, 0);
  }
  /* first-time tour: a few short cards, shown once, always reachable from the ? button */
  var ST_TOUR = [
    ["Welcome to the Studio", "This is a small music studio inside YoBeat. Every instrument, track and effect is here to play with, and nothing you do changes your lessons."],
    ["Tracks and the timeline", "Each row is a track. Tap a track name to select it, drag along the ruler to move the playhead, and use the + button to add a piano, guitar, drums, bass, a synth or an audio track."],
    ["Make music fast", "Open Chords and pick a progression, then press a style to play it on the selected track. Open Loops for ready drum grooves, riffs and sound effects. Everything is original, so it is safe to publish."],
    ["Play and record", "Press the round button to record. Play the on-screen keys or your computer keyboard, or arm an audio track and sing. A count-in and a click keep you on the beat."],
    ["Mix and polish", "Mixer sets levels and pan, Effects adds reverb, echo and EQ, Automate draws changes over time, and Voice tunes and harmonises singing."],
    ["Save and share", "Your songs save by themselves on this device. Export gives you a WAV, MP3, separate stems, a MIDI file, or a backup file you can open again later. Press ? whenever you want this tour again."]
  ];
  function sTour(i) {
    i = i || 0; var s = ST_TOUR[i], last = i === ST_TOUR.length - 1;
    sModal("<div class=\"st-mh\"><h3></h3><button class=\"stb\" id=\"sm-x\" aria-label=\"Close\">&#10005;</button></div><p class=\"st-hint\" id=\"sm-t\"></p><div class=\"row\"><span class=\"st-hint\">" + (i + 1) + " of " + ST_TOUR.length + "</span><span class=\"st-sp\"></span><button class=\"chip\" id=\"sm-g\">Ask the guide</button><button class=\"chip\" id=\"sm-b\">Back</button><button class=\"cta\" id=\"sm-n\"></button></div>", function (c) {
      c.querySelector("h3").textContent = s[0]; c.querySelector("#sm-t").textContent = s[1]; c.querySelector("#sm-n").textContent = last ? "Start making music" : "Next";
      function done() { try { localStorage.setItem("yobeat-studio-tour", "1"); } catch (e) {} sQ("#st-modal").hidden = true; }
      c.querySelector("#sm-x").onclick = done; c.querySelector("#sm-g").onclick = function () { done(); gdSheet(true); }; c.querySelector("#sm-b").hidden = i === 0;
      c.querySelector("#sm-b").onclick = function () { sTour(i - 1); }; c.querySelector("#sm-n").onclick = function () { if (last) done(); else sTour(i + 1); };
    });
  }
  function sFlags() {
    var q = sQ;
    q("#st-loop").setAttribute("aria-pressed", ST.loop ? "true" : "false");
    q("#st-metro").setAttribute("aria-pressed", ST.metro ? "true" : "false");
    q("#st-count").setAttribute("aria-pressed", ST.count ? "true" : "false");
    q("#st-punch").setAttribute("aria-pressed", ST.punch ? "true" : "false");
    q("#st-play").innerHTML = ST.playing ? "&#9632;" : "&#9654;";
    q("#st-play").setAttribute("aria-label", ST.playing ? "Stop" : "Play");
    q("#st-rec").setAttribute("aria-pressed", ST.rec ? "true" : "false");
    q("#st-undo").disabled = !ST.undo.length; q("#st-redo").disabled = !ST.redo.length;
    SU.el.querySelectorAll(".st-tabs [data-tab]").forEach(function (b) { b.setAttribute("aria-selected", b.getAttribute("data-tab") === SU.tab ? "true" : "false"); });
  }
  function sOpen() {
    initAudio();
    if (!SU.el) buildStudio();
    SU.open = true; SU.el.hidden = false; document.body.classList.add("stage-open");
    stMidiInit();
    var go = function () { sHeads(); sSize(); sPanel(); sFlags(); sFields(); SU.need = true; sLoop(); var seen = false; try { seen = localStorage.getItem("yobeat-studio-tour"); } catch (e) {} if (!seen) sTour(0); };
    if (ST.proj) { go(); return; }
    var last = null; try { last = localStorage.getItem("yobeat-studio-last"); } catch (e) {}
    stList().catch(function () { return []; }).then(function (all) {
      var found = (last && all.filter(function (p) { return p.id === last; })[0]) || all[0]; /* newest if none was noted */
      if (found) return stLoadProject(found);
      ST.proj = sTemplate("pop"); ST.sel = ST.proj.tracks[0].id; stEnsure(); stRebuild(); stChanged();
    }).then(go);
  }
  function sClose() {
    stAllOff(); stStop(); stSave(); sPrevStop();
    sRemember();
    SU.open = false; SU.el.hidden = true; document.body.classList.remove("stage-open"); cancelAnimationFrame(SU.raf);
  }
  /* note the open song as we go: a phone can kill the app without the Studio ever being closed */
  function sRemember() { try { if (ST.proj) localStorage.setItem("yobeat-studio-last", ST.proj.id); } catch (e) {} }
  function sFields() {
    var p = ST.proj;
    sQ("#st-song").value = p.name; sQ("#st-bpm").value = p.bpm; sQ("#st-key").value = String(p.key); sQ("#st-scale").value = p.scale;
  }

  /* ---------- track list (left of the timeline) ---------- */
  function sHeads() {
    sFields();
    var wrap = sQ("#st-hin"); wrap.innerHTML = "";
    var hr = sEl("div", "st-hr"), sb = sEl("button", "st-secbtn", "Sections");
    sb.title = "Select whole bars across all tracks"; sb.setAttribute("aria-pressed", SU.secOn ? "true" : "false"); sb.onclick = sSectionToggle;
    hr.appendChild(sb); wrap.appendChild(hr);
    ST.proj.tracks.forEach(function (t) {
      var h = sEl("div", "st-h" + (t.id === ST.sel ? " sel" : ""));
      h.style.height = SU.lh + "px"; h.style.setProperty("--tc", t.color);
      h.innerHTML = "<div class=\"st-h1\"><input class=\"st-tn\" value=\"\" aria-label=\"Track name\"><button class=\"stb sm\" data-a=\"menu\" aria-label=\"Track options\">&#8943;</button></div>" +
        "<div class=\"st-h2\"><span class=\"st-kind\">" + ST_KINDS[t.kind].n + "</span><button class=\"stb sm rarm\" data-a=\"arm\" aria-pressed=\"" + t.arm + "\" title=\"Record arm\">R</button><button class=\"stb sm\" data-a=\"mute\" aria-pressed=\"" + t.mute + "\" title=\"Mute\">M</button><button class=\"stb sm\" data-a=\"solo\" aria-pressed=\"" + t.solo + "\" title=\"Solo\">S</button></div>";
      h.querySelector(".st-tn").value = t.name;
      h.querySelector(".st-tn").onchange = function (e) { stPush(); t.name = e.target.value.trim() || t.name; };
      h.onclick = function (e) {
        var a = e.target.getAttribute && e.target.getAttribute("data-a");
        if (a === "arm") { stPush(); t.arm = !t.arm; if (t.arm) ST.proj.tracks.forEach(function (o) { if (o !== t && ((o.kind === "audio") === (t.kind === "audio"))) o.arm = false; }); sHeads(); stMonRefresh(); return; }
        if (a === "mute") { t.mute = !t.mute; stFxAll(); sHeads(); sPanel(true); return; }
        if (a === "solo") { t.solo = !t.solo; stFxAll(); sHeads(); sPanel(true); return; }
        if (a === "menu") { sTrackMenu(t, e.target); return; }
        if (e.target.tagName === "INPUT") { ST.sel = t.id; sSel(); return; }
        ST.sel = t.id; sSel();
      };
      wrap.appendChild(h);
    });
    var add = sEl("button", "st-add", "+ Add track"); add.onclick = sAddMenu; wrap.appendChild(add);
    stFxAll(); sFlags();
  }
  function sSel() {
    SU.el.querySelectorAll(".st-h").forEach(function (h, i) { h.classList.toggle("sel", ST.proj.tracks[i] && ST.proj.tracks[i].id === ST.sel); });
    SU.selClip = null; SU.selNotes = {}; sNeed(); sPanel();
  }
  function sMenu(anchor, items) {
    var old = document.getElementById("st-menu"); if (old) old.remove();
    var m = sEl("div", "st-menu"); m.id = "st-menu";
    items.forEach(function (it) { var b = sEl("button", "", it[0]); b.onclick = function () { m.remove(); it[1](); }; m.appendChild(b); });
    SU.el.appendChild(m);
    var r = anchor.getBoundingClientRect(); m.style.left = Math.min(window.innerWidth - 190, r.left) + "px"; m.style.top = Math.min(window.innerHeight - 40 - items.length * 38, r.bottom + 4) + "px";
    setTimeout(function () { document.addEventListener("pointerdown", function once(ev) { if (!m.contains(ev.target)) { m.remove(); document.removeEventListener("pointerdown", once); } }); }, 0);
  }
  function sAddTrack(kind) {
    stPush(); stEnsure(); var t = stNewTrack(kind); ST.proj.tracks.push(t); ST.sel = t.id; stRebuild(); sHeads(); sSize(); sNeed(); sPanel();
    if (kind !== "audio" && !ST.proj.tracks.some(function (o) { return o.arm; })) { }
  }
  function sAddMenu(ev) {
    sMenu(ev.target, [
      ["Audio (voice or recording)", function () { sAddTrack("audio"); }], ["Grand piano", function () { sAddTrack("piano"); }], ["Guitar", function () { sAddTrack("guitar"); }],
      ["E-piano", function () { sAddTrack("keys"); }], ["Bass", function () { sAddTrack("bass"); }], ["Drums", function () { sAddTrack("drums"); }],
      ["Strings pad", function () { sAddTrack("pad"); }], ["Synth lead", function () { sAddTrack("lead"); }], ["Organ", function () { sAddTrack("organ"); }], ["Marimba pluck", function () { sAddTrack("pluck"); }], ["808 sub bass", function () { sAddTrack("sub"); }],
      ["Sampler (your own sound)", function () { sAddTrack("sampler"); }], ["Import an audio file...", sImport]
    ]);
  }
  function sTrackMenu(t, anchor) {
    sMenu(anchor, [
      ["Duplicate track", function () { stPush(); var c = JSON.parse(JSON.stringify(t)); c.id = stId(); c.name = t.name + " copy"; c.arm = false; c.notes.forEach(function (n) { n.id = stId(); }); c.clips.forEach(function (k) { k.id = stId(); }); ST.proj.tracks.splice(ST.proj.tracks.indexOf(t) + 1, 0, c); stRebuild(); sHeads(); sSize(); sNeed(); }],
      ["Clear track", function () { stPush(); t.notes = []; t.clips = []; t.blocks = []; sNeed(); sPanel(); }],
      ["Delete track", function () { stPush(); ST.proj.tracks.splice(ST.proj.tracks.indexOf(t), 1); if (ST.sel === t.id) ST.sel = ST.proj.tracks.length ? ST.proj.tracks[0].id : null; stRebuild(); sHeads(); sSize(); sNeed(); sPanel(); }]
    ]);
  }
  function sImport() {
    var inp = sEl("input"); inp.type = "file"; inp.accept = "audio/*";
    inp.onchange = function () {
      var f = inp.files[0]; if (!f) return;
      stEnsure(); sToast("Loading " + f.name + "...");
      f.arrayBuffer().then(function (ab) { return new Promise(function (ok, no) { ctx.decodeAudioData(ab, ok, no); }); }).then(function (b) {
        stPush(); var t = stNewTrack("audio"); t.name = f.name.replace(/\.[^.]+$/, "").slice(0, 24); var id = stId(); ST.abuf[id] = b;
        t.clips.push({ id: stId(), buf: id, start: Math.max(0, Math.round(ST.pos * 4) / 4), off: 0, dur: b.duration, gain: 1 });
        var need = Math.ceil((t.clips[0].start + b.duration / stSpb()) / stBpb()); if (need > ST.proj.bars) ST.proj.bars = Math.min(128, need + 1);
        ST.proj.tracks.push(t); ST.sel = t.id; stRebuild(); sHeads(); sSize(); sNeed(); sPanel(); sToast("Added " + t.name);
      }).catch(function () { sToast("That file could not be read as audio."); });
    };
    inp.click();
  }

  /* ---------- timeline canvas ---------- */
  function sBeats() { return ST.proj.bars * stBpb(); }
  function sSize() {
    if (!ST.proj) return;
    var sc = sQ("#st-scroll"), g = sQ("#st-ghost");
    g.style.width = (sBeats() * ST.zoom + 120) + "px"; g.style.height = (26 + ST.proj.tracks.length * SU.lh + 60) + "px";
    var cv = sQ("#st-cv"), dpr = window.devicePixelRatio || 1, w = sc.clientWidth, h = sc.clientHeight;
    cv.style.width = w + "px"; cv.style.height = h + "px"; cv.width = Math.max(1, Math.floor(w * dpr)); cv.height = Math.max(1, Math.floor(h * dpr));
    sNeed();
  }
  function sPeaks(id) {
    if (SU.peaks[id]) return SU.peaks[id];
    var b = ST.abuf[id]; if (!b) return null;
    var d = b.getChannelData(0), step = 256, n = Math.ceil(d.length / step), mx = new Float32Array(n), mn = new Float32Array(n);
    for (var i = 0; i < n; i++) { var lo = 1, hi = -1; for (var k = i * step; k < Math.min(d.length, (i + 1) * step); k += 4) { var v = d[k]; if (v < lo) lo = v; if (v > hi) hi = v; } mn[i] = lo; mx[i] = hi; }
    return (SU.peaks[id] = { mn: mn, mx: mx, step: step });
  }
  function sCss(n) { return getComputedStyle(SU.el).getPropertyValue(n).trim() || "#fff"; }
  function sDraw() {
    if (!ST.proj) return;
    var cv = sQ("#st-cv"), c = cv.getContext("2d"), dpr = window.devicePixelRatio || 1, W = cv.width / dpr, H = cv.height / dpr;
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
    var z = ST.zoom, sx = SU.scrollX, sy = SU.scrollY, lh = SU.lh, top = 26, total = sBeats();
    c.fillStyle = "#0B1411"; c.fillRect(0, 0, W, H);
    ST.proj.tracks.forEach(function (t, i) {
      var y = top + i * lh - sy; if (y + lh < top || y > H) return;
      c.fillStyle = t.id === ST.sel ? "#14231D" : (i % 2 ? "#0E1814" : "#0C1612"); c.fillRect(0, y, W, lh);
    });
    for (var b = Math.max(0, Math.floor(sx / z)); b <= Math.min(total, Math.ceil((sx + W) / z)); b++) {
      var x = b * z - sx, bar = b % stBpb() === 0;
      c.fillStyle = bar ? "rgba(255,255,255,0.14)" : "rgba(255,255,255,0.05)"; c.fillRect(Math.round(x), top, 1, H - top);
    }
    ST.proj.tracks.forEach(function (t, i) {
      var y = top + i * lh - sy; if (y + lh < top || y > H) return;
      c.save(); c.beginPath(); c.rect(0, top, W, H - top); c.clip();
      if (t.kind === "audio") {
        var LN = sLanes(t), nL = LN.n, spb = stSpb();
        t.clips.forEach(function (k) {
          var x0 = k.start * z - sx, wd = k.dur / spb * z; if (x0 + wd < 0 || x0 > W) return;
          var gap = (lh - 8) / nL, ly = y + 4 + LN.map[k.id] * gap, lhh = gap - (nL > 1 ? 1 : 0), sel = SU.selClip === k.id;
          c.globalAlpha = k.mute ? 0.4 : 1;
          c.fillStyle = t.color + "55"; c.fillRect(x0, ly, wd, lhh);
          c.strokeStyle = sel ? "#fff" : t.color; c.lineWidth = sel ? 2 : 1; if (k.mute) c.setLineDash([4, 3]); c.strokeRect(x0 + 0.5, ly + 0.5, wd - 1, lhh - 1); c.setLineDash([]);
          var pk = sPeaks(k.buf); if (pk) {
            c.fillStyle = t.color; var mid = ly + lhh / 2, amp = (lhh - 6) / 2, per = pk.step / ABUF_SR(k.buf);
            for (var px = Math.max(0, Math.floor(-x0)); px < Math.min(wd, W - x0); px += 1) {
              var tt = (px / z * spb + k.off) / per, i0 = Math.floor(tt), i1 = Math.max(i0 + 1, Math.floor(tt + spb / z / per)), lo = 1, hi = -1;
              for (var q = i0; q < i1 && q < pk.mx.length; q++) { if (pk.mn[q] < lo) lo = pk.mn[q]; if (pk.mx[q] > hi) hi = pk.mx[q]; }
              if (hi >= lo) c.fillRect(x0 + px, mid - hi * amp, 1, Math.max(1, (hi - lo) * amp));
            }
          }
          var fiPx = (k.fi || 0) / spb * z, foPx = (k.fo || 0) / spb * z;
          c.fillStyle = "rgba(255,255,255,0.18)";
          if (fiPx > 1) { c.beginPath(); c.moveTo(x0, ly); c.lineTo(x0 + fiPx, ly); c.lineTo(x0, ly + lhh); c.fill(); }
          if (foPx > 1) { c.beginPath(); c.moveTo(x0 + wd, ly); c.lineTo(x0 + wd - foPx, ly); c.lineTo(x0 + wd, ly + lhh); c.fill(); }
          if (sel && !k.mute) { c.fillStyle = "#fff"; [[x0 + 13 + fiPx], [x0 + wd - 13 - foPx]].forEach(function (h) { c.beginPath(); c.arc(h[0], ly + 7, 4, 0, 6.3); c.fill(); }); }
          c.globalAlpha = 1;
        });
      } else {
        stBlocks(t).forEach(function (bk) {
          var bx = bk.start * z - sx, bw = bk.len * z, on = SU.selBlk === bk.id && ST.sel === t.id; if (bx + bw < 0 || bx > W) return;
          c.fillStyle = t.color + (on ? "55" : "26"); c.fillRect(bx + 1, y + 3, bw - 2, lh - 6);
          c.strokeStyle = on ? "#fff" : t.color; c.lineWidth = on ? 2 : 1; c.strokeRect(bx + 1.5, y + 3.5, bw - 3, lh - 7);
        });
        var lo = 127, hi = 0; t.notes.forEach(function (n) { lo = Math.min(lo, n.m); hi = Math.max(hi, n.m); });
        var rng = Math.max(11, hi - lo), ph = lh - 14;
        c.fillStyle = t.color;
        t.notes.forEach(function (n) {
          var x0 = n.t * z - sx, wd = Math.max(2, n.d * z); if (x0 + wd < 0 || x0 > W) return;
          var ny = t.kind === "drums" ? y + 7 + (n.m / 7) * (ph - 4) : y + 7 + (1 - (n.m - lo) / rng) * (ph - 4);
          c.fillRect(x0, ny, wd, 3);
        });
      }
      c.restore();
    });
    var selT = stTrack(ST.sel);
    if (SU.tab === "auto" && selT) {
      var ai = ST.proj.tracks.indexOf(selT), ay = top + ai * lh - sy, A = ST_AUTO[SU.autoK || "vol"], pts = stAutoPts(selT, SU.autoK || "vol");
      if (pts && pts.length) {
        c.save(); c.beginPath(); c.rect(0, top, W, H - top); c.clip(); c.strokeStyle = "#FFD54A"; c.lineWidth = 2; c.beginPath();
        var yy = function (v) { return ay + 6 + (1 - (v - A.min) / (A.max - A.min)) * (lh - 12); };
        c.moveTo(0, yy(pts[0].v)); pts.forEach(function (q) { c.lineTo(q.t * z - sx, yy(q.v)); }); c.lineTo(W, yy(pts[pts.length - 1].v)); c.stroke();
        c.fillStyle = "#FFD54A"; pts.forEach(function (q) { c.beginPath(); c.arc(q.t * z - sx, yy(q.v), 3.5, 0, 6.3); c.fill(); }); c.restore();
      }
    }
    var lr = stLoopRange();
    c.fillStyle = "#101C17"; c.fillRect(0, 0, W, top);
    (ST.proj.marks || []).forEach(function (mk) { c.font = "bold 10px sans-serif"; c.fillStyle = "#F2B33D"; c.fillText(mk.name, mk.t * z - sx + 4, top - 3); });
    if (SU.secOn && SU.sec) { var s0 = SU.sec[0] * z - sx, sw = (SU.sec[1] - SU.sec[0]) * z; c.fillStyle = "rgba(120,180,255,0.45)"; c.fillRect(s0, 0, sw, top); c.fillStyle = "rgba(120,180,255,0.14)"; c.fillRect(s0, top, sw, H - top); }
    if (stPunchOk() || (ST.punch && ST.punchA != null)) { c.fillStyle = "rgba(229,72,77,0.28)"; c.fillRect(ST.punchA * z - sx, 0, (ST.punchB - ST.punchA) * z, top); c.fillStyle = "rgba(229,72,77,0.08)"; c.fillRect(ST.punchA * z - sx, top, (ST.punchB - ST.punchA) * z, H - top); c.fillStyle = "#E5484D"; c.fillRect(ST.punchA * z - sx, 0, 2, H); c.fillRect(ST.punchB * z - sx - 2, 0, 2, H); }
    if (lr) { c.fillStyle = "rgba(221,178,82,0.25)"; c.fillRect(lr[0] * z - sx, 0, (lr[1] - lr[0]) * z, top); c.fillStyle = "rgba(221,178,82,0.07)"; c.fillRect(lr[0] * z - sx, top, (lr[1] - lr[0]) * z, H - top); }
    c.fillStyle = "#9DB1A7"; c.font = "11px ui-monospace, monospace"; c.textBaseline = "middle";
    for (var b2 = Math.max(0, Math.floor(sx / z)); b2 <= Math.min(total, Math.ceil((sx + W) / z)); b2++) {
      var x2 = b2 * z - sx;
      if (b2 % stBpb() === 0) { c.fillRect(Math.round(x2), 6, 1, top - 6); c.fillText(String(b2 / stBpb() + 1), x2 + 4, 13); }
      else c.fillRect(Math.round(x2), top - 7, 1, 7);
    }
    var pos = ST.playing ? stPosNow() : ST.pos, px2 = pos * z - sx;
    if (pos >= 0 && px2 >= -2 && px2 <= W + 2) { c.fillStyle = "#FFD54A"; c.fillRect(px2 - 1, 0, 2, H); c.beginPath(); c.moveTo(px2 - 6, 0); c.lineTo(px2 + 6, 0); c.lineTo(px2, 9); c.fill(); }
  }
  /* when takes overlap they stack in lanes, active ones first */
  function sLanes(t) {
    var map = {}, ends = [];
    [t.clips.filter(function (c) { return !c.mute; }), t.clips.filter(function (c) { return c.mute; })].forEach(function (g) {
      g.sort(function (a, b) { return a.start - b.start; }).forEach(function (c) {
        var L = 0; while (ends[L] != null && ends[L] > c.start + 1e-6) L++;
        ends[L] = stClipEnd(c); map[c.id] = L;
      });
    });
    return { map: map, n: Math.max(1, ends.length) };
  }
  function sClipHit(t, ti, p) {
    var LN = sLanes(t), nL = LN.n, z = ST.zoom, spb = stSpb(), gap = (SU.lh - 8) / nL, best = null;
    t.clips.forEach(function (k) {
      var x0 = k.start * z - SU.scrollX, x1 = x0 + k.dur / spb * z, ly = 26 + ti * SU.lh - SU.scrollY + 4 + LN.map[k.id] * gap;
      if (p.y < ly || p.y > ly + gap || p.x < x0 - 4 || p.x > x1 + 4) return;
      var sel = SU.selClip === k.id, z2 = "B";
      if (sel && !k.mute && Math.abs(p.y - (ly + 7)) < 9 && Math.abs(p.x - (x0 + 13 + (k.fi || 0) / spb * z)) < 6) z2 = "FI";
      else if (sel && !k.mute && Math.abs(p.y - (ly + 7)) < 9 && Math.abs(p.x - (x1 - 13 - (k.fo || 0) / spb * z)) < 6) z2 = "FO";
      else if (Math.abs(p.x - x0) < 7 && x1 - x0 > 24) z2 = "L";
      else if (Math.abs(p.x - x1) < 7 && x1 - x0 > 24) z2 = "R";
      if (!best || (!k.mute && best.c.mute) || sel) best = { c: k, z: z2 };
    });
    return best;
  }
  function ABUF_SR(id) { var b = ST.abuf[id]; return b ? b.sampleRate : 44100; }
  function sTimelinePointer(cv) {
    var drag = null;
    function pt(e) { var r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
    function snapB(b) { return Math.round(b * 4) / 4; }
    cv.addEventListener("pointerdown", function (e) {
      var p = pt(e), z = ST.zoom, beat = (p.x + SU.scrollX) / z;
      cv.setPointerCapture(e.pointerId);
      if (p.y < 26) {
        if (SU.secOn) { var bar0 = Math.max(0, Math.min(ST.proj.bars - 1, Math.floor(beat / stBpb()))); drag = { k: "sec", a: bar0 }; SU.sec = [bar0 * stBpb(), bar0 * stBpb() + stBpb()]; sSectionBar(); sNeed(); }
        else if (e.altKey) { drag = { k: "punch", a: snapB(beat) }; ST.punchA = drag.a; ST.punchB = drag.a; ST.punch = true; sFlags(); }
        else if (e.shiftKey) { drag = { k: "loop", a: snapB(beat) }; ST.loopA = drag.a; ST.loopB = drag.a; ST.loop = true; }
        else { drag = { k: "seek" }; sSeek(Math.max(0, snapB(beat))); }
        return;
      }
      var i = Math.floor((p.y - 26 + SU.scrollY) / SU.lh), t = ST.proj.tracks[i];
      if (!t) return;
      if (ST.sel !== t.id) { ST.sel = t.id; sHeadsSel(); }
      if (t.kind === "audio") {
        var h = sClipHit(t, i, p);
        if (h) {
          var k = h.c, spb0 = stSpb(), before = stSnap(); SU.selClip = k.id; ST.sel = t.id;
          if (h.z === "L") drag = { k: "trimL", clip: k, b0: beat, s0: k.start, o0: k.off, d0: k.dur };
          else if (h.z === "R") drag = { k: "trimR", clip: k, b0: beat, d0: k.dur };
          else if (h.z === "FI") drag = { k: "fi", clip: k };
          else if (h.z === "FO") drag = { k: "fo", clip: k };
          else drag = { k: "clip", clip: k, dx: beat - k.start };
          drag.before = before; void spb0; sPanel(); sNeed(); return;
        }
        SU.selClip = null; sPanel(); sNeed(); return;
      }
      var hit = stBlocks(t).filter(function (b) { return beat >= b.start && beat < b.start + b.len; })[0];
      SU.selBlk = hit ? hit.id : null;
      SU.selClip = null; SU.tab = SU.tab === "mixer" || SU.tab === "fx" || SU.tab === "keys" || SU.tab === "rec" || SU.tab === "auto" || SU.tab === "pitch" || SU.tab === "chords" || SU.tab === "loops" ? SU.tab : "edit"; sPanel(); sNeed();
      drag = hit ? { k: "block", t: t, b: hit, off: beat - hit.start, before: stSnap() } : { k: "seek2", x: p.x };
    });
    cv.addEventListener("pointermove", function (e) {
      if (!drag && e.pointerType === "mouse") {
        var pp = pt(e), ii = Math.floor((pp.y - 26 + SU.scrollY) / SU.lh), tt = ST.proj.tracks[ii], hh = tt && tt.kind === "audio" && pp.y > 26 ? sClipHit(tt, ii, pp) : null;
        cv.style.cursor = hh ? (hh.z === "L" || hh.z === "R" ? "ew-resize" : hh.z === "FI" || hh.z === "FO" ? "pointer" : "grab") : "default";
      }
      if (!drag) return; var p = pt(e), beat = (p.x + SU.scrollX) / ST.zoom;
      if (drag.k === "sec") { var bn = Math.max(0, Math.min(ST.proj.bars - 1, Math.floor(beat / stBpb()))); SU.sec = [Math.min(drag.a, bn) * stBpb(), Math.max(drag.a, bn) * stBpb() + stBpb()]; sSectionBar(); sNeed(); }
      else if (drag.k === "block") {
        var to = Math.max(0, Math.round((beat - drag.off) / stBpb()) * stBpb());
        if (to + drag.b.len <= 512 && stBlockMove(drag.t, drag.b, to)) { if (to + drag.b.len > sBeats()) { ST.proj.bars = Math.ceil((to + drag.b.len) / stBpb()); sSize(); } sNeed(); }
      }
      else if (drag.k === "seek") sSeek(Math.max(0, snapB(beat)));
      else if (drag.k === "loop") { var b = snapB(beat); ST.loopA = Math.min(drag.a, b); ST.loopB = Math.max(drag.a, b); sNeed(); }
      else if (drag.k === "punch") { var pb = snapB(beat); ST.punchA = Math.min(drag.a, pb); ST.punchB = Math.max(drag.a, pb); sNeed(); }
      else if (drag.k === "clip") { drag.clip.start = Math.max(0, snapB(beat - drag.dx)); sNeed(); }
      else if (drag.k === "trimL") {
        var k = drag.clip, sp = stSpb(), d = Math.max(-drag.o0 / sp, Math.min((drag.d0 - 0.05) / sp, beat - drag.b0));
        k.start = Math.max(0, drag.s0 + d); d = k.start - drag.s0; k.off = drag.o0 + d * sp; k.dur = drag.d0 - d * sp; sNeed();
      } else if (drag.k === "trimR") {
        var k2 = drag.clip, sp2 = stSpb(), bf = ST.abuf[k2.buf]; k2.dur = Math.max(0.05, Math.min(bf ? bf.duration - k2.off : 1e9, drag.d0 + (beat - drag.b0) * sp2)); sNeed();
      } else if (drag.k === "fi") { var k3 = drag.clip; k3.fi = Math.max(0, Math.min(k3.dur * 0.9, (beat - k3.start - 13 / ST.zoom) * stSpb())); sNeed(); }
      else if (drag.k === "fo") { var k4 = drag.clip; k4.fo = Math.max(0, Math.min(k4.dur * 0.9, (stClipEnd(k4) - beat - 13 / ST.zoom) * stSpb())); sNeed(); }
    });
    cv.addEventListener("pointerup", function () { if (drag && drag.before) stCommit(drag.before); if (drag && drag.k !== "seek" && drag.k !== "seek2" && drag.k !== "loop" && drag.k !== "sec") { stChanged(); if (drag.k === "punch") { sFlags(); if (SU.tab === "rec") sPanel(); } else sPanel(true); } drag = null; });
    cv.addEventListener("dblclick", function () { SU.tab = "edit"; sView("edit"); });
    cv.addEventListener("pointercancel", function () { if (drag && drag.before) stCommit(drag.before); drag = null; });
    /* on touch screens a finger on the selected block moves it; anywhere else still scrolls */
    cv.addEventListener("touchstart", function (e) {
      var b = sBlockSel(), p = pt(e.touches[0]);
      if (SU.secOn && p.y < 26) { e.preventDefault(); return; }
      if (!b) return;
      var i = ST.proj.tracks.indexOf(stTrack(ST.sel)), y = 26 + i * SU.lh - SU.scrollY, beat = (p.x + SU.scrollX) / ST.zoom;
      if (p.y >= y && p.y < y + SU.lh && beat >= b.start && beat < b.start + b.len) e.preventDefault();
    }, { passive: false });
  }
  function sHeadsSel() { SU.el.querySelectorAll(".st-h").forEach(function (h, i) { h.classList.toggle("sel", ST.proj.tracks[i] && ST.proj.tracks[i].id === ST.sel); }); }
  function sSeek(b) {
    var was = ST.playing && !ST.rec;
    if (ST.playing && !ST.rec) { stStop(); ST.pos = b; stPlay(b); } else ST.pos = b;
    sNeed();
  }
  function sLoop() {
    cancelAnimationFrame(SU.raf);
    (function frame() {
      if (!SU.open) return;
      if (ST.playing || SU.need) {
        var pos = ST.playing ? stPosNow() : ST.pos;
        if (ST.playing) {
          var sc = sQ("#st-scroll"), px = pos * ST.zoom;
          if (px > SU.scrollX + sc.clientWidth - 60 || px < SU.scrollX) sc.scrollLeft = Math.max(0, px - 80);
        }
        sQ("#st-pos").textContent = sBeatTxt(pos); sQ("#st-time").textContent = sTimeTxt(pos);
        sDraw(); SU.need = false;
        if (SU.roll) sRollDraw();
      }
      sMeter();
      SU.raf = requestAnimationFrame(frame);
    })();
  }
  function sInMeter() {
    var cv = document.getElementById("st-inm"); if (!cv || !SU.open) return;
    var c = cv.getContext("2d"), W = cv.width, H = cv.height; c.clearRect(0, 0, W, H); c.fillStyle = "#16241F"; c.fillRect(0, 0, W, H);
    var pk = 0;
    if (ST.inp) { var d = SU.ibuf || (SU.ibuf = new Uint8Array(1024)); ST.inp.an.getByteTimeDomainData(d); for (var i = 0; i < d.length; i++) pk = Math.max(pk, Math.abs(d[i] - 128) / 128); }
    SU.ilev = Math.max(pk, (SU.ilev || 0) * 0.92); SU.ipk = Math.max(pk, (SU.ipk || 0) * 0.995);
    c.fillStyle = SU.ilev > 0.95 ? "#E8502B" : SU.ilev > 0.7 ? "#E69210" : "#4FD38A"; c.fillRect(0, 0, W * Math.min(1, SU.ilev), H);
    c.fillStyle = "#fff"; c.fillRect(Math.min(W - 2, W * SU.ipk), 0, 2, H);
    var h = document.getElementById("st-inh"); if (h && ST.inp) h.textContent = SU.ipk > 0.97 ? "Too loud: it is clipping. Lower the input gain or move back from the mic." : (SU.ipk < 0.05 ? "No sound yet. Speak or play." : "Level is good when the bar stays in the green and orange.");
  }
  function sMeter() {
    sInMeter();
    if (!ST.g) return;
    var cv = sQ("#st-meter"), c = cv.getContext("2d"), d = SU.mbuf || (SU.mbuf = new Uint8Array(ST.g.an.fftSize));
    ST.g.an.getByteTimeDomainData(d); var pk = 0; for (var i = 0; i < d.length; i++) pk = Math.max(pk, Math.abs(d[i] - 128) / 128);
    SU.mlev = Math.max(pk, (SU.mlev || 0) * 0.9);
    c.clearRect(0, 0, 60, 28); c.fillStyle = "#16241F"; c.fillRect(0, 10, 60, 8);
    c.fillStyle = SU.mlev > 0.95 ? "#E8502B" : SU.mlev > 0.7 ? "#E69210" : "#4FD38A"; c.fillRect(0, 10, 60 * Math.min(1, SU.mlev), 8);
  }

  /* ---------- bottom panel ---------- */
  function sPanel(light) {
    var p = sQ("#st-panel"); SU.roll = null; sFlags();
    if (light && SU.tab !== "mixer" && SU.tab !== "fx" && SU.tab !== "auto") return;
    if (p.querySelector(".st-kb .down")) stAllOff();
    p.innerHTML = "";
    sViewSync(); sBlockBar();
    var t = stTrack(ST.sel);
    if (SU.tab === "mixer") sMixer(p);
    else if (SU.tab === "fx") sFx(p, t);
    else if (SU.tab === "keys") sKeys(p, t);
    else if (SU.tab === "rec") sRecord(p, t);
    else if (SU.tab === "auto") sAuto(p, t);
    else if (SU.tab === "pitch") sPitch(p, t);
    else if (SU.tab === "chords") sChords(p, t);
    else if (SU.tab === "loops") sLoops(p, t);
    else if (!t) p.appendChild(sEl("p", "st-hint", "Add a track to start."));
    else if (t.kind === "audio") sClipTools(p, t);
    else if (t.kind === "drums" && sDrumMode() === "steps") { sSteps(p, t); sFeelBar(p, t); }
    else { if (t.kind === "drums") sDrumSwitch(p); if (t.kind === "sampler") sSamplerBar(p, t); sFeelBar(p, t); sRoll(p, t); }
  }
  function sSlider(label, val, min, max, step, on, fmt) {
    var w = sEl("label", "st-sl"), v = sEl("b", "", fmt ? fmt(val) : String(val)), i = sEl("input"); i.type = "range"; i.min = min; i.max = max; i.step = step; i.value = val;
    w.appendChild(sEl("span", "", label)); w.appendChild(i); w.appendChild(v);
    var before = null; /* the song as it was before this slider was touched, for undo */
    i.oninput = function () { if (before == null && ST.proj) before = stSnap(); v.textContent = fmt ? fmt(Number(i.value)) : i.value; on(Number(i.value), false); };
    i.onchange = function () { ST.pre = before; try { on(Number(i.value), true); } finally { ST.pre = null; before = null; } sFlags(); };
    return w;
  }
  function sFxTarget(sel) {
    var tg = SU.fxTarget;
    if (tg === "master") return { kind: "master" };
    var bus = tg && stBuses().filter(function (x) { return x.id === tg; })[0];
    return bus ? { kind: "bus", o: bus } : (sel ? { kind: "track", o: sel } : null);
  }
  function sOpenFx(target) { SU.fxTarget = target; SU.tab = "fx"; sView("mix"); }
  function sMixer(p) {
    var row = sEl("div", "st-mix"), buses = stBuses();
    function strip(t, isBus) {
      var s = sEl("div", "st-strip" + (!isBus && t.id === ST.sel ? " sel" : "") + (isBus ? " bus" : "")); s.style.setProperty("--tc", t.color);
      s.appendChild(sEl("b", "", t.name));
      var vol = sSlider("Volume", Math.round(t.vol * 100), 0, 100, 1, function (v, fin) { if (fin) stPush(); t.vol = v / 100; stFx(t); }, function (v) { return v + "%"; });
      var fr = sEl("div", "st-fader"), lvl = sEl("div", "st-lvl"); lvl.dataset.id = t.id; lvl.appendChild(sEl("i")); fr.appendChild(vol); fr.appendChild(lvl); s.appendChild(fr);
      if (!SU.metering) { SU.metering = true; requestAnimationFrame(sMeters); }
      var knobs = sEl("div", "st-knobs"); s.appendChild(knobs);
      knobs.appendChild(sKnob(sSlider("Pan", Math.round(t.pan * 100), -100, 100, 1, function (v, fin) { if (fin) stPush(); t.pan = v / 100; stFx(t); }, function (v) { return v === 0 ? "C" : (v < 0 ? "L" : "R") + Math.abs(v); })));
      knobs.appendChild(sKnob(sSlider("Reverb", t.fx.rev, 0, 1, 0.05, function (v, fin) { if (fin) stPush(); t.fx.rev = v; stFx(t); }, function (v) { return Math.round(v * 100) + "%"; })));
      knobs.appendChild(sKnob(sSlider("Echo", t.fx.dly, 0, 1, 0.05, function (v, fin) { if (fin) stPush(); t.fx.dly = v; stFx(t); }, function (v) { return Math.round(v * 100) + "%"; })));
      if (!isBus && buses.length) {
        var o = sEl("select"); o.setAttribute("aria-label", "Output of " + t.name);
        var m = sEl("option", "", "Out: Master"); m.value = ""; o.appendChild(m);
        buses.forEach(function (bb) { var x = sEl("option", "", "Out: " + bb.name); x.value = bb.id; o.appendChild(x); });
        o.value = t.out || ""; o.onchange = function () { stPush(); t.out = o.value || null; stReroute(t); stChanged(); }; s.appendChild(o);
      }
      var b = sEl("div", "st-sb");
      [["M", "mute"]].concat(isBus ? [] : [["S", "solo"]]).forEach(function (x) { var bt = sEl("button", "stb sm", x[0]); bt.setAttribute("aria-pressed", !!t[x[1]]); bt.onclick = function () { t[x[1]] = !t[x[1]]; stFxAll(); sHeads(); sPanel(true); bt.setAttribute("aria-pressed", !!t[x[1]]); stChanged(); }; b.appendChild(bt); });
      var fb = sEl("button", "stb sm wd", "FX" + ((t.fx.ins && t.fx.ins.length) ? " (" + t.fx.ins.length + ")" : "")); fb.onclick = function () { if (!isBus) { ST.sel = t.id; sSel(); } sOpenFx(isBus ? t.id : null); }; b.appendChild(fb);
      if (isBus) { var x = sEl("button", "stb sm", "\u2715"); x.title = "Delete group"; x.onclick = function () { stPush(); ST.proj.buses = buses.filter(function (q) { return q !== t; }); ST.proj.tracks.forEach(function (tt) { if (tt.out === t.id) tt.out = null; }); if (SU.fxTarget === t.id) SU.fxTarget = null; stRebuild(); stChanged(); sPanel(); }; b.appendChild(x); }
      s.insertBefore(b, s.children[1]);
      s.onclick = function (e) { if (!isBus && (e.target.tagName === "DIV" || e.target.tagName === "B")) { ST.sel = t.id; sSel(); } };
      return s;
    }
    ST.proj.tracks.forEach(function (t) { row.appendChild(strip(t, false)); });
    buses.forEach(function (bb) { row.appendChild(strip(bb, true)); });
    var add = sEl("button", "st-add st-addbus", "+ Group bus"); add.title = "Send several tracks through one shared channel (for example all drums)";
    add.onclick = function () { stPush(); var n = buses.length + 1; buses.push({ id: stId(), kind: "bus", name: "Group " + n, color: ST_COL[(ST.proj.tracks.length + n + 3) % ST_COL.length], vol: 0.8, pan: 0, mute: false, solo: false, fx: { hp: 20, eq: [0, 0, 0], comp: 0, rev: 0, dly: 0, dlyT: 0.5, ins: [] } }); stRebuild(); stChanged(); sPanel(); };
    row.appendChild(add);
    var m = sEl("div", "st-strip master"); m.appendChild(sEl("b", "", "Master"));
    m.appendChild(sSlider("Volume", Math.round(ST.proj.master * 100), 0, 100, 1, function (v, fin) { ST.proj.master = v / 100; if (ST.g) ST.g.master.gain.value = ST.proj.master; if (fin) { stPush(); if (ST.g) stMasterSet(ST.g); } }, function (v) { return v + "%"; }));
    var mb = sEl("button", "stb sm wd", "Master FX"); mb.onclick = function () { sOpenFx("master"); }; m.appendChild(mb);
    row.appendChild(m); p.appendChild(row);
  }
  function sFmt(u) {
    return u === "%" ? function (v) { return Math.round(v * 100) + "%"; } : u === "dB" ? function (v) { return (v > 0 ? "+" : "") + v + " dB"; } : u === "x" ? function (v) { return v + ":1"; } : function (v) { return v + " " + u; };
  }
  function sFx(p, t) {
    var tgt = sFxTarget(t);
    var top = sEl("div", "st-rbar"), tsel = sEl("select"); tsel.setAttribute("aria-label", "Edit effects of");
    ST.proj.tracks.forEach(function (x) { var o = sEl("option", "", x.name); o.value = "t:" + x.id; tsel.appendChild(o); });
    stBuses().forEach(function (x) { var o = sEl("option", "", x.name + " (group)"); o.value = "b:" + x.id; tsel.appendChild(o); });
    var om = sEl("option", "", "Master (whole song)"); om.value = "master"; tsel.appendChild(om);
    tsel.value = !tgt ? "master" : tgt.kind === "master" ? "master" : tgt.kind === "bus" ? "b:" + tgt.o.id : "t:" + tgt.o.id;
    tsel.onchange = function () { var v = tsel.value; if (v === "master") SU.fxTarget = "master"; else if (v.indexOf("b:") === 0) SU.fxTarget = v.slice(2); else { SU.fxTarget = null; ST.sel = v.slice(2); sSel(); } sPanel(); };
    top.appendChild(sEl("span", "st-f", "Editing")); top.appendChild(tsel); p.appendChild(top);
    if (!tgt) { p.appendChild(sEl("p", "st-hint", "Select a track.")); return; }
    if (tgt.kind === "master") { sMasterFx(p); return; }
    var o = tgt.o, f = o.fx, box = sEl("div", "st-fx");
    var pre = sEl("div", "st-pre"); pre.appendChild(sEl("span", "", "Presets"));
    Object.keys(ST_PRESETS).forEach(function (k) { var b = sEl("button", "chip small", k); b.onclick = function () { stPush(); var s = ST_PRESETS[k]; f.hp = s.hp; f.eq = s.eq.slice(); f.comp = s.comp; f.rev = s.rev; f.dly = s.dly; stFx(o); sPanel(); stChanged(); }; pre.appendChild(b); });
    box.appendChild(pre);
    var g = sEl("div", "st-fxg");
    var db = function (v) { return (v > 0 ? "+" : "") + v + " dB"; }, pc = function (v) { return Math.round(v * 100) + "%"; };
    g.appendChild(sSlider("Low cut", f.hp, 20, 600, 5, function (v, fin) { if (fin) stPush(); f.hp = v; stFx(o); }, function (v) { return v + " Hz"; }));
    g.appendChild(sSlider("Bass", f.eq[0], -12, 12, 1, function (v, fin) { if (fin) stPush(); f.eq[0] = v; stFx(o); }, db));
    g.appendChild(sSlider("Mid", f.eq[1], -12, 12, 1, function (v, fin) { if (fin) stPush(); f.eq[1] = v; stFx(o); }, db));
    g.appendChild(sSlider("Treble", f.eq[2], -12, 12, 1, function (v, fin) { if (fin) stPush(); f.eq[2] = v; stFx(o); }, db));
    g.appendChild(sSlider("Compressor", f.comp, 0, 1, 0.05, function (v, fin) { if (fin) stPush(); f.comp = v; stFx(o); }, pc));
    g.appendChild(sSlider("Reverb send", f.rev, 0, 1, 0.05, function (v, fin) { if (fin) stPush(); f.rev = v; stFx(o); }, pc));
    g.appendChild(sSlider("Echo send", f.dly, 0, 1, 0.05, function (v, fin) { if (fin) stPush(); f.dly = v; stFx(o); }, pc));
    var dt = sEl("label", "st-sl"); dt.appendChild(sEl("span", "", "Echo time"));
    var sel = sEl("select"); [[0.25, "1/16"], [0.5, "1/8"], [0.75, "Dotted 1/8"], [1, "1/4"]].forEach(function (x) { var op = sEl("option", "", x[1]); op.value = x[0]; sel.appendChild(op); });
    sel.value = String(f.dlyT || 0.5); sel.onchange = function () { stPush(); f.dlyT = Number(sel.value); stFx(o); };
    dt.appendChild(sel); g.appendChild(dt);
    box.appendChild(g); p.appendChild(box);
    sInserts(p, o);
  }
  /* the effects chain: processed top to bottom */
  function sInserts(p, o) {
    var f = o.fx; if (!f.ins) f.ins = [];
    var sec = sEl("div", "st-tools st-chain"); sec.appendChild(sEl("h4", "", "Effects chain (top to bottom)"));
    var bar = sEl("div", "row"), add = sEl("select"); add.setAttribute("aria-label", "Add an effect");
    var o0 = sEl("option", "", "+ Add effect"); o0.value = ""; add.appendChild(o0);
    Object.keys(ST_FX).forEach(function (k) { var op = sEl("option", "", ST_FX[k].n); op.value = k; add.appendChild(op); });
    add.onchange = function () { if (!add.value) return; stPush(); stAddIns(o, add.value); stInsRewire(o); stChanged(); sPanel(); };
    bar.appendChild(add);
    Object.keys(ST_CHAINS).forEach(function (k) { var b = sEl("button", "chip small", k); b.onclick = function () { stPush(); f.ins = []; ST_CHAINS[k].forEach(function (x) { stAddIns(o, x[0], x[1]); }); stInsRewire(o); stChanged(); sPanel(); }; bar.appendChild(b); });
    sec.appendChild(bar);
    if (!f.ins.length) sec.appendChild(sEl("p", "st-hint", "No effects yet. Add a compressor, de-esser, chorus, distortion and more, or pick a ready-made chain."));
    f.ins.forEach(function (e, idx) {
      var d = ST_FX[e.type]; if (!d) return;
      var card = sEl("div", "st-ins" + (e.on === false ? " off" : "")), head = sEl("div", "st-ins-h");
      head.appendChild(sEl("b", "", d.n));
      function btn(label, title, fn) { var b = sEl("button", "stb sm", label); b.title = title; b.setAttribute("aria-label", title); b.onclick = fn; head.appendChild(b); return b; }
      var on = btn(e.on === false ? "Off" : "On", "Switch on or off", function () { stPush(); e.on = e.on === false; stInsRewire(o); stChanged(); sPanel(); }); on.setAttribute("aria-pressed", e.on !== false);
      btn("\u2191", "Move up", function () { if (idx < 1) return; stPush(); f.ins.splice(idx - 1, 0, f.ins.splice(idx, 1)[0]); stInsRewire(o); stChanged(); sPanel(); });
      btn("\u2193", "Move down", function () { if (idx >= f.ins.length - 1) return; stPush(); f.ins.splice(idx + 1, 0, f.ins.splice(idx, 1)[0]); stInsRewire(o); stChanged(); sPanel(); });
      btn("\u2715", "Remove", function () { stPush(); f.ins.splice(idx, 1); stInsRewire(o); stChanged(); sPanel(); });
      card.appendChild(head);
      var grid = sEl("div", "st-fxg"), vals = stFxVals(e);
      d.params.forEach(function (q) {
        grid.appendChild(sSlider(q[1], vals[q[0]], q[2], q[3], q[4], function (v, fin) { if (fin) stPush(); if (!e.p) e.p = {}; e.p[q[0]] = v; stInsSet(o, e); if (fin) stChanged(); }, sFmt(q[5])));
      });
      card.appendChild(grid); sec.appendChild(card);
    });
    p.appendChild(sec);
  }
  var ST_MASTERS = { "Flat": { eq: [0, 0, 0], comp: 0, ceil: -3 }, "Warm": { eq: [3, -1, -2], comp: 0.3, ceil: -3 }, "Bright": { eq: [-1, 1, 4], comp: 0.3, ceil: -3 }, "Loud and punchy": { eq: [2, 0, 2], comp: 0.7, ceil: -1.5 } };
  function sMasterFx(p) {
    var m = stMfx(), box = sEl("div", "st-fx"), pc = function (v) { return Math.round(v * 100) + "%"; }, db = function (v) { return (v > 0 ? "+" : "") + v + " dB"; };
    function up(fin) { if (ST.g) stMasterSet(ST.g); if (fin) stChanged(); }
    var pre = sEl("div", "st-pre"); pre.appendChild(sEl("span", "", "Mastering"));
    Object.keys(ST_MASTERS).forEach(function (k) { var b = sEl("button", "chip small", k); b.onclick = function () { stPush(); var s2 = ST_MASTERS[k]; m.eq = s2.eq.slice(); m.comp = s2.comp; m.ceil = s2.ceil; up(true); sPanel(); }; pre.appendChild(b); });
    box.appendChild(pre);
    var g = sEl("div", "st-fxg");
    g.appendChild(sSlider("Bass", m.eq[0], -12, 12, 1, function (v, fin) { if (fin) stPush(); m.eq[0] = v; up(fin); }, db));
    g.appendChild(sSlider("Mid", m.eq[1], -12, 12, 1, function (v, fin) { if (fin) stPush(); m.eq[1] = v; up(fin); }, db));
    g.appendChild(sSlider("Treble", m.eq[2], -12, 12, 1, function (v, fin) { if (fin) stPush(); m.eq[2] = v; up(fin); }, db));
    g.appendChild(sSlider("Glue compressor", m.comp, 0, 1, 0.05, function (v, fin) { if (fin) stPush(); m.comp = v; up(fin); }, pc));
    g.appendChild(sSlider("Limiter ceiling", m.ceil, -12, 0, 0.5, function (v, fin) { if (fin) stPush(); m.ceil = v; up(fin); }, db));
    g.appendChild(sSlider("Echo repeats", m.fb, 0, 0.85, 0.05, function (v, fin) { if (fin) stPush(); m.fb = v; up(fin); }, pc));
    g.appendChild(sSlider("Reverb size", m.size, 0.5, 2, 0.1, function (v, fin) { if (fin) stPush(); m.size = v; if (fin) up(true); }, function (v) { return v.toFixed(1) + "x"; }));
    box.appendChild(g);
    var rr = sEl("div", "st-pre"); rr.appendChild(sEl("span", "", "Reverb room"));
    Object.keys(ST_ROOMS).forEach(function (k) { var b = sEl("button", "chip small" + (m.room === k ? " on" : ""), ST_ROOMS[k].n); b.onclick = function () { stPush(); m.room = k; up(true); sPanel(); }; rr.appendChild(b); });
    box.appendChild(rr);
    var chk = sEl("div", "st-tools"); chk.appendChild(sEl("h4", "", "Check the final level"));
    chk.appendChild(sEl("p", "st-hint", "Renders the whole song and tells you how loud it is. Peak should stay below 0 dB. Streaming songs usually sit around -14 dB average level."));
    var out = sEl("p", "st-hint"), cb = sEl("button", "cta", "Measure my song");
    cb.onclick = function () { out.textContent = "Measuring..."; setTimeout(function () { stRender().then(function (b) { var r = stMeasure(b); out.innerHTML = "Peak <b>" + r.peak.toFixed(1) + " dB</b>, average level <b>" + r.rms.toFixed(1) + " dB</b>. " + (r.peak > -0.2 ? "Very hot: lower the master volume." : r.rms > -9 ? "Loud: may sound squashed." : r.rms < -22 ? "Quiet: raise the master or the compressor." : "Good level."); }); }, 30); };
    chk.appendChild(cb); chk.appendChild(out); box.appendChild(chk);
    p.appendChild(box);
  }

  /* ---------- audio clip tools: tune, clean up, split ---------- */
  function sClip() { var t = stTrack(ST.sel); if (!t || t.kind !== "audio") return null; return t.clips.filter(function (c) { return c.id === SU.selClip; })[0] || null; }
  function sClipTools(p, t) {
    var box = sEl("div", "st-clip"), k = sClip();
    if (!t.clips.length) {
      box.appendChild(sEl("p", "st-hint", "This audio track is empty. Press the red <b>R</b> on the track, then the record button to sing or play into your microphone, or bring in a file."));
      var b = sEl("button", "chip", "Import an audio file"); b.onclick = sImport; box.appendChild(b); p.appendChild(box); return;
    }
    if (!k) { box.appendChild(sEl("p", "st-hint", "Click a recording on the timeline to edit it. Drag it to move it.")); p.appendChild(box); return; }
    var busy = sEl("div", "st-busy"); busy.hidden = true; box.appendChild(busy);
    function run(label, fn) {
      busy.hidden = false; busy.textContent = label + "...";
      setTimeout(function () {
        try { stPush(); var b = ST.abuf[k.buf], o0 = k.off, d0 = k.dur; if (!k.orig) k.orig = k.buf; var nb = fn(b); stReplaceBuf(k, nb); if (label === "Reversing") k.off = Math.max(0, b.duration - o0 - d0); SU.peaks = {}; } catch (e) { sToast("That did not work on this recording."); }
        busy.hidden = true; sNeed(); sPanel();
      }, 30);
    }
    var tune = sEl("div", "st-tune"); tune.appendChild(sEl("h4", "", "Auto-tune"));
    tune.appendChild(sEl("p", "st-hint", "Moves a sung or played note to the nearest note of the song's key (" + ST_NOTE[ST.proj.key] + " " + ST.proj.scale + "). Works best on one clear voice with no band behind it."));
    var o = { speed: SU.tuneSpeed == null ? 0.5 : SU.tuneSpeed, strength: SU.tuneStrength == null ? 1 : SU.tuneStrength };
    tune.appendChild(sSlider("Style", Math.round(o.speed * 100), 0, 100, 1, function (v) { SU.tuneSpeed = v / 100; o.speed = v / 100; }, function (v) { return v < 25 ? "Robotic" : v > 75 ? "Natural" : "Medium"; }));
    tune.appendChild(sSlider("Strength", Math.round(o.strength * 100), 10, 100, 1, function (v) { SU.tuneStrength = v / 100; o.strength = v / 100; }, function (v) { return v + "%"; }));
    var row = sEl("div", "row"), go = sEl("button", "cta", "Tune this recording"), rv = sEl("button", "chip", "Undo tuning");
    go.onclick = function () { run("Tuning", function (b) { return stAutoTune(b, { key: ST.proj.key, scale: ST.proj.scale, speed: o.speed, strength: o.strength }); }); };
    rv.onclick = function () { if (k.orig && ST.abuf[k.orig]) { stPush(); var same = ST.abuf[k.orig].length === ST.abuf[k.buf].length; k.buf = k.orig; if (!same) { k.dur = ST.abuf[k.buf].duration; k.off = 0; } SU.peaks = {}; sNeed(); sPanel(); } };
    row.appendChild(go); row.appendChild(rv); tune.appendChild(row);
    var pr = sEl("div", "row"), ph = sEl("button", "chip small", "Hear original"), pt = sEl("button", "chip small", "Hear tuned (preview)"), ps = sEl("button", "chip small", "Stop");
    ph.onclick = function () { sPlayBuf(ST.abuf[k.buf], k.off, k.dur); };
    pt.onclick = function () {
      pt.textContent = "Tuning..."; var key = JSON.stringify([k.buf, o]);
      setTimeout(function () { try { if (!SU.tp || SU.tp.key !== key) SU.tp = { key: key, buf: stAutoTune(ST.abuf[k.buf], { key: ST.proj.key, scale: ST.proj.scale, speed: o.speed, strength: o.strength }) }; sPlayBuf(SU.tp.buf, k.off, k.dur); } catch (e) { sToast("Could not preview this recording."); } pt.textContent = "Hear tuned (preview)"; }, 20);
    };
    ps.onclick = sPrevStop; pr.appendChild(ph); pr.appendChild(pt); pr.appendChild(ps); tune.appendChild(pr);
    tune.appendChild(sEl("p", "st-hint", "For control over each note, use the <b>Voice</b> tab."));
    box.appendChild(tune);
    var tools = sEl("div", "st-tools"); tools.appendChild(sEl("h4", "", "Clean up"));
    var r2 = sEl("div", "row");
    [["Normalize", function () { run("Normalizing", stNormalize); }], ["Reverse", function () { run("Reversing", stReverse); }],
     ["Remove background noise", function () { run("Cleaning", function (b) { return stGate(b, -46); }); }],
     ["Split at playhead", function () {
       var sp = stPosNow(); stPush(); var c2 = stSplitClip(t, k, sp);
       if (!c2) { ST.undo.pop(); sToast("Move the playhead inside the recording first."); return; }
       SU.selClip = c2.id; sNeed(); sPanel();
     }],
     ["Copy", function () { stPush(); var c2 = { id: stId(), buf: k.buf, start: k.start + k.dur / stSpb(), off: k.off, dur: k.dur, gain: k.gain, orig: k.orig, st: k.st && Object.assign({}, k.st) }; t.clips.push(c2); SU.selClip = c2.id; sNeed(); sPanel(); }],
     ["Delete", function () { stPush(); t.clips.splice(t.clips.indexOf(k), 1); SU.selClip = null; sNeed(); sPanel(); }]
    ].forEach(function (x) { var b = sEl("button", "chip small", x[0]); b.onclick = x[1]; r2.appendChild(b); });
    tools.appendChild(r2);
    tools.appendChild(sSlider("Clip volume", Math.round((k.gain == null ? 1 : k.gain) * 100), 0, 200, 1, function (v, fin) { if (fin) stPush(); k.gain = v / 100; }, function (v) { return v + "%"; }));
    box.appendChild(tools);
    var ed = sEl("div", "st-tools"); ed.appendChild(sEl("h4", "", "Edges, fades and takes"));
    ed.appendChild(sEl("p", "st-hint", "Drag the edges of a clip on the timeline to trim it. Drag the white dots to set fades. Recording over a clip keeps the older take underneath (muted): pick the best parts of each take."));
    ed.appendChild(sSlider("Fade in", Math.round((k.fi || 0) * 100), 0, 200, 1, function (v, fin) { if (fin) stPush(); k.fi = v / 100; sNeed(); }, function (v) { return (v / 100).toFixed(2) + " s"; }));
    ed.appendChild(sSlider("Fade out", Math.round((k.fo || 0) * 100), 0, 200, 1, function (v, fin) { if (fin) stPush(); k.fo = v / 100; sNeed(); }, function (v) { return (v / 100).toFixed(2) + " s"; }));
    var r3 = sEl("div", "row");
    var overl = t.clips.some(function (o) { return o !== k && stClipEnd(o) > k.start + 1e-6 && o.start < stClipEnd(k) - 1e-6; });
    [["Crossfade with neighbour", function () { stPush(); if (stCrossfade(t, k)) { sNeed(); sPanel(); sToast("Crossfade made."); } else { ST.undo.pop(); sToast("Overlap this clip with another one first."); } }, true],
     [k.mute ? "Use this take" : "Mute this take", function () { stPush(); if (k.mute) stPromote(t, k); else k.mute = true; sNeed(); sPanel(); }, true],
     ["Make active over this range", function () { stPush(); stPromote(t, k); sNeed(); sPanel(); }, overl && !k.mute],
     ["Remove muted takes", function () { stPush(); t.clips = t.clips.filter(function (o) { return !o.mute; }); SU.selClip = k.mute ? null : k.id; sNeed(); sPanel(); }, t.clips.some(function (o) { return o.mute; })]
    ].forEach(function (x) { if (!x[2]) return; var b = sEl("button", "chip small", x[0]); b.onclick = x[1]; r3.appendChild(b); });
    ed.appendChild(r3); box.appendChild(ed); p.appendChild(box);
  }

  /* ---------- listening to a recording before changing it ---------- */
  function sPrevStop() { if (SU.psrc) { try { SU.psrc.stop(); } catch (e) {} SU.psrc = null; } }
  function sPlayBuf(buf, off, dur) {
    if (!buf) return; sPrevStop(); if (ST.playing) stStop(true);
    stEnsure(); var s2 = ctx.createBufferSource(), g = ctx.createGain(); s2.buffer = buf; g.gain.value = 0.9; s2.connect(g); g.connect(ctx.destination);
    s2.start(0, Math.min(off || 0, buf.duration - 0.01), Math.max(0.05, dur || buf.duration)); SU.psrc = s2; s2.onended = function () { if (SU.psrc === s2) SU.psrc = null; };
  }

  /* ---------- voice tab: note-by-note pitch editor, doubles, harmonies, voice character ---------- */
  var SP_KW = 46, SP_TOP = 16, SP_RH = 16;
  function sPitchData(k) {
    if (SU.pa && SU.pa.buf === k.buf) return SU.pa;
    var an = stAnalyze(ST.abuf[k.buf]), segs = stSegments(an), lo = 127, hi = 0;
    segs.forEach(function (g) { lo = Math.min(lo, g.med); hi = Math.max(hi, g.med); });
    if (!segs.length) { lo = 55; hi = 72; }
    SU.pa = { buf: k.buf, an: an, segs: segs, lo: Math.floor(lo) - 4, hi: Math.ceil(hi) + 4, sel: null, flat: 0.7, speed: 30, snap: true, pz: 110 };
    return SU.pa;
  }
  function sPitch(p, t) {
    if (!t || t.kind !== "audio") { p.appendChild(sEl("p", "st-hint", "Select an audio track with a recording (a voice or any single melody) to correct its pitch note by note.")); return; }
    var k = sClip();
    if (!k) { p.appendChild(sEl("p", "st-hint", "Click a recording on the timeline, then open this tab. Every sung note is found automatically and shown here.")); return; }
    var busy = sEl("div", "st-busy", "Listening to the recording..."); p.appendChild(busy);
    setTimeout(function () {
      var D; try { D = sPitchData(k); } catch (e) { busy.textContent = "This recording could not be analysed."; return; }
      busy.remove();
      sPitchUI(p, t, k, D);
    }, 20);
  }
  function sPitchUI(p, t, k, D) {
    SU.roll = null;
    var bar = sEl("div", "st-rbar");
    function act(label, fn, cls) { var b = sEl("button", "chip small" + (cls ? " " + cls : ""), label); b.onclick = fn; bar.appendChild(b); return b; }
    var key = ST.proj.key, scale = ST.proj.scale;
    function drawAll() { sPitchDraw(); }
    act("Snap all to key", function () { D.segs.forEach(function (g) { g.tgt = stNearestNote(g.med, key, scale); }); drawAll(); });
    act("Snap selected", function () { if (D.sel) { D.sel.tgt = stNearestNote(D.sel.med, key, scale); drawAll(); } });
    act("\u2212 semitone", function () { if (D.sel) { D.sel.tgt -= 1; drawAll(); } });
    act("+ semitone", function () { if (D.sel) { D.sel.tgt += 1; drawAll(); } });
    act("Reset all", function () { D.segs.forEach(function (g) { g.tgt = g.med; }); drawAll(); });
    var sn = act(D.snap ? "Snap to key: on" : "Snap to key: off", function () { D.snap = !D.snap; sn.textContent = D.snap ? "Snap to key: on" : "Snap to key: off"; sn.classList.toggle("on", D.snap); }, D.snap ? "on" : "");
    p.appendChild(bar);
    p.appendChild(sEl("p", "st-hint", "Each block is a sung note. The <b>outline</b> is how it was sung and the <b>solid block</b> is where it will go. Drag a block up or down. Double-click a block to reset it."));
    var sl = sEl("div", "st-fxg");
    sl.appendChild(sSlider("Straighten wobble", Math.round(D.flat * 100), 0, 100, 1, function (v) { D.flat = v / 100; drawAll(); }, function (v) { return v < 30 ? v + "% (keeps vibrato)" : v + "%"; }));
    sl.appendChild(sSlider("Glide time", D.speed, 5, 250, 5, function (v) { D.speed = v; drawAll(); }, function (v) { return v + " ms"; }));
    p.appendChild(sl);
    var wrap = sEl("div", "st-rwrap"), scr = sEl("div", "st-rscroll st-pscroll"), gh = sEl("div", "st-ghost"), cv = sEl("canvas");
    scr.appendChild(gh); scr.appendChild(cv); wrap.appendChild(scr); p.appendChild(wrap);
    var rows = D.hi - D.lo + 1, dur = ST.abuf[k.buf].duration;
    SU.pe = { cv: cv, scr: scr, gh: gh, sx: 0, sy: 0, D: D, k: k };
    function size() {
      var dpr = window.devicePixelRatio || 1, w = scr.clientWidth, h = scr.clientHeight;
      gh.style.width = (SP_KW + dur * D.pz + 60) + "px"; gh.style.height = (SP_TOP + rows * SP_RH + 8) + "px";
      cv.style.width = w + "px"; cv.style.height = h + "px"; cv.width = Math.floor(w * dpr); cv.height = Math.floor(h * dpr); sPitchDraw();
    }
    scr.addEventListener("scroll", function () { SU.pe.sx = scr.scrollLeft; SU.pe.sy = scr.scrollTop; sPitchDraw(); });
    setTimeout(function () { size(); scr.scrollLeft = 0; var mid = D.segs.length ? D.segs.reduce(function (a, g) { return a + g.med; }, 0) / D.segs.length : 62; scr.scrollTop = Math.max(0, (D.hi - mid) * SP_RH - scr.clientHeight / 2 + SP_TOP); SU.pe.sy = scr.scrollTop; sPitchDraw(); }, 0);
    sPitchPointer(cv);
    var row = sEl("div", "row"), hearO = sEl("button", "chip small", "Hear original"), hearC = sEl("button", "chip small", "Hear corrected"), stp = sEl("button", "chip small", "Stop"), ap = sEl("button", "cta", "Apply to recording");
    function corrected() { return stPsola(D.an, stSegShift(D.an, D.segs, D.flat, D.speed), 1); }
    hearO.onclick = function () { sPlayBuf(ST.abuf[k.buf], k.off, k.dur); };
    hearC.onclick = function () { hearC.textContent = "Working..."; setTimeout(function () { try { sPlayBuf(corrected(), k.off, k.dur); } catch (e) { sToast("Could not preview."); } hearC.textContent = "Hear corrected"; }, 20); };
    stp.onclick = sPrevStop;
    ap.onclick = function () { ap.textContent = "Applying..."; setTimeout(function () { try { stPush(); if (!k.orig) k.orig = k.buf; stReplaceBuf(k, corrected()); SU.peaks = {}; SU.pa = null; SU.tp = null; sNeed(); sToast("Pitch corrected. Undo brings the original back."); } catch (e) { sToast("That did not work on this recording."); } sPanel(); }, 30); };
    row.appendChild(hearO); row.appendChild(hearC); row.appendChild(stp); row.appendChild(ap); p.appendChild(row);
    sVoiceFx(p, t, k, D);
  }
  function sNewVoiceTrack(src, label, buf, pan, vol, nudgeSec) {
    var nt = stNewTrack("audio"), id = stId(); nt.name = label; nt.pan = pan; nt.vol = vol; nt.fx.rev = Math.max(nt.fx.rev, 0.1); ST.abuf[id] = buf;
    nt.clips.push({ id: stId(), buf: id, start: src.start + (nudgeSec || 0) * ST.proj.bpm / 60, off: src.off, dur: Math.min(src.dur, buf.duration - src.off), gain: 1, fi: src.fi || 0, fo: src.fo || 0 });
    ST.proj.tracks.push(nt); return nt;
  }
  function sVoiceFx(p, t, k, D) {
    var box = sEl("div", "st-tools"); box.appendChild(sEl("h4", "", "Voice extras"));
    box.appendChild(sEl("p", "st-hint", "These make new tracks from this recording and leave it untouched."));
    var busy = sEl("div", "st-busy"); busy.hidden = true; box.appendChild(busy);
    function work(label, fn) { busy.hidden = false; busy.textContent = label + "..."; setTimeout(function () { try { stPush(); fn(); stRebuild(); stChanged(); sHeads(); sSize(); sNeed(); } catch (e) { sToast("That did not work on this recording."); } busy.hidden = true; sPanel(); }, 30); }
    var r1 = sEl("div", "row"), dbl = sEl("button", "chip", "Thicken with doubles");
    dbl.title = "Two copies, slightly out of tune and time, panned left and right";
    dbl.onclick = function () { work("Making doubles", function () { sNewVoiceTrack(k, t.name + " double L", stDouble(D.an, 1, 1.3), -0.7, 0.45, 0.014); sNewVoiceTrack(k, t.name + " double R", stDouble(D.an, -1, 2.1), 0.7, 0.45, 0.022); }); };
    r1.appendChild(dbl); box.appendChild(r1);
    var r2 = sEl("div", "row"), hs = sEl("select"), HM = [["3rd above", 2, 0.4], ["3rd below", -2, -0.4], ["5th above", 4, 0.5], ["5th below", -4, -0.5], ["Octave up", 7, 0.3], ["Octave down", -7, -0.3]];
    hs.setAttribute("aria-label", "Harmony interval"); HM.forEach(function (x, i) { var o = sEl("option", "", x[0]); o.value = i; hs.appendChild(o); });
    var hb = sEl("button", "chip", "Add harmony track");
    hb.onclick = function () { var h = HM[Number(hs.value)]; work("Making harmony", function () { sNewVoiceTrack(k, t.name + " harmony (" + h[0] + ")", stHarmony(ST.abuf[k.buf], D.an, D.segs, h[1], ST.proj.key, ST.proj.scale), h[2], 0.55, 0); }); };
    r2.appendChild(sEl("span", "st-f", "Harmony")); r2.appendChild(hs); r2.appendChild(hb); box.appendChild(r2);
    box.appendChild(sEl("p", "st-hint", "Harmonies follow the song key (" + ST_NOTE[ST.proj.key] + " " + ST.proj.scale + ") note by note. Set the key at the top first. They work best on a clean, single voice."));
    var fv = 0, r3 = sEl("div", "row");
    r3.appendChild(sSlider("Voice character", 0, -4, 4, 1, function (v) { fv = v; }, function (v) { return v === 0 ? "Natural" : v < 0 ? "Deeper " + v : "Brighter +" + v; }));
    var fb = sEl("button", "chip", "Apply voice character");
    fb.onclick = function () { if (!fv) return; busy.hidden = false; busy.textContent = "Changing voice..."; setTimeout(function () { try { stPush(); if (!k.orig) k.orig = k.buf; stReplaceBuf(k, stFormantShift(ST.abuf[k.buf], fv)); SU.peaks = {}; SU.pa = null; sNeed(); } catch (e) { sToast("That did not work on this recording."); } busy.hidden = true; sPanel(); }, 30); };
    r3.appendChild(fb); box.appendChild(r3);
    p.appendChild(box);
  }
  function sPitchY(m) { var P = SU.pe; return SP_TOP + (P.D.hi - m) * SP_RH - P.sy + SP_RH / 2; }
  function sPitchDraw() {
    var P = SU.pe; if (!P || !P.cv.isConnected) return;
    var D = P.D, c = P.cv.getContext("2d"), dpr = window.devicePixelRatio || 1, W = P.cv.width / dpr, H = P.cv.height / dpr, pz = D.pz, sx = P.sx, an = D.an, fd = an.hop / an.sr, k = P.k;
    var pcs = ST_SCALES[ST.proj.scale] || ST_SCALES.chromatic, key = ST.proj.key, black = [1, 3, 6, 8, 10];
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.fillStyle = "#0B1411"; c.fillRect(0, 0, W, H);
    for (var m = D.hi; m >= D.lo; m--) {
      var y = SP_TOP + (D.hi - m) * SP_RH - P.sy; if (y + SP_RH < SP_TOP || y > H) continue;
      var pc = ((m % 12) + 12) % 12, ins = pcs.indexOf(((m - key) % 12 + 12) % 12) >= 0;
      c.fillStyle = ins ? (black.indexOf(pc) >= 0 ? "#142a22" : "#17332a") : (black.indexOf(pc) >= 0 ? "#0a100e" : "#0d1613"); c.fillRect(SP_KW, y, W - SP_KW, SP_RH - 1);
    }
    var dur = an.N / an.sr;
    c.fillStyle = "rgba(0,0,0,0.5)"; c.fillRect(SP_KW, SP_TOP, Math.max(0, k.off * pz - sx), H); var ex = SP_KW + (k.off + k.dur) * pz - sx; if (ex < W) c.fillRect(Math.max(SP_KW, ex), SP_TOP, W, H);
    c.font = "10px ui-monospace, monospace";
    for (var s2 = 0; s2 <= Math.ceil(dur); s2++) { var gx = SP_KW + s2 * pz - sx; if (gx < SP_KW || gx > W) continue; c.fillStyle = "rgba(255,255,255,0.1)"; c.fillRect(gx, SP_TOP, 1, H); c.fillStyle = "#9DB1A7"; c.fillText(s2 + "s", gx + 3, 11); }
    /* detected pitch line */
    c.strokeStyle = "rgba(255,255,255,0.45)"; c.lineWidth = 1.2; c.beginPath(); var pen = false;
    for (var f = 0; f < an.F; f++) { var xx = SP_KW + f * fd * pz - sx; if (xx < SP_KW - 4 || xx > W + 4) { pen = false; continue; } if (an.med[f] > 0) { var yy = sPitchY(stMidiOf(an.med[f])); if (!pen) { c.moveTo(xx, yy); pen = true; } else c.lineTo(xx, yy); } else pen = false; }
    c.stroke();
    /* corrected pitch line */
    var sh = stSegShift(an, D.segs, D.flat, D.speed); c.strokeStyle = "#FFD54A"; c.lineWidth = 1.6; c.beginPath(); pen = false;
    for (var f2 = 0; f2 < an.F; f2++) { var x2 = SP_KW + f2 * fd * pz - sx; if (x2 < SP_KW - 4 || x2 > W + 4) { pen = false; continue; } if (an.med[f2] > 0 && sh[f2] !== undefined) { var y2 = sPitchY(stMidiOf(an.med[f2]) + sh[f2]); if (!pen) { c.moveTo(x2, y2); pen = true; } else c.lineTo(x2, y2); } else pen = false; }
    c.stroke();
    D.segs.forEach(function (g) {
      var x0 = SP_KW + g.a * fd * pz - sx, wd = Math.max(4, (g.b - g.a + 1) * fd * pz); if (x0 + wd < SP_KW || x0 > W) return;
      var yo = sPitchY(g.med), yt = sPitchY(g.tgt), changed = Math.abs(g.tgt - g.med) > 0.05;
      c.strokeStyle = "#9DB1A7"; c.lineWidth = 1; c.strokeRect(x0, yo - 5, wd, 10);
      if (changed) { c.strokeStyle = "rgba(255,213,74,0.5)"; c.beginPath(); c.moveTo(x0 + wd / 2, yo); c.lineTo(x0 + wd / 2, yt); c.stroke(); }
      c.fillStyle = changed ? "#FFD54A" : "rgba(232,236,233,0.35)"; c.fillRect(x0, yt - 6, wd, 12);
      if (g === D.sel) { c.strokeStyle = "#fff"; c.lineWidth = 2; c.strokeRect(x0 - 1, yt - 7, wd + 2, 14); }
    });
    c.fillStyle = "#101C17"; c.fillRect(0, 0, SP_KW, H);
    c.fillStyle = "#9DB1A7"; c.font = "10px ui-monospace, monospace";
    for (var m2 = D.hi; m2 >= D.lo; m2--) { var y3 = SP_TOP + (D.hi - m2) * SP_RH - P.sy; if (y3 + SP_RH < SP_TOP || y3 > H) continue; var pc2 = ((m2 % 12) + 12) % 12; if (pcs.indexOf(((m2 - key) % 12 + 12) % 12) >= 0 || pc2 === 0) c.fillText(ST_NOTE[pc2] + (Math.floor(m2 / 12) - 1), 4, y3 + 12); }
  }
  function sPitchPointer(cv) {
    var drag = null;
    function pt(e) { var r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
    function hit(p) {
      var P = SU.pe, D = P.D, an = D.an, fd = an.hop / an.sr, best = null;
      D.segs.forEach(function (g) { var x0 = SP_KW + g.a * fd * D.pz - P.sx, wd = Math.max(4, (g.b - g.a + 1) * fd * D.pz); if (p.x >= x0 && p.x <= x0 + wd && (Math.abs(p.y - sPitchY(g.tgt)) < 9 || Math.abs(p.y - sPitchY(g.med)) < 9)) best = g; });
      return best;
    }
    cv.addEventListener("pointerdown", function (e) { var P = SU.pe, p = pt(e), g = hit(p); if (!g) { P.D.sel = null; sPitchDraw(); return; } cv.setPointerCapture(e.pointerId); P.D.sel = g; drag = g; sPitchDraw(); });
    cv.addEventListener("pointermove", function (e) {
      if (!drag) return; var P = SU.pe, D = P.D, p = pt(e), m = D.hi - (p.y + P.sy - SP_TOP - SP_RH / 2) / SP_RH;
      drag.tgt = D.snap ? stNearestNote(m, ST.proj.key, ST.proj.scale) : Math.round(m * 4) / 4; sPitchDraw();
    });
    cv.addEventListener("pointerup", function () { drag = null; });
    cv.addEventListener("dblclick", function (e) { var g = hit(pt(e)); if (g) { g.tgt = g.med; sPitchDraw(); } });
  }

  /* ---------- record panel: input, monitoring, punch in and out, takes ---------- */
  function sRecord(p) {
    var box = sEl("div", "st-clip");
    var inp = sEl("div", "st-tools"); inp.appendChild(sEl("h4", "", "Microphone"));
    var row = sEl("div", "row"), sel = sEl("select"), test = sEl("button", "chip", ST.inp ? "Stop input test" : "Test input");
    sel.setAttribute("aria-label", "Input device");
    var o0 = sEl("option", "", "Default microphone"); o0.value = ""; sel.appendChild(o0);
    function fill() { stInputDevices().then(function (a) { sel.innerHTML = ""; sel.appendChild(o0); a.forEach(function (d, i) { if (!d.deviceId || d.deviceId === "default") return; var o = sEl("option", "", d.label || ("Input " + (i + 1))); o.value = d.deviceId; sel.appendChild(o); }); sel.value = ST.inDev || ""; }); }
    fill();
    sel.onchange = function () { ST.inDev = sel.value || null; if (ST.inp) { stInputClose(); stInputOpen().then(fill).catch(function (e) { sToast(e.message); }); } };
    test.onclick = function () {
      if (ST.inp && ST.inKeep) { ST.inKeep = false; stInputClose(); sPanel(); return; }
      ST.inKeep = true;
      stInputOpen().then(function () { fill(); sPanel(); }).catch(function (e) { ST.inKeep = false; sToast(e && e.name === "NotAllowedError" ? "Microphone blocked. Allow it in the browser to record your voice." : (e.message || "No microphone found.")); });
    };
    row.appendChild(sel); row.appendChild(test); inp.appendChild(row);
    var mc = sEl("canvas"); mc.id = "st-inm"; mc.width = 320; mc.height = 18; mc.className = "st-inm"; inp.appendChild(mc);
    var cl = sEl("small", "st-hint", ST.inp ? "Speak or play: the bar should reach the middle to the upper part but not the red." : "Press Test input to check your level before you record."); cl.id = "st-inh"; inp.appendChild(cl);
    inp.appendChild(sSlider("Input gain", Math.round(ST.inGain * 100), 0, 300, 1, function (v) { stSetInGain(v / 100); }, function (v) { return v + "%"; }));
    var r2 = sEl("div", "row"), mon = sEl("button", "chip" + (ST.monitor ? " on" : ""), ST.monitor ? "Monitoring on" : "Hear myself (monitor)");
    mon.onclick = function () { stSetMonitor(!ST.monitor); sPanel(); };
    r2.appendChild(mon); inp.appendChild(r2);
    if (ST.monitor) { inp.appendChild(sSlider("Monitor volume", Math.round(ST.monVol * 100), 0, 150, 1, function (v) { ST.monVol = v / 100; if (ST.inp && ST.inp.mon) ST.inp.mon.gain.value = ST.monVol; }, function (v) { return v + "%"; })); inp.appendChild(sEl("p", "st-hint", "Use headphones while monitoring, or the speakers will feed back into the microphone. You hear your voice through the track's effects, as you record on an armed audio track.")); }
    inp.appendChild(sSlider("Timing fix", ST.latency, -200, 300, 1, function (v) { ST.latency = v; }, function (v) { return v + " ms"; }));
    inp.appendChild(sEl("p", "st-hint", "If your recordings land late against the beat (common with Bluetooth), raise this until they line up. If they land early, lower it."));
    box.appendChild(inp);
    var pu = sEl("div", "st-tools"); pu.appendChild(sEl("h4", "", "Punch in and out"));
    pu.appendChild(sEl("p", "st-hint", "Re-record only a section. Recording starts a bar early so you can hear the lead-in, switches to recording at the punch-in, and stops at the punch-out. Set the range with Alt + drag on the ruler."));
    var pr = sEl("div", "row"), pb = sEl("button", "chip" + (ST.punch ? " on" : ""), ST.punch ? "Punch is on" : "Punch is off");
    pb.onclick = function () { sQ("#st-punch").click(); };
    pr.appendChild(pb);
    function bar(label, key) {
      var l = sEl("label", "st-f", label), n = sEl("input"); n.type = "number"; n.min = 1; n.step = 0.25; n.value = ST[key] == null ? "" : (ST[key] / stBpb() + 1).toFixed(2).replace(/\.?0+$/, "");
      n.onchange = function () { ST[key] = Math.max(0, (Number(n.value) - 1) * stBpb()); sNeed(); }; l.appendChild(n); return l;
    }
    pr.appendChild(bar("In (bar)", "punchA")); pr.appendChild(bar("Out (bar)", "punchB"));
    var b1 = sEl("button", "chip small", "Use loop"); b1.onclick = function () { if (ST.loopA != null && ST.loopB > ST.loopA) { ST.punchA = ST.loopA; ST.punchB = ST.loopB; sNeed(); sPanel(); } else sToast("Make a loop first (Shift + drag on the ruler)."); };
    var b2 = sEl("button", "chip small", "In = playhead"); b2.onclick = function () { ST.punchA = Math.round(stPosNow() * 4) / 4; if (ST.punchB <= ST.punchA) ST.punchB = ST.punchA + 4; sNeed(); sPanel(); };
    var b3 = sEl("button", "chip small", "Out = playhead"); b3.onclick = function () { ST.punchB = Math.round(stPosNow() * 4) / 4; sNeed(); sPanel(); };
    pr.appendChild(b1); pr.appendChild(b2); pr.appendChild(b3); pu.appendChild(pr);
    var r4 = sEl("div", "row"), l1 = sEl("label", "st-f", "Lead-in"), s1 = sEl("select");
    [[0, "None"], [1, "1 bar"], [2, "2 bars"]].forEach(function (x) { var o = sEl("option", "", x[1]); o.value = x[0]; s1.appendChild(o); }); s1.value = ST.preroll; s1.onchange = function () { ST.preroll = Number(s1.value); }; l1.appendChild(s1);
    var l2 = sEl("label", "st-f", "Recording over a take"), s2 = sEl("select");
    [["keep", "Keep the old take (muted)"], ["replace", "Replace it"]].forEach(function (x) { var o = sEl("option", "", x[1]); o.value = x[0]; s2.appendChild(o); }); s2.value = ST.takeMode; s2.onchange = function () { ST.takeMode = s2.value; }; l2.appendChild(s2);
    r4.appendChild(l1); r4.appendChild(l2); pu.appendChild(r4); box.appendChild(pu);
    p.appendChild(box);
  }

  /* ---------- automation: draw how volume, pan and sends change over the song ---------- */
  function sAuto(p, t) {
    if (!t) { p.appendChild(sEl("p", "st-hint", "Select a track.")); return; }
    var k = SU.autoK || (SU.autoK = "vol"), A = ST_AUTO[k];
    var bar = sEl("div", "st-rbar");
    Object.keys(ST_AUTO).forEach(function (key) { var b = sEl("button", "chip small" + (key === k ? " on" : ""), ST_AUTO[key].n); b.onclick = function () { SU.autoK = key; SU.autoSel = null; sPanel(); sNeed(); }; bar.appendChild(b); });
    var pts = stAutoPts(t, k) || [];
    var wr = sEl("button", "chip small" + (SU.autoWrite ? " on" : ""), SU.autoWrite ? "Writing" : "Write with fader"); wr.onclick = function () { SU.autoWrite = !SU.autoWrite; sPanel(); }; bar.appendChild(wr);
    var del = sEl("button", "chip small", "Delete point"); del.onclick = function () { if (SU.autoSel && pts.indexOf(SU.autoSel) >= 0) { stPush(); pts.splice(pts.indexOf(SU.autoSel), 1); SU.autoSel = null; stChanged(); sNeed(); sAutoDraw(); } }; bar.appendChild(del);
    var clr = sEl("button", "chip small", "Clear lane"); clr.onclick = function () { if (pts.length) { stPush(); t.auto[k] = []; SU.autoSel = null; stChanged(); sNeed(); sAutoDraw(); } }; bar.appendChild(clr);
    p.appendChild(bar);
    p.appendChild(sEl("p", "st-hint", "Click the line area to add a point and drag points up or down. Double-click a point to delete it. While the song plays, turn on <b>Write with fader</b> and move the fader: it records your moves for " + A.n.toLowerCase() + " on <b>" + t.name + "</b>."));
    var fv = sSlider(A.n + " fader", Math.round((pts.length ? stAutoVal(pts, ST.playing ? stPosNow() : ST.pos, A.def) : A.def) * 100), Math.round(A.min * 100), Math.round(A.max * 100), 1, function (v) {
      var val = v / 100, pos = ST.playing ? stPosNow() : ST.pos;
      if (!ST.playing || SU.autoWrite) { if (!SU.autoPush) { stPush(); SU.autoPush = 1; setTimeout(function () { SU.autoPush = 0; }, 600); } stAutoAdd(t, k, Math.max(0, Math.round(pos * 16) / 16), val); stChanged(true); sNeed(); sAutoDraw(); }
      if (ST.playing) { var ch = ST.chans[t.id], pr = ch && stAutoParam(ch, k); if (pr) { pr.cancelScheduledValues(ctx.currentTime); pr.setValueAtTime(val, ctx.currentTime); } }
    }, function (v) { return A.fmt(v / 100); });
    p.appendChild(fv);
    var wrap = sEl("div", "st-rwrap"), scr = sEl("div", "st-rscroll st-ascroll"), gh = sEl("div", "st-ghost"), cv = sEl("canvas");
    scr.appendChild(gh); scr.appendChild(cv); wrap.appendChild(scr); p.appendChild(wrap);
    SU.au = { t: t, k: k, scr: scr, cv: cv, gh: gh, sx: 0 };
    function size() {
      var dpr = window.devicePixelRatio || 1, w = scr.clientWidth, h = scr.clientHeight;
      gh.style.width = (sBeats() * ST.zoom + 60) + "px"; gh.style.height = "1px";
      cv.style.width = w + "px"; cv.style.height = h + "px"; cv.width = Math.floor(w * dpr); cv.height = Math.floor(h * dpr); sAutoDraw();
    }
    scr.addEventListener("scroll", function () { SU.au.sx = scr.scrollLeft; sAutoDraw(); });
    setTimeout(function () { SU.au.sx = scr.scrollLeft; size(); }, 0);
    sAutoPointer(cv);
  }
  function sAutoY(v, H, A) { return 8 + (1 - (v - A.min) / (A.max - A.min)) * (H - 16); }
  function sAutoDraw() {
    var a = SU.au; if (!a || !a.cv.isConnected) return;
    var c = a.cv.getContext("2d"), dpr = window.devicePixelRatio || 1, W = a.cv.width / dpr, H = a.cv.height / dpr, z = ST.zoom, sx = a.sx, A = ST_AUTO[a.k], pts = stAutoPts(a.t, a.k) || [];
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.fillStyle = "#0B1411"; c.fillRect(0, 0, W, H);
    for (var b = Math.max(0, Math.floor(sx / z)); b <= Math.min(sBeats(), Math.ceil((sx + W) / z)); b++) { c.fillStyle = b % stBpb() === 0 ? "rgba(255,255,255,0.14)" : "rgba(255,255,255,0.05)"; c.fillRect(Math.round(b * z - sx), 0, 1, H); if (b % stBpb() === 0) { c.fillStyle = "#9DB1A7"; c.font = "10px ui-monospace, monospace"; c.fillText(String(b / stBpb() + 1), b * z - sx + 3, 10); } }
    c.fillStyle = "rgba(255,255,255,0.12)"; [0, 0.5, 1].forEach(function (f) { c.fillRect(0, sAutoY(A.min + (A.max - A.min) * f, H, A), W, 1); });
    c.fillStyle = "#9DB1A7"; c.font = "10px ui-monospace, monospace"; c.fillText(A.fmt(A.max), W - 40, 12); c.fillText(A.fmt(A.min), W - 40, H - 4);
    var def = a.k === "vol" ? 1 : stAutoBase(a.t, a.k);
    c.strokeStyle = "#FFD54A"; c.lineWidth = 2; c.beginPath();
    if (!pts.length) { c.strokeStyle = "rgba(255,213,74,0.35)"; c.moveTo(0, sAutoY(def, H, A)); c.lineTo(W, sAutoY(def, H, A)); }
    else { c.moveTo(0, sAutoY(pts[0].v, H, A)); pts.forEach(function (q) { c.lineTo(q.t * z - sx, sAutoY(q.v, H, A)); }); c.lineTo(W, sAutoY(pts[pts.length - 1].v, H, A)); }
    c.stroke();
    pts.forEach(function (q) { c.fillStyle = q === SU.autoSel ? "#fff" : "#FFD54A"; c.beginPath(); c.arc(q.t * z - sx, sAutoY(q.v, H, A), q === SU.autoSel ? 6 : 4.5, 0, 6.3); c.fill(); });
    var pos = ST.playing ? stPosNow() : ST.pos, px = pos * z - sx; c.fillStyle = "#FFD54A"; c.fillRect(px - 1, 0, 2, H);
  }
  function sAutoPointer(cv) {
    var drag = null;
    function pt(e) { var r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
    function find(p) { var a = SU.au, A = ST_AUTO[a.k], pts = stAutoPts(a.t, a.k) || [], H = cv.clientHeight, hit = null; pts.forEach(function (q) { var dx = q.t * ST.zoom - a.sx - p.x, dy = sAutoY(q.v, H, A) - p.y; if (dx * dx + dy * dy < 150) hit = q; }); return hit; }
    function val(p) { var a = SU.au, A = ST_AUTO[a.k], H = cv.clientHeight, f = 1 - (p.y - 8) / (H - 16); return Math.max(A.min, Math.min(A.max, A.min + f * (A.max - A.min))); }
    cv.addEventListener("pointerdown", function (e) {
      var a = SU.au, p = pt(e), q = find(p); cv.setPointerCapture(e.pointerId); stPush();
      if (!q) { q = stAutoAdd(a.t, a.k, Math.max(0, Math.round((p.x + a.sx) / ST.zoom * 4) / 4), val(p)); }
      SU.autoSel = q; drag = q; sAutoDraw(); sNeed();
    });
    cv.addEventListener("pointermove", function (e) {
      if (!drag) return; var a = SU.au, p = pt(e), pts = stAutoPts(a.t, a.k);
      drag.t = Math.max(0, Math.round((p.x + a.sx) / ST.zoom * 4) / 4); drag.v = val(p); pts.sort(function (x, y) { return x.t - y.t; }); sAutoDraw(); sNeed();
    });
    cv.addEventListener("pointerup", function () { if (drag) { stChanged(); } drag = null; });
    cv.addEventListener("dblclick", function (e) { var a = SU.au, q = find(pt(e)), pts = stAutoPts(a.t, a.k); if (q && pts) { stPush(); pts.splice(pts.indexOf(q), 1); SU.autoSel = null; stChanged(); sAutoDraw(); sNeed(); } });
  }

  /* ---------- piano roll ---------- */
  var SR_KW = 56, SR_TOP = 18;
  function sRollRows(t) { return t.kind === "drums" ? { hi: 7, lo: 0, h: 30 } : { hi: 96, lo: 24, h: 15 }; }
  function sRoll(p, t) {
    var bar = sEl("div", "st-rbar");
    function chipSel(label, opts, cur, on) {
      var l = sEl("label", "st-f", label), s = sEl("select"); opts.forEach(function (x) { var o = sEl("option", "", x[1]); o.value = x[0]; s.appendChild(o); }); s.value = String(cur); s.onchange = function () { on(Number(s.value)); }; l.appendChild(s); return l;
    }
    bar.appendChild(chipSel("Snap", [[1, "1/4"], [0.5, "1/8"], [0.25, "1/16"], [0.125, "1/32"]], SU.snap, function (v) { SU.snap = v; }));
    bar.appendChild(chipSel("Note length", [[1, "1/4"], [0.5, "1/8"], [0.25, "1/16"], [2, "1/2"], [4, "Whole"]], SU.rl, function (v) { SU.rl = v; }));
    var act = function (label, fn) { var b = sEl("button", "stb sm wd", label); b.onclick = fn; bar.appendChild(b); };
    function selNotes() { var s = t.notes.filter(function (n) { return SU.selNotes[n.id]; }); return s.length ? s : t.notes; }
    act("Tidy timing", function () { stPush(); selNotes().forEach(function (n) { n.t = Math.round(n.t / SU.snap) * SU.snap; n.d = Math.max(SU.snap, Math.round(n.d / SU.snap) * SU.snap); }); sNeed(); });
    if (t.kind !== "drums") {
      act("\u2212 note", function () { stPush(); selNotes().forEach(function (n) { n.m = Math.max(24, n.m - 1); }); sNeed(); });
      act("+ note", function () { stPush(); selNotes().forEach(function (n) { n.m = Math.min(96, n.m + 1); }); sNeed(); });
      act("\u2212 octave", function () { stPush(); selNotes().forEach(function (n) { n.m = Math.max(24, n.m - 12); }); sNeed(); });
      act("+ octave", function () { stPush(); selNotes().forEach(function (n) { n.m = Math.min(96, n.m + 12); }); sNeed(); });
    }
    act("Copy to next bar", function () { stPush(); var s = selNotes(), m = 0; s.forEach(function (n) { m = Math.max(m, n.t + n.d); }); var st0 = Math.min.apply(null, s.map(function (n) { return n.t; })), span = Math.max(1, Math.ceil((m - st0) / stBpb()) * stBpb()); s.slice().forEach(function (n) { t.notes.push({ id: stId(), m: n.m, t: n.t + span, d: n.d, v: n.v }); }); var need = Math.ceil((m + span) / stBpb()); if (need > ST.proj.bars) { ST.proj.bars = Math.min(128, need); sSize(); } sNeed(); });
    act("Delete selected", function () { stPush(); t.notes = t.notes.filter(function (n) { return !SU.selNotes[n.id]; }); SU.selNotes = {}; sNeed(); });
    var vel = sSlider("Loudness", 80, 10, 100, 1, function (v, fin) { if (fin) stPush(); t.notes.forEach(function (n) { if (SU.selNotes[n.id]) n.v = v / 100; }); }, function (v) { return v + "%"; });
    bar.appendChild(vel);
    p.appendChild(bar);
    var wrap = sEl("div", "st-rwrap"), scr = sEl("div", "st-rscroll"), gh = sEl("div", "st-ghost"), cv = sEl("canvas");
    scr.appendChild(gh); scr.appendChild(cv); wrap.appendChild(scr); p.appendChild(wrap);
    var R = sRollRows(t), rows = R.hi - R.lo + 1;
    SU.roll = { t: t, scr: scr, cv: cv, gh: gh, R: R, sx: 0, sy: 0 };
    function size() {
      var dpr = window.devicePixelRatio || 1, w = scr.clientWidth, h = scr.clientHeight;
      if (t.kind === "drums") {
        var room = sQ("#st-panel").getBoundingClientRect().bottom - scr.getBoundingClientRect().top - 12;
        h = Math.max(SR_TOP + rows * 18 + 10, Math.min(SR_TOP + rows * (window.innerWidth <= 640 ? 44 : 30) + 10, Math.floor(room))); scr.style.height = h + "px"; h = scr.clientHeight;
        R.h = Math.max(18, Math.floor((h - SR_TOP - 4) / rows));
      }
      gh.style.width = (SR_KW + sBeats() * SU.rz + 80) + "px"; gh.style.height = (SR_TOP + rows * R.h + 10) + "px";
      cv.style.width = w + "px"; cv.style.height = h + "px"; cv.width = Math.floor(w * dpr); cv.height = Math.floor(h * dpr); sRollDraw();
    }
    SU.roll.size = size;
    scr.addEventListener("scroll", function () { if (!SU.roll || SU.roll.cv !== cv) return; SU.roll.sx = scr.scrollLeft; SU.roll.sy = scr.scrollTop; sRollDraw(); });
    setTimeout(function () {
      if (!SU.roll || SU.roll.cv !== cv) return; /* the panel was redrawn in the meantime */
      size();
      var mid = 60; if (t.notes.length) { mid = t.notes.reduce(function (a, n) { return a + n.m; }, 0) / t.notes.length; }
      scr.scrollTop = t.kind === "drums" ? 0 : Math.max(0, (R.hi - mid) * R.h - scr.clientHeight / 2 + SR_TOP);
      SU.roll.sy = scr.scrollTop; sRollDraw();
    }, 0);
    sRollPointer(cv, t);
  }
  function sRollDraw() {
    var r = SU.roll; if (!r) return;
    var c = r.cv.getContext("2d"), dpr = window.devicePixelRatio || 1, W = r.cv.width / dpr, H = r.cv.height / dpr, t = r.t, R = r.R, rz = SU.rz, sx = r.sx, sy = r.sy;
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.fillStyle = "#0B1411"; c.fillRect(0, 0, W, H);
    var pcs = ST_SCALES[ST.proj.scale], key = ST.proj.key, black = [1, 3, 6, 8, 10];
    for (var m = R.hi; m >= R.lo; m--) {
      var y = SR_TOP + (R.hi - m) * R.h - sy; if (y + R.h < SR_TOP || y > H) continue;
      var pc = ((m - key) % 12 + 12) % 12, inKey = t.kind !== "drums" && pcs.indexOf(pc) >= 0, isBk = black.indexOf(m % 12) >= 0;
      c.fillStyle = t.kind === "drums" ? (m % 2 ? "#0E1814" : "#0C1612") : (inKey ? (pc === 0 ? "#1B3A30" : "#13241E") : (isBk ? "#0A110E" : "#0D1713")); c.fillRect(SR_KW, y, W - SR_KW, R.h);
      c.fillStyle = "rgba(255,255,255,0.05)"; c.fillRect(SR_KW, y + R.h - 1, W - SR_KW, 1);
    }
    var total = sBeats();
    for (var b = Math.max(0, Math.floor(sx / rz)); b <= Math.min(total, Math.ceil((sx + W) / rz)); b++) {
      var x = SR_KW + b * rz - sx; if (x < SR_KW) continue;
      c.fillStyle = b % stBpb() === 0 ? "rgba(255,255,255,0.18)" : "rgba(255,255,255,0.07)"; c.fillRect(Math.round(x), SR_TOP, 1, H - SR_TOP);
      if (SU.snap < 1 && rz >= 40) { for (var s = 1; s < 1 / SU.snap; s++) { c.fillStyle = "rgba(255,255,255,0.025)"; c.fillRect(Math.round(x + s * SU.snap * rz), SR_TOP, 1, H - SR_TOP); } }
    }
    t.notes.forEach(function (n) {
      var x0 = SR_KW + n.t * rz - sx, wd = Math.max(4, n.d * rz), y0 = SR_TOP + (R.hi - n.m) * R.h - sy;
      if (x0 + wd < SR_KW || x0 > W || y0 + R.h < SR_TOP || y0 > H || n.m > R.hi || n.m < R.lo) return;
      c.fillStyle = t.color; c.globalAlpha = 0.4 + 0.6 * (n.v == null ? 0.8 : n.v); c.fillRect(x0, y0 + 1, wd, R.h - 2); c.globalAlpha = 1;
      if (SU.selNotes[n.id]) { c.strokeStyle = "#fff"; c.lineWidth = 2; c.strokeRect(x0 + 1, y0 + 2, wd - 2, R.h - 4); }
    });
    c.fillStyle = "#101C17"; c.fillRect(0, 0, W, SR_TOP);
    c.fillStyle = "#9DB1A7"; c.font = "10px ui-monospace, monospace"; c.textBaseline = "middle";
    for (var b2 = Math.max(0, Math.floor(sx / rz)); b2 <= Math.min(total, Math.ceil((sx + W) / rz)); b2++) { if (b2 % stBpb() === 0) { var xx = SR_KW + b2 * rz - sx; if (xx >= SR_KW) c.fillText(String(b2 / stBpb() + 1), xx + 3, 9); } }
    c.fillStyle = "#0E1714"; c.fillRect(0, SR_TOP, SR_KW, H - SR_TOP);
    for (var m2 = R.hi; m2 >= R.lo; m2--) {
      var y2 = SR_TOP + (R.hi - m2) * R.h - sy; if (y2 + R.h < SR_TOP || y2 > H) continue;
      if (t.kind === "drums") { c.fillStyle = "#cfd8d3"; c.fillText(ST_DRUM[m2], 4, y2 + R.h / 2); }
      else {
        var bk = black.indexOf(m2 % 12) >= 0; c.fillStyle = bk ? "#15191a" : "#EDE8D6"; c.fillRect(0, y2, bk ? SR_KW * 0.62 : SR_KW, R.h - 1);
        if (!bk && R.h >= 12) { c.fillStyle = "#333"; c.fillText(ST_NOTE[m2 % 12] + (m2 % 12 === 0 ? Math.floor(m2 / 12) - 1 : ""), SR_KW - 22, y2 + R.h / 2); }
      }
    }
    var pos = ST.playing ? stPosNow() : ST.pos, px = SR_KW + pos * rz - sx;
    if (pos >= 0 && px > SR_KW) { c.fillStyle = "#FFD54A"; c.fillRect(px - 1, 0, 2, H); }
  }
  function sRollPointer(cv, t) {
    var drag = null, R = SU.roll.R;
    function pt(e) { var r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
    function at(p) {
      var rz = SU.rz, beat = (p.x - SR_KW + SU.roll.sx) / rz, m = R.hi - Math.floor((p.y - SR_TOP + SU.roll.sy) / R.h);
      return { beat: beat, m: m };
    }
    function hit(p) {
      var a = at(p), found = null;
      t.notes.forEach(function (n) { if (n.m === a.m && a.beat >= n.t && a.beat <= n.t + Math.max(n.d, 4 / SU.rz)) found = n; });
      return found;
    }
    cv.addEventListener("pointerdown", function (e) {
      var p = pt(e); cv.setPointerCapture(e.pointerId);
      if (p.y < SR_TOP) { if (p.x > SR_KW) sSeek(Math.max(0, Math.round(((p.x - SR_KW + SU.roll.sx) / SU.rz) / SU.snap) * SU.snap)); return; }
      var a = at(p); if (a.m > R.hi || a.m < R.lo) return;
      SU.selBlk = null; var bb = sQ(".st-blockbar"); if (bb) bb.hidden = true; sNeed();
      if (p.x < SR_KW) { stLive(t.kind === "drums" ? a.m : a.m, 0.8, true); drag = { k: "key", m: a.m }; return; }
      var n = hit(p);
      var before = stSnap();
      if (n) {
        if (!e.shiftKey && !SU.selNotes[n.id]) SU.selNotes = {}; SU.selNotes[n.id] = true;
        var ex = (n.t + n.d) * SU.rz - (p.x - SR_KW + SU.roll.sx);
        drag = ex >= 0 && ex < 8 ? { k: "resize", n: n } : { k: "move", n: n, off: a.beat - n.t, m0: n.m, starts: t.notes.filter(function (q) { return SU.selNotes[q.id]; }).map(function (q) { return [q, q.t, q.m]; }), b0: a.beat };
        drag.before = before; stPlayPreview(t, n); sRollDraw(); return;
      }
      stPush(); SU.selNotes = {};
      var bt = Math.max(0, Math.floor(a.beat / SU.snap) * SU.snap), nn = { id: stId(), m: a.m, t: bt, d: Math.min(SU.rl, 16), v: 0.8 };
      if (t.kind === "drums") nn.d = 0.25;
      t.notes.push(nn); SU.selNotes[nn.id] = true; drag = { k: "resize", n: nn, fresh: true, before: before };
      var need = Math.ceil((bt + nn.d) / stBpb()); if (need > ST.proj.bars) { ST.proj.bars = Math.min(128, need); sSize(); SU.roll.size(); }
      stPlayPreview(t, nn); sRollDraw(); sNeed();
    });
    cv.addEventListener("pointermove", function (e) {
      if (!drag) return; var p = pt(e), a = at(p);
      if (drag.k === "resize") { drag.n.d = Math.max(SU.snap, Math.round((a.beat - drag.n.t) / SU.snap) * SU.snap); drag.moved = true; }
      else if (drag.k === "move") {
        var dB = Math.round((a.beat - drag.b0) / SU.snap) * SU.snap, dM = t.kind === "drums" ? 0 : a.m - drag.m0;
        drag.starts.forEach(function (s) { s[0].t = Math.max(0, s[1] + dB); s[0].m = Math.max(R.lo, Math.min(R.hi, s[2] + dM)); });
      }
      sRollDraw(); sNeed();
    });
    cv.addEventListener("pointerup", function () {
      if (drag && drag.k === "key") stLive(drag.m, 0, false);
      if (drag && drag.k === "resize" && drag.fresh && drag.moved) SU.rl = drag.n.d;
      if (drag && drag.before) stCommit(drag.before);
      drag = null; stChanged();
    });
    cv.addEventListener("pointercancel", function () { if (drag && drag.k === "key") stLive(drag.m, 0, false); if (drag && drag.before) stCommit(drag.before); drag = null; });
    cv.addEventListener("dblclick", function (e) { var n = hit(pt(e)); if (n) { stPush(); t.notes.splice(t.notes.indexOf(n), 1); delete SU.selNotes[n.id]; sRollDraw(); sNeed(); } });
    cv.addEventListener("wheel", function (e) { if (e.ctrlKey) { e.preventDefault(); SU.rz = Math.max(20, Math.min(240, SU.rz * (e.deltaY < 0 ? 1.15 : 0.87))); SU.roll.size(); } }, { passive: false });
  }
  function stPlayPreview(t, n) { stEnsure(); if (!ST.chans[t.id]) stRebuild(); stPlayNote(t, { m: n.m, t: 0, d: Math.min(n.d, 1), v: n.v }, ctx.currentTime + 0.005, ST.chans[t.id]); }

  /* ---------- on-screen keyboard and computer keys ---------- */
  var SU_KB = null;
  function sKeys(p, t) {
    var wrap = sEl("div", "st-kbw");
    var info = sEl("p", "st-hint", t && t.kind !== "audio" ? ("Playing <b>" + t.name + "</b>. Use the keys below, your computer keyboard (<b>Z X C V B N M</b> and <b>Q W E R T Y U</b>, with the number row for black keys), or a MIDI keyboard. Up and down arrows change octave. Press the red <b>R</b> on the track and then record to capture what you play.") : "Select a piano, guitar, bass or drums track to play it here.");
    wrap.appendChild(info);
    var kb = sEl("div", "st-kb"); wrap.appendChild(kb);
    var start = 12 * (SU.oct + 1), oct = 3, whites = [0, 2, 4, 5, 7, 9, 11], bk = [[1, 0], [3, 1], [6, 3], [8, 4], [10, 5]];
    if (t && t.kind === "drums") {
      ST_DRUM.forEach(function (n, i) { var b = sEl("button", "st-pad", n); b.dataset.m = i; kb.appendChild(b); });
      kb.classList.add("drums");
    } else {
      var nw = oct * 7 + 1;
      for (var i = 0; i < nw; i++) { var m = start + Math.floor(i / 7) * 12 + whites[i % 7]; var k = sEl("div", "st-wk"); k.dataset.m = m; k.style.left = (i * 100 / nw) + "%"; k.style.width = (100 / nw) + "%"; if (m % 12 === 0) k.innerHTML = "<span>C" + (Math.floor(m / 12) - 1) + "</span>"; kb.appendChild(k); }
      for (var o = 0; o < oct; o++) bk.forEach(function (b) { var wi = o * 7 + b[1], m2 = start + o * 12 + b[0], k2 = sEl("div", "st-bk"); k2.dataset.m = m2; k2.style.left = ((wi + 1) * 100 / nw - 100 / nw * 0.3) + "%"; k2.style.width = (100 / nw * 0.6) + "%"; kb.appendChild(k2); });
    }
    var down = {};
    kb.addEventListener("pointerdown", function (e) { var k = e.target.closest("[data-m]"); if (!k) return; kb.setPointerCapture(e.pointerId); var m = Number(k.dataset.m); down[e.pointerId] = m; stLive(m, 0.85, true); });
    kb.addEventListener("pointerup", function (e) { if (down[e.pointerId] != null) { stLive(down[e.pointerId], 0, false); delete down[e.pointerId]; } });
    kb.addEventListener("pointercancel", function (e) { if (down[e.pointerId] != null) { stLive(down[e.pointerId], 0, false); delete down[e.pointerId]; } });
    var oc = sEl("div", "st-rbar"); var o1 = sEl("button", "stb sm wd", "Octave \u2212"), o2 = sEl("button", "stb sm wd", "Octave +");
    o1.onclick = function () { SU.oct = Math.max(0, SU.oct - 1); sPanel(); }; o2.onclick = function () { SU.oct = Math.min(6, SU.oct + 1); sPanel(); };
    oc.appendChild(o1); oc.appendChild(o2); var ms = sEl("span", "st-hint"); ms.id = "st-midi"; ms.textContent = ST.midiAcc && ST.midiAcc.inputs.size ? "MIDI keyboard connected." : (navigator.requestMIDIAccess ? "Plug in a MIDI keyboard and it will play the selected track." : ""); oc.appendChild(ms);
    wrap.insertBefore(oc, kb); p.appendChild(wrap);
  }
  function sLiveKey(w) {
    var parts = w.split(":"), m = parts[1], d = parts[2] === "1";
    SU.el.querySelectorAll("[data-m=\"" + m + "\"]").forEach(function (k) { k.classList.toggle("down", d); });
  }
  var sCodes = {};
  function sMap(t) {
    var map = {}, wp = [0, 2, 4, 5, 7, 9, 11], hasB = [1, 1, 0, 1, 1, 1, 0];
    if (t.kind === "drums") { KB_P.low.slice(0, 8).forEach(function (c, i) { map[c] = i; }); return map; }
    [[KB_P.low, KB_P.lowB, 12 * (SU.oct + 1)], [KB_P.up, KB_P.upB, 12 * (SU.oct + 2)]].forEach(function (row) {
      row[0].forEach(function (c, i) { map[c] = row[2] + Math.floor(i / 7) * 12 + wp[i % 7]; });
      row[1].forEach(function (c, i) { if (c && hasB[i % 7]) map[c] = row[2] + Math.floor(i / 7) * 12 + wp[i % 7] + 1; });
    });
    return map;
  }
  function sKey(e) {
    if (!SU.open || (SU.el.hidden)) return;
    var tg = e.target, typing = tg && (tg.tagName === "INPUT" && tg.type !== "range" || tg.tagName === "TEXTAREA" || tg.tagName === "SELECT");
    if (typing) return;
    if (!document.getElementById("st-modal").hidden) { if (e.code === "Escape") document.getElementById("st-modal").hidden = true; return; }
    if ((e.ctrlKey || e.metaKey) && e.code === "KeyZ") { e.preventDefault(); if (e.shiftKey) stRedo(); else stUndo(); return; }
    if ((e.ctrlKey || e.metaKey) && e.code === "KeyY") { e.preventDefault(); stRedo(); return; }
    if ((e.ctrlKey || e.metaKey) && e.code === "KeyA" && SU.roll) { e.preventDefault(); SU.roll.t.notes.forEach(function (n) { SU.selNotes[n.id] = true; }); sRollDraw(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === "Space") { e.preventDefault(); sQ("#st-play").click(); return; }
    var mn = document.getElementById("st-menu"); if (e.code === "Escape" && mn) { mn.remove(); return; }
    if (e.code === "Escape") { sClose(); return; }
    if (e.code === "Home") { sQ("#st-rew").click(); return; }
    if ((e.code === "Delete" || e.code === "Backspace") && sBlockSel()) { e.preventDefault(); sBlockDo("del"); return; }
    if ((e.code === "Delete" || e.code === "Backspace") && SU.roll) { e.preventDefault(); var t0 = SU.roll.t; stPush(); t0.notes = t0.notes.filter(function (n) { return !SU.selNotes[n.id]; }); SU.selNotes = {}; sRollDraw(); sNeed(); return; }
    if ((e.code === "Delete" || e.code === "Backspace") && SU.selClip) { var ct = stTrack(ST.sel); if (ct) { stPush(); ct.clips = ct.clips.filter(function (c) { return c.id !== SU.selClip; }); SU.selClip = null; sNeed(); sPanel(); } return; }
    var tr = stLiveTrack(); if (!tr) return;
    if (e.code === "ArrowUp" || e.code === "ArrowDown") { e.preventDefault(); SU.oct = Math.max(0, Math.min(6, SU.oct + (e.code === "ArrowUp" ? 1 : -1))); sToast("Octave " + (SU.oct + 1)); if (SU.tab === "keys") sPanel(); return; }
    var m = sMap(tr)[e.code]; if (m == null || e.repeat) return;
    e.preventDefault(); sCodes[e.code] = m; stLive(m, 0.85, true);
  }
  function sKeyUp(e) { if (sCodes[e.code] != null) { stLive(sCodes[e.code], 0, false); delete sCodes[e.code]; } }

  /* ---------- songs list, export ---------- */
  function sModal(html, build) {
    var m = sQ("#st-modal"); m.hidden = false; m.innerHTML = "<div class=\"st-mc\">" + html + "</div>";
    m.onclick = function (e) { if (e.target === m) m.hidden = true; };
    if (build) build(m.firstChild);
  }
  function sProjects() {
    sModal("<div class=\"st-mh\"><h3>Your songs</h3><button class=\"stb\" id=\"sm-x\" aria-label=\"Close\">&#10005;</button></div><div class=\"row\"><button class=\"cta\" id=\"sm-pop\">New song with a starter beat</button><button class=\"chip\" id=\"sm-blank\">New blank song</button></div><div id=\"sm-list\" class=\"st-list\"><p class=\"st-hint\">Loading...</p></div>", function (c) {
      c.querySelector("#sm-x").onclick = function () { sQ("#st-modal").hidden = true; };
      function fresh(kind) { stSave().then(function () { stStop(); stEnsure(); ST.abuf = {}; ST.proj = sTemplate(kind); ST.sel = ST.proj.tracks[0].id; ST.undo = []; ST.redo = []; ST.pos = 0; stRebuild(); stChanged(); try { localStorage.setItem("yobeat-studio-last", ST.proj.id); } catch (e) {} sQ("#st-modal").hidden = true; stEmit("load"); }); }
      c.querySelector("#sm-pop").onclick = function () { fresh("pop"); }; c.querySelector("#sm-blank").onclick = function () { fresh("blank"); };
      stSave().then(stList).then(function (all) {
        var l = c.querySelector("#sm-list"); l.innerHTML = "";
        if (!all.length) l.innerHTML = "<p class=\"st-hint\">No saved songs yet.</p>";
        all.forEach(function (p) {
          var r = sEl("div", "st-li"); r.innerHTML = "<div><b></b><small>" + p.tracks.length + " tracks \u00B7 " + p.bpm + " BPM \u00B7 " + new Date(p.saved || p.made).toLocaleDateString() + "</small></div>";
          r.querySelector("b").textContent = p.name + (ST.proj && p.id === ST.proj.id ? " (open)" : "");
          var open = sEl("button", "chip small", "Open"), del = sEl("button", "chip small", "Delete");
          open.onclick = function () { stLoadProject(p).then(function () { try { localStorage.setItem("yobeat-studio-last", p.id); } catch (e) {} sQ("#st-modal").hidden = true; }); };
          del.onclick = function () { if (del.dataset.sure) { stDelete(p.id).then(function () { if (ST.proj && ST.proj.id === p.id) { ST.proj = null; stEmit("load"); sQ("#st-modal").hidden = true; sOpenFresh(); } else sProjects(); }); } else { del.dataset.sure = 1; del.textContent = "Tap again to delete"; } };
          r.appendChild(open); r.appendChild(del); l.appendChild(r);
        });
      });
    });
  }
  function sOpenFresh() { ST.proj = sTemplate("pop"); ST.sel = ST.proj.tracks[0].id; stEnsure(); stRebuild(); stChanged(); sHeads(); sSize(); sPanel(); sNeed(); }

  /* ---------- chords: a chord lane, suggestions, pattern generator, arpeggiator, feel ---------- */
  function sChords(p, t) {
    var P = ST.proj, box = sEl("div", "st-clip"), list = stChords().slice().sort(function (a, b) { return a.t - b.t; });
    var pr = sEl("div", "st-tools"); pr.appendChild(sEl("h4", "", "Chord track"));
    pr.appendChild(sEl("p", "st-hint", "Chords for the whole song in " + ST_NOTE[P.key] + " " + P.scale + ". Pick a ready-made progression, or build your own one chord at a time and let the suggestions guide you."));
    var r1 = sEl("div", "row"), ps = sEl("select"), sev = sEl("label", "st-f", "Richer chords"), sc = sEl("input"); sc.type = "checkbox"; sev.appendChild(sc);
    var o0 = sEl("option", "", "Choose a progression..."); o0.value = ""; ps.appendChild(o0);
    Object.keys(ST_PROGS).forEach(function (k) { var o = sEl("option", "", k); o.value = k; ps.appendChild(o); });
    var two = sEl("label", "st-f", "Two chords per bar"), tc = sEl("input"); tc.type = "checkbox"; two.appendChild(tc);
    ps.onchange = function () { if (!ps.value) return; stPush(); stSetProgression(ST_PROGS[ps.value], tc.checked ? 2 : 1, sc.checked); stChanged(); sPanel(); sNeed(); };
    r1.appendChild(ps); r1.appendChild(sev); r1.appendChild(two); pr.appendChild(r1);
    var strip = sEl("div", "st-chords");
    if (!list.length) strip.appendChild(sEl("p", "st-hint", "No chords yet."));
    list.forEach(function (c, i) {
      var b = sEl("button", "chip", "Bar " + (Math.floor(c.t / stBpb()) + 1) + (c.t % stBpb() ? "." + (c.t % stBpb() + 1) : "") + "  " + stChordName(c)); b.title = "Tap to hear it. Tap twice to remove.";
      b.onclick = function () { if (b.dataset.sure) { stPush(); stChords().splice(stChords().indexOf(c), 1); stChanged(); sPanel(); return; } b.dataset.sure = 1; setTimeout(function () { delete b.dataset.sure; }, 900); stEnsure(); initAudio(); var tt = ctx.currentTime + 0.02, tr = stTrack(ST.sel); if (tr && !ST.chans[tr.id]) stRebuild(); stVoicing(c.root, c.q, 55).forEach(function (m) { if (tr && tr.kind !== "audio" && tr.kind !== "drums") stPlayNote(tr, { m: m, v: 0.7, d: 2 }, tt, ST.chans[tr.id] || { in: ST.g }); else INSTR.piano(midiFreq(m), tt, 1.2); }); };
      strip.appendChild(b);
    });
    pr.appendChild(strip);
    var last = list.length ? list[list.length - 1] : null, nextT = last ? last.t + stBpb() : 0;
    pr.appendChild(sEl("h4", "", last ? "What usually comes after " + stChordName(last) : "Start with one of these"));
    var sg = sEl("div", "row");
    stSuggestNext(last, P.key, P.scale).forEach(function (c) {
      var b = sEl("button", "chip", c.roman + "  " + stChordName(c)); b.onclick = function () { if (nextT >= P.bars * stBpb()) { P.bars = Math.min(128, P.bars + 1); sSize(); } stPush(); stChords().push({ t: nextT, root: c.root, q: c.q }); stChanged(); sPanel(); sNeed(); }; sg.appendChild(b);
    });
    pr.appendChild(sg);
    var r3 = sEl("div", "row"), clr = sEl("button", "chip small", "Clear chords"); clr.onclick = function () { stPush(); stChords().length = 0; stChanged(); sPanel(); }; r3.appendChild(clr); pr.appendChild(r3);
    box.appendChild(pr);
    var g = sEl("div", "st-tools"); g.appendChild(sEl("h4", "", "Play the chords on the selected track"));
    if (!t || t.kind === "audio" || t.kind === "drums") g.appendChild(sEl("p", "st-hint", "Select a piano, guitar, bass or synth track first."));
    else {
      var bass = stIsBassKind(t.kind), styles = bass ? ST_BSTYLES : ST_CSTYLES;
      g.appendChild(sEl("p", "st-hint", "Fills " + t.name + " with notes that follow your chords. It replaces what is on that track, and Undo brings it back."));
      var gr = sEl("div", "row");
      styles.forEach(function (x) { var b = sEl("button", "chip", x[1]); b.onclick = function () { if (!stChords().length) { sToast("Add some chords first."); return; } stPush(); var n = stGenerate(t, x[0]); stChanged(); sNeed(); sToast("Added " + n + " notes to " + t.name); }; gr.appendChild(b); });
      g.appendChild(gr);
      var ar = sEl("div", "st-tools"); ar.appendChild(sEl("h4", "", "Arpeggiator"));
      ar.appendChild(sEl("p", "st-hint", "Turns every chord on this track into a run of single notes."));
      var o = SU.arp || (SU.arp = { rate: 0.5, pat: "up", oct: 1, gate: 0.9 }), r4 = sEl("div", "row");
      var rs = sEl("select"); [[1, "Quarter notes"], [0.5, "Eighths"], [0.25, "Sixteenths"], [1 / 3, "Triplets"]].forEach(function (x) { var op = sEl("option", "", x[1]); op.value = x[0]; rs.appendChild(op); }); rs.value = String(o.rate); rs.onchange = function () { o.rate = Number(rs.value); };
      var pt = sEl("select"); [["up", "Up"], ["down", "Down"], ["updown", "Up and down"], ["random", "Random"]].forEach(function (x) { var op = sEl("option", "", x[1]); op.value = x[0]; pt.appendChild(op); }); pt.value = o.pat; pt.onchange = function () { o.pat = pt.value; };
      var oc = sEl("select"); [[1, "1 octave"], [2, "2 octaves"], [3, "3 octaves"]].forEach(function (x) { var op = sEl("option", "", x[1]); op.value = x[0]; oc.appendChild(op); }); oc.value = o.oct; oc.onchange = function () { o.oct = Number(oc.value); };
      r4.appendChild(rs); r4.appendChild(pt); r4.appendChild(oc);
      var go = sEl("button", "cta", "Arpeggiate"); go.onclick = function () { stPush(); var n = stArpeggiate(t, o); stChanged(); sNeed(); sToast(n ? "Arpeggiated " + n + " chords" : "No chords found on this track. Play or generate chords first."); };
      r4.appendChild(go); ar.appendChild(r4); g.appendChild(ar);
    }
    box.appendChild(g);
    var f = sEl("div", "st-tools"); f.appendChild(sEl("h4", "", "Feel"));
    if (!t || t.kind === "audio") f.appendChild(sEl("p", "st-hint", "Select a track with notes."));
    else {
      f.appendChild(sEl("p", "st-hint", "Swing makes the off-beat eighths lazy and bouncy. Humanize adds the small timing and loudness slips of a real player."));
      var sw = 0.5, hu = 0.5;
      f.appendChild(sSlider("Swing", 50, 0, 100, 1, function (v) { sw = v / 100; }, function (v) { return v + "%"; }));
      var b1 = sEl("button", "chip", "Apply swing"); b1.onclick = function () { stPush(); var n = stSwing(t, sw); stChanged(); sNeed(); sToast(n + " notes swung"); };
      f.appendChild(b1);
      f.appendChild(sSlider("Humanize", 50, 0, 100, 1, function (v) { hu = v / 100; }, function (v) { return v + "%"; }));
      var b2 = sEl("button", "chip", "Apply humanize"); b2.onclick = function () { stPush(); stHumanize(t, hu); stChanged(); sNeed(); sToast("Humanized " + t.name); };
      f.appendChild(b2);
    }
    box.appendChild(f); p.appendChild(box);
  }

  /* ---------- loops: drum grooves, riffs and sound effects dropped in at the playhead ---------- */
  function sLoopStart() { return Math.floor(ST.pos / stBpb() + 1e-6) * stBpb(); }
  function sEnsureBars(end) { var need = Math.ceil(end / stBpb()); if (need > ST.proj.bars) { ST.proj.bars = Math.min(128, need); sSize(); } }
  function sLoops(p) {
    var box = sEl("div", "st-clip"), P = ST.proj, bars = SU.loopBars || (SU.loopBars = 2);
    var h = sEl("div", "st-tools"); h.appendChild(sEl("h4", "", "Where it goes"));
    h.appendChild(sEl("p", "st-hint", "Loops land at the start of the bar the playhead is in, on a new track, so you can move, mute or delete them freely."));
    var br = sEl("select"); [1, 2, 4, 8].forEach(function (n) { var o = sEl("option", "", n + (n === 1 ? " bar" : " bars")); o.value = n; br.appendChild(o); }); br.value = bars; br.onchange = function () { SU.loopBars = Number(br.value); };
    var lb = sEl("label", "st-f", "Length of a drum loop"); lb.appendChild(br); h.appendChild(lb); box.appendChild(h);
    var d = sEl("div", "st-tools"); d.appendChild(sEl("h4", "", "Drum grooves")); var dr = sEl("div", "row");
    stDrumStyles().forEach(function (s) { var b = sEl("button", "chip", s.name || s.id); b.onclick = function () { var st0 = sLoopStart(), n = Math.max(1, Math.min(8, SU.loopBars)); stPush(); stEnsure(); var t = stNewTrack("drums"); t.name = (s.name || s.id) + " loop"; t.notes = stDrumLoop(s.id, n, st0); ST.proj.tracks.push(t); ST.sel = t.id; sEnsureBars(st0 + n * 4); stRebuild(); sHeads(); sSize(); sNeed(); sPanel(); stChanged(); sToast("Added " + t.name); }; sPair(dr, b, function () { sPrevNotes("drums", stDrumLoop(s.id, 1, 0)); }); });
    d.appendChild(dr); box.appendChild(d);
    var find = sEl("input", "st-find"); find.type = "search"; find.placeholder = "Search sounds"; find.setAttribute("aria-label", "Search sounds");
    find.oninput = function () { var q = find.value.trim().toLowerCase(); box.querySelectorAll(".st-pair").forEach(function (c) { c.hidden = c.textContent.toLowerCase().indexOf(q) < 0; }); };
    box.insertBefore(find, box.firstChild);
    var rf = sEl("div", "st-tools"); rf.appendChild(sEl("h4", "", "Melody riffs in " + ST_NOTE[P.key] + " " + P.scale));
    rf.appendChild(sEl("p", "st-hint", "Original riffs written by scale degree, so they always fit your key. Try them on a lead, pluck or piano."));
    var rr = sEl("div", "row");
    ST_RIFFS.forEach(function (r, i) { var b = sEl("button", "chip", r.n); b.onclick = function () { var st0 = sLoopStart(); stPush(); stEnsure(); var k = SU.riffKind || "lead", t = stNewTrack(k); t.name = r.n; t.notes = stRiff(i, st0, P.key, P.scale); ST.proj.tracks.push(t); ST.sel = t.id; sEnsureBars(st0 + r.bars * 4); stRebuild(); sHeads(); sSize(); sNeed(); sPanel(); stChanged(); sToast("Added " + r.n); }; sPair(rr, b, function () { sPrevNotes(SU.riffKind || "lead", stRiff(i, 0, P.key, P.scale)); }); });
    var ks = sEl("select"); [["lead", "on a synth lead"], ["pluck", "on a marimba"], ["piano", "on a piano"], ["guitar", "on a guitar"], ["organ", "on an organ"]].forEach(function (x) { var o = sEl("option", "", x[1]); o.value = x[0]; ks.appendChild(o); }); ks.value = SU.riffKind || "lead"; ks.onchange = function () { SU.riffKind = ks.value; };
    rf.appendChild(ks); rf.appendChild(rr); box.appendChild(rf);
    var fx = sEl("div", "st-tools"); fx.appendChild(sEl("h4", "", "Sound effects"));
    fx.appendChild(sEl("p", "st-hint", "Made inside the app, no downloads and no copyright worries. Risers and snare rolls build into a drop; impacts mark it."));
    var fr = sEl("div", "row"), lens = { riser: 8, downlifter: 4, impact: 4, snareroll: 4, vinyl: 16 };
    ST_SFX.forEach(function (x) { var b = sEl("button", "chip", x[1]); b.onclick = function () { var st0 = sLoopStart(), beats = lens[x[0]]; stEnsure(); initAudio(); var buf = stSfxBuffer(x[0], beats), id = stId(); ST.abuf[id] = buf; stPush(); var t = stNewTrack("audio"); t.name = x[1].split(" (")[0]; t.clips.push({ id: stId(), buf: id, start: st0, off: 0, dur: buf.duration, gain: 1 }); ST.proj.tracks.push(t); ST.sel = t.id; sEnsureBars(st0 + beats); stRebuild(); sHeads(); sSize(); sNeed(); sPanel(); stChanged(); sToast("Added " + t.name); }; sPair(fr, b, function () { sPrev(function (out) { var n = ctx.createBufferSource(); n.buffer = stSfxBuffer(x[0], lens[x[0]]); n.connect(out); n.start(); }); }); });
    fx.appendChild(fr); box.appendChild(fx); sInstruments(box); p.appendChild(box);
  }

  /* ---------- export: MP3, stems, song files ---------- */
  function sSafeName() { return (ST.proj.name || "song").replace(/[^\w\- ]+/g, "") || "song"; }
  function sExportMp3() {
    stStop(); sToast("Rendering your song...");
    stRender().then(function (b) { sToast("Making the MP3..."); return stEncodeMp3(b, 192, function (f) { if (f > 0.99) sToast("Finishing..."); }); })
      .then(function (blob) { sDownload(blob, sSafeName() + ".mp3"); sToast("Saved " + sSafeName() + ".mp3"); })
      .catch(function (e) { sToast(e && e.message ? e.message : "Could not make the MP3."); });
  }
  function sExportStems() {
    stStop(); sToast("Rendering each track...");
    stRenderStems(function (i, n, name) { sToast("Track " + i + " of " + n + ": " + name); }).then(function (all) {
      var used = {};
      return Promise.all(all.map(function (x, i) { var nm = (x.name || "track").replace(/[^\w\- ]+/g, "") || "track"; if (used[nm]) nm += " " + (i + 1); used[nm] = 1; return stEncodeWav(x.buf).arrayBuffer().then(function (ab) { return { name: nm + ".wav", data: new Uint8Array(ab) }; }); }));
    }).then(function (files) { sDownload(stZip(files), sSafeName() + " stems.zip"); sToast("Saved " + files.length + " stems"); })
      .catch(function () { sToast("Could not make the stems."); });
  }
  function sExportProject() {
    stSave().then(function () { sDownload(stProjectBlob(), sSafeName() + ".yobeatstudio"); sToast("Saved a backup of " + ST.proj.name); }).catch(function () { sToast("Could not save the file."); });
  }
  function sImportProject() {
    var inp = sEl("input"); inp.type = "file"; inp.accept = ".yobeatstudio,.zip";
    inp.onchange = function () {
      var f = inp.files[0]; if (!f) return;
      f.arrayBuffer().then(function (ab) {
        var r = stProjectFromBuffer(ab), proj = r.project; proj.id = stId(); stStop(); stEnsure();
        return stSave().then(function () { ST.abuf = r.buffers; ST.proj = proj; ST.sel = proj.tracks.length ? proj.tracks[0].id : null; ST.undo = []; ST.redo = []; ST.pos = 0; stRebuild(); stChanged(); try { localStorage.setItem("yobeat-studio-last", proj.id); } catch (e) {} stEmit("load"); sToast("Opened " + proj.name); });
      }).catch(function (e) { sToast(e && e.message ? e.message : "That file could not be opened."); });
    };
    inp.click();
  }
  function sExportMenu(ev) {
    sMenu(ev.target, [["Save as audio file (WAV)", sExportWav], ["Save as MP3", sExportMp3], ["Save every track separately (stems)", sExportStems], ["Save notes as MIDI file", sExportMidi], ["Back up this song to a file", sExportProject], ["Open a song file...", sImportProject]]);
  }
  function sDownload(blob, name) {
    var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  }
  function sExportWav() {
    stStop(); sToast("Rendering your song...");
    stRender().then(function (b) { sDownload(stEncodeWav(b), (ST.proj.name || "song").replace(/[^\w\- ]+/g, "") + ".wav"); sToast("Saved " + ST.proj.name + ".wav"); }).catch(function () { sToast("Could not render this song."); });
  }
  function sExportMidi() {
    var ppq = 480, tracks = [];
    function vlq(n) { var b = [n & 0x7f]; while ((n >>= 7)) b.unshift((n & 0x7f) | 0x80); return b; }
    function chunk(id, data) { var l = data.length; return [].concat(id.split("").map(function (c) { return c.charCodeAt(0); }), [l >>> 24, (l >> 16) & 255, (l >> 8) & 255, l & 255], data); }
    var us = Math.round(60000000 / ST.proj.bpm), meta = [0, 0xff, 0x51, 3, (us >> 16) & 255, (us >> 8) & 255, us & 255, 0, 0xff, 0x58, 4, stSig()[0], Math.log2(stSig()[1]), 24, 8, 0, 0xff, 0x2f, 0];
    tracks.push(chunk("MTrk", meta));
    ST.proj.tracks.filter(function (t) { return t.kind !== "audio"; }).forEach(function (t, ti) {
      var ev = []; t.notes.forEach(function (n) { var m = t.kind === "drums" ? [36, 38, 42, 46, 45, 49, 39, 70][n.m] : n.m, v = Math.round(30 + 97 * (n.v == null ? 0.8 : n.v)); ev.push([Math.round(n.t * ppq), 1, m, v], [Math.round((n.t + n.d) * ppq), 0, m, 0]); });
      ev.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
      var data = [0, 0xff, 0x03, Math.min(t.name.length, 30)].concat(t.name.slice(0, 30).split("").map(function (c) { return c.charCodeAt(0) & 127; })), last = 0, chn = t.kind === "drums" ? 9 : Math.min(ti, 8);
      ev.forEach(function (e) { data = data.concat(vlq(e[0] - last), [(e[1] ? 0x90 : 0x80) | chn, e[2], e[3]]); last = e[0]; });
      data = data.concat([0, 0xff, 0x2f, 0]); tracks.push(chunk("MTrk", data));
    });
    var head = chunk("MThd", [0, 1, 0, tracks.length, ppq >> 8, ppq & 255]), all = head.concat.apply(head, tracks);
    sDownload(new Blob([new Uint8Array(all)], { type: "audio/midi" }), (ST.proj.name || "song").replace(/[^\w\- ]+/g, "") + ".mid"); sToast("Saved the MIDI file");
  }

/* ==== 311-studio-extras.js ==== */
  /* ---------- step sequencer, sound previews and mixer knobs ---------- */
  function sDrumMode() { return SU.drum || (SU.drum = window.innerWidth <= 640 ? "steps" : "grid"); }
  function sDrumSwitch(p) {
    var row = sEl("div", "st-modes");
    ["steps", "grid"].forEach(function (m) {
      var b = sEl("button", "stb sm wd", m === "steps" ? "Steps" : "Grid"); b.setAttribute("aria-pressed", sDrumMode() === m ? "true" : "false");
      b.onclick = function () { SU.drum = m; sPanel(); }; row.appendChild(b);
    });
    p.appendChild(row); return row;
  }
  function sSteps(p, t) {
    var cols = window.innerWidth <= 640 ? 8 : 16, len = cols * 0.25, pages = Math.ceil(ST.proj.bars * stBpb() / len);
    var page = SU.step = Math.max(0, Math.min(pages - 1, SU.step || 0)), from = page * len, row = sDrumSwitch(p);
    [["\u2039", -1], ["\u203a", 1]].forEach(function (x, i) {
      var b = sEl("button", "stb sm", x[0]); b.setAttribute("aria-label", i ? "Next steps" : "Earlier steps"); b.onclick = function () { SU.step += x[1]; sPanel(); }; row.appendChild(b);
    });
    row.appendChild(sEl("span", "", "Bar " + (Math.floor(from / stBpb()) + 1) + (len < stBpb() ? ", beats " + (from % stBpb() + 1) + "\u2013" + (from % stBpb() + len) : "")));
    var grid = sEl("div", "st-steps"); grid.style.setProperty("--cols", cols);
    ST_DRUM.forEach(function (name, lane) {
      grid.appendChild(sEl("span", "", name));
      for (var i = 0; i < cols; i++) (function (at) {
        function hits() { return t.notes.filter(function (n) { return n.m === lane && Math.abs(n.t - at) < 0.12; }); }
        var b = sEl("button", Math.floor(at) % 2 ? "alt" : ""); b.setAttribute("aria-label", name + " at beat " + (at + 1)); b.setAttribute("aria-pressed", hits().length ? "true" : "false");
        b.onclick = function () {
          var h = hits(); stPush();
          if (h.length) t.notes = t.notes.filter(function (n) { return h.indexOf(n) < 0; });
          else { t.notes.push({ id: stId(), m: lane, t: at, d: 0.25, v: 0.8 }); sPrevNotes("drums", [{ m: lane, t: 0, d: 0.25, v: 0.8 }]); }
          b.setAttribute("aria-pressed", h.length ? "false" : "true"); stChanged(); sNeed();
        };
        grid.appendChild(b);
      })(from + i * 0.25);
    });
    p.appendChild(grid);
  }
  /* previews play through their own gain, so starting one silences the last */
  function sPrev(play) {
    stEnsure(); initAudio();
    if (SU.pv) SU.pv.disconnect();
    SU.pv = ctx.createGain(); SU.pv.gain.value = 0.8; SU.pv.connect(ctx.destination); play(SU.pv);
  }
  function sPrevNotes(kind, notes, track) {
    sPrev(function (out) {
      var t0 = ctx.currentTime + 0.05, spb = stSpb();
      notes.forEach(function (n) { stPlayNote(track || { kind: kind }, n, t0 + n.t * spb, { in: out }); });
    });
  }
  function sPair(row, chip, play) {
    var w = sEl("span", "st-pair"), b = sEl("button", "st-pv", "\u25b6"); b.setAttribute("aria-label", "Preview " + chip.textContent);
    b.onclick = play; w.appendChild(b); w.appendChild(chip); row.appendChild(w);
  }
  function sInstruments(box) {
    var s = sEl("div", "st-tools"), r = sEl("div", "row"); s.appendChild(sEl("h4", "", "Instruments"));
    Object.keys(ST_KINDS).forEach(function (k) {
      if (k === "audio" || k === "drums" || k === "sampler") return;
      var b = sEl("button", "chip", ST_KINDS[k].n);
      b.onclick = function () { stPush(); var t = stNewTrack(k); ST.proj.tracks.push(t); ST.sel = t.id; stRebuild(); sHeads(); sSize(); sPanel(); stChanged(); sToast("Added " + t.name); };
      var low = k === "bass" || k === "sub" ? 36 : 60;
      sPair(r, b, function () { sPrevNotes(k, [0, 4, 7].map(function (i, n) { return { m: low + i, t: n * 0.5, d: 0.6, v: 0.8 }; })); });
    });
    s.appendChild(r); box.appendChild(s);
  }
  function sKnob(el) {
    var i = el.querySelector("input"), dial = sEl("span", "st-dial");
    function turn() { dial.style.transform = "rotate(" + (-135 + 270 * (i.value - i.min) / (i.max - i.min)) + "deg)"; }
    el.classList.add("st-knob"); el.insertBefore(dial, i); i.addEventListener("input", turn); turn(); return el;
  }

/* ==== 312-studio-sampler.js ==== */
  /* ---------- sampler: record or import a sound, then play it as an instrument ----------
     A sampler track is an ordinary note track (piano roll, blocks, sections, MIDI all work).
     Its sound is t.smp = { buf, root, mode, name }; each note replays it at the right pitch. */
  function stTrackBufs(t) { var out = []; t.clips.forEach(function (c) { out = out.concat(stClipBufs(c)); }); if (t.smp && t.smp.buf) out.push(t.smp.buf); return out; }
  function stSamplePlay(tr, m, t, len) {
    var smp = tr.smp, buf = smp && ST.abuf[smp.buf]; if (!buf) return {};
    var src = ctx.createBufferSource(), e = ctx.createGain(); src.buffer = buf; src.playbackRate.value = Math.pow(2, (m - smp.root) / 12);
    src.connect(e); e.connect(cur); src.start(t);
    if (smp.mode === "gate") { e.gain.setValueAtTime(1, t + len); e.gain.linearRampToValueAtTime(0, t + len + 0.06); src.stop(t + len + 0.07); }
    return { off: function (when) { try { src.stop(when); } catch (x) {} } };
  }
  /* cut silence from both ends, limit to 12 s and bring the peak to a healthy level */
  function stSampleTidy(b) {
    var ch = b.numberOfChannels, n = b.length, sr = b.sampleRate, lo = 0, hi = n - 1, peak = 0, i, c, d;
    for (c = 0; c < ch; c++) { d = b.getChannelData(c); for (i = 0; i < n; i++) peak = Math.max(peak, Math.abs(d[i])); }
    if (peak < 1e-4) return null;
    var thr = peak * 0.03; function loud(i) { for (var k = 0; k < ch; k++) if (Math.abs(b.getChannelData(k)[i]) > thr) return true; return false; }
    while (lo < n && !loud(lo)) lo++; while (hi > lo && !loud(hi)) hi--;
    lo = Math.max(0, lo - Math.round(sr * 0.005)); hi = Math.min(n - 1, hi + Math.round(sr * 0.03)); hi = Math.min(hi, lo + sr * 12);
    var out = ctx.createBuffer(ch, hi - lo + 1, sr), k = 0.9 / peak;
    for (c = 0; c < ch; c++) { var s = b.getChannelData(c), o = out.getChannelData(c); for (i = 0; i <= hi - lo; i++) o[i] = s[lo + i] * k; }
    return out;
  }
  function sSampleSet(t, buf, name) {
    var b = stSampleTidy(buf); if (!b) { sToast("That sound is silent. Try again, a little louder."); return; }
    stPush(); var id = stId(); ST.abuf[id] = b;
    t.smp = { buf: id, root: t.smp ? t.smp.root : 60, mode: t.smp ? t.smp.mode : "oneshot", name: name };
    if (/^Sampler( \d+)?$/.test(t.name)) t.name = name.slice(0, 18);
    sHeads(); sPanel(); stChanged(); sToast("Sample ready. Play it on the keyboard or draw notes.");
  }
  function sSampleImport(t) {
    var inp = sEl("input"); inp.type = "file"; inp.accept = "audio/*";
    inp.onchange = function () {
      var f = inp.files[0]; if (!f) return; stEnsure();
      f.arrayBuffer().then(function (ab) { return new Promise(function (ok, no) { ctx.decodeAudioData(ab, ok, no); }); })
        .then(function (b) { sSampleSet(t, b, f.name.replace(/\.[^.]+$/, "")); }).catch(function () { sToast("That file could not be read as audio."); });
    };
    inp.click();
  }
  function sSampleRecord(t, btn) {
    if (SU.smpRec) { SU.smpRec.stop(); return; }
    if (!navigator.mediaDevices || !window.MediaRecorder) { sToast("This browser cannot record. Import a file instead."); return; }
    navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false } }).then(function (stream) {
      var rec = new MediaRecorder(stream), parts = [], secs = 0, tick;
      rec.ondataavailable = function (e) { if (e.data.size) parts.push(e.data); };
      rec.onstop = function () {
        clearInterval(tick); stream.getTracks().forEach(function (x) { x.stop(); }); SU.smpRec = null; btn.textContent = "Record a sound";
        new Blob(parts).arrayBuffer().then(function (ab) { stEnsure(); return new Promise(function (ok, no) { ctx.decodeAudioData(ab, ok, no); }); })
          .then(function (b) { sSampleSet(t, b, "My recording"); }).catch(function () { sToast("Could not use that recording."); });
      };
      SU.smpRec = rec; rec.start(); btn.textContent = "Stop (0s)";
      tick = setInterval(function () { secs++; btn.textContent = "Stop (" + secs + "s)"; if (secs >= 8) rec.stop(); }, 1000);
    }).catch(function () { sToast("Could not open the microphone."); });
  }
  function sSamplerBar(p, t) {
    var bar = sEl("div", "st-sampler"), smp = t.smp, has = smp && ST.abuf[smp.buf];
    bar.appendChild(sEl("b", "", has ? "Sample: " + smp.name + " (" + ST.abuf[smp.buf].duration.toFixed(1) + " s)" : "No sound yet. Record one or import a file."));
    var rec = sEl("button", "stb sm wd", "Record a sound"); rec.onclick = function () { sSampleRecord(t, rec); }; bar.appendChild(rec);
    var imp = sEl("button", "stb sm wd", "Import a file"); imp.onclick = function () { sSampleImport(t); }; bar.appendChild(imp);
    if (has) {
      var pv = sEl("button", "stb sm wd", "\u25b6 Hear it"); pv.onclick = function () { sPrevNotes("sampler", [{ m: smp.root, t: 0, d: 2, v: 0.9 }], t); }; bar.appendChild(pv);
      var md = sEl("button", "stb sm wd", smp.mode === "gate" ? "Plays while held" : "Plays in full"); md.title = "Play the whole sound each time, or stop it when the note ends";
      md.onclick = function () { stPush(); smp.mode = smp.mode === "gate" ? "oneshot" : "gate"; stChanged(); sPanel(); }; bar.appendChild(md);
      var rt = sEl("select"); rt.setAttribute("aria-label", "Original pitch of the sound");
      for (var m = 36; m <= 84; m++) { var o = sEl("option", "", "Pitch " + ST_NOTE[m % 12] + (Math.floor(m / 12) - 1)); o.value = m; rt.appendChild(o); }
      rt.value = smp.root; rt.onchange = function () { stPush(); smp.root = Number(rt.value); stChanged(); }; bar.appendChild(rt);
    }
    p.appendChild(bar);
  }

/* ==== 313-studio-looper.js ==== */
  /* ---------- looper: record over a loop, lap after lap, and every lap is a layer ----------
     Notes join the track at the end of each lap, so you hear them from the next lap on.
     Audio laps are cut from the recording when you stop and become one new track each. */
  function stRecBeat() { /* the playing position, kept inside the loop while looping */
    var p = stPosNow(), lr = ST.looper && stLoopRange();
    if (lr) { var len = lr[1] - lr[0]; while (p < lr[0]) p += len; while (p >= lr[1]) p -= len; }
    return p;
  }
  function stLapOf(rs) {
    var lr = stLoopRange(), lapSec = (lr[1] - lr[0]) * stSpb();
    return Math.floor((ctx.currentTime - (ST.outLat || 0) - rs.t0) / lapSec);
  }
  function stLooperLap() {
    var rs = ST.recState, lr = stLoopRange(); if (!rs || !lr || !rs.t0 || ctx.currentTime - (ST.outLat || 0) < rs.t0) return; /* t0 is set just after playback starts */
    var lap = stLapOf(rs); if (lap <= rs.lap) return;
    Object.keys(rs.notes).forEach(function (k) { /* a held note ends with the lap and starts again in the next */
      var n = rs.notes[k]; rs.newNotes.push({ tr: n.tr, n: { id: stId(), m: n.m, t: n.t, d: Math.max(0.0625, lr[1] - n.t), v: n.v } }); n.t = lr[0];
    });
    var ids = []; rs.newNotes.forEach(function (x) { x.tr.notes.push(x.n); ids.push([x.tr, x.n.id]); }); rs.newNotes = [];
    if (ids.length) { rs.layers.push(ids); stChanged(); }
    rs.lap = lap; stEmit("looper");
  }
  function stLooperUndo() {
    var rs = ST.recState, ids = rs && rs.layers && rs.layers.pop(); if (!ids) return;
    ids.forEach(function (x) { x[0].notes = x[0].notes.filter(function (n) { return n.id !== x[1]; }); });
    stChanged(); stEmit("looper");
  }
  function stLooperAudio(rs, take, sr) {
    var lr = stLoopRange(), L = Math.round((lr[1] - lr[0]) * stSpb() * sr), laps = Math.floor(take.length / L + 0.5), at = ST.proj.tracks.indexOf(rs.track) + 1, made = false;
    for (var k = 0; k < laps; k++) {
      var seg = new Float32Array(L); seg.set(take.subarray(k * L, Math.min((k + 1) * L, take.length)));
      var e = 0; for (var i = 0; i < L; i += 16) e += seg[i] * seg[i]; if (Math.sqrt(e / (L / 16)) < 0.003) continue;
      var b = ctx.createBuffer(1, L, sr); b.getChannelData(0).set(seg); var id = stId(); ST.abuf[id] = b;
      var t = stNewTrack("audio"); t.name = rs.track.name.slice(0, 16) + " layer " + (k + 1); t.fx = JSON.parse(JSON.stringify(rs.track.fx)); t.vol = rs.track.vol;
      t.clips.push({ id: stId(), buf: id, start: lr[0], off: 0, dur: L / sr, gain: 1, fi: 0, fo: 0 });
      ST.proj.tracks.splice(at++, 0, t); made = true;
    }
    return made;
  }
  function sLooperToggle() {
    ST.looper = !ST.looper;
    if (ST.looper) {
      if (ST.playing) stStop(true);
      var lr = ST.loop && ST.loopA != null && ST.loopB > ST.loopA;
      if (!lr) { ST.loopA = Math.floor(ST.pos / stBpb()) * stBpb(); ST.loopB = ST.loopA + 2 * stBpb(); if (ST.loopB > ST.proj.bars * stBpb()) ST.proj.bars = ST.loopB / stBpb(); }
      ST.loop = true; ST.count = true; sSize();
      sToast("Looper on: arm a track, press record, and play over the loop. Each lap is a layer.");
    }
    sFlags(); sNeed(); sLooperUI();
  }
  function sLooperUI() {
    var b = sQ("#st-looper"), u = sQ("#st-lundo"), rs = ST.recState;
    b.setAttribute("aria-pressed", ST.looper ? "true" : "false");
    b.textContent = ST.looper && ST.rec && rs && rs.looper ? "Lap " + (Math.max(0, rs.lap) + 1) : "Looper";
    u.hidden = !(ST.looper && ST.rec && rs && rs.layers && rs.layers.length);
  }

/* ==== 314-studio-feel.js ==== */
  /* ---------- feel: swing and humanise, applied as the notes are played (the notes themselves never change) ----------
     Swing delays the off-beat sixteenths (100 = a triplet feel). Humanise adds a small, repeatable lateness
     and softness to each note, so it grooves the same way every time you play or export. */
  function stRnd(id, k) {
    var x = k * 7919;
    for (var i = 0; i < String(id).length; i++) x = (Math.imul(x, 31) + String(id).charCodeAt(i)) | 0;
    x ^= x >>> 13; x = Math.imul(x, 0x5bd1e995); x ^= x >>> 15;
    return (x >>> 0) / 4294967296;
  }
  function stFeel(tr, n) {
    var dt = 0, v = n.v;
    if (tr.swing) { var q = (n.t * 4) % 2; if (q > 0.8 && q < 1.2) dt += tr.swing / 100 / 12; }
    if (tr.human) { var h = tr.human / 100; dt += h * 0.03 * stRnd(n.id, 1); v = Math.max(0.05, (v == null ? 0.8 : v) * (1 - h * 0.25 * stRnd(n.id, 2))); }
    return dt || v !== n.v ? { dt: dt, n: Object.assign({}, n, { v: v }) } : { dt: 0, n: n };
  }
  function sFeelBar(p, t) {
    var bar = sEl("div", "st-feel");
    bar.appendChild(sSlider("Swing", t.swing || 0, 0, 100, 5, function (v, fin) { if (fin) stPush(); t.swing = v; stChanged(); }, function (v) { return v ? v + "%" : "Straight"; }));
    bar.appendChild(sSlider("Humanise", t.human || 0, 0, 100, 5, function (v, fin) { if (fin) stPush(); t.human = v; stChanged(); }, function (v) { return v ? v + "%" : "Exact"; }));
    p.appendChild(bar);
  }

/* ==== 315-studio-sig.js ==== */
  /* ---------- time signature: a bar is stBpb() quarter-note beats long ----------
     Only signatures whose bar is a whole number of beats are offered (7/8 and 9/8 are not). */
  var ST_SIGS = [[2, 4], [3, 4], [4, 4], [5, 4], [6, 4], [7, 4], [6, 8], [12, 8]];
  function stSig() { return (ST.proj && ST.proj.sig) || [4, 4]; }
  function stBpb() { var s = stSig(); return s[0] * 4 / s[1]; }
  function stClickStep() { return stSig()[1] === 8 ? 1.5 : 1; } /* 6/8 and 12/8 are felt in dotted quarters */
  function stOnBar(b) { var p = b % stBpb(); return Math.abs(p) < 1e-6 || Math.abs(p - stBpb()) < 1e-6; }
  function sSigBuild() {
    var sel = sQ("#st-sig"); if (sel.options.length) return;
    ST_SIGS.forEach(function (s) { var o = sEl("option", "", s[0] + "/" + s[1]); o.value = s.join("/"); sel.appendChild(o); });
    sel.onchange = function () {
      var s = sel.value.split("/").map(Number), old = stBpb(); if (ST.rec) { sel.value = stSig().join("/"); return; }
      if (ST.playing) stStop(true);
      stPush(); ST.proj.sig = s; ST.proj.marks = ST.proj.marks || [];
      var beats = Math.round(ST.proj.bars * old); ST.proj.bars = Math.max(1, Math.min(128, Math.ceil(beats / stBpb()))); /* the song keeps its length */
      SU.sec = null; stChanged(); stRebuild(); sSize(); sPanel(); sSectionBar(); sNeed();
      sToast("Now in " + s[0] + "/" + s[1] + ". Notes stay on their beats and the bar lines move.");
    };
  }
  function sSigShow() { sQ("#st-sig").value = stSig().join("/"); }

/* ==== 900-init.js ==== */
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

/* ==== 910-pwa.js ==== */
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

})();
