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
