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
