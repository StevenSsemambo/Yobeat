  /* ---------- Academy: ranks, the daily session, unit checkpoints, level pages for Pro, diplomas ---------- */
  var ACAD_RANKS = [{ n: "Newcomer", x: 0 }, { n: "Student", x: 150 }, { n: "Player", x: 450 }, { n: "Performer", x: 1000 }, { n: "Musician", x: 2000 }, { n: "Artist", x: 3500 }, { n: "Maestro", x: 6000 }];
  var ACAD_TIERS = [
    { k: "F", n: "Foundation Diploma", short: "Foundation", lv: [1, 2, 3, 4], skills: "first notes, chords, steady rhythm and simple songs" },
    { k: "I", n: "Intermediate Diploma", short: "Intermediate", lv: [5, 6, 7, 8], skills: "playing in any key, styles and grooves, ear skills and writing your own music" },
    { k: "P", n: "Professional Diploma", short: "Professional", lv: [9, 10], skills: "professional repertoire, chart reading, transposing, ear and skills checks and an original song" }
  ];
  var ACAD_CP = null;

  function acadRank(xp) {
    var i = 0;
    while (i + 1 < ACAD_RANKS.length && xp >= ACAD_RANKS[i + 1].x) i++;
    var nx = ACAD_RANKS[i + 1], cur = ACAD_RANKS[i];
    return { i: i, name: cur.n, next: nx ? nx.n : null, from: cur.x, to: nx ? nx.x : cur.x, frac: nx ? (xp - cur.x) / (nx.x - cur.x) : 1 };
  }
  function acadXp(n, why) {
    var before = acadRank(STU.xp || 0).i;
    STU.xp = (STU.xp || 0) + n; stuSave();
    var after = acadRank(STU.xp);
    if (after.i > before) acadCelebrate("Rank up: " + after.name, "You now have " + STU.xp + " XP. " + (after.next ? "Next rank: " + after.next + "." : "You have reached the top rank."), "♫");
    else lrnToast("+" + n + " XP · " + why);
    if ($id("lrn-rank")) acadRenderRank();
  }
  function acadStars(id, delta) {
    if (id.indexOf("ear:") === 0 || id.indexOf("cmp:") === 0) return;
    acadXp(delta * (id.indexOf("song:") === 0 ? 15 : 10), id.indexOf("song:") === 0 ? "Song progress" : "Lesson progress");
  }
  function buildAcademy() {
    if (STU.xp === undefined) {
      var xp = 0;
      Object.keys(lsStars).forEach(function (k) { if (k.indexOf(":") < 0) xp += 10 * lsStars[k]; else if (k.indexOf("song:") === 0) xp += 15 * lsStars[k]; });
      Object.keys(SGE).forEach(function (k) { if (SGE[k].pass) xp += 100; });
      STU.xp = xp; stuSave();
    }
    if (!STU.cp) STU.cp = {};
    if (!STU.dip) STU.dip = {};
  }
  function acadInit() { acadCheckDiplomas(true); }

  /* ---- Celebration card ---- */
  function acadCelebrate(title, sub, glyph) {
    var old = document.getElementById("acad-cele"); if (old) old.remove();
    var ov = mk("div", "cele"), card = mk("div", "cele-card"), i;
    ov.id = "acad-cele"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-label", title);
    for (i = 0; i < 18; i++) { var n = mk("span", "cele-n", i % 3 === 0 ? "♫" : i % 3 === 1 ? "♪" : "♩"); n.style.left = (3 + i * 5.4) + "%"; n.style.animationDelay = (i % 6) * 0.18 + "s"; n.style.animationDuration = (2.4 + (i % 5) * 0.4) + "s"; ov.appendChild(n); }
    card.appendChild(mk("div", "cele-g", glyph || "★")); card.appendChild(mk("h3", "", title)); card.appendChild(mk("p", "", sub));
    var b = mk("button", "cta big", "Keep going"); b.addEventListener("click", function () { ov.remove(); });
    card.appendChild(b); ov.appendChild(card); document.body.appendChild(ov);
    setTimeout(function () { try { b.focus(); } catch (e) {} }, 60);
  }

  /* ---- Hero rank bar ---- */
  function acadRenderRank() {
    var box = $id("lrn-rank"), r = acadRank(STU.xp || 0);
    box.innerHTML = "";
    box.appendChild(mk("b", "", r.name));
    var bar = mk("div", "pbar"), fill = mk("i"); fill.style.width = Math.round(r.frac * 100) + "%"; bar.appendChild(fill); box.appendChild(bar);
    box.appendChild(mk("small", "", r.next ? (STU.xp || 0) + " / " + r.to + " XP" : (STU.xp || 0) + " XP"));
  }

  /* ---- Today's session: a warm-up, something new, and a song ---- */
  function acadPlan() {
    var inst = STU.inst, d = dayKey(), t = STU.today;
    if (t && t.d === d && t.inst === inst) return t;
    var all = curAllSkills(inst), done = all.filter(function (s) { return lrnSkillStars(s.id) > 0 && lrnLessonFor(s.id); }), wid = null, nx = lrnNextSkill(), sid = null;
    if (done.length) {
      done.sort(function (a, b) { return (lrnSkillStars(a.id) - lrnSkillStars(b.id)) || ((STU.mistakes[b.id] || 0) - (STU.mistakes[a.id] || 0)); });
      var low = done.filter(function (s) { return lrnSkillStars(s.id) === lrnSkillStars(done[0].id); });
      wid = low[Math.floor(Date.now() / 864e5) % low.length].id;
    }
    var songs = SONGS.filter(function (s) { return s.inst === inst && s.lv <= Math.max(1, STU.lv[inst] || 1); });
    var open = songs.filter(function (s) { return !sgPassed(s.id); });
    if (open.length) { var lvm = Math.max.apply(null, open.map(function (s) { return s.lv; })); var top = open.filter(function (s) { return s.lv === lvm; }); sid = top[0].id; }
    else if (songs.length) sid = songs[Math.floor(Date.now() / 864e5) % songs.length].id;
    t = STU.today = { d: d, inst: inst, wid: wid, nid: nx ? nx.id : null, sid: sid, w: wid ? 0 : 1, n: nx ? 0 : 1, s: sid ? 0 : 1, paid: 0 };
    stuSave();
    return t;
  }
  function acadMark(kind) {
    var t = acadPlan();
    if (t[kind]) return;
    t[kind] = 1;
    if (t.w && t.n && t.s && !t.paid) { t.paid = 1; stuSave(); acadXp(25, "Daily session complete"); acadCelebrate("Session complete", "Today's practice is done and your streak is safe. Come back tomorrow for a new one.", "♪"); }
    else stuSave();
    acadRenderToday();
  }
  function acadOnExercise(l, stars) {
    if (!l.skill) return;
    var t = acadPlan();
    if (l.skill === t.wid) acadMark("w");
    if (l.skill === t.nid && stars > 0) acadMark("n");
  }
  function acadRenderToday() {
    var box = $id("lrn-today");
    if (!box) return;
    if (!STU.onboarded) { box.hidden = true; return; }
    box.hidden = false;
    acadRenderRank();
    var t = acadPlan(), inst = STU.inst;
    box.innerHTML = "";
    var head = mk("div", "tdhead"), n = (t.w ? 1 : 0) + (t.n ? 1 : 0) + (t.s ? 1 : 0);
    head.appendChild(mk("span", "lbl", "Today's session"));
    head.appendChild(mk("small", "", n + " of 3 done · +25 XP when complete"));
    box.appendChild(head);
    function row(done, kind, title, sub, fn) {
      var b = mk("button", "skill tdrow"), ic = mk("span", "sico" + (done ? " done" : ""), done ? "✓" : ""), tx = mk("span", "stx");
      tx.appendChild(mk("small", "tdk", kind)); tx.appendChild(mk("strong", "", title)); tx.appendChild(mk("small", "", sub));
      b.appendChild(ic); b.appendChild(tx); b.addEventListener("click", fn); box.appendChild(b);
    }
    if (t.wid) { var w = CUR_BY_ID[t.wid]; row(!!t.w, "Warm up", w.title, "Replay a skill you have learned and beat your stars", function () { lrnOpenSkill(t.wid); }); }
    if (t.nid) { var nn = CUR_BY_ID[t.nid]; row(!!t.n, "Learn something new", nn.title, "Level " + nn.lv + " · " + nn.unit, function () { lrnOpenSkill(t.nid); }); }
    if (t.sid) { var sg = SG_BY[t.sid]; row(!!t.s, "Play a song", sg.title, sg.tag + (sgPassed(sg.id) ? " · passed, play it again" : " · Level " + sg.lv), function () { sgOpen(t.sid); }); }
    if (!t.wid && !t.nid && !t.sid) box.appendChild(mk("p", "hint", "Everything is done. Try an exam or write a song of your own."));
    void inst;
  }

  /* ---- Unit checkpoints: play the last exercise of each of the three skills, in time ---- */
  function acadCpKey(inst, lv, ui) { return inst + ":" + lv + ":" + ui; }
  function acadUnitIndex(L, u) { return L.units.indexOf(u); }
  function acadUnitFooter(card, inst, L, u) {
    var ui = acadUnitIndex(L, u), rec = (STU.cp || {})[acadCpKey(inst, L.lv, ui)], ready = u.skills.every(function (s) { return lrnSkillStars(s.id) > 0; });
    var b = mk("button", "skill sg-exam cprow"), ic = mk("span", "sico" + (rec && rec.pass ? " done" : ""), rec && rec.pass ? "✓" : "★"), tx = mk("span", "stx");
    tx.appendChild(mk("strong", "", "Unit checkpoint"));
    tx.appendChild(mk("small", "", rec && rec.pass ? "Passed · " + rec.date + " · tap to play it again" : ready ? "Play one exercise from each skill in time. You need 2 stars on all three." : "Finish the three skills above to unlock"));
    b.appendChild(ic); b.appendChild(tx);
    if (!ready && !(rec && rec.pass)) b.classList.add("lockedrow");
    b.addEventListener("click", function () { if (ready || (rec && rec.pass)) acadCpStart(inst, L.lv, ui); else lrnToast("Finish the three skills in this unit first."); });
    card.appendChild(b);
  }
  function acadCpStart(inst, lv, ui) {
    var u = CUR[inst][lv - 1].units[ui], items = [];
    u.skills.forEach(function (s) { var L = lrnLessonFor(s.id); if (L) { var it = lrnPlayable(L, L.exercises.length - 1); if (it) { it.cp = true; it.level = "Checkpoint · " + u.title; items.push(it); } } });
    if (!items.length) { lrnToast("These lessons are not ready offline yet."); return; }
    ACAD_CP = { inst: inst, lv: lv, ui: ui, items: items, i: 0, res: [] };
    lrnCloseSheet("lesson-sheet");
    LS.mode = "time";
    lsOpen(items[0]);
  }
  function acadCpAfter(l, stars) {
    var cp = ACAD_CP;
    if (!cp || cp.items[cp.i] === undefined || cp.items[cp.i].id !== l.id) return null;
    cp.res[cp.i] = stars;
    var out = { coach: "" }, last = cp.i + 1 >= cp.items.length;
    if (!last) {
      out.coach = "Checkpoint piece " + (cp.i + 1) + " of " + cp.items.length + (stars >= 2 ? ": good." : ": below the 2-star mark. You can retry it, or carry on.");
      out.next = function () { cp.i++; LS.mode = "time"; lsOpen(cp.items[cp.i]); }; out.nextLabel = "Next piece";
      return out;
    }
    var ok = cp.items.every(function (it, k) { return (cp.res[k] || 0) >= 2; }), key = acadCpKey(cp.inst, cp.lv, cp.ui), old = STU.cp[key];
    if (ok && !(old && old.pass)) { STU.cp[key] = { pass: true, date: dayKey() }; stuSave(); acadXp(50, "Checkpoint passed"); }
    out.coach = ok ? "Checkpoint passed. This unit is yours." : "Not yet: you need 2 stars on all three pieces. Replay the skills that fell short, then try again.";
    out.next = function () { showView("learn"); lrnRefresh(); }; out.nextLabel = "Back to your path";
    ACAD_CP = null;
    return out;
  }

  /* ---- Level pages: exam row for 1 to 8, the whole page for Pro levels ---- */
  function acadExamRow(inst, lv) {
    var rec = SGE[sgExKey(inst, lv)], n = sgLevelSongs(inst, lv).length;
    var b = mk("button", "skill sg-exam"), ic = mk("span", "sico" + (rec && rec.pass ? " done" : ""), rec && rec.pass ? "✓" : "★"), tx = mk("span", "stx");
    tx.appendChild(mk("strong", "", "Level " + lv + " exam"));
    tx.appendChild(mk("small", "", rec && rec.pass ? "Passed · " + Math.round(rec.avg) + "% · view your certificate" : "Perform all " + n + " pieces" + (lv >= 9 ? ", then the ear and skills check" + (lv >= 10 ? " and a song of your own" : "") : "") + " to earn your certificate"));
    b.appendChild(ic); b.appendChild(tx); b.addEventListener("click", function () { sgOpenExamView(inst, lv); });
    return b;
  }
  function acadLevelFooter(box, inst, lv) {
    var card = mk("section", "unit"); card.appendChild(mk("h4", "", "Level exam"));
    card.appendChild(acadExamRow(inst, lv));
    box.appendChild(card);
  }
  function acadProFrac(inst, lv) {
    var s = sgLevelSongs(inst, lv); if (!s.length) return 0;
    return s.filter(function (x) { return sgPassed(x.id); }).length / s.length;
  }
  function acadRenderPro(box, inst, lv) {
    var head = mk("div", "lvhead"), songs = sgLevelSongs(inst, lv);
    head.appendChild(mk("h3", "", "Level " + lv + ": " + sgLvTitle(inst, lv)));
    head.appendChild(mk("p", "", Math.round(acadProFrac(inst, lv) * 100) + "% of the pieces passed"));
    box.appendChild(head);
    var c1 = mk("section", "unit"); c1.appendChild(mk("h4", "", "Pieces"));
    songs.forEach(function (s) {
      var b = mk("button", "skill"), ic = mk("span", "sico" + (sgPassed(s.id) ? " done" : ""), sgPassed(s.id) ? "✓" : "♪"), tx = mk("span", "stx");
      tx.appendChild(mk("strong", "", s.title)); tx.appendChild(mk("small", "", s.tag + " · " + s.bars + " bars" + (SGP[s.id] ? " · best " + sgPctFmt(s.id) : "")));
      b.appendChild(ic); b.appendChild(tx); b.appendChild(mk("span", "sg-st", starsText(sgSongStars(s.id))));
      b.addEventListener("click", function () { sgOpen(s.id); });
      c1.appendChild(b);
    });
    box.appendChild(c1);
    var c2 = mk("section", "unit"); c2.appendChild(mk("h4", "", "Skills"));
    var ek = lv >= 10 ? "p2" : "p1", er = EAR_REC[inst + ":" + ek], eb = mk("button", "skill"), ei = mk("span", "sico" + (er && er.best >= EAR_CFG[ek].pass ? " done" : ""), er && er.best >= EAR_CFG[ek].pass ? "✓" : "♫"), et = mk("span", "stx");
    et.appendChild(mk("strong", "", EAR_CFG[ek].title)); et.appendChild(mk("small", "", "Practice it here. It is part of the Level " + lv + " exam" + (er ? " · best " + Math.floor(er.best * 100) + "%" : "")));
    eb.appendChild(ei); eb.appendChild(et); eb.addEventListener("click", function () { earStart(inst, ek, "practice"); }); c2.appendChild(eb);
    if (lv >= 10) {
      var cr = CMP_REC[inst], cb = mk("button", "skill"), ci = mk("span", "sico" + (cr && cr.best >= CMP_PASS ? " done" : ""), cr && cr.best >= CMP_PASS ? "✓" : "✎"), ct = mk("span", "stx");
      ct.appendChild(mk("strong", "", "Write a song")); ct.appendChild(mk("small", "", "Choose chords, write a tune and perform it" + (cr ? " · best " + cr.best + "/10" : "")));
      cb.appendChild(ci); cb.appendChild(ct); cb.addEventListener("click", function () { cmpStart(inst, "practice"); }); c2.appendChild(cb);
    }
    box.appendChild(c2);
    var c3 = mk("section", "unit"); c3.appendChild(mk("h4", "", "Level exam")); c3.appendChild(acadExamRow(inst, lv)); box.appendChild(c3);
  }

  /* ---- Diplomas ---- */
  function acadId(name, inst, tag, date) {
    var s = (name || "") + "|" + inst + "|" + tag + "|" + (date || ""), h = 2166136261, i, h2 = 5381, a, b;
    for (i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; h2 = ((h2 << 5) + h2 + s.charCodeAt(i)) >>> 0; }
    a = ("0000" + h.toString(36).toUpperCase()).slice(-4); b = ("0000" + h2.toString(36).toUpperCase()).slice(-4);
    return "YB-" + a + "-" + b;
  }
  function acadTierDone(inst, t) { return t.lv.every(function (lv) { var r = SGE[sgExKey(inst, lv)]; return r && r.pass; }); }
  function acadHasDiploma(inst, k) { return !!(STU.dip && STU.dip[inst + ":" + k]); }
  function acadCheckDiplomas(silent) {
    ["piano", "guitar"].forEach(function (inst) {
      ACAD_TIERS.forEach(function (t) {
        var key = inst + ":" + t.k;
        if (STU.dip[key] || !acadTierDone(inst, t)) return;
        var dates = t.lv.map(function (lv) { return SGE[sgExKey(inst, lv)].date || dayKey(); }).sort(), date = dates[dates.length - 1], nm = (STU.name || "").trim() || "Learner";
        STU.dip[key] = { date: date, name: nm, id: acadId(nm, inst, t.k, date) }; stuSave();
        if (!silent) { acadXp(200, t.n); acadCelebrate(t.n, "You earned the " + t.n + " on " + (inst === "piano" ? "piano" : "guitar") + ". Find it under Me, Diplomas and awards.", "★"); }
      });
    });
  }
  function acadDiplomaCanvas(inst, t, rec) {
    var c = document.createElement("canvas"), g, i, name = rec.name;
    c.width = 1200; c.height = 800; c.className = "sg-cert"; g = c.getContext("2d");
    g.fillStyle = "#0B1411"; g.fillRect(0, 0, 1200, 800);
    g.strokeStyle = "#DDB252"; g.lineWidth = 8; g.strokeRect(26, 26, 1148, 748); g.lineWidth = 2; g.strokeRect(46, 46, 1108, 708); g.strokeRect(58, 58, 1084, 684);
    g.strokeStyle = "rgba(221,178,82,0.26)"; g.lineWidth = 2;
    for (i = 0; i < 5; i++) { g.beginPath(); g.moveTo(110, 640 + i * 12); g.lineTo(1090, 640 + i * 12); g.stroke(); }
    g.textAlign = "center"; g.fillStyle = "#DDB252"; g.font = "700 44px Fraunces, Georgia, serif"; g.fillText("YoBeat Academy", 600, 130);
    g.fillStyle = "#EFE8D6"; g.font = "700 54px Fraunces, Georgia, serif"; g.fillText(t.n, 600, 210);
    g.fillStyle = "#9DB0A6"; g.font = "400 24px Figtree, Arial, sans-serif"; g.fillText("is awarded to", 600, 268);
    var fs = 78; g.font = "700 " + fs + "px Fraunces, Georgia, serif";
    while (g.measureText(name).width > 900 && fs > 36) { fs -= 4; g.font = "700 " + fs + "px Fraunces, Georgia, serif"; }
    g.fillStyle = "#FFFFFF"; g.fillText(name, 600, 360);
    g.fillStyle = "#EFE8D6"; g.font = "400 30px Figtree, Arial, sans-serif";
    g.fillText("for " + (inst === "piano" ? "piano" : "guitar") + ": levels " + t.lv[0] + " to " + t.lv[t.lv.length - 1], 600, 436);
    g.fillStyle = "#9DB0A6"; g.font = "italic 400 25px Fraunces, Georgia, serif";
    var words = ("Passed every level exam: " + t.skills + ".").split(" "), line = "", y = 492;
    words.forEach(function (w) { var test = line ? line + " " + w : w; if (g.measureText(test).width > 880) { g.fillText(line, 600, y); y += 34; line = w; } else line = test; });
    g.fillText(line, 600, y);
    g.beginPath(); g.arc(1030, 570, 58, 0, 6.2832); g.fillStyle = "#DDB252"; g.fill();
    g.fillStyle = "#0B1411"; g.font = "700 74px Fraunces, Georgia, serif"; g.fillText(t.k, 1030, 596);
    g.fillStyle = "#9DB0A6"; g.font = "400 22px Figtree, Arial, sans-serif"; g.textAlign = "left";
    g.fillText("Awarded " + rec.date, 120, 716); g.textAlign = "right"; g.fillText("Certificate ID " + rec.id, 1080, 716);
    return c;
  }
  function acadOpenDiploma(inst, t) {
    var rec = STU.dip[inst + ":" + t.k]; if (!rec) return;
    $id("ear-sheet").hidden = false; document.body.classList.add("sheet-open");
    $id("ear-meta").textContent = (inst === "piano" ? "Piano" : "Guitar") + " · Diploma"; $id("ear-title").textContent = t.n;
    var body = $id("ear-body"); body.innerHTML = "";
    var c = acadDiplomaCanvas(inst, t, rec), b = mk("button", "cta big", "Save diploma image");
    b.addEventListener("click", function () {
      c.toBlob(function (bl) { if (!bl) return; var a = document.createElement("a"); a.href = URL.createObjectURL(bl); a.download = "yobeat-" + t.short.toLowerCase() + "-diploma-" + inst + ".png"; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000); });
    });
    body.appendChild(c); body.appendChild(b);
    body.appendChild(mk("p", "sg-p", "This is a YoBeat certificate, not an accredited qualification. The ID is unique to you and the date it was earned."));
  }
  function acadRenderAwards() {
    var box = $id("me-awards"); if (!box) return;
    box.innerHTML = "";
    ["piano", "guitar"].forEach(function (inst) {
      box.appendChild(mk("h4", "aw-h", inst === "piano" ? "Piano" : "Guitar"));
      ACAD_TIERS.forEach(function (t) {
        var got = acadHasDiploma(inst, t.k), n = t.lv.filter(function (lv) { var r = SGE[sgExKey(inst, lv)]; return r && r.pass; }).length;
        var b = mk("button", "skill awrow" + (got ? " got" : "")), ic = mk("span", "sico" + (got ? " done" : ""), got ? "★" : t.k), tx = mk("span", "stx");
        tx.appendChild(mk("strong", "", t.n)); tx.appendChild(mk("small", "", got ? "Earned " + STU.dip[inst + ":" + t.k].date + " · tap to view" : n + " of " + t.lv.length + " level exams passed"));
        b.appendChild(ic); b.appendChild(tx);
        b.addEventListener("click", function () { if (got) acadOpenDiploma(inst, t); else lrnToast("Pass the level exams for levels " + t.lv[0] + " to " + t.lv[t.lv.length - 1] + " to earn it."); });
        box.appendChild(b);
      });
    });
    var lv = mk("p", "hint", "Level certificates are on each level's exam, in the Learn tab and the Songs tab.");
    box.appendChild(lv);
  }
