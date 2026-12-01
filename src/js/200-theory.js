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
