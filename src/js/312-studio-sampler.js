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
