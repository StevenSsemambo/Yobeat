/* ---------- Guide: an offline teaching assistant that explains the app and operates it while you watch ----------
   It has three parts: a runner that performs steps (move the pointer, tap, play notes, talk), a topic list with scripts
   (286-guide-topics.js) and a matcher that turns what the person types or says into a topic. Nothing here needs a network. */
var GD = { pace: 1, expect: null, open: false, run: null, seq: 0, voice: true, el: {}, fast: false, missing: [], listening: false, hist: [], lastTopic: null };
var GD_STOP = { stop: true };

function gdEsc(s) { return String(s).replace(/[&<>]/g, function (c) { return c === "&" ? "&amp;" : c === "<" ? "&lt;" : "&gt;"; }); }
function gdVisible(el) {
  if (!el || !el.getClientRects || !el.getClientRects().length) return false;
  var r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return false;
  for (var n = el; n && n.nodeType === 1; n = n.parentNode) { if (n.hidden) return false; }
  return true;
}
/* a target is a CSS selector, "selector|text it contains", a function, or an element */
function gdFind(sel) {
  if (!sel) return null;
  if (typeof sel === "function") { try { return sel(); } catch (e) { return null; } }
  if (sel.nodeType) return sel;
  var p = String(sel).split("|"), list = document.querySelectorAll(p[0]), want = p[1] ? p[1].toLowerCase() : "", i;
  for (i = 0; i < list.length; i++) if (gdVisible(list[i]) && (!want || list[i].textContent.toLowerCase().indexOf(want) >= 0)) return list[i];
  return null;
}
function gdSleep(ms) {
  var run = GD.run;
  if (GD.fast) ms = Math.min(ms, 30); else ms = ms * GD.pace;
  return new Promise(function (res) {
    var t = setTimeout(done, ms);
    function done() { clearTimeout(t); if (run) { var k = run.skips.indexOf(done); if (k >= 0) run.skips.splice(k, 1); } res(); }
    if (run) run.skips.push(done);
  }).then(gdGate);
}
function gdGate() {
  var run = GD.run;
  if (!run) return Promise.resolve();
  if (run.stop) return Promise.reject(GD_STOP);
  if (!run.paused) return Promise.resolve();
  return new Promise(function (res) { run.resume = res; }).then(gdGate);
}
/* on a phone the Studio keeps some controls behind its More button: open it the way a person would */
async function gdReveal(sel) {
  sGuideReveal(sel);
  if (typeof sel !== "string" || typeof SU === "undefined" || !SU.open || !SU.el || SU.el.classList.contains("more")) return;
  var raw = document.querySelector(sel.split("|")[0]), more = document.getElementById("st-more");
  if (!raw || !raw.closest || !raw.closest(".st-x") || !gdVisible(more)) return;
  gdCaption("On a phone, More shows the rest of the controls.", 0, 0);
  await gdPoint(more); await gdTap(more); await gdSleep(300);
}
async function gdFindWait(sel, ms) {
  var el = gdFind(sel);
  if (!el) await gdReveal(sel);
  var end = Date.now() + (GD.fast ? 900 : (ms || 1600));
  el = el || gdFind(sel);
  while (!el && Date.now() < end) { await gdSleep(60); el = gdFind(sel); }
  if (!el) GD.missing.push(typeof sel === "function" ? "(function)" : String(sel));
  return el;
}

