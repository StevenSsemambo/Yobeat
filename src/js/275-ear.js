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
