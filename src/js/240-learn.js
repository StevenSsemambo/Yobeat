  /* ---------- Learn tab: the path, lesson sheets, the tutor chat ---------- */
  var lrnTemp = {}, lrnSel = { lv: 0, skill: null, ex: 0 }, lrnBusy = false;
  function mk(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined && text !== null) e.textContent = text; return e; }
  function $id(id) { return document.getElementById(id); }

  function lrnLessonFor(id) { return lrnTemp[id] || libGet(id) || curAuthored(id) || null; }
  function lrnSkillStars(id) {
    var L = lrnLessonFor(id);
    if (!L) return 0;
    var m = 3;
    L.exercises.forEach(function (x, i) { m = Math.min(m, lsStars[id + "#" + i] || 0); });
    return m;
  }
  function lrnNextSkill() {
    var inst = STU.inst, all = curAllSkills(inst).filter(function (s) { return s.lv >= STU.lv[inst]; }), i;
    for (i = 0; i < all.length; i++) if (lrnSkillStars(all[i].id) < 1) return all[i];
    return null;
  }
  function lrnVoice(inst) {
    if (inst === "guitar" && state.inst.keys === "piano") state.inst.keys = "guitar";
    if (inst === "piano" && state.inst.keys === "guitar") state.inst.keys = "piano";
  }
  function lrnToast(msg) {
    var t = $id("app-toast");
    t.textContent = msg; t.classList.add("show");
    clearTimeout(lrnToast.t);
    lrnToast.t = setTimeout(function () { t.classList.remove("show"); }, 3200);
  }

  /* ---- Tutor actions: play it, show it on the instrument, open a lesson, set the metronome ---- */
  function tutPlay(a) {
    initAudio();
    var t = ctx.currentTime + 0.1;
    lrnVoice(a.chord || a.frets ? "guitar" : "piano");
    if (a.chord) G_LIB[a.chord].forEach(function (f, i) { if (f >= 0) playMidi(G_LOW[i] + f, t + i * 0.05, 1.8, 0.8); });
    else if (a.notes) a.notes.forEach(function (n, i) { playMidi(tMidi(n), t + i * 0.5, 0.7, 0.8); });
    else if (a.frets) a.frets.forEach(function (f, i) { var q = f.split("."); playMidi(G_LOW[6 - Number(q[0])] + Number(q[1]), t + i * 0.5, 0.9, 0.8); });
  }
  function lrnFitPiano(mids) {
    var wi = function (m) { var o = Math.floor((m - P_LO) / 12), r = (m - P_LO) % 12; return 7 * o + Math.max(0, WSEM.indexOf(r)); };
    var lo = wi(Math.min.apply(null, mids)), hi = wi(Math.max.apply(null, mids));
    setStart(lo - Math.max(0, Math.floor((PL.vis - (hi - lo + 1)) / 2)));
  }
  function tutShow(a) {
    var inst = a.notes ? "piano" : "guitar";
    if (!PL.open) openStage(inst); else if (PL.mode !== inst) setMode(inst);
    var els = [];
    if (a.notes) { var mids = a.notes.map(tMidi); lrnFitPiano(mids); mids.forEach(function (m) { if (plKeys[m]) els.push(plKeys[m]); }); }
    if (a.chord) {
      PL.fret = 0; buildGuitar();
      G_LIB[a.chord].forEach(function (f, i) { if (f >= 0) { var c = plEl.board.querySelector('.gc[data-str="' + i + '"][data-fret="' + f + '"]'); if (c) els.push(c); } });
      var btn = plEl.chords.querySelector('[data-chord="' + a.chord + '"]'); if (btn) els.push(btn);
    }
    if (a.frets) {
      var fr = a.frets.map(function (f) { return Number(f.split(".")[1]); });
      PL.fret = Math.max(...fr) < G_VIS ? 0 : plClamp(Math.min.apply(null, fr), 0, G_MAX - G_VIS); buildGuitar();
      a.frets.forEach(function (f) { var q = f.split("."), c = plEl.board.querySelector('.gc[data-str="' + (6 - Number(q[0])) + '"][data-fret="' + q[1] + '"]'); if (c) els.push(c); });
    }
    els.forEach(function (e) { e.classList.add("tgt"); });
    setTimeout(function () { els.forEach(function (e) { e.classList.remove("tgt"); }); }, 6000);
  }
  function tutRun(a) {
    if (a.type === "play") tutPlay(a);
    else if (a.type === "show") tutShow(a);
    else if (a.type === "lesson") { showView("learn"); lrnOpenSkill(a.skill); lrnCloseSheet("tutor-sheet"); }
    else if (a.type === "metronome") { toolMetSet(a.bpm); showView("tools"); lrnCloseSheet("tutor-sheet"); }
  }
  function tutActionLabel(a) {
    if (a.type === "play") return "▶ Hear " + (a.chord || (a.notes ? a.notes.join(" ") : a.frets.join(" ")));
    if (a.type === "show") return "Show " + (a.chord || (a.notes ? a.notes.join(" ") : a.frets.join(" "))) + " on the " + (a.notes ? "piano" : "guitar");
    if (a.type === "lesson") return "Open lesson: " + CUR_BY_ID[a.skill].title;
    return "Set metronome to " + a.bpm;
  }

  /* ---- Hero, path, level list ---- */
  function lrnInst() { return STU.inst; }
  function lrnRenderHero() {
    var inst = lrnInst(), all = curAllSkills(inst), done = all.filter(function (s) { return lrnSkillStars(s.id) > 0; }).length;
    $id("lrn-hi").textContent = STU.name ? "Hi " + STU.name : "Welcome";
    $id("lrn-sub").textContent = (inst === "piano" ? "Piano" : "Guitar") + " · Level " + STU.lv[inst] + " · " + done + " of " + all.length + " skills";
    $id("lrn-streak-n").textContent = String(stuStreakNow());
    Array.prototype.forEach.call($id("lrn-inst").children, function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-i") === inst ? "true" : "false"); });
    var nx = lrnNextSkill(), cont = $id("lrn-continue");
    if (nx) {
      cont.hidden = false; cont.setAttribute("data-skill", nx.id);
      $id("lrn-cont-k").textContent = done ? "Continue" : "Start here";
      $id("lrn-cont-t").textContent = nx.title;
      $id("lrn-cont-g").textContent = "Level " + nx.lv + " · " + nx.unit;
    } else cont.hidden = true;
  }
  function lrnLevelFrac(inst, lv) {
    var sk = curSkillsOf(inst, lv), d = sk.filter(function (s) { return lrnSkillStars(s.id) > 0; }).length;
    return d / sk.length;
  }
  function lrnRenderPath() {
    var inst = lrnInst(), box = $id("lrn-path"), nx = lrnNextSkill();
    box.innerHTML = "";
    function node(lv, title, f, cur) {
      var b = mk("button", "pnode");
      b.setAttribute("data-lv", String(lv));
      b.setAttribute("aria-pressed", lv === lrnSel.lv ? "true" : "false");
      b.setAttribute("aria-label", "Level " + lv + ", " + title + ", " + Math.round(f * 100) + " percent done");
      if (cur) b.classList.add("current");
      if (f >= 1) b.classList.add("done");
      if (lv > 8) b.classList.add("pro");
      var ring = mk("span", "pring"); ring.style.setProperty("--p", String(Math.round(f * 100)));
      ring.appendChild(mk("b", "", String(lv)));
      b.appendChild(ring); b.appendChild(mk("span", "pname", title));
      b.addEventListener("click", function () { lrnSel.lv = lv; lrnRenderPath(); lrnRenderLevel(); });
      box.appendChild(b);
    }
    for (var lv = 1; lv <= 10; lv++) {
      if (lv <= 8) node(lv, CUR[inst][lv - 1].title, lrnLevelFrac(inst, lv), !!(nx && nx.lv === lv));
      else node(lv, sgLvTitle(inst, lv), acadProFrac(inst, lv), !nx && acadProFrac(inst, lv - 1) >= 1 && acadProFrac(inst, lv) < 1);
      if (lv === 4 || lv === 8 || lv === 10) {
        var t = ACAD_TIERS[lv === 4 ? 0 : lv === 8 ? 1 : 2], got = acadHasDiploma(inst, t.k), d = mk("span", "pdip" + (got ? " got" : ""));
        d.setAttribute("title", t.n); d.appendChild(mk("i", "", "\u2605")); d.appendChild(mk("em", "", t.short));
        box.appendChild(d);
      }
    }
    var cur = box.querySelector('[aria-pressed="true"]');
    if (cur && cur.scrollIntoView) { try { box.scrollLeft = Math.max(0, cur.offsetLeft - box.clientWidth / 2 + cur.offsetWidth / 2); } catch (e) {} }
  }
  function lrnRenderLevel() {
    var inst = lrnInst(), L = CUR[inst][lrnSel.lv - 1], box = $id("lrn-level");
    box.innerHTML = "";
    if (lrnSel.lv > 8) { acadRenderPro(box, inst, lrnSel.lv); return; }
    var head = mk("div", "lvhead");
    head.appendChild(mk("h3", "", "Level " + L.lv + ": " + L.title));
    head.appendChild(mk("p", "", Math.round(lrnLevelFrac(inst, L.lv) * 100) + "% complete"));
    box.appendChild(head);
    L.units.forEach(function (u) {
      var card = mk("section", "unit");
      card.appendChild(mk("h4", "", u.title));
      u.skills.forEach(function (s) {
        var st = lrnSkillStars(s.id), has = !!lrnLessonFor(s.id), row = mk("button", "skill");
        row.setAttribute("data-skill", s.id);
        var ic = mk("span", "sico" + (st ? " done" : ""), st ? "✓" : "");
        var tx = mk("span", "stx"); tx.appendChild(mk("strong", "", s.title)); tx.appendChild(mk("small", "", s.goal));
        var tag = mk("span", "stag", curAuthored(s.id) ? "Built-in" : libGet(s.id) ? "Saved" : has ? "Not saved" : "Tutor");
        row.appendChild(ic); row.appendChild(tx);
        var right = mk("span", "sright"); right.appendChild(mk("span", "sstars", st ? "★".repeat(st) : "")); right.appendChild(tag); row.appendChild(right);
        row.addEventListener("click", function () { lrnOpenSkill(s.id); });
        card.appendChild(row);
      });
      acadUnitFooter(card, inst, L, u);
      box.appendChild(card);
    });
    acadLevelFooter(box, inst, L.lv);
  }
  function lrnRefresh() {
    if (!$id("lrn-path")) return;
    lrnRenderHero(); acadRenderToday(); lrnRenderPath(); lrnRenderLevel(); lrnRenderMe();
    if (!$id("lesson-sheet").hidden && lrnSel.skill) lrnRenderSheet();
  }

  /* ---- Lesson sheet ---- */
  function lrnOpenSkill(id) {
    lrnSel.skill = id;
    $id("lesson-sheet").hidden = false;
    document.body.classList.add("sheet-open");
    lrnRenderSheet();
    $id("sh-body").scrollTop = 0;
  }
  function lrnCloseSheet(id) {
    $id(id).hidden = true;
    if ($id("lesson-sheet").hidden && $id("tutor-sheet").hidden && $id("pg-sheet").hidden && $id("song-sheet").hidden && $id("ear-sheet").hidden) document.body.classList.remove("sheet-open");
  }
  function lrnPlayable(L, i) { var p = tPlayable(L, i); return p; }
  function lrnHear(L, i) {
    initAudio(); lrnVoice(L.inst);
    var x = L.exercises[i], t0 = ctx.currentTime + 0.15, spb = 60 / x.bpm;
    x.ev.forEach(function (e) {
      var t = t0 + e.b * spb;
      if (e.kind === "n") playMidi(e.key, t, Math.max(0.25, e.d * spb * 0.95), 0.8);
      else if (e.kind === "f") { var q = e.key.split("-"); playMidi(G_LOW[Number(q[0])] + Number(q[1]), t, Math.max(0.3, e.d * spb * 0.95), 0.8); }
      else G_LIB[e.key].forEach(function (f, k) { if (f >= 0) playMidi(G_LOW[k] + f, t + k * 0.028, 1.2, 0.75); });
    });
  }
  function lrnPractice(L, i) {
    lrnSel.ex = i;
    lsOpen(lrnPlayable(L, i));
  }
  function lrnRenderSheet() {
    var id = lrnSel.skill, sk = CUR_BY_ID[id], L = lrnLessonFor(id), body = $id("sh-body");
    $id("sh-meta").textContent = (sk.inst === "piano" ? "Piano" : "Guitar") + " · Level " + sk.lv + " · " + sk.unit;
    $id("sh-title").textContent = L ? L.title : sk.title;
    var save = $id("sh-save"), saved = !!libGet(id);
    save.hidden = !L || L.source === "built-in";
    save.textContent = saved ? "Saved offline ✓" : "Save for offline";
    save.setAttribute("aria-pressed", saved ? "true" : "false");
    body.innerHTML = "";
    if (!L) {
      var emp = mk("div", "empty");
      emp.appendChild(mk("p", "goal", sk.goal));
      emp.appendChild(mk("p", "", "The tutor writes this lesson for you, checked against the music rules, in a few seconds. Then you can save it to practise offline."));
      var gb = mk("button", "cta big", lrnBusy ? "Writing your lesson…" : "Ask the tutor to write this lesson");
      gb.disabled = lrnBusy; gb.id = "sh-gen";
      gb.addEventListener("click", function () { lrnGenerate(sk, 0); });
      emp.appendChild(gb);
      var msg = mk("p", "gen-msg"); msg.id = "gen-msg"; msg.setAttribute("role", "status"); emp.appendChild(msg);
      body.appendChild(emp);
      $id("sh-practice").hidden = true;
      return;
    }
    $id("sh-practice").hidden = false;
    body.appendChild(mk("p", "goal", L.goal));
    var pr = mk("section", "blk"); pr.appendChild(mk("h4", "", "Play it"));
    L.exercises.forEach(function (x, i) {
      var r = mk("div", "exr"), tx = mk("div", "ext");
      tx.appendChild(mk("strong", "", x.name));
      tx.appendChild(mk("small", "", (x.type === "tab" ? "Single notes" : x.type === "chords" ? "Chords" : "Notes") + " · " + x.bpm + " BPM · " + x.ev.length + (x.type === "chords" ? " chords" : " notes")));
      var stars = lsStars[id + "#" + i] || 0;
      var bt = mk("span", "sbtns"), hb = mk("button", "mini", "Hear"), pb = mk("button", "mini cta", "Play");
      hb.addEventListener("click", function () { lrnHear(L, i); });
      pb.addEventListener("click", function () { lrnPractice(L, i); });
      pb.setAttribute("data-ex", String(i));
      bt.appendChild(hb); bt.appendChild(pb);
      r.appendChild(tx); r.appendChild(mk("span", "sstars", starsText(stars))); r.appendChild(bt);
      pr.appendChild(r);
    });
    body.appendChild(pr);
    var ex = mk("section", "blk"); ex.appendChild(mk("h4", "", "How"));
    if (L.explain.length) ex.appendChild(mk("p", "", L.explain[0]));
    if (L.explain.length > 1) {
      var dt = mk("details", "morex"); dt.appendChild(mk("summary", "", "More detail"));
      L.explain.slice(1).forEach(function (p) { dt.appendChild(mk("p", "", p)); });
      ex.appendChild(dt);
    }
    body.appendChild(ex);
    if (L.steps.length) {
      var st = mk("section", "blk"); st.appendChild(mk("h4", "", "Show me"));
      L.steps.forEach(function (s, i) {
        var r = mk("div", "step"); r.appendChild(mk("span", "snum", String(i + 1))); r.appendChild(mk("p", "", s.say));
        if (s.show) {
          var bs = mk("span", "sbtns"), b1 = mk("button", "mini", "Show"), b2 = mk("button", "mini", "Hear");
          var act = { notes: s.show.notes, chord: s.show.chord, frets: s.show.frets };
          b1.addEventListener("click", function () { tutShow(act); });
          b2.addEventListener("click", function () { tutPlay(act); });
          bs.appendChild(b1); bs.appendChild(b2); r.appendChild(bs);
        }
        st.appendChild(r);
      });
      body.appendChild(st);
    }
    if (L.quiz.length) {
      var qz = mk("details", "blk quickcheck"); qz.appendChild(mk("summary", "", "Quick check (optional)"));
      L.quiz.forEach(function (q) {
        var card = mk("div", "quiz"); card.appendChild(mk("p", "q", q.q));
        var fb = mk("p", "qfb"); fb.setAttribute("role", "status");
        q.options.forEach(function (o, k) {
          var ob = mk("button", "qopt", o);
          ob.addEventListener("click", function () {
            Array.prototype.forEach.call(card.querySelectorAll(".qopt"), function (x) { x.disabled = true; });
            ob.classList.add(k === q.answer ? "right" : "wrong");
            if (k !== q.answer) card.querySelectorAll(".qopt")[q.answer].classList.add("right");
            fb.textContent = (k === q.answer ? "Correct. " : "Not quite. ") + q.why;
          });
          card.appendChild(ob);
        });
        card.appendChild(fb); qz.appendChild(card);
      });
      body.appendChild(qz);
    }
    if (L.tips.length) {
      var tp = mk("section", "blk tips"); tp.appendChild(mk("h4", "", "Tips"));
      var ul = mk("ul"); L.tips.forEach(function (t) { ul.appendChild(mk("li", "", t)); }); tp.appendChild(ul); body.appendChild(tp);
    }
    var more = mk("section", "blk more");
    var nb = mk("button", "chip", "New version from the tutor");
    nb.addEventListener("click", function () { lrnGenerate(sk, Date.now() % 1000 + 1); });
    var mm = mk("p", "gen-msg"); mm.id = "gen-msg"; mm.setAttribute("role", "status");
    if (L.source === "built-in") more.appendChild(mk("p", "hint", "This lesson is built in, so it always works offline."));
    else more.appendChild(mk("p", "hint", L.source === "tutor" ? "Written by your tutor and checked against the music rules." : ""));
    more.appendChild(nb); more.appendChild(mm); body.appendChild(more);
  }
  function lrnGenerate(sk, variation) {
    if (lrnBusy) return;
    lrnBusy = true; lrnRenderSheetBusy(true);
    tutGenerate(sk, { variation: variation }).then(function (res) {
      lrnBusy = false;
      if (res.ok) {
        lrnTemp[sk.id] = res.lesson;
        if (libGet(sk.id)) libPut(sk.id, res.lesson);
        lrnRefresh();
      } else {
        lrnRenderSheetBusy(false);
        var m = $id("gen-msg"); if (m) m.textContent = res.offline ? "You are offline. Built-in lessons and saved lessons still work." : (res.error || "Something went wrong.");
      }
    });
  }
  function lrnRenderSheetBusy(on) {
    var g = $id("sh-gen"); if (g) { g.disabled = on; g.textContent = on ? "Writing your lesson…" : "Ask the tutor to write this lesson"; }
    var m = $id("gen-msg"); if (m && on) m.textContent = "Asking the tutor…";
  }

  /* ---- After an exercise: update progress, coach line, next step ---- */
  function lrnOnFinish(l, stars, info) {
    var out = { coach: "", next: null };
    stuTouchStreak(); STU.sessions++; STU.mins += Math.max(0.5, info.secs / 60);
    if (l.skill && info.wrong >= 3) STU.mistakes[l.skill] = (STU.mistakes[l.skill] || 0) + info.wrong;
    stuSave();
    if (typeof acadOnExercise === "function") acadOnExercise(l, stars);
    if (l.cp && typeof acadCpAfter === "function") { var cpr = acadCpAfter(l, stars); if (cpr) { lrnRefresh(); return cpr; } }
    var parts = [];
    if (info.mode === "time") {
      if (info.early > info.late + 1) parts.push("You tended to play early. Count the beat out loud and wait for it.");
      else if (info.late > info.early + 1) parts.push("You tended to play a little late. Look ahead to the next note while you play.");
      else if (info.cnt.perfect + info.cnt.good > 0) parts.push("Your timing was steady.");
      if (info.cnt.miss > 0) parts.push(info.cnt.miss + " missed. Slow the tempo and try again.");
    } else if (info.wrong === 0) parts.push("No wrong notes. Try Keep time to test your rhythm.");
    else parts.push("Look at the glow before you play, then press once.");
    var sk = l.skill ? CUR_BY_ID[l.skill] : null, L = sk ? lrnLessonFor(sk.id) : null;
    if (sk && L && stars > 0) {
      var i = Number(String(l.id).split("#")[1] || 0);
      if (i + 1 < L.exercises.length) { out.next = function () { lrnPractice(L, i + 1); }; out.nextLabel = "Next exercise"; }
      else {
        var skillDone = lrnSkillStars(sk.id) > 0;
        if (skillDone) parts.push("Skill complete: " + sk.title + ".");
        var nx = curNext(sk.id);
        if (nx) { out.next = function () { showView("learn"); lrnOpenSkill(nx.id); }; out.nextLabel = "Next skill"; }
      }
    }
    out.coach = parts.join(" ");
    lrnRefresh();
    return out;
  }

  /* ---- Tutor chat sheet ---- */
  var ttBusy = false;
  function ttAdd(role, text, actions) {
    var log = $id("tt-log"), m = mk("div", "msg " + role);
    m.appendChild(mk("p", "", text));
    if (actions && actions.length) {
      var ab = mk("div", "macts");
      actions.forEach(function (a) { var b = mk("button", "chip small", tutActionLabel(a)); b.addEventListener("click", function () { tutRun(a); }); ab.appendChild(b); });
      m.appendChild(ab);
    }
    log.appendChild(m);
    log.scrollTop = log.scrollHeight;
    return m;
  }
  function ttContext() {
    var c = { instrument: STU.inst, level: STU.lv[STU.inst] };
    if (lrnSel.skill && CUR_BY_ID[lrnSel.skill]) { var sk = CUR_BY_ID[lrnSel.skill]; c.skill = { id: sk.id, title: sk.title, goal: sk.goal }; var L = lrnLessonFor(sk.id); if (L) c.lesson = { title: L.title, exercises: L.exercises.map(function (x) { return x.name + ": " + x.seq; }) }; }
    return c;
  }
  function ttSend(text) {
    text = String(text || "").trim();
    if (!text || ttBusy) return;
    ttAdd("me", text);
    var wait = ttAdd("bot typing", "Thinking…");
    ttBusy = true; $id("tt-send").disabled = true;
    tutChat(text, ttContext()).then(function (res) {
      ttBusy = false; $id("tt-send").disabled = false;
      wait.remove();
      if (res.ok) ttAdd("bot", res.say, res.actions);
      else ttAdd("bot", (res.offline ? tutOffline() : (res.error || "The tutor could not answer.")), null);
    });
  }
  function ttOpen() {
    $id("tutor-sheet").hidden = false;
    document.body.classList.add("sheet-open");
    var log = $id("tt-log");
    if (!log.children.length) {
      ttAdd("bot", "Hi" + (STU.name ? " " + STU.name : "") + "! I am your " + (STU.inst === "piano" ? "piano" : "guitar") + " tutor. Ask me anything, and I can play it, show it on the instrument, or open the right lesson.", null);
      var q = $id("tt-quick"); q.innerHTML = "";
      (STU.inst === "piano" ? ["What should I practise today?", "Explain this lesson simply", "How do I read notes?", "Why do my hands feel tense?"] : ["What should I practise today?", "Explain this lesson simply", "Why does my chord buzz?", "How do I change chords faster?"]).forEach(function (t) {
        var b = mk("button", "chip small", t); b.addEventListener("click", function () { ttSend(t); }); q.appendChild(b);
      });
    }
    $id("tt-status").textContent = navigator.onLine === false ? "Offline: I can only plan from your saved lessons." : "Online";
    setTimeout(function () { try { $id("tt-input").focus(); } catch (e) {} }, 50);
  }

  /* ---- Onboarding and the Me tab ---- */
  function lrnRenderMe() {
    if (!$id("me-prog")) return;
    var box = $id("me-prog"); box.innerHTML = "";
    ["piano", "guitar"].forEach(function (inst) {
      var all = curAllSkills(inst), d = all.filter(function (s) { return lrnSkillStars(s.id) > 0; }).length;
      var r = mk("div", "prow"); r.appendChild(mk("strong", "", inst === "piano" ? "Piano" : "Guitar"));
      var bar = mk("div", "pbar"), fill = mk("i"); fill.style.width = Math.round(d / all.length * 100) + "%"; bar.appendChild(fill);
      r.appendChild(bar); r.appendChild(mk("small", "", d + " of " + all.length + " skills"));
      box.appendChild(r);
    });
    $id("me-name").textContent = STU.name || "Learner";
    $id("me-sub").textContent = (STU.inst === "piano" ? "Piano" : "Guitar") + " · Level " + (STU.lv[STU.inst] || 1);
    $id("me-stats").textContent = stuStreakNow() + " day streak · " + Math.round(STU.mins) + " minutes practised · " + STU.sessions + " exercises finished";
    var lib = $id("me-lib"); lib.innerHTML = "";
    var items = libAll();
    $id("me-lib-n").textContent = items.length ? items.length + " saved" : "";
    if (!items.length) lib.appendChild(mk("p", "hint", "Lessons you save from the Learn tab appear here and work with no internet."));
    items.forEach(function (it) {
      var r = mk("div", "librow"), tx = mk("button", "libopen"); tx.appendChild(mk("strong", "", it.title)); tx.appendChild(mk("small", "", (it.inst === "piano" ? "Piano" : "Guitar") + " · " + (CUR_BY_ID[it.id] ? CUR_BY_ID[it.id].title : "")));
      tx.addEventListener("click", function () { showView("learn"); lrnOpenSkill(it.id); });
      var del = mk("button", "mini", "Remove");
      del.addEventListener("click", function () { libDel(it.id); lrnRefresh(); });
      r.appendChild(tx); r.appendChild(del); lib.appendChild(r);
    });
    acadRenderAwards();
    $id("me-net").textContent = navigator.onLine === false ? "Offline" : "Online";
  }
  function lrnBuildOnboarding() {
    var on = $id("lrn-onb"), hero = $id("lrn-hero");
    on.hidden = !!STU.onboarded; hero.hidden = !STU.onboarded;
    if (STU.onboarded) return;
    var pick = { inst: STU.inst, lv: 1 };
    function chips(boxId, opts, key) {
      var box = $id(boxId); box.innerHTML = "";
      opts.forEach(function (o) {
        var b = mk("button", "chip", o[1]); b.setAttribute("aria-pressed", pick[key] === o[0] ? "true" : "false");
        b.addEventListener("click", function () { pick[key] = o[0]; chips(boxId, opts, key); });
        box.appendChild(b);
      });
    }
    chips("onb-inst", [["piano", "Piano"], ["guitar", "Guitar"]], "inst");
    chips("onb-exp", [[1, "Complete beginner"], [3, "I know a little"], [5, "I play songs already"]], "lv");
    $id("onb-go").onclick = function () {
      STU.name = $id("onb-name").value.trim().slice(0, 20);
      STU.inst = pick.inst; STU.lv.piano = pick.lv; STU.lv.guitar = pick.lv; STU.onboarded = true;
      lrnSel.lv = pick.lv; stuSave(); lrnBuildOnboarding(); lrnRefresh();
    };
  }
  function buildLearn() {
    libInit(function () { lrnRefresh(); });
    lrnSel.lv = STU.lv[STU.inst] || 1;
    Array.prototype.forEach.call($id("lrn-inst").children, function (b) {
      b.addEventListener("click", function () { STU.inst = b.getAttribute("data-i"); lrnSel.lv = STU.lv[STU.inst] || 1; stuSave(); lrnRefresh(); });
    });
    $id("lrn-continue").addEventListener("click", function () { lrnOpenSkill($id("lrn-continue").getAttribute("data-skill")); });
    $id("sh-close").addEventListener("click", function () { lrnCloseSheet("lesson-sheet"); });
    $id("sh-ask").addEventListener("click", ttOpen);
    $id("sh-practice").addEventListener("click", function () {
      var L = lrnLessonFor(lrnSel.skill); if (!L) return;
      var i = 0; while (i < L.exercises.length - 1 && (lsStars[lrnSel.skill + "#" + i] || 0) > 0) i++;
      lrnPractice(L, i);
    });
    $id("sh-save").addEventListener("click", function () {
      var L = lrnLessonFor(lrnSel.skill); if (!L) return;
      if (libGet(lrnSel.skill)) libDel(lrnSel.skill); else { libPut(lrnSel.skill, L); lrnToast("Saved. This lesson now works offline."); }
      lrnRefresh();
    });
    $id("tutor-fab").addEventListener("click", ttOpen);
    acadInit();
    $id("tt-close").addEventListener("click", function () { lrnCloseSheet("tutor-sheet"); });
    $id("tt-form").addEventListener("submit", function (e) { e.preventDefault(); var i = $id("tt-input"); var v = i.value; i.value = ""; ttSend(v); });
    document.addEventListener("keydown", function (e) {
      if (e.code === "Escape" && !PL.open) { if (!$id("tutor-sheet").hidden) lrnCloseSheet("tutor-sheet"); else if (!$id("ear-sheet").hidden) earClose(); else if (!$id("song-sheet").hidden) sgClose(); else if (!$id("lesson-sheet").hidden) lrnCloseSheet("lesson-sheet"); }
    });
    window.addEventListener("online", lrnRenderMe); window.addEventListener("offline", lrnRenderMe);
    lrnBuildOnboarding(); lrnRefresh();
  }
