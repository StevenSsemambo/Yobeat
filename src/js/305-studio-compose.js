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
