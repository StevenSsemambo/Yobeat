  /* ---------- Lessons: follow the glowing keys, frets and chords ---------- */
  var LS = { early: 0, late: 0, started: 0, nextFn: null, tab: false, on: false, lesson: null, mode: "wait", state: "off", events: [], steps: [], idx: 0, view: 0, t0: 0, spb: 0.75, win: 0.4, tg: [], raf: 0, rows: 1 };
  var lsEl = {}, lsModeChips = {}, lsStars = {}, lsRows = [];
  try { lsStars = JSON.parse(localStorage.getItem("yobeat-stars") || "{}") || {}; } catch (e) { lsStars = {}; }
  function lsSaveStars() { try { localStorage.setItem("yobeat-stars", JSON.stringify(lsStars)); } catch (e) {} }
  function starsText(n) { return "★★★".slice(0, n) + "☆☆☆".slice(0, 3 - n); }

  function buildLessons() {
    ["bar", "exit", "title", "prog", "mode", "hear", "start", "ribbon", "track", "hit", "fb", "count", "res", "stars", "rt", "rs", "coach", "next", "retry", "done"].forEach(function (id) {
      lsEl[id] = document.getElementById("ls-" + id);
    });
    [["wait", "Wait for me"], ["time", "Keep time"]].forEach(function (x) {
      var c = document.createElement("button");
      c.className = "chip"; c.textContent = x[1]; c.setAttribute("aria-pressed", x[0] === LS.mode ? "true" : "false");
      c.addEventListener("click", function () { if (LS.mode !== x[0]) { LS.mode = x[0]; lsReady(); } });
      lsEl.mode.appendChild(c); lsModeChips[x[0]] = c;
    });
    lsEl.exit.addEventListener("click", lsExit);
    lsEl.start.addEventListener("click", lsStart);
    lsEl.retry.addEventListener("click", function () { lsEl.res.hidden = true; lsStart(); });
    lsEl.done.addEventListener("click", lsExit);
    lsEl.hear.addEventListener("click", function () { lsHear(); });
    lsEl.next.addEventListener("click", function () { var f = LS.nextFn; lsExit(); if (f) setTimeout(f, 60); });
  }
  var TAB_LAB = ["E", "A", "D", "G", "B", "e"];
  function lsRowOf(e) { return LS.tab ? lsRows.indexOf(e.key.split("-")[0]) : (e.row || 0); }
  function lsPrepare(l) {
    LS.lesson = l;
    LS.spb = 60 / l.bpm;
    LS.events = l.ev.map(function (e) { return { b: e.b, d: e.d, kind: e.kind, key: e.key, label: e.label, hide: !!e.hide, state: "", el: null, row: 0 }; });
    var map = {}, steps = [];
    LS.events.forEach(function (e) {
      var k = String(Math.round(e.b * 1000));
      if (!map[k]) { map[k] = { b: e.b, evs: [], left: [] }; steps.push(map[k]); }
      map[k].evs.push(e);
    });
    LS.steps = steps;
    LS.endBeat = LS.events.reduce(function (m, e) { return Math.max(m, e.b + e.d); }, 0);
    var gap = 1, last = {};
    LS.events.forEach(function (e) {
      var kk = e.kind + ":" + e.key;
      if (last[kk] !== undefined) gap = Math.min(gap, e.b - last[kk]);
      last[kk] = e.b;
    });
    LS.win = plClamp(Math.max(gap * 0.45, 0.11 / LS.spb), 0.12, 0.5);
    LS.bpb = (l.song && l.song.bpb) || 4;
    LS.chart = !!(l.song && l.song.chart);
    LS.ear = !!l.ear;
    lsRows = [];
    LS.tab = l.inst === "guitar" && LS.events.some(function (e) { return e.kind === "f"; });
    if (LS.tab) lsRows = ["5", "4", "3", "2", "1", "0"];
    LS.rows = Math.max(1, lsRows.length);
    if (!LS.tab) {
      /* Notes played together get their own lane, highest note on top, so none of them hide behind another. */
      var maxn = 1;
      steps.forEach(function (st) {
        var ns = st.evs.filter(function (e) { return e.kind === "n"; }).sort(function (a, b) { return b.key - a.key; });
        ns.forEach(function (e, i) { e.row = Math.min(i, 3); });
        maxn = Math.max(maxn, Math.min(ns.length, 4));
      });
      LS.rows = maxn;
      if (LS.chart) { LS.events.forEach(function (e) { e.row = 0; }); LS.rows = 1; }
    }
    LS.rh = LS.rows > 2 ? 24 : 30;
  }
  function lsBuildRibbon() {
    var tr = lsEl.track;
    tr.innerHTML = "";
    lsEl.ribbon.style.height = (LS.rows * LS.rh + 14) + "px";
    Array.prototype.slice.call(lsEl.ribbon.querySelectorAll(".rowlab")).forEach(function (n) { n.remove(); });
    if (LS.tab) lsRows.forEach(function (sidx, r) {
      var lab = document.createElement("div");
      lab.className = "rowlab"; lab.textContent = TAB_LAB[Number(sidx)]; lab.style.top = (7 + r * LS.rh) + "px"; lab.style.color = "var(--c-keys)";
      lsEl.ribbon.appendChild(lab);
    });
    LS.events.forEach(function (e) {
      var d = document.createElement("div");
      d.className = "rb";
      if (e.hide) d.style.display = "none";
      d.textContent = e.label;
      d.style.top = (7 + (lsRowOf(e) < 0 ? 0 : lsRowOf(e)) * LS.rh) + "px";
      if (LS.rh < 30) d.style.height = (LS.rh - 3) + "px";
      d.style.width = Math.max(34, e.d * 70 - 4) + "px";
      tr.appendChild(d);
      e.el = d;
    });
  }
  function lsResetEvents() {
    LS.events.forEach(function (e) { e.state = ""; if (e.el) e.el.className = "rb"; });
    LS.steps.forEach(function (st) { st.left = st.evs.map(function (e) { return e.kind + ":" + e.key; }); });
    LS.early = 0; LS.late = 0; LS.idx = 0; LS.score = 0; LS.combo = 0; LS.bestCombo = 0; LS.wrong = 0; LS.wb = {}; LS.cnt = { perfect: 0, good: 0, ok: 0, miss: 0 };
  }
  function lsReady() {
    LS.state = "ready";
    lsResetEvents();
    LS.view = LS.steps.length ? LS.steps[0].b : 0;
    Object.keys(lsModeChips).forEach(function (k) { lsModeChips[k].setAttribute("aria-pressed", LS.mode === k ? "true" : "false"); });
    lsEl.start.textContent = "Start";
    lsEl.hear.disabled = LS.ear && LS.hearLeft <= 0;
    lsEl.res.hidden = true;
    lsEl.count.textContent = "";
    lsEl.prog.textContent = LS.ear ? (LS.lesson.prompt || "Listen, then play it back") : LS.lesson.level + " · " + LS.lesson.bpm + " BPM · press Start";
  }
  function lsOpen(l) {
    beatStop(); if (BEAT.el) BEAT.el.hidden = true;
    lsPrepare(l);
    LS.on = true;
    plEl.stage.classList.add("lesson-on");
    lsEl.bar.hidden = false;
    lsEl.ribbon.hidden = !!l.ear;
    lsEl.mode.hidden = !!(l.ear || l.cmp);
    if (l.ear || l.cmp) LS.mode = "wait";
    if (l.ear) LS.hearLeft = l.noHear ? 0 : 3;
    lsEl.title.textContent = l.name;
    openStage(l.inst);
    if (l.inst === "guitar") {
      var cs = [];
      LS.events.forEach(function (e) { if (e.kind === "c" && cs.indexOf(e.key) < 0) cs.push(e.key); });
      if (cs.length) { G_EASY.forEach(function (n) { if (cs.length < 6 && cs.indexOf(n) < 0) cs.push(n); }); plSetChords(cs); } else plSetChords(null);
      if (LS.tab) {
        var fr = LS.events.map(function (e) { return Number(e.key.split("-")[1]); });
        PL.fret = Math.max.apply(null, fr) < G_VIS ? 0 : plClamp(Math.min.apply(null, fr), 0, G_MAX - G_VIS);
        buildGuitar();
      }
    }
    lsBuildRibbon();
    if (l.inst === "piano") {
      var mids = LS.events.map(function (e) { return e.key; });
      var wi = function (m) { var o = Math.floor((m - P_LO) / 12), r = (m - P_LO) % 12; return 7 * o + Math.max(0, WSEM.indexOf(r)); };
      var lo = wi(Math.min.apply(null, mids)), hi = wi(Math.max.apply(null, mids));
      var span = hi - lo + 1;
      var fit = function (n) {
        if (!plEl.track) buildBoard();
        if (plEl.track) { setStart(lo - Math.max(0, Math.floor((PL.vis - span) / 2))); lsBuildRibbon(); }
        else if (n < 20) setTimeout(function () { fit(n + 1); }, 50);
      };
      fit(0);
    }
    lsReady();
    plKeysPaint();
    cancelAnimationFrame(LS.raf);
    LS.raf = requestAnimationFrame(lsFrame);
    if (l.ear) setTimeout(function () { if (LS.on && LS.ear && LS.state === "ready") { lsStart(); if (!l.noHear) lsHear(true); } }, 700);
  }
  function lsStop() {
    LS.state = "off";
    cancelAnimationFrame(LS.raf);
    LS.tg.forEach(function (el) { el.classList.remove("tgt"); });
    LS.tg = [];
  }
  function lessonStop() {
    if (!LS.on) return;
    lsStop();
    LS.on = false;
    plEl.stage.classList.remove("lesson-on");
    lsEl.bar.hidden = true;
    lsEl.ribbon.hidden = true;
    lsEl.mode.hidden = false;
    lsEl.res.hidden = true;
    if (plEl.chords) plSetChords(null);
    plKeysPaint();
    if (typeof lrnRefresh === "function") lrnRefresh();
    lsEl.retry.hidden = false;
    if (typeof earBack === "function") earBack();
    if (typeof cmpBack === "function") cmpBack();
    if (typeof songRefresh === "function") songRefresh();
  }
  function lsExit() { closeStage(); }

  function lsStart() {
    initAudio();
    lsResetEvents();
    LS.started = Date.now();
    LS.state = "run";
    lsEl.res.hidden = true;
    lsEl.start.textContent = "Restart";
    lsEl.hear.disabled = LS.ear ? LS.hearLeft <= 0 : true;
    if (LS.mode === "time") {
      LS.t0 = ctx.currentTime + 0.2 + LS.bpb * LS.spb;
      LS.nextClick = -LS.bpb;
    } else {
      LS.view = LS.steps[0].b;
    }
    cancelAnimationFrame(LS.raf);
    LS.raf = requestAnimationFrame(lsFrame);
  }
  function lsClick(t, accent) {
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = accent ? 1500 : 1000;
    g.gain.setValueAtTime(0.16, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + 0.06);
  }
  function lsFb(txt) {
    lsEl.fb.textContent = txt;
    lsEl.fb.classList.add("show");
    clearTimeout(LS.fbT);
    LS.fbT = setTimeout(function () { lsEl.fb.classList.remove("show"); }, 450);
  }
  function lsFlash(el, cls) {
    if (!el) return;
    el.classList.add(cls);
    setTimeout(function () { el.classList.remove(cls); }, 220);
  }
  function lsElFor(kind, key) {
    if (kind === "n") return plKeys[key] || null;
    if (kind === "p") return plEl.board.querySelector('[data-pad="' + key + '"]');
    if (kind === "f") { var q = key.split("-"); return plEl.board.querySelector('.gc[data-str="' + q[0] + '"][data-fret="' + q[1] + '"]'); }
    return plEl.chords.querySelector('[data-chord="' + key + '"]');
  }
  function lessonHit(kind, key, el) {
    if (GD.expect) gdHit(kind, key);
    if (!LS.on || LS.state !== "run") return;
    var id = kind + ":" + key, i;
    if (LS.mode === "wait") {
      var st = LS.steps[LS.idx];
      if (!st) return;
      i = st.left.indexOf(id);
      if (i >= 0) {
        st.left.splice(i, 1);
        st.evs.forEach(function (e) { if (e.kind === kind && e.key === key && e.el) { e.state = "done"; e.el.classList.add("done"); } });
        if (!st.left.length) {
          LS.idx++;
          lsFb("Nice!");
          if (LS.idx >= LS.steps.length) lsFinish();
        }
      } else {
        LS.wrong++;
        lsFlash(el, "wrong");
      }
    } else {
      var bn = (ctx.currentTime - LS.t0) / LS.spb, best = null, bd = 1e9;
      LS.events.forEach(function (e) {
        if (e.state || e.kind !== kind || e.key !== key) return;
        var d = Math.abs(e.b - bn);
        if (d <= LS.win && d < bd) { best = e; bd = d; }
      });
      if (best) {
        var g = bd <= LS.win * 0.4 ? "perfect" : bd <= LS.win * 0.75 ? "good" : "ok";
        best.state = g; best.dt = bn - best.b;
        if (bn - best.b < -LS.win * 0.4) LS.early++; else if (bn - best.b > LS.win * 0.4) LS.late++;
        best.el.classList.add(g);
        LS.cnt[g]++;
        LS.combo++;
        LS.bestCombo = Math.max(LS.bestCombo, LS.combo);
        LS.score += (g === "perfect" ? 100 : g === "good" ? 60 : 30) + Math.min(LS.combo, 10) * 5;
        lsFb(g === "perfect" ? "Perfect!" : g === "good" ? "Good" : "Early/late");
      } else if (bn > -0.5) {
        LS.combo = 0; LS.wrong++;
        var wbi = Math.max(0, Math.floor(bn / LS.bpb)); LS.wb[wbi] = (LS.wb[wbi] || 0) + 1;
        lsFlash(el, "wrong");
      }
    }
  }
  function lsFinish() {
    if (LS.state === "done") return;
    var total = LS.events.length, stars, title, detail, l0 = LS.lesson;
    if (LS.mode === "time") {
      LS.events.forEach(function (e) { if (!e.state) { e.state = "miss"; e.el.classList.add("miss"); LS.cnt.miss++; } });
      var acc = (LS.cnt.perfect + LS.cnt.good * 0.7 + LS.cnt.ok * 0.4) / total;
      stars = acc >= 0.85 ? 3 : acc >= 0.6 ? 2 : acc >= 0.3 ? 1 : 0;
      title = stars === 3 ? "Great timing!" : stars === 2 ? "Nice playing!" : stars === 1 ? "Getting there" : "Keep practising";
      detail = LS.cnt.perfect + " perfect, " + LS.cnt.good + " good, " + LS.cnt.ok + " early or late, " + LS.cnt.miss + " missed. Score " + LS.score + ", best streak " + LS.bestCombo + ".";
    } else {
      stars = LS.wrong <= 2 ? 3 : LS.wrong <= 6 ? 2 : 1;
      title = stars === 3 ? "Clean run!" : "You finished it";
      detail = LS.wrong === 0 ? "No wrong notes." : LS.wrong + " wrong " + (LS.wrong === 1 ? "tap" : "taps") + ". Try “Keep time” next.";
    }
    var sg = l0.song ? songAfter(l0) : l0.ear ? earAfter(l0) : l0.cmp ? cmpAfter(l0) : null;
    if (sg && sg.mark) { stars = sg.stars; title = sg.title; detail = sg.detail; }
    LS.state = "done";
    LS.tg.forEach(function (el) { el.classList.remove("tgt"); });
    LS.tg = [];
    var l = LS.lesson;
    if (stars > (lsStars[l.id] || 0)) { if (typeof acadStars === "function") acadStars(l.id, stars - (lsStars[l.id] || 0)); lsStars[l.id] = stars; lsSaveStars(); }
    lsEl.stars.innerHTML = [0, 1, 2].map(function (k) { return '<span class="' + (k < stars ? "" : "off") + '">★</span>'; }).join("");
    var fin = typeof lrnOnFinish === "function" ? lrnOnFinish(l, stars, { mode: LS.mode, wrong: LS.wrong, early: LS.early, late: LS.late, cnt: LS.cnt, secs: (Date.now() - LS.started) / 1000 }) : null;
    if (sg) { fin = fin || { coach: "" }; if (sg.coach) fin.coach = sg.coach; fin.next = sg.next; fin.nextLabel = sg.nextLabel; }
    LS.nextFn = fin && fin.next ? fin.next : null;
    lsEl.next.hidden = !LS.nextFn;
    lsEl.next.textContent = fin && fin.nextLabel ? fin.nextLabel : "Next";
    lsEl.coach.textContent = fin ? fin.coach : "";
    lsEl.rt.textContent = title;
    lsEl.rs.textContent = detail;
    lsEl.res.hidden = false;
    lsEl.hear.disabled = LS.ear && LS.hearLeft <= 0;
    lsEl.start.textContent = "Start";
    lsEl.count.textContent = "";
  }

  function lsHear(auto) {
    if (LS.ear && !auto) { if (LS.hearLeft <= 0) return; LS.hearLeft--; }
    initAudio();
    var t0 = ctx.currentTime + 0.15, spb = LS.spb;
    LS.events.forEach(function (e) {
      var t = t0 + e.b * spb;
      if (e.kind === "n") playMidi(e.key, t, Math.max(0.25, e.d * spb * 0.95), 0.8);
      else if (e.kind === "f") { var fq = e.key.split("-"); playMidi(G_LOW[Number(fq[0])] + Number(fq[1]), t, Math.max(0.3, e.d * spb * 0.95), 0.8); }
      else {
        var shape = G_LIB[e.key];
        shape.forEach(function (f, i) { if (f >= 0) playMidi(G_LOW[i] + f, t + i * 0.028, 1.2, 0.75); });
      }
    });
    lsEl.hear.disabled = true;
    setTimeout(function () { if (LS.on && (LS.state !== "run" || LS.ear)) lsEl.hear.disabled = LS.ear && LS.hearLeft <= 0; }, (LS.endBeat * spb + 1) * 1000);
  }

  function lsFrame() {
    if (!LS.on) return;
    var W = lsEl.ribbon.clientWidth || 300, hitX = Math.min(90, W * 0.14);
    lsEl.hit.style.left = hitX + "px";
    lsEl.fb.style.left = hitX + 12 + "px";
    var ref = LS.view, i, tgs = [];
    if (LS.state === "run" && LS.mode === "time") {
      var bn = (ctx.currentTime - LS.t0) / LS.spb;
      ref = bn;
      while (LS.t0 + LS.nextClick * LS.spb < ctx.currentTime + 0.2 && LS.nextClick <= LS.endBeat + 1) {
        var sgs = LS.lesson.song, tt = LS.t0 + LS.nextClick * LS.spb;
        if (sgs && sgs.bkBars && SG.bk && LS.nextClick >= 0) sgBeat(sgs.bkBars, LS.nextClick, tt, LS.spb, LS.bpb);
        else lsClick(tt, ((LS.nextClick % LS.bpb) + LS.bpb) % LS.bpb === 0);
        LS.nextClick++;
      }
      LS.events.forEach(function (e) {
        if (!e.state && e.b + LS.win < bn) { e.state = "miss"; e.el.classList.add("miss"); LS.cnt.miss++; LS.combo = 0; }
        if (!e.state && e.b - bn < 1 && e.b - bn > -LS.win) tgs.push(lsElFor(e.kind, e.key));
      });
      lsEl.count.textContent = bn < -0.05 ? String(Math.min(LS.bpb, Math.ceil(-bn))) : "";
      lsEl.prog.textContent = "Score " + LS.score + " · streak " + LS.combo;
      if (bn > LS.endBeat + 1.2) lsFinish();
    } else if (LS.state === "run") {
      var st = LS.steps[LS.idx];
      if (st) {
        LS.view += (st.b - LS.view) * 0.22;
        ref = LS.view;
        st.left.forEach(function (id) { var q = id.split(":"); tgs.push(lsElFor(q[0], q[0] === "n" ? Number(q[1]) : q[1])); });
        lsEl.prog.textContent = LS.ear ? LS.lesson.prompt || "Note " + (LS.idx + 1) + " of " + LS.steps.length + " · replays left: " + LS.hearLeft : "Step " + (LS.idx + 1) + " of " + LS.steps.length;
      }
    } else if (LS.state === "ready") {
      var st0 = LS.steps[0];
      if (st0) st0.evs.forEach(function (e) { tgs.push(lsElFor(e.kind, e.key)); });
    }
    LS.events.forEach(function (e) {
      var x = hitX + (e.b - ref) * 70;
      var vis = x > -120 && x < W + 20;
      e.el.style.visibility = vis ? "visible" : "hidden";
      if (vis) e.el.style.transform = "translateX(" + x.toFixed(1) + "px)";
    });
    if ((LS.chart && LS.mode === "time") || LS.ear) tgs = [];
    tgs = tgs.filter(function (el) { return !!el; });
    LS.tg.forEach(function (el) { if (tgs.indexOf(el) < 0) el.classList.remove("tgt"); });
    tgs.forEach(function (el) { el.classList.add("tgt"); });
    LS.tg = tgs;
    LS.raf = requestAnimationFrame(lsFrame);
  }

