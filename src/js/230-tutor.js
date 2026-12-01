  /* ---------- Student profile and the AI tutor client ----------
     The tutor lives behind /api/tutor (a Netlify Function that holds the Groq and Gemini keys). */
  var STU = { name: "", inst: "piano", onboarded: false, lv: { piano: 1, guitar: 1 }, mins: 0, streak: 0, last: "", sessions: 0, mistakes: {}, goal: "" };
  try { var stuRaw = JSON.parse(localStorage.getItem("yobeat-student") || "null"); if (stuRaw && typeof stuRaw === "object") Object.keys(stuRaw).forEach(function (k) { STU[k] = stuRaw[k]; }); } catch (e) {}
  function stuSave() { try { localStorage.setItem("yobeat-student", JSON.stringify(STU)); } catch (e) {} }
  function dayKey(d) { d = d || new Date(); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
  function stuTouchStreak() {
    var today = dayKey();
    if (STU.last === today) return;
    var y = new Date(); y.setDate(y.getDate() - 1);
    STU.streak = STU.last === dayKey(y) ? STU.streak + 1 : 1;
    STU.last = today;
  }
  function stuStreakNow() {
    var y = new Date(); y.setDate(y.getDate() - 1);
    return STU.last === dayKey() || STU.last === dayKey(y) ? STU.streak : 0;
  }
  function stuSummary() {
    var inst = STU.inst, all = curAllSkills(inst), done = all.filter(function (s) { return lrnSkillStars(s.id) > 0; });
    var weak = Object.keys(STU.mistakes || {}).sort(function (a, b) { return STU.mistakes[b] - STU.mistakes[a]; }).slice(0, 3);
    return { name: STU.name || "", instrument: inst, level: STU.lv[inst], skillsDone: done.length, skillsTotal: all.length, streakDays: stuStreakNow(), minutes: Math.round(STU.mins), trouble: weak, goal: STU.goal || "" };
  }

  var TUT = { url: "/api/tutor", history: [], busy: false };
  function tutCall(body) {
    return new Promise(function (resolve) {
      if (typeof navigator !== "undefined" && navigator.onLine === false) { resolve({ ok: false, offline: true, error: "You are offline." }); return; }
      var ctl = typeof AbortController !== "undefined" ? new AbortController() : null, to = setTimeout(function () { ctl && ctl.abort(); }, 28000);
      fetch(TUT.url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: ctl ? ctl.signal : undefined })
        .then(function (r) { return r.json().catch(function () { return { ok: false, error: "The tutor sent an unreadable answer." }; }); })
        .then(function (j) { clearTimeout(to); resolve(j && j.ok ? j : { ok: false, error: (j && j.error) || "The tutor is not available right now." }); })
        .catch(function () { clearTimeout(to); resolve({ ok: false, offline: typeof navigator !== "undefined" && navigator.onLine === false, error: "Could not reach the tutor. Check your connection." }); });
    });
  }

  /* Ask the tutor for a lesson on one skill. The answer is checked by the theory engine; one repair attempt if it is wrong. */
  function tutGenerate(skill, opts) {
    opts = opts || {};
    var body = { task: "lesson", inst: skill.inst, skill: { id: skill.id, title: skill.title, goal: skill.goal, level: skill.lv, unit: skill.unit },
      student: stuSummary(), allowedChords: Object.keys(G_LIB), variation: opts.variation || 0, fix: opts.fix || null };
    return tutCall(body).then(function (res) {
      if (!res.ok) return res;
      var v = tValidateLesson(res.data && res.data.lesson, skill.inst, skill);
      if (v.lesson && v.lesson.exercises.length) { v.lesson.source = "tutor"; return { ok: true, lesson: v.lesson, provider: res.provider }; }
      if (!opts.fix) return tutGenerate(skill, { variation: opts.variation, fix: v.errors.slice(0, 4) });
      return { ok: false, error: "The tutor's lesson did not pass the music check. Try again." };
    });
  }

  var TUT_ACTIONS = { play: 1, show: 1, lesson: 1, metronome: 1 };
  function tutCleanActions(list) {
    var out = [];
    (Array.isArray(list) ? list : []).slice(0, 4).forEach(function (a) {
      if (!a || !TUT_ACTIONS[a.type]) return;
      if (a.type === "play" || a.type === "show") {
        var sh = tShowOk(a);
        if (sh) out.push({ type: a.type, notes: sh.notes, chord: sh.chord, frets: sh.frets });
      } else if (a.type === "lesson" && CUR_BY_ID[a.skill]) out.push({ type: "lesson", skill: a.skill });
      else if (a.type === "metronome") out.push({ type: "metronome", bpm: Math.max(30, Math.min(240, Math.round(Number(a.bpm) || 80))) });
    });
    return out;
  }
  function tutChat(text, ctx) {
    TUT.history.push({ role: "user", content: String(text).slice(0, 600) });
    TUT.history = TUT.history.slice(-10);
    var inst = STU.inst, lv = STU.lv[inst], sk = curSkillsOf(inst, lv).concat(lv < 8 ? curSkillsOf(inst, lv + 1) : []).map(function (s) { return { id: s.id, title: s.title }; });
    return tutCall({ task: "chat", messages: TUT.history, context: ctx || {}, student: stuSummary(), allowedChords: Object.keys(G_LIB), skills: sk }).then(function (res) {
      if (!res.ok) { TUT.history.pop(); return res; }
      var d = res.data || {}, say = tStr(d.say, 1400) || "I am not sure how to answer that. Can you ask it another way?";
      TUT.history.push({ role: "assistant", content: say });
      return { ok: true, say: say, actions: tutCleanActions(d.actions) };
    });
  }
  /* What the tutor says with no internet: rule-based, from the saved progress. */
  function tutOffline() {
    var inst = STU.inst, all = curAllSkills(inst), todo = all.filter(function (s) { return lrnSkillStars(s.id) < 3 && lrnLessonFor(s.id); }).slice(0, 3);
    if (!todo.length) return "I am offline, so I cannot write new lessons. Practise your saved ones again for better timing, or open the Tools tab for the tuner and metronome.";
    return "I am offline, so I can only plan from what is saved. Today, practise: " + todo.map(function (s) { return s.title; }).join(", ") + ". Aim for a clean run at a slow tempo before you speed up.";
  }
