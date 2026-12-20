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
    keys: { n: "E-piano", inst: "keys" }, bass: { n: "Bass", inst: null }, drums: { n: "Drums", inst: null }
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
        tx.onerror = function () { no(tx.error); };
      });
    });
  }
  function stSave() {
    if (!ST.proj) return Promise.resolve();
    ST.proj.saved = Date.now();
    var p = JSON.parse(JSON.stringify(ST.proj)), ids = {};
    p.tracks.forEach(function (t) { t.clips.forEach(function (c) { ids[c.buf] = 1; }); });
    return stTx("projects", "readwrite", function (s) { return s.put(p); }).then(function () {
      return Promise.all(Object.keys(ids).map(function (k) {
        var b = ST.abuf[k];
        if (!b || b.saved) return null;
        var chs = []; for (var c = 0; c < b.numberOfChannels; c++) chs.push(b.getChannelData(c).slice());
        return stTx("audio", "readwrite", function (s) { return s.put({ sr: b.sampleRate, ch: chs }, ST.proj.id + ":" + k); }).then(function () { b.saved = true; });
      }));
    }).then(function () { ST.dirty = false; stEmit("saved"); }).catch(function () {});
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
    p.tracks.forEach(function (t) { t.clips.forEach(function (c) { need.push(c.buf); }); });
    return Promise.all(need.map(function (k) {
      return stTx("audio", "readonly", function (s) { return s.get(p.id + ":" + k); }).then(function (d) {
        if (!d) return;
        stEnsure();
        var b = ctx.createBuffer(d.ch.length, d.ch[0].length, d.sr);
        d.ch.forEach(function (a, i) { b.getChannelData(i).set(a); });
        b.saved = true; ST.abuf[k] = b;
      });
    })).then(function () { stRebuild(); stEmit("load"); });
  }

  /* ---------- undo: snapshots of the project without the recordings themselves ---------- */
  function stSnap() { return JSON.stringify(ST.proj); }
  function stPush() {
    ST.undo.push(stSnap()); if (ST.undo.length > 60) ST.undo.shift();
    ST.redo = []; stChanged();
  }
  function stRestore(js) {
    var keepSel = ST.sel; ST.proj = JSON.parse(js);
    if (!stTrack(keepSel)) keepSel = ST.proj.tracks.length ? ST.proj.tracks[0].id : null;
    ST.sel = keepSel; stRebuild(); stChanged(); stEmit("load");
  }
  function stUndo() { if (!ST.undo.length) return; ST.redo.push(stSnap()); stRestore(ST.undo.pop()); }
  function stRedo() { if (!ST.redo.length) return; ST.undo.push(stSnap()); stRestore(ST.redo.pop()); }

  /* ---------- the mixing graph: every track has EQ, compressor, pan, volume and sends ---------- */
  function stImpulse(c) {
    var len = Math.floor(c.sampleRate * 2.4), b = c.createBuffer(2, len, c.sampleRate);
    for (var ch = 0; ch < 2; ch++) { var d = b.getChannelData(ch); for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
    return b;
  }
  function stBuildMaster(c, dest) {
    var g = { c: c };
    g.master = c.createGain(); g.master.gain.value = ST.proj.master;
    g.lim = c.createDynamicsCompressor(); g.lim.threshold.value = -3; g.lim.knee.value = 0; g.lim.ratio.value = 20; g.lim.attack.value = 0.003; g.lim.release.value = 0.1;
    g.an = c.createAnalyser(); g.an.fftSize = 1024;
    g.master.connect(g.lim); g.lim.connect(g.an); g.an.connect(dest);
    g.rev = c.createConvolver(); g.rev.buffer = stImpulse(c);
    g.revIn = c.createGain(); g.revOut = c.createGain(); g.revOut.gain.value = 0.9;
    g.revIn.connect(g.rev); g.rev.connect(g.revOut); g.revOut.connect(g.master);
    g.dly = c.createDelay(2); g.dly.delayTime.value = stSpb() * 0.5;
    g.dlyFb = c.createGain(); g.dlyFb.gain.value = 0.38; g.dlyLp = c.createBiquadFilter(); g.dlyLp.type = "lowpass"; g.dlyLp.frequency.value = 3200;
    g.dlyIn = c.createGain(); g.dlyOut = c.createGain(); g.dlyOut.gain.value = 0.8;
    g.dlyIn.connect(g.dly); g.dly.connect(g.dlyLp); g.dlyLp.connect(g.dlyFb); g.dlyFb.connect(g.dly); g.dlyLp.connect(g.dlyOut); g.dlyOut.connect(g.master);
    return g;
  }
  function stBuildChan(c, g, tr) {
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
    h.in.connect(h.pm); h.pm.connect(h.hp); h.hp.connect(h.lo); h.lo.connect(h.mi); h.mi.connect(h.hi); h.hi.connect(h.cp); h.cp.connect(h.pan); h.pan.connect(h.av); h.av.connect(h.vol);
    h.vol.connect(g.master); h.vol.connect(h.rs); h.rs.connect(g.revIn); h.vol.connect(h.ds); h.ds.connect(g.dlyIn);
    stSetChan(h, tr, true);
    return h;
  }
  function stAnySolo() { return ST.proj.tracks.some(function (t) { return t.solo; }); }
  function stSetChan(h, tr, now) {
    var f = tr.fx, any = stAnySolo(), audible = !tr.mute && (!any || tr.solo);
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
    Object.keys(ST.chans).forEach(function (k) { try { ST.chans[k].vol.disconnect(); ST.chans[k].in.disconnect(); } catch (e) {} });
    ST.chans = {};
    ST.proj.tracks.forEach(function (t) { ST.chans[t.id] = stBuildChan(ctx, ST.g, t); });
    ST.g.master.gain.value = ST.proj.master;
    ST.g.dly.delayTime.value = stSpb() * 0.5;
    stMonRefresh();
  }
  function stFx(tr) {
    if (!ST.chans[tr.id]) return;
    stSetChan(ST.chans[tr.id], tr);
    if (ST.g) { ST.g.dly.delayTime.value = stSpb() * (tr.fx.dlyT || 0.5); ST.g.master.gain.value = ST.proj.master; }
  }
  function stFxAll() { ST.proj.tracks.forEach(stFx); }

  /* ---------- sounds: instruments, bass and drums all play into a track's input ---------- */
  function stBass(m, t, len, vel) {
    var o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), lp = ctx.createBiquadFilter(), og = ctx.createGain(), f = midiFreq(m);
    o.type = "triangle"; o.frequency.value = f; o2.type = "sine"; o2.frequency.value = f * 2;
    lp.type = "lowpass"; lp.frequency.setValueAtTime(950, t); lp.frequency.exponentialRampToValueAtTime(280, t + 0.28);
    og.gain.value = 0.18; o2.connect(og); og.connect(lp); o.connect(lp);
    var d = Math.max(0.12, len);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.9 * vel, t + 0.012); g.gain.setValueAtTime(0.9 * vel, t + d * 0.85); g.gain.exponentialRampToValueAtTime(0.001, t + d + 0.12);
    lp.connect(g); g.connect(cur); o.start(t); o2.start(t); o.stop(t + d + 0.2); o2.stop(t + d + 0.2);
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
    else if (tr.kind === "bass") stBass(n.m, t, len, 1);
    else (INSTR[ST_KINDS[tr.kind].inst] || INSTR.piano)(midiFreq(n.m), t, len);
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
    var c2 = { id: stId(), buf: c.buf, start: beat, off: c.off + at, dur: c.dur - at, gain: c.gain, mute: c.mute, fi: 0, fo: c.fo || 0, orig: c.orig };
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
    var p = ST.proj, end = p.bars * 4;
    return ST.loop && ST.loopA != null && ST.loopB > ST.loopA ? [ST.loopA, ST.loopB] : (ST.loop ? [0, end] : null);
  }
  function stSchedChunk(a, t0) {
    var spb = stSpb(), b = a + ST_CHUNK;
    ST.proj.tracks.forEach(function (tr) {
      var ch = ST.chans[tr.id]; if (!ch) return;
      stAutoChunk(tr, ch, a, b, t0, spb);
      if (tr.kind !== "audio") {
        tr.notes.forEach(function (n) { if (n.t >= a - 1e-6 && n.t < b - 1e-6) stPlayNote(tr, n, t0 + (n.t - a) * spb, ch); });
      } else {
        tr.clips.forEach(function (c) {
          if (c.start >= a - 1e-6 && c.start < b - 1e-6) { var s = stPlayClip(c, t0 + (c.start - a) * spb, 0, ch); if (s) ST.active.push(s); }
        });
      }
    });
    if (ST.metro && (ST.rec || ST.metroAlways !== false)) {
      var first = Math.ceil(a - 1e-6);
      for (var bt = first; bt < b - 1e-6; bt++) stClick(t0 + (bt - a) * spb, ((bt % 4) + 4) % 4 === 0);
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
    if (ST.rec && stPunchOk() && stPosNow() >= ST.punchB + 0.05) { stStop(true); return; }
    var spb = stSpb(), end = ST.proj.bars * 4, lr = stLoopRange();
    while (ST.nextT < ctx.currentTime + 0.2) {
      if (ST.next >= 0) {
        if (lr && ST.next >= lr[1] - 1e-6) { ST.next = lr[0]; stSpanning(ST.next, ST.nextT); }
        else if (!lr && ST.next >= end + 2) { stStop(true); return; }
        stSchedChunk(ST.next, ST.nextT);
      } else if (ST.metro) {
        for (var bt = Math.ceil(ST.next - 1e-6); bt < ST.next + ST_CHUNK - 1e-6 && bt < 0; bt++) stClick(ST.nextT + (bt - ST.next) * spb, ((bt % 4) + 4) % 4 === 0);
      }
      ST.next += ST_CHUNK; ST.nextT += ST_CHUNK * spb;
    }
  }
  function stPosNow() {
    if (!ST.playing) return ST.pos;
    var spb = stSpb(), p = ST.next - (ST.nextT - (ctx.currentTime - (ST.outLat || 0))) / spb;
    return p;
  }
  function stPlay(from, withRec) {
    stEnsure(); if (ST.playing) stStop(true);
    stRebuild();
    var spb = stSpb(), start = from == null ? ST.pos : from;
    var pre = withRec && ST.count ? -4 : 0;
    ST.outLat = (ctx.outputLatency || 0) + (ctx.baseLatency || 0);
    ST.startBeat = start; ST.playing = true;
    ST.next = start + pre; ST.nextT = ctx.currentTime + 0.12; ST.active = [];
    if (pre === 0) stSpanning(start, ST.nextT);
    ST.pos = start;
    clearInterval(ST.timer); ST.timer = setInterval(stTick, 25); stTick();
    stEmit("transport");
  }
  function stStop(keepPos) {
    var wasRec = ST.rec;
    if (ST.rec) stRecFinish();
    if (!ST.playing && !wasRec) { if (!keepPos) ST.pos = 0; stEmit("transport"); return; }
    var p = stPosNow();
    ST.playing = false; clearInterval(ST.timer);
    ST.active.forEach(function (s) { try { s.stop(); } catch (e) {} }); ST.active = [];
    if (ctx && ST.proj) stRebuild();
    ST.pos = keepPos === true ? Math.max(0, Math.min(p, ST.proj.bars * 4)) : (ST.startBeat || 0);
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
    if (ST.inp && ST.inp.stream.active && ST.inp.ctx === ctx) return Promise.resolve(ST.inp);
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
      return inp;
    });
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
      if (stPunchOk()) ST.pos = Math.max(0, ST.punchA - 4 * (ST.preroll || 0));
      if (inp) {
        var sp = ctx.createScriptProcessor(4096, 1, 1), z = ctx.createGain(); z.gain.value = 0;
        sp.onaudioprocess = function (e) {
          var rs = ST.recState; if (!rs || !ST.rec) return;
          rs.chunks.push({ t: e.playbackTime, d: new Float32Array(e.inputBuffer.getChannelData(0)) });
        };
        inp.gain.connect(sp); sp.connect(z); z.connect(ctx.destination);
        ST.recState.sp = sp; ST.recState.z = z;
      }
      stPlay(ST.pos, true);
      ST.recState.startBeat = ST.startBeat;
      ST.recState.t0 = ST.count ? ST.nextT + 4 * spb : ST.nextT;
      if (audioTr && ST.chans[audioTr.id]) {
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
    var beat = stPosNow();
    if (beat < rs.startBeat) return;
    if (stPunchOk() && down && (beat < ST.punchA || beat >= ST.punchB)) return;
    var tr = stArmed().filter(function (t) { return t.kind !== "audio"; })[0]; if (!tr) return;
    if (down) rs.notes[m] = { m: m, t: beat, v: vel, tr: tr };
    else if (rs.notes[m]) { var n = rs.notes[m]; delete rs.notes[m]; rs.newNotes.push({ tr: n.tr, n: { id: stId(), m: n.m, t: n.t, d: Math.max(0.0625, beat - n.t), v: n.v } }); }
  }
  function stRecFinish() {
    var rs = ST.recState; if (!rs) { ST.rec = false; return; }
    ST.rec = false; var spb = stSpb(), endBeat = stPosNow();
    Object.keys(rs.notes).forEach(function (k) { var n = rs.notes[k]; rs.newNotes.push({ tr: n.tr, n: { id: stId(), m: n.m, t: n.t, d: Math.max(0.0625, endBeat - n.t), v: n.v } }); });
    var changed = false;
    if (rs.newNotes.length || (rs.track && rs.chunks.length)) stPush();
    rs.newNotes.forEach(function (x) { if (stPunchOk()) x.n.d = Math.max(0.0625, Math.min(x.n.d, ST.punchB - x.n.t)); x.tr.notes.push(x.n); changed = true; });
    if (rs.inp) {
      try { rs.sp.disconnect(); rs.z.disconnect(); } catch (e) {}
      if (!ST.inKeep) stInputClose();
      if (rs.track && rs.chunks.length) {
        var sr = ctx.sampleRate, total = 0; rs.chunks.forEach(function (c) { total += c.d.length; });
        var all = new Float32Array(total), o = 0; rs.chunks.forEach(function (c) { all.set(c.d, o); o += c.d.length; });
        var t00 = rs.chunks[0].t, lat = (ST.latency || 0) / 1000 + (ctx.baseLatency || 0) + (ctx.outputLatency || 0);
        var skip = Math.max(0, Math.round((rs.t0 - t00 + lat) * sr));
        var take = all.subarray(Math.min(skip, all.length));
        if (take.length > sr * 0.05) {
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
    ST.recState = null;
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
        };
      };
      acc.inputs.forEach(hook);
      acc.onstatechange = function () { acc.inputs.forEach(hook); stEmit("midi"); };
      ST.midiAcc = acc; stEmit("midi");
    }).catch(function () { ST.midi = false; });
  }
  var stHeld = {};
  function stLive(m, vel, down) {
    if (!ST.proj) return;
    var tr = stLiveTrack(); if (!tr) return;
    stEnsure();
    if (!ST.chans[tr.id]) stRebuild();
    if (down) {
      if (stHeld[m]) return; stHeld[m] = 1;
      stPlayNote(tr, { m: tr.kind === "drums" ? (m % 8) : m, t: 0, d: 0.5, v: 0.4 + 0.6 * vel }, ctx.currentTime + 0.005, ST.chans[tr.id]);
      stRecNote(tr.kind === "drums" ? (m % 8) : m, 0.4 + 0.6 * vel, true);
    } else { delete stHeld[m]; stRecNote(tr.kind === "drums" ? (m % 8) : m, 0, false); }
    stEmit("live:" + m + ":" + (down ? 1 : 0));
  }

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
  /* Pitch correction: find each singing note, work out how far it is from the nearest note of the key,
     then move it there with pitch-synchronous overlap-add (the classic way voice pitch shifters work). */
  function stAutoTune(buf, o) {
    var sr = buf.sampleRate, x = stMono(buf), N = x.length, hop = 256, f0 = stPitch(x, sr, hop), F = f0.length;
    var shift = new Float32Array(F), cur2 = 0, alpha = o.speed <= 0 ? 1 : Math.max(0.03, 1 - o.speed * 0.97);
    var med = new Float32Array(F);
    for (var i = 0; i < F; i++) { var w = []; for (var k = -2; k <= 2; k++) if (f0[i + k] > 0) w.push(f0[i + k]); w.sort(function (a, b) { return a - b; }); med[i] = w.length >= 3 ? w[w.length >> 1] : 0; }
    for (var j = 0; j < F; j++) {
      var tgt = 0;
      if (med[j] > 0) { var midi = 69 + 12 * Math.log(med[j] / 440) / Math.LN2; tgt = (stNearestNote(midi, o.key, o.scale) - midi) * o.strength; }
      cur2 += (tgt - cur2) * (med[j] > 0 ? alpha : 0.5); shift[j] = med[j] > 0 ? cur2 : 0;
      if (med[j] <= 0) cur2 *= 0.5;
    }
    /* analysis marks: one per pitch period, on the waveform peak */
    var marks = [], pos = 0, T0 = 0;
    function f0At(p) { var fi = Math.min(F - 1, Math.max(0, Math.round(p / hop))); return med[fi]; }
    while (pos < N) {
      var fr = f0At(pos);
      if (fr > 0) {
        T0 = sr / fr; var lo = Math.floor(pos), hi = Math.min(N - 1, Math.floor(pos + T0 * 1.05)), bp = lo, bv = -1;
        for (var s2 = lo; s2 <= hi; s2++) { var v = Math.abs(x[s2]); if (v > bv) { bv = v; bp = s2; } }
        if (marks.length && bp - marks[marks.length - 1] < T0 * 0.6) bp = Math.floor(marks[marks.length - 1] + T0);
        marks.push(bp); pos = bp + Math.max(8, T0 * 0.95);
      } else pos += hop;
    }
    var out = new Float32Array(N), wsum = new Float32Array(N), ts = 0, mi = 0;
    while (ts < N) {
      var fi2 = Math.min(F - 1, Math.floor(ts / hop)), fr2 = med[fi2];
      if (fr2 > 0 && marks.length) {
        var T = sr / fr2, rho = Math.pow(2, shift[fi2] / 12);
        while (mi + 1 < marks.length && Math.abs(marks[mi + 1] - ts) <= Math.abs(marks[mi] - ts)) mi++;
        while (mi > 0 && Math.abs(marks[mi - 1] - ts) < Math.abs(marks[mi] - ts)) mi--;
        var m0 = marks[mi], R = Math.max(16, Math.round(T));
        for (var q = -R; q < R; q++) {
          var si = m0 + q, oi = Math.round(ts) + q; if (si < 0 || si >= N || oi < 0 || oi >= N) continue;
          var wv = 0.5 * (1 + Math.cos(Math.PI * q / R)); out[oi] += x[si] * wv; wsum[oi] += wv;
        }
        ts += T / rho;
      } else {
        var H = 128;
        for (var q2 = -H; q2 < H; q2++) {
          var oi2 = Math.round(ts) + q2; if (oi2 < 0 || oi2 >= N) continue;
          var wv2 = 0.5 * (1 + Math.cos(Math.PI * q2 / H)); out[oi2] += x[oi2] * wv2; wsum[oi2] += wv2;
        }
        ts += H;
      }
    }
    var res = ctx.createBuffer(1, N, sr), od = res.getChannelData(0);
    for (var z = 0; z < N; z++) od[z] = wsum[z] > 0.25 ? out[z] / wsum[z] : x[z];
    return res;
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
    var old = ST.abuf[clip.buf], id = stId(); ST.abuf[id] = nb; clip.buf = id;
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
  function stRender() {
    stEnsure();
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
      p.tracks.forEach(function (t) { chans[t.id] = stBuildChan(off, g, t); });
      p.tracks.forEach(function (t) {
        var ch = chans[t.id];
        t.notes.forEach(function (n) { stPlayNote(t, n, n.t * spb, ch); });
        t.clips.forEach(function (c) { stPlayClip(c, c.start * spb, 0, ch); });
        stAutoFull(t, ch, spb);
      });
    } finally { ctx = real; cur = realCur; ST.g = realG; ST.chans = realChans; }
    return off.startRendering();
  }
