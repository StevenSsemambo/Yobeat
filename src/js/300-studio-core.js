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
