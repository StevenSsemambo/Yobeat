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
