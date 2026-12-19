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