/* ---- voice out ---- */
function gdPickVoice() {
  if (!window.speechSynthesis) return null;
  var vs = speechSynthesis.getVoices() || [], lang = (navigator.language || "en").slice(0, 2), best = null, i;
  for (i = 0; i < vs.length; i++) {
    var v = vs[i]; if (v.lang.slice(0, 2) !== lang) continue;
    if (!best || (v.localService && !best.localService) || (/natural|premium|enhanced|google/i.test(v.name) && !/natural|premium|enhanced|google/i.test(best.name) && v.localService === best.localService)) best = v;
  }
  return best;
}
function gdSpeak(text) {
  return new Promise(function (res) {
    if (!GD.voice || GD.fast || !window.speechSynthesis || !window.SpeechSynthesisUtterance) { res(); return; }
    var done = false, u = new SpeechSynthesisUtterance(text.replace(/[*_`#]/g, "")), v = gdPickVoice();
    function fin() { if (done) return; done = true; clearTimeout(guard); var run = GD.run; if (run) { var k = run.skips.indexOf(fin); if (k >= 0) run.skips.splice(k, 1); } res(); }
    if (v) { u.voice = v; u.lang = v.lang; }
    u.rate = GD.pace > 1.8 ? 0.7 : GD.pace > 1.2 ? 0.85 : 1; u.onend = fin; u.onerror = fin;
    var guard = setTimeout(fin, (1500 + text.length * 80) * GD.pace);
    if (GD.run) GD.run.skips.push(fin);
    try { speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) { fin(); }
  });
}
function gdSilence() { try { if (window.speechSynthesis) speechSynthesis.cancel(); } catch (e) {} }

/* ---- overlay: spotlight, pointer, caption bar ---- */
/* the full-screen instrument hides everything outside itself, so the overlay moves in with it */
function gdHost() {
  var host = document.fullscreenElement || document.body;
  [GD.el.ov, GD.el.sheet].forEach(function (n) { if (n && n.parentNode !== host) host.appendChild(n); });
}
function gdOverlay(on) {
  gdHost();
  var o = GD.el.ov; o.hidden = !on;
  if (!on) { GD.el.spot.style.opacity = "0"; GD.el.ptr.style.opacity = "0"; GD.ptrAt = null; }
}
function gdCaption(text, step, total) {
  GD.el.txt.textContent = text;
  GD.el.cnt.textContent = total ? step + " of " + total : "";
  GD.el.ttl.textContent = GD.run ? GD.run.title : "";
}
function gdPlaceBar(rect) {
  var low = rect && (rect.top + rect.height / 2) > window.innerHeight * 0.5;
  GD.el.bar.classList.toggle("top", !!low);
}
async function gdPoint(el, o) {
  o = o || {};
  if (!el) { GD.el.spot.style.opacity = "0"; GD.el.ptr.style.opacity = "0"; GD.ptrAt = null; return; }
  try { el.scrollIntoView({ block: "center", inline: "center", behavior: "auto" }); } catch (e) {}
  await gdSleep(GD.fast ? 0 : 90);
  var r = el.getBoundingClientRect(), pad = o.pad == null ? 6 : o.pad, s = GD.el.spot, p = GD.el.ptr;
  s.style.opacity = "1";
  s.style.left = (r.left - pad) + "px"; s.style.top = (r.top - pad) + "px"; s.style.width = (r.width + pad * 2) + "px"; s.style.height = (r.height + pad * 2) + "px";
  s.style.borderRadius = Math.min(18, Math.max(8, r.height / 3)) + "px";
  var x = r.left + Math.min(r.width * 0.6, r.width - 4), y = r.top + Math.min(r.height * 0.6, r.height - 4);
  p.style.opacity = "1"; p.style.transform = "translate(" + Math.round(x) + "px," + Math.round(y) + "px)";
  GD.ptrAt = { x: x, y: y };
  gdPlaceBar(r);
  await gdSleep(o.quick ? 260 : 720);
}
async function gdPulse() {
  var p = GD.el.ptr; p.classList.add("tap"); await gdSleep(220); p.classList.remove("tap");
}
/* a real tap: the same events a finger would send, so the app reacts exactly as it does for the person */
function gdActivate(el) {
  var r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
  function pe(type) { try { el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 91, pointerType: "touch", isPrimary: true, button: 0, buttons: type === "pointerup" ? 0 : 1, clientX: x, clientY: y })); } catch (e) {} }
  if (el.hasAttribute("data-midi") || el.hasAttribute("data-chord") || el.classList.contains("gc")) { pe("pointerdown"); return function () { pe("pointerup"); }; }
  el.click(); return function () {};
}
async function gdTap(el, hold) {
  await gdPulse();
  var rel = gdActivate(el);
  if (hold) { await gdSleep(hold); }
  rel();
}
function gdSetValue(el, v) {
  if (el.tagName === "SELECT") {
    var i, hit = -1; for (i = 0; i < el.options.length; i++) if (el.options[i].value === String(v) || el.options[i].textContent === String(v)) { hit = i; break; }
    if (hit < 0) return false; el.selectedIndex = hit;
  } else el.value = v;
  el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true }));
  return true;
}

/* ---- the steps ---- */
var GD_VIEW_LABEL = { learn: "Learn", songs: "Songs", play: "Play", tools: "Tools", me: "Me" };
function gdUi(fn) { try { return fn(); } catch (e) { return null; } }
async function gdEnsureStage(mode) {
  if (typeof SU !== "undefined" && SU.open) { sClose(); await gdSleep(200); }
  if (!PL.open) { openStage(mode); await gdSleep(GD.fast ? 250 : 500); } else if (PL.mode !== mode) { setMode(mode); await gdSleep(GD.fast ? 250 : 300); }
  await gdSleep(GD.fast ? 150 : 250);
}
async function gdEnsureStudio() {
  if (PL.open) { closeStage(); await gdSleep(200); }
  if (!SU.open) { sOpen(); await gdSleep(GD.fast ? 120 : 900); var m = document.getElementById("st-modal"); if (m && !m.hidden) { m.hidden = true; try { localStorage.setItem("yobeat-studio-tour", "1"); } catch (e) {} } }
}
function gdNoteMidi(n) { return typeof n === "number" ? n : tMidi(n); }

async function gdStep(s, run, i, n) {
  await gdGate();
  if (s.studioPath) { if (!SU.open) { var sp = gdStudioPath(); for (var a = 0; a < sp.length; a++) await gdStep(sp[a], run, i, n); } return; }
  if (s.stagePath) {
    if (PL.open) { await gdEnsureStage(s.stagePath); return; }
    var gp = gdStagePath(s.stagePath); for (var b = 0; b < gp.length; b++) await gdStep(gp[b], run, i, n); return;
  }
  if (s.unless && gdFind(s.unless)) return;
  if (s.when && !gdFind(s.when)) return;
  var said = null, target = null;
  if (s.cap !== undefined || s.say !== undefined) { var txt = s.say || s.cap; gdCaption(txt, i + 1, n); }
  /* places to be */
  if (s.view) {
    var tab = document.getElementById("tab-" + s.view);
    if (typeof SU !== "undefined" && SU.open) { sClose(); await gdSleep(200); }
    if (PL.open) { closeStage(); await gdSleep(200); }
    if (s.say) said = gdSpeak(s.say);
    await gdPoint(tab, { quick: true }); await gdPulse(); showView(s.view); await gdSleep(300);
    if (said) await said; else if (s.say === undefined) await gdSleep(200);
    return;
  }
  if (s.stage) { await gdEnsureStage(s.stage); }
  if (s.studio) { await gdEnsureStudio(); }
  if (s.closeStage && PL.open) { closeStage(); await gdSleep(200); }
  if (s.closeStudio && SU.open) { sClose(); await gdSleep(200); }
  var sel = s.tap || s.point || s.you || s.set;
  if (sel) {
    target = await gdFindWait(sel);
    if (s.say) said = gdSpeak(s.say);
    if (target) await gdPoint(target, { pad: s.pad });
  } else if (s.say) {
    GD.el.spot.style.opacity = "0"; GD.el.ptr.style.opacity = "0"; GD.ptrAt = null;
    said = gdSpeak(s.say);
  }
  /* actions on the target */
  if (target && s.tap) { await gdTap(target, s.hold); }
  if (target && s.set) { await gdPulse(); gdSetValue(target, s.value); await gdSleep(200); }
  if (s.you && target) {
    GD.el.txt.textContent = (s.say || "") + (s.say ? "  " : "") + "Your turn: do it yourself, or press Next to let me.";
    await new Promise(function (res) {
      function done() { target.removeEventListener("click", done, true); target.removeEventListener("pointerdown", done, true); res(); }
      target.addEventListener("click", done, true); target.addEventListener("pointerdown", done, true);
      run.skips.push(function () { done(); if (s.tapOnSkip !== false) gdActivate(target)(); });
      if (GD.fast) setTimeout(done, 20);
    });
    await gdGate();
  }
  /* playing music through the real instruments */
  if (s.play) { await gdPlayAct(s.play); }
  if (s.keys) { await gdKeys(s.keys, s.gap || 520, s.hold || 380); }
  if (s.chords) { await gdChordTaps(s.chords, s.gap || 1300); }
  if (s.gfrets) { await gdFretTaps(s.gfrets, s.gap || 520); }
  if (s.light) { await gdLight(s.light); }
  if (s.together) { await gdTogether(s.together); }
  if (s.expect) { await gdExpect(s.expect, s, run); }
  if (s.fn) { await s.fn(run); }
  if (s.wait) await gdSleep(s.wait);
  if (said) await said;
  await gdSleep(GD.fast ? 0 : (s.pause == null ? 250 : s.pause));
}
function gdPlayAct(a) {
  if (a.chord) { try { tutShow({ chord: a.chord }); tutPlay({ chord: a.chord }); } catch (e) {} return gdSleep(1500); }
  if (a.notes) { try { tutShow({ notes: a.notes }); tutPlay({ notes: a.notes }); } catch (e) {} return gdSleep(Math.min(5000, 500 * a.notes.length + 600)); }
  return Promise.resolve();
}
async function gdKeys(names, gap, hold) {
  var mids = names.map(gdNoteMidi);
  if (PL.open && PL.mode === "piano") { try { lrnFitPiano(mids); } catch (e) {} await gdSleep(GD.fast ? 0 : 350); }
  for (var i = 0; i < mids.length; i++) {
    var el = plKeys[mids[i]]; if (!el) continue;
    await gdPoint(el, { quick: true, pad: 2 }); await gdTap(el, hold); await gdSleep(Math.max(0, gap - hold - 480));
  }
}
async function gdChordTaps(names, gap) {
  for (var i = 0; i < names.length; i++) {
    var el = plEl.chords.querySelector('[data-chord="' + names[i] + '"]'); if (!el) { GD.missing.push("chord " + names[i]); continue; }
    await gdPoint(el, { quick: true }); await gdTap(el, 450); await gdSleep(gap - 700);
  }
}
async function gdFretTaps(list, gap) {
  for (var i = 0; i < list.length; i++) {
    var el = plEl.board.querySelector('.gc[data-str="' + list[i][0] + '"][data-fret="' + list[i][1] + '"]'); if (!el) { GD.missing.push("fret " + list[i]); continue; }
    await gdPoint(el, { quick: true, pad: 2 }); await gdTap(el, 260); await gdSleep(Math.max(0, gap - 740));
  }
}
/* notes sounding at the same moment, with the keys lit */
async function gdTogether(names) {
  try { tutShow({ notes: names }); } catch (e) {}
  initAudio(); try { lrnVoice("piano"); } catch (e) {}
  var t = ctx.currentTime + 0.05; names.forEach(function (n) { playMidi(tMidi(n), t, 1.8, 0.8); });
  await gdSleep(2000);
}
function gdNoteName(m) { return ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"][((m % 12) + 12) % 12]; }
/* "your turn": listen to what the person plays on the real instrument, guide them, and move on when they get it */
function gdExpect(x, s, run) {
  return new Promise(function (res) {
    var need = [];
    if (x.notes) x.notes.forEach(function (n) { need.push({ k: "n", m: gdNoteMidi(n) }); });
    if (x.chords) x.chords.forEach(function (c) { need.push({ k: "c", name: c }); });
    if (x.chord) need.push({ k: "c", name: x.chord });
    var E = { need: need, i: 0, found: {}, any: x.any !== false, order: x.order !== false, wrong: 0, last: 0, done: false };
    function finish(skipped) {
      if (E.done) return; E.done = true; GD.expect = null;
      var k = run.skips.indexOf(skip); if (k >= 0) run.skips.splice(k, 1);
      if (!skipped) { var praise = x.praise || "Yes, that's it. Well done."; GD.el.txt.textContent = praise; gdSpeak(praise); gdSleep(1500).then(res, res); } else res();
    }
    function skip() { finish(true); }
    GD.expect = E; E.finish = finish; E.hint = function () { gdExpectHint(E); };
    run.skips.push(skip);
    GD.el.txt.textContent = (s.say ? s.say + "  " : "") + "Your turn. Play it yourself on the instrument, or press Next to skip.";
    gdExpectHint(E);
    if (GD.fast) setTimeout(function () { finish(false); }, 30);
  });
}
function gdExpectHint(E) {
  if (E.done || GD.fast) return;
  var n = E.order ? E.need[E.i] : E.need.filter(function (q, i) { return !E.found[i]; })[0]; if (!n) return;
  var el = n.k === "n" ? (typeof plKeys !== "undefined" ? plKeys[n.m] : null) : (plEl && plEl.chords ? plEl.chords.querySelector('[data-chord="' + n.name + '"]') : null);
  if (el && gdVisible(el)) gdPoint(el, { quick: true, pad: 2 }).catch(function () {});
}
/* called from the instruments (via lessonHit) for every note or chord the person plays */
function gdHit(kind, key) {
  var E = GD.expect; if (!E || E.done) return;
  var hit = -1, i;
  function same(n) { return kind === "n" ? n.k === "n" && (E.any ? ((Number(key) - n.m) % 12 + 12) % 12 === 0 : Number(key) === n.m) : kind === "c" && n.k === "c" && n.name === key; }
  if (E.order) { if (E.need[E.i] && same(E.need[E.i])) hit = E.i; }
  else for (i = 0; i < E.need.length; i++) if (!E.found[i] && same(E.need[i])) { hit = i; break; }
  if (hit >= 0) {
    E.found[hit] = 1; if (E.order) E.i++; E.wrong = 0;
    var left = E.need.length - Object.keys(E.found).length;
    if (!left) { E.finish(false); return; }
    GD.el.txt.textContent = "Good. " + left + " more to go."; E.hint();
  } else if (kind === "n" || kind === "c") {
    var now = Date.now(); if (now - E.last < 1400) return; E.last = now; E.wrong++;
    var got = kind === "n" ? gdNoteName(Number(key)) : key, want = E.order ? E.need[E.i] : E.need.filter(function (q, j) { return !E.found[j]; })[0];
    var wn = want ? (want.k === "n" ? gdNoteName(want.m) : want.name) : "";
    var msg = "That was " + got + ". " + (E.wrong > 1 ? "Follow the glowing " : "Look for ") + wn + ".";
    GD.el.txt.textContent = msg; gdSpeak(msg); E.hint();
  }
}
function gdLight(a) { try { tutShow(a); } catch (e) {} return gdSleep(900); }

/* ---- running a script ---- */
async function gdRun(script, title, arg) {
  if (GD.run) { gdStopRun(); await new Promise(function (r) { setTimeout(r, 40); }); }
  var steps = typeof script === "function" ? script(arg) : script, run = { id: ++GD.seq, title: title || "Guide", stop: false, paused: false, resume: null, skips: [], cleanup: [] };
  GD.run = run; GD.missing = [];
  gdSheet(false); gdOverlay(true); GD.el.pause.textContent = "Pause"; GD.el.bar.hidden = false; document.body.classList.add("gd-run");
  var ok = true;
  try {
    for (var i = 0; i < steps.length; i++) { run.index = i; await gdStep(steps[i], run, i, steps.length); }
  } catch (e) { if (e !== GD_STOP) { ok = false; try { console.error(e); } catch (x) {} } }
  run.cleanup.forEach(function (f) { try { f(); } catch (e) {} });
  if (GD.run === run) {
    GD.run = null; gdSilence(); gdOverlay(false); GD.el.bar.hidden = true; document.body.classList.remove("gd-run");
    if (!run.stop) gdFinished(run.title, ok);
    else if (run.byUser) { gdSay("Stopped. Ask me anything else, or pick a topic."); gdSheet(true); }
  }
}
function gdStopRun() {
  var run = GD.run; if (!run) return;
  run.stop = true; if (run.resume) run.resume(); run.skips.slice().forEach(function (f) { f(); }); gdSilence();
}
function gdStopUser() {
  var run = GD.run; if (!run) return;
  /* stop whatever the guide started */
  try { if (typeof SU !== "undefined" && SU.open && ST.playing) stStop(); } catch (e) {}
  try { if (typeof BEAT !== "undefined" && BEAT.on) beatStop(); } catch (e) {}
  run.byUser = true; gdStopRun();
}
function gdPauseToggle() {
  var run = GD.run; if (!run) return;
  run.paused = !run.paused; GD.el.pause.textContent = run.paused ? "Continue" : "Pause";
  if (!run.paused && run.resume) { var r = run.resume; run.resume = null; r(); }
  if (run.paused) { try { if (window.speechSynthesis) speechSynthesis.pause(); } catch (e) {} } else { try { if (window.speechSynthesis) speechSynthesis.resume(); } catch (e) {} }
}
function gdNext() { var run = GD.run; if (!run) return; if (run.paused) gdPauseToggle(); run.skips.slice().forEach(function (f) { f(); }); gdSilence(); }
function gdFinished(title, ok) {
  gdSay(ok ? "That's the end of \"" + title + "\". Want to see it again or learn something else?" : "Something got in the way of that lesson, so I stopped. Try it again, or ask me something else.", [["Show it again", function () { gdRunTopic(GD.lastTopic); }], ["More topics", function () { gdTopicsList(); }]]);
  gdSheet(true);
}

/* ---- the matcher: what did the person ask for? ---- */
var GD_STOPW = "a an the is are am to of in on at for and or do does did i me my you your can how what where when why which it its this that with be have has just please want need like some any about into from there here would could should will tell show teach explain help us we get got mean means".split(" ");
function gdStem(w) {
  if (w.length > 5 && /ing$/.test(w)) w = w.slice(0, -3); else if (w.length > 4 && /ed$/.test(w)) w = w.slice(0, -2); else if (w.length > 4 && /es$/.test(w)) w = w.slice(0, -2); else if (w.length > 3 && /s$/.test(w)) w = w.slice(0, -1);
  if (w.length > 3 && /([^aeiou])\1$/.test(w) && !/ll$|ss$/.test(w)) w = w.slice(0, -1);
  return w;
}
function gdTokens(text, keepStop) {
  return String(text).toLowerCase().replace(/[^a-z0-9#\s]/g, " ").split(/\s+/).filter(function (w) { return w && (keepStop || GD_STOPW.indexOf(w) < 0); }).map(gdStem);
}
var GD_IDX = null;
function gdIndex() {
  if (GD_IDX) return GD_IDX;
  var df = {}, N = GD_TOPICS.length;
  GD_TOPICS.forEach(function (t) {
    t._toks = {}; gdTokens(t.t + " " + t.k).forEach(function (w) { t._toks[w] = 1; });
    t._tt = {}; gdTokens(t.t).forEach(function (w) { t._tt[w] = 1; });
    t._ph = String(t.k).split(",").map(function (p) { return gdTokens(p); }).filter(function (p) { return p.length > 1; });
    Object.keys(t._toks).forEach(function (w) { df[w] = (df[w] || 0) + 1; });
  });
  GD_IDX = { df: df, N: N }; return GD_IDX;
}
function gdScore(q) {
  var ix = gdIndex(), qt = gdFuzz(gdTokens(q)), qs = {}, out = [], concept = /^\s*(what|explain|define|meaning|why)\b/i.test(q);
  qt.forEach(function (w) { qs[w] = 1; });
  GD_TOPICS.forEach(function (t) {
    var sc = 0, hit = 0;
    qt.forEach(function (w) { if (t._toks[w]) { sc += Math.log(1 + ix.N / ix.df[w]) * (t._tt[w] ? 1.6 : 1); hit++; } });
    t._ph.forEach(function (p) { if (p.every(function (w) { return qs[w]; })) sc += 2.2 * p.length; });
    if (hit && qt.length) sc *= 0.7 + 0.3 * (hit / qt.length);
    if (concept && (t.g === "theory" || t.g === "sound")) sc *= 1.35;
    out.push({ t: t, s: sc });
  });
  out.sort(function (a, b) { return b.s - a.s; });
  return out;
}
/* things that are not fixed topics: a chord name, a note, a tempo */
function gdDynamic(q) {
  var low = q.toLowerCase(), m;
  var chordWord = /chord|play|show|how|finger/.test(low);
  if (chordWord && typeof G_LIB !== "undefined") {
    var words = q.replace(/[^A-Za-z0-9#]/g, " ").split(/\s+/), i, pick = null;
    for (i = 0; i < words.length; i++) if (/^chords?$/i.test(words[i + 1] || "") && G_LIB[words[i].charAt(0).toUpperCase() + words[i].slice(1)] && !/^(a|i)$/.test(words[i])) { pick = words[i].charAt(0).toUpperCase() + words[i].slice(1); break; }
    if (!pick) for (i = 0; i < words.length; i++) if (/^[A-G]/.test(words[i]) && G_LIB[words[i]] && !(i === 0 && words[i] === "A")) { pick = words[i]; break; }
    if (!pick && /chord/.test(low)) for (i = 0; i < words.length; i++) if (words[i] === "A" && i > 0 && /chord/.test(low) && /(play|show|how).*\bA\b.*chord|chord.*\bA\b/.test(q) && !/ a \w+ chord/.test(" " + q + " ")) { pick = "A"; break; }
    if (pick) return { id: "chord:" + pick, t: "The " + pick + " chord", a: "Here is how to play " + pick + " on the guitar.", s: gdChordScript(pick) };
  }
  if ((m = /(?:metronome|tempo|bpm|speed)\D{0,16}(\d{2,3})/.exec(low)) || (m = /(\d{2,3})\s*(?:bpm|beats)/.exec(low))) {
    var bpm = Math.max(30, Math.min(240, Number(m[1])));
    return { id: "metro:" + bpm, t: "Metronome at " + bpm, a: "Setting the metronome to " + bpm + " beats per minute.", s: [{ view: "tools", say: "Opening Tools." }, { point: "#mt-bpm", say: "I'll set the metronome to " + bpm + ".", fn: function () { toolMetSet(bpm); } }, { tap: "#mt-go", say: "And start it. Press it again to stop." }, { wait: 2500 }, { tap: "#mt-go", say: "Stopped." }] };
  }
  if (!/chord/.test(low) && (/\b(where|find|locate|which|show)\b/.test(low) || /\bnote\b/.test(low))) {
    var nm = null; m = /middle\s+c\b/i.exec(q);
    if (m) nm = "C"; else { m = /(?:^|\s)([A-G])(#|\s*sharp|\s*flat)?(?=\s|$|\?|\.)/.exec(q.replace(/^A\s/, "")); if (m) nm = m[1] + (m[2] ? (/#|sharp/.test(m[2]) ? "#" : "b") : ""); }
    if (nm && tMidi(nm + "4") > 0) return { id: "note:" + nm, t: "Where is " + nm + "?", a: "Let me show you every " + nm + " on the piano.", s: gdNoteScript(nm) };
  }
  return null;
}
function gdChordScript(name) {
  return [
    { view: "play", say: "Let's open the guitar from the Play tab." },
    { tap: ".lcard[data-inst=guitar]", say: "Tap Guitar." },
    { wait: 500 },
    { say: "This is the " + name + " chord. The dots on the neck show where your fingers go, and the strings you strum are the ones with a dot.", fn: function () { tutShow({ chord: name }); } },
    { wait: 2500 },
    { tap: "#pl-chords [data-chord=\"" + name + "\"]", say: "Tap the chord button on the right to strum it. Listen.", hold: 400 },
    { wait: 1400 },
    { tap: "#pl-chords [data-chord=\"" + name + "\"]", say: "Once more, slowly. Press the dotted frets, then strum from the thickest string down.", hold: 400 },
    { wait: 1500 },
    { say: "Try it on your own guitar now, and press Next when you're ready." }
  ];
}
function gdNoteScript(nm) {
  return [
    { view: "play", say: "To find notes, we open the piano." },
    { tap: ".lcard[data-inst=piano]", say: "Tap Piano." },
    { wait: 500 },
    { say: "Every " + nm + " is the same note at a different height. Watch them glow.", light: { notes: [nm + "3", nm + "4", nm + "5"] } },
    { keys: [nm + "4", nm + "3", nm + "5"], gap: 1000, say: "Low to high: the left ones are lower." },
    { say: "The letter is printed on the white keys. Black keys are sharps and flats of their neighbours." }
  ];
}
/* run it */
function gdRunTopic(t, arg) {
  if (!t) return;
  GD.lastTopic = t; gdRun(t.s, t.t, arg);
}
function gdAsk(q) {
  q = String(q || "").trim(); if (!q) return;
  gdUser(q);
  var low = q.toLowerCase();
  if (GD.run) {
    if (/^(stop|cancel|quit|enough|exit)/.test(low)) { gdStopUser(); return; }
    if (/^(pause|wait|hold on)/.test(low)) { gdPauseToggle(); return; }
    if (/^(next|skip|continue|go on)/.test(low)) { gdNext(); return; }
  }
  if (gdBrain(q, low)) return;
  if (/^(hi|hello|hey|yo)\b/.test(low) && low.length < 14) { gdSay("Hello! I can show you how anything in YoBeat works, and I'll do it on screen while I explain. What do you want to learn?"); gdTopicChips(); return; }
  if (/^(thanks|thank you|cool|nice|great)/.test(low)) { gdSay("You're welcome! Ask me anything else about the guitar, the piano, the Studio or the rest of the app."); return; }
  if (/(what can you do|help me|what do you know|topics|menu)/.test(low) && low.length < 40) { gdTopicsList(); return; }
  var dyn = gdDynamic(q);
  if (dyn) { GD.lastTopic = dyn; gdSay(dyn.a); gdRunTopic(dyn); return; }
  var res = gdScore(q), top = res[0], second = res[1];
  var strong = top.s >= 3.2 && (top.s >= second.s * 1.12 || top.s >= 7);
  var wants = /\b(show|teach|walk|take me|guide|demonstrate|let'?s|lead me|do it|open|go to|make|create|build|set up|how (do|can|to)|how'?s)\b/.test(low);
  if (top.s >= 2.4 && (strong || !second || top.s - second.s > 0.8)) {
    var t = top.t; GD.lastTopic = t;
    if (wants && t.s) { gdSay(t.a); gdRunTopic(t); }
    else gdSay(t.a, t.s ? [["Show me", function () { gdRunTopic(t); }]].concat(res.slice(1, 3).filter(function (r) { return r.s > 2.4; }).map(function (r) { return [r.t.t, function () { gdSay(r.t.a, r.t.s ? [["Show me", function () { gdRunTopic(r.t); }]] : null); }]; })) : null);
    return;
  }
  var near = res.slice(0, 3).filter(function (r) { return r.s > 1.2; });
  if (near.length) gdSay("I'm not completely sure what you mean. Is it one of these?", near.map(function (r) { return [r.t.t, function () { gdSay(r.t.a, r.t.s ? [["Show me", function () { gdRunTopic(r.t); }]] : null); if (wants && r.t.s) gdRunTopic(r.t); }]; }).concat(gdOnlineBtn(q)));
  else gdSay("I only know how things work inside YoBeat, and I couldn't match that. Try a topic below" + (navigator.onLine === false ? "." : ", or ask the online tutor."), gdOnlineBtn(q));
  if (!near.length) gdTopicChips();
}
function gdOnlineBtn(q) {
  if (navigator.onLine === false) return [];
  return [["Ask the online tutor", function () { gdSheet(false); try { ttOpen(); ttSend(q); } catch (e) {} }]];
}

/* ---- the panel ---- */
function gdUser(text) { var m = document.createElement("div"); m.className = "gdm me"; m.textContent = text; GD.el.log.appendChild(m); GD.el.log.scrollTop = GD.el.log.scrollHeight; }
function gdSay(text, buttons) {
  var m = document.createElement("div"); m.className = "gdm bot"; var p = document.createElement("p"); p.textContent = text; m.appendChild(p);
  if (buttons && buttons.length) { var r = document.createElement("div"); r.className = "gdb"; buttons.forEach(function (b) { var c = document.createElement("button"); c.className = "chip small"; c.textContent = b[0]; c.onclick = function () { b[1](); }; r.appendChild(c); }); m.appendChild(r); }
  GD.el.log.appendChild(m); GD.el.log.scrollTop = GD.el.log.scrollHeight;
  if (GD.open && GD.voice && !GD.fast && !GD.run) gdSpeak(text);
  return m;
}
var GD_GROUPS = [["Getting started", ["tour", "learn", "switch-inst", "progress"]], ["Piano", ["piano-basics", "piano-notes", "piano-sounds", "piano-options", "piano-keys"]], ["Guitar", ["guitar-basics", "guitar-chords", "guitar-strum"]], ["Play along", ["beat", "songs", "ear"]], ["Tools", ["tuner", "metronome", "finder"]], ["Studio", ["studio-intro", "studio-make-song", "studio-chords", "studio-loops", "studio-mixer", "studio-export"]]];
function gdTopic(id) { for (var i = 0; i < GD_TOPICS.length; i++) if (GD_TOPICS[i].id === id) return GD_TOPICS[i]; return null; }
function gdTopicChips() {
  var box = GD.el.chips; box.innerHTML = "";
  var c = gdContext(), lab = document.createElement("small"); lab.className = "gdcl"; lab.textContent = "You're in " + c.label + ". Try:"; box.appendChild(lab);
  c.ids.concat(["quiz"]).forEach(function (id) {
    var b = document.createElement("button"); b.className = "chip small";
    if (id === "quiz") { b.textContent = "Quiz me"; b.onclick = function () { gdQuiz(); }; }
    else { var t = gdTopic(id); if (!t) return; b.textContent = t.t; b.onclick = function () { gdAsk(t.t); }; }
    box.appendChild(b);
  });
  var all = document.createElement("button"); all.className = "chip small"; all.textContent = "All topics"; all.onclick = gdTopicsList; box.appendChild(all);
}
function gdTopicsList() {
  var m = document.createElement("div"); m.className = "gdm bot"; var p = document.createElement("p"); p.textContent = "Pick anything. I'll show you on screen and explain as I go."; m.appendChild(p);
  GD_GROUPS.forEach(function (g) {
    var h = document.createElement("b"); h.className = "gdg"; h.textContent = g[0]; m.appendChild(h);
    var r = document.createElement("div"); r.className = "gdb";
    g[1].forEach(function (id) { var t = gdTopic(id); if (!t) return; var c = document.createElement("button"); c.className = "chip small"; c.textContent = t.t; c.onclick = function () { gdUser(t.t); gdSay(t.a); gdRunTopic(t); }; r.appendChild(c); });
    m.appendChild(r);
  });
  GD.el.log.appendChild(m); GD.el.log.scrollTop = GD.el.log.scrollHeight;
}
function gdSheet(on) {
  var sh = GD.el.sheet; if (!sh) return;
  gdHost();
  if (on === undefined) on = sh.hidden;
  sh.hidden = !on; GD.open = on;
  document.body.classList.toggle("gd-open", on);
  if (on) { gdTopicChips(); if (!GD.el.log.children.length) { gdSay("Hi" + (STU.name ? " " + STU.name : "") + "! I'm your guide. Ask me how anything in YoBeat works, such as the guitar, the piano, the tools or the Studio, and I'll show you on screen while I explain. I can even play and make music for you as I teach."); gdTopicChips(); } try { GD.el.input.focus(); } catch (e) {} }
  else { gdSilence(); if (GD.listening) gdListen(false); }
}
function gdListen(on) {
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition; if (!SR) return;
  if (!on) { GD.listening = false; GD.el.mic.setAttribute("aria-pressed", "false"); try { if (GD.rec) GD.rec.stop(); } catch (e) {} return; }
  var r = new SR(); GD.rec = r; r.lang = navigator.language || "en-US"; r.interimResults = false; r.maxAlternatives = 1;
  r.onresult = function (e) { var t = e.results[0][0].transcript; GD.el.input.value = ""; gdAsk(t); };
  r.onend = function () { GD.listening = false; GD.el.mic.setAttribute("aria-pressed", "false"); };
  r.onerror = function (e) { GD.listening = false; GD.el.mic.setAttribute("aria-pressed", "false"); gdSay(e && e.error === "not-allowed" ? "The microphone is blocked. Allow it in your browser, or type your question." : "I couldn't hear you. Try again, or type it. Voice input needs an internet connection on most phones."); };
  try { r.start(); GD.listening = true; GD.el.mic.setAttribute("aria-pressed", "true"); } catch (e) {}
}
function buildGuide() {
  if (GD.el.sheet) return;
  var d = document, e = GD.el;
  function mk(tag, cls, html) { var n = d.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html; return n; }
  e.fab = mk("button", "gd-fab", "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z\"/><path d=\"M18 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z\"/></svg><span>Guide</span>");
  e.fab.id = "gd-fab"; e.fab.setAttribute("aria-label", "Open the guide");
  e.sheet = mk("section", "gd-sheet"); e.sheet.id = "gd-sheet"; e.sheet.hidden = true; e.sheet.setAttribute("role", "dialog"); e.sheet.setAttribute("aria-label", "Guide");
  e.sheet.innerHTML = "<header class=\"gd-head\"><div><b>Guide</b><small>Shows you how, step by step. Works offline.</small></div><button class=\"gd-ic\" id=\"gd-voice\" aria-pressed=\"true\" aria-label=\"Speak answers\" title=\"Speak answers\">&#128266;</button><button class=\"gd-ic\" id=\"gd-close\" aria-label=\"Close the guide\">&#10005;</button></header><div class=\"gd-log\" id=\"gd-log\" aria-live=\"polite\"></div><div class=\"gd-chips\" id=\"gd-chips\"></div><form class=\"gd-form\" id=\"gd-form\"><button type=\"button\" class=\"gd-ic\" id=\"gd-mic\" aria-pressed=\"false\" aria-label=\"Speak your question\" title=\"Speak your question\">&#127908;</button><input id=\"gd-input\" type=\"text\" autocomplete=\"off\" placeholder=\"Ask: how do I...?\" aria-label=\"Ask the guide\"><button class=\"cta\" id=\"gd-send\" type=\"submit\">Ask</button></form>";
  e.ov = mk("div", "gd-ov"); e.ov.id = "gd-ov"; e.ov.hidden = true;
  e.spot = mk("div", "gd-spot"); e.ptr = mk("div", "gd-ptr", "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M5 3l14 8-6 1.6L10.4 19z\"/></svg><i></i>");
  e.bar = mk("div", "gd-bar"); e.bar.hidden = true; e.bar.setAttribute("role", "status");
  e.bar.innerHTML = "<div class=\"gd-bt\"><small id=\"gd-ttl\"></small><small id=\"gd-cnt\"></small></div><p id=\"gd-txt\"></p><div class=\"gd-bb\"><button class=\"chip small\" id=\"gd-pause\">Pause</button><button class=\"chip small\" id=\"gd-skip\">Next</button><button class=\"chip small\" id=\"gd-pace\">Speed 1x</button><button class=\"chip small\" id=\"gd-stop\">Stop</button></div>";
  e.ov.appendChild(e.spot); e.ov.appendChild(e.ptr); e.ov.appendChild(e.bar);
  d.body.appendChild(e.fab); d.body.appendChild(e.sheet); d.body.appendChild(e.ov);
  e.log = d.getElementById("gd-log"); e.chips = d.getElementById("gd-chips"); e.input = d.getElementById("gd-input"); e.mic = d.getElementById("gd-mic");
  e.txt = d.getElementById("gd-txt"); e.ttl = d.getElementById("gd-ttl"); e.cnt = d.getElementById("gd-cnt"); e.pause = d.getElementById("gd-pause");
  try { GD.voice = localStorage.getItem("yobeat-guide-voice") !== "0"; } catch (x) {}
  var vb = d.getElementById("gd-voice"); vb.setAttribute("aria-pressed", GD.voice ? "true" : "false"); vb.innerHTML = GD.voice ? "&#128266;" : "&#128263;";
  vb.onclick = function () { GD.voice = !GD.voice; vb.setAttribute("aria-pressed", GD.voice ? "true" : "false"); vb.innerHTML = GD.voice ? "&#128266;" : "&#128263;"; try { localStorage.setItem("yobeat-guide-voice", GD.voice ? "1" : "0"); } catch (x) {} if (!GD.voice) gdSilence(); };
  d.getElementById("gd-close").onclick = function () { gdSheet(false); };
  e.fab.onclick = function () { gdSheet(true); };
  d.getElementById("gd-form").onsubmit = function (ev) { ev.preventDefault(); var q = e.input.value; e.input.value = ""; gdAsk(q); };
  e.mic.onclick = function () { gdListen(!GD.listening); };
  if (!(window.SpeechRecognition || window.webkitSpeechRecognition)) e.mic.hidden = true;
  e.pause.onclick = gdPauseToggle; d.getElementById("gd-skip").onclick = gdNext; d.getElementById("gd-pace").onclick = function () { gdSetPace(GD.pace < 1.2 ? 1.6 : GD.pace < 2 ? 2.4 : 1); }; d.getElementById("gd-stop").onclick = gdStopUser;
  d.addEventListener("keydown", function (ev) {
    if (ev.key === "Escape" && GD.run) { ev.preventDefault(); gdStopUser(); }
    else if (ev.key === "Escape" && GD.open) gdSheet(false);
  });
  var pop = d.getElementById("pl-pop");
  if (pop) { var gb = mk("button", "chip", "Ask the guide how this works"); gb.id = "pl-guide"; gb.onclick = function () { var m = d.getElementById("pl-more"); if (m && gdVisible(d.getElementById("pl-opts"))) m.click(); gdSheet(true); }; pop.appendChild(gb); }
  d.addEventListener("fullscreenchange", gdHost);
  if (window.speechSynthesis) { try { speechSynthesis.getVoices(); } catch (x) {} }
}
