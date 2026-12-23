  /* =====================================================================
     STUDIO screens: top bar, timeline, track list, piano roll, mixer, effects, keyboard, projects.
     ===================================================================== */
  var SU = { el: null, open: false, tab: "edit", lh: 70, selNotes: {}, selClip: null, snap: 0.25, oct: 3, raf: 0, need: true, scrollX: 0, scrollY: 0, rz: 64, rl: 0.25, peaks: {} };
  function sEl(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function sQ(sel) { return SU.el.querySelector(sel); }
  function sBeatTxt(b) {
    var bar = Math.floor(b / stBpb()) + 1, bt = Math.floor(b % stBpb()) + 1, sub = Math.floor((b % 1) * 4) + 1;
    return (b < 0 ? "-" : "") + Math.abs(bar) + "." + bt + "." + sub;
  }
  function sTimeTxt(b) { var s = Math.max(0, b * stSpb()), m = Math.floor(s / 60); return m + ":" + ("0" + (s % 60).toFixed(1)).slice(-4); }
  function sToast(msg) {
    var t = sQ(".st-toast"); t.textContent = msg; t.classList.add("show");
    clearTimeout(sToast.t); sToast.t = setTimeout(function () { t.classList.remove("show"); }, 2400);
  }
  function sNeed() { SU.need = true; }

  /* ---------- templates ---------- */
  function sTemplate(kind, name) {
    var p = stNewProject(name || (kind === "blank" ? "New song" : "My first song"));
    ST.proj = p;
    if (kind === "blank") { p.tracks.push(stNewTrack("piano")); return p; }
    var dr = stNewTrack("drums"), bs = stNewTrack("bass"), pn = stNewTrack("piano");
    p.bars = 8; p.bpm = 100;
    var prog = [[0, [0, 4, 7]], [7, [0, 4, 7]], [9, [0, 3, 7]], [5, [0, 4, 7]]];
    for (var bar = 0; bar < 8; bar++) {
      var b0 = bar * 4, ch = prog[bar % 4];
      [[0, 0], [2, 0], [2.5, 0]].forEach(function (x, i) { if (i < 2 || bar % 2) dr.notes.push({ id: stId(), m: 0, t: b0 + x[0] + (i === 1 ? 0.5 : 0), d: 0.25, v: 0.95 }); });
      dr.notes.push({ id: stId(), m: 1, t: b0 + 1, d: 0.25, v: 0.9 }, { id: stId(), m: 1, t: b0 + 3, d: 0.25, v: 0.9 });
      for (var h = 0; h < 8; h++) dr.notes.push({ id: stId(), m: 2, t: b0 + h * 0.5, d: 0.25, v: h % 2 ? 0.5 : 0.75 });
      var root = 36 + ch[0];
      bs.notes.push({ id: stId(), m: root, t: b0, d: 1.5, v: 0.9 }, { id: stId(), m: root, t: b0 + 2, d: 1, v: 0.8 }, { id: stId(), m: root + 7, t: b0 + 3, d: 0.9, v: 0.75 });
      ch[1].forEach(function (x) { pn.notes.push({ id: stId(), m: 60 + ch[0] + x, t: b0, d: 3.6, v: 0.55 }); });
    }
    dr.fx.comp = 0.3; bs.fx.comp = 0.4; pn.fx.rev = 0.2; pn.vol = 0.65; bs.vol = 0.75; dr.vol = 0.7;
    p.tracks.push(dr, bs, pn);
    p.tracks.forEach(function (t, i) { t.color = ST_COL[i]; });
    return p;
  }

  /* ---------- building the screen ---------- */
  function buildStudio() {
    var card = sEl("button", "lcard", "<div class=\"lart studio\"></div>Studio<small>Record, edit and mix</small>");
    card.id = "open-studio"; card.style.setProperty("--vc", "var(--c-clap)");
    var launch = document.getElementById("launch");
    if (launch) { launch.appendChild(card); card.addEventListener("click", sOpen); }
    var e = sEl("section", "st"); e.id = "studio"; e.hidden = true; e.setAttribute("role", "dialog"); e.setAttribute("aria-label", "Studio");
    e.innerHTML =
      "<div class=\"st-top\">" +
      "<button class=\"stb\" id=\"st-back\" aria-label=\"Close studio\">&#8592;</button>" +
      "<button class=\"stb\" id=\"st-guide\" aria-label=\"Ask the guide\">Guide</button>" +
      "<input class=\"st-name\" id=\"st-song\" aria-label=\"Song name\" maxlength=\"40\">" +
      "<button class=\"stb\" id=\"st-proj\">Songs</button>" +
      "<button class=\"stb\" id=\"st-undo\" aria-label=\"Undo\">&#8630;</button><button class=\"stb\" id=\"st-redo\" aria-label=\"Redo\">&#8631;</button>" +
      "<span class=\"st-sp st-break\"></span>" +
      "<button class=\"stb\" id=\"st-rew\" aria-label=\"Back to start\">&#9198;</button>" +
      "<button class=\"stb play\" id=\"st-play\" aria-label=\"Play\">&#9654;</button>" +
      "<button class=\"stb rec\" id=\"st-rec\" aria-label=\"Record\" aria-pressed=\"false\">&#9679;</button>" +
      "<div class=\"st-clock\"><b id=\"st-pos\">1.1.1</b><small id=\"st-time\">0:00.0</small></div>" +
      "<label class=\"st-f st-x\">BPM<input id=\"st-bpm\" type=\"number\" min=\"40\" max=\"220\" value=\"100\"></label>" +
      "<label class=\"st-f st-x\">Time<select id=\"st-sig\" aria-label=\"Time signature\"></select></label><label class=\"st-f st-x\">Key<select id=\"st-key\"></select><select id=\"st-scale\"></select></label>" +
      "<button class=\"stb st-x\" id=\"st-loop\" aria-pressed=\"false\">Loop</button><button class=\"stb st-x\" id=\"st-looper\" aria-pressed=\"false\" title=\"Record layer after layer over the loop\">Looper</button><button class=\"stb st-x\" id=\"st-lundo\" hidden>Undo layer</button><button class=\"stb st-x\" id=\"st-punch\" aria-pressed=\"false\" title=\"Punch in and out: re-record only a section\">Punch</button>" +
      "<button class=\"stb st-x\" id=\"st-metro\" aria-pressed=\"true\">Click</button>" +
      "<button class=\"stb st-x\" id=\"st-count\" aria-pressed=\"true\">Count-in</button>" +
      "<canvas class=\"st-x\" id=\"st-meter\" width=\"60\" height=\"28\" aria-label=\"Output level\"></canvas>" +
      "<button class=\"stb\" id=\"st-export\">Export</button><button class=\"stb\" id=\"st-more\" aria-expanded=\"false\">More</button><button class=\"stb st-x\" id=\"st-help\" aria-label=\"How the Studio works\">?</button>" +
      "</div>" +
      "<div class=\"st-main\"><div class=\"st-heads\" id=\"st-heads\"><div class=\"st-hin\" id=\"st-hin\"></div></div>" +
      "<div class=\"st-scroll\" id=\"st-scroll\"><div class=\"st-ghost\" id=\"st-ghost\"></div><canvas id=\"st-cv\"></canvas></div></div>" +
      "<div class=\"st-tabs\" role=\"tablist\"><button data-tab=\"edit\">Edit</button><button data-tab=\"mixer\">Mixer</button><button data-tab=\"fx\">Effects</button><button data-tab=\"keys\">Keyboard</button><button data-tab=\"rec\">Record</button><button data-tab=\"chords\">Chords</button><button data-tab=\"loops\">Loops</button><button data-tab=\"auto\">Automate</button><button data-tab=\"pitch\">Voice</button><span class=\"st-sp\"></span><button class=\"stb sm\" id=\"st-fold\" aria-expanded=\"true\">Hide panel</button><label class=\"st-f\">Zoom<input id=\"st-zoom\" type=\"range\" min=\"16\" max=\"140\" value=\"48\"></label></div>" +
      "<div class=\"st-panel\" id=\"st-panel\"></div>" +
      "<div class=\"st-toast\" role=\"status\"></div><div class=\"st-modal\" id=\"st-modal\" hidden></div>";
    document.body.appendChild(e); SU.el = e; sSectionBuild(); sNavBuild(); sSigBuild();
    ST_NOTE.forEach(function (n, i) { var o = sEl("option", "", n); o.value = i; sQ("#st-key").appendChild(o); });
    Object.keys(ST_SCALES).forEach(function (k) { var o = sEl("option", "", { major: "Major", minor: "Minor", pent: "Pentatonic", blues: "Blues", chromatic: "Chromatic" }[k]); o.value = k; sQ("#st-scale").appendChild(o); });
    sWire();
  }
  function sWire() {
    var q = sQ;
    q("#st-back").onclick = sClose;
    q("#st-more").onclick = function () { var on = SU.el.classList.toggle("more"); q("#st-more").setAttribute("aria-expanded", on ? "true" : "false"); sSize(); sNeed(); };
    q("#st-play").onclick = function () { if (ST.playing) stStop(true); else stPlay(); };
    q("#st-rew").onclick = function () { var was = ST.playing; stStop(); ST.pos = 0; if (was) stPlay(0); sNeed(); };
    q("#st-rec").onclick = function () {
      if (ST.rec) { stStop(true); return; }
      stRecStart().catch(function (err) { sToast(err && err.message ? (err.name === "NotAllowedError" ? "Microphone blocked. Allow it in the browser to record your voice." : err.message) : "Could not start recording."); });
    };
    q("#st-undo").onclick = stUndo; q("#st-redo").onclick = stRedo;
    q("#st-song").onchange = function (e) { ST.proj.name = e.target.value.trim() || "My song"; stChanged(); };
    q("#st-bpm").onchange = function (e) {
      var v = Math.max(40, Math.min(220, Number(e.target.value) || 100)), old = ST.proj.bpm; e.target.value = v;
      if (v === old || ST.rec) { e.target.value = old; return; }
      if (ST.playing) stStop(true);
      var audio = ST.proj.tracks.some(function (t) { return t.clips.length; });
      function apply() { stPush(); ST.proj.bpm = v; stRetime(old); SU.pa = null; stFxAll(); stChanged(); sSize(); sPanel(); sNeed(); }
      if (audio) { sToast("Fitting your recordings to " + v + " BPM\u2026"); setTimeout(apply, 60); } else apply();
    };
    q("#st-key").onchange = function (e) { ST.proj.key = Number(e.target.value); stChanged(); sNeed(); sPanel(); };
    q("#st-scale").onchange = function (e) { ST.proj.scale = e.target.value; stChanged(); sNeed(); sPanel(); };
    q("#st-loop").onclick = function () { ST.loop = !ST.loop; sFlags(); sNeed(); };
    q("#st-looper").onclick = sLooperToggle; q("#st-lundo").onclick = function () { stLooperUndo(); sNeed(); };
    q("#st-punch").onclick = function () {
      ST.punch = !ST.punch;
      if (ST.punch && !(ST.punchA != null && ST.punchB > ST.punchA)) {
        var lr = stLoopRange();
        if (ST.loopA != null && ST.loopB > ST.loopA) { ST.punchA = ST.loopA; ST.punchB = ST.loopB; }
        else { ST.punchA = stBpb(); ST.punchB = 2 * stBpb(); sToast("Punch range set to bar 2. Change it with Alt + drag on the ruler, or in the Record tab."); }
        void lr;
      }
      sFlags(); sNeed(); if (SU.tab === "rec") sPanel();
    };
    q("#st-metro").onclick = function () { ST.metro = !ST.metro; sFlags(); };
    q("#st-count").onclick = function () { ST.count = !ST.count; sFlags(); };
    q("#st-proj").onclick = sProjects;
    q("#st-export").onclick = sExportMenu;
    q("#st-zoom").oninput = function (e) { ST.zoom = Number(e.target.value); sSize(); sNeed(); };
    SU.el.querySelectorAll(".st-tabs [data-tab]").forEach(function (b) { b.onclick = function () { SU.tab = b.getAttribute("data-tab"); if (SU.el.classList.contains("fold")) sFold(false); sPanel(); }; });
    q("#st-guide").onclick = function () { gdSheet(true); };
    q("#st-fold").onclick = function () { sFold(!SU.el.classList.contains("fold")); };
    q("#st-help").onclick = function () { sTour(); };
    var sc = q("#st-scroll");
    sc.addEventListener("scroll", function () { SU.scrollX = sc.scrollLeft; SU.scrollY = sc.scrollTop; q("#st-hin").style.transform = "translateY(" + (-sc.scrollTop) + "px)"; sNeed(); });
    sTimelinePointer(q("#st-cv"));
    window.addEventListener("resize", function () { if (SU.open) { sSize(); sPanel(true); } });
    document.addEventListener("keydown", sKey);
    document.addEventListener("keyup", sKeyUp);
    window.addEventListener("blur", stAllOff);
    document.addEventListener("visibilitychange", function () { if (document.hidden && SU.open) { stAllOff(); if (ST.dirty) stSave(); } });
    ST.listeners.push(function (w) {
      if (!SU.open) return;
      if (w === "load") { if (SU.sec && SU.sec[1] > ST.proj.bars * stBpb()) SU.sec = null; sSectionBar(); sHeads(); sSize(); sPanel(); sFlags(); sNeed(); sSigShow(); }
      else if (w === "transport") { sFlags(); sNeed(); }
      else if (w === "history") sFlags();
      else if (w === "looper") { sLooperUI(); sNeed(); }
      else if (w === "saved") { sSaveState(false); sRemember(); }
      else if (w === "savefail") sSaveState(true);
      else if (w.indexOf("live:") === 0) sLiveKey(w);
    });
  }
  function sSaveState(failed) {
    var b = sQ("#st-proj"), was = b.classList.contains("warn");
    b.classList.toggle("warn", failed); b.textContent = failed ? "Not saved!" : "Songs";
    if (failed && !was) sToast("Could not save. The device may be out of space. Export a backup now, then free some space.");
  }
  /* phones show one job at a time; wider screens keep the split layout and ignore the view */
  var ST_VIEWS = { arrange: [], edit: ["edit", "keys", "chords", "pitch", "rec"], mix: ["mixer", "fx", "auto"], sounds: ["loops"] };
  function sViewOf(tab) { return Object.keys(ST_VIEWS).filter(function (v) { return ST_VIEWS[v].indexOf(tab) >= 0; })[0]; }
  function sViewSync() {
    if (!SU.view) SU.view = "arrange";
    if (SU.view !== "arrange") SU.view = sViewOf(SU.tab) || SU.view;
    SU.el.setAttribute("data-view", SU.view);
    SU.el.querySelectorAll(".st-nav button").forEach(function (b) { b.setAttribute("aria-current", b.getAttribute("data-view") === SU.view ? "page" : "false"); });
  }
  function sView(v) {
    SU.view = v;
    if (v !== "arrange" && ST_VIEWS[v].indexOf(SU.tab) < 0) SU.tab = ST_VIEWS[v][0];
    sViewSync(); sPanel(); sSize(); sNeed();
  }
  function sNavBuild() {
    var nav = sEl("nav", "st-nav");
    ["arrange", "edit", "mix", "sounds"].forEach(function (v) {
      var b = sEl("button", "", v.charAt(0).toUpperCase() + v.slice(1)); b.setAttribute("data-view", v); b.onclick = function () { sView(v); }; nav.appendChild(b);
    });
    SU.el.appendChild(nav);
    var bar = sEl("div", "st-blockbar"); bar.hidden = true; SU.el.insertBefore(bar, sQ(".st-tabs"));
  }
  /* lets the guide bring a hidden control into view before pointing at it */
  function sGuideReveal(sel) {
    if (!SU.open || typeof sel !== "string") return;
    if (/st-r(scroll|cv|wrap)/.test(sel) && SU.drum === "steps") { SU.drum = "grid"; sPanel(); }
    if (window.innerWidth > 640) return;
    var el = null; try { el = SU.el.querySelector(sel.split("|")[0]); } catch (e) {}
    if (!el) return;
    var v = el.hasAttribute("data-tab") ? sViewOf(el.getAttribute("data-tab")) : el.closest(".st-panel") ? sViewOf(SU.tab) : el.closest(".st-main, .st-secbar") ? "arrange" : null;
    if (v && v !== SU.view) sView(v);
  }
  /* a level meter beside each mixer fader */
  function sMeters() {
    var list = SU.el.querySelectorAll(".st-lvl"); if (!SU.open || !list.length) { SU.metering = false; return; }
    list.forEach(function (m) {
      var ch = m.dataset.id && ST.chans[m.dataset.id]; if (!ch || !ch.vol) return;
      if (!ch.an) { ch.an = ctx.createAnalyser(); ch.an.fftSize = 512; ch.data = new Float32Array(512); }
      ch.vol.connect(ch.an); ch.an.getFloatTimeDomainData(ch.data);
      var peak = 0; for (var i = 0; i < ch.data.length; i++) peak = Math.max(peak, Math.abs(ch.data[i]));
      m.firstChild.style.height = Math.max(0, Math.min(100, 100 + 100 * Math.log10(peak + 1e-6) / 2.4)) + "%"; /* -48 dB to 0 */
    });
    requestAnimationFrame(sMeters);
  }
  function sFold(on) {
    SU.el.classList.toggle("fold", on); var b = sQ("#st-fold"); b.textContent = on ? "Show panel" : "Hide panel"; b.setAttribute("aria-expanded", on ? "false" : "true"); setTimeout(function () { sSize(); sNeed(); }, 0);
  }
  /* first-time tour: a few short cards, shown once, always reachable from the ? button */
  var ST_TOUR = [
    ["Welcome to the Studio", "This is a small music studio inside YoBeat. Every instrument, track and effect is here to play with, and nothing you do changes your lessons."],
    ["Tracks and the timeline", "Each row is a track. Tap a track name to select it, drag along the ruler to move the playhead, and use the + button to add a piano, guitar, drums, bass, a synth or an audio track."],
    ["Make music fast", "Open Chords and pick a progression, then press a style to play it on the selected track. Open Loops for ready drum grooves, riffs and sound effects. Everything is original, so it is safe to publish."],
    ["Play and record", "Press the round button to record. Play the on-screen keys or your computer keyboard, or arm an audio track and sing. A count-in and a click keep you on the beat."],
    ["Mix and polish", "Mixer sets levels and pan, Effects adds reverb, echo and EQ, Automate draws changes over time, and Voice tunes and harmonises singing."],
    ["Save and share", "Your songs save by themselves on this device. Export gives you a WAV, MP3, separate stems, a MIDI file, or a backup file you can open again later. Press ? whenever you want this tour again."]
  ];
  function sTour(i) {
    i = i || 0; var s = ST_TOUR[i], last = i === ST_TOUR.length - 1;
    sModal("<div class=\"st-mh\"><h3></h3><button class=\"stb\" id=\"sm-x\" aria-label=\"Close\">&#10005;</button></div><p class=\"st-hint\" id=\"sm-t\"></p><div class=\"row\"><span class=\"st-hint\">" + (i + 1) + " of " + ST_TOUR.length + "</span><span class=\"st-sp\"></span><button class=\"chip\" id=\"sm-g\">Ask the guide</button><button class=\"chip\" id=\"sm-b\">Back</button><button class=\"cta\" id=\"sm-n\"></button></div>", function (c) {
      c.querySelector("h3").textContent = s[0]; c.querySelector("#sm-t").textContent = s[1]; c.querySelector("#sm-n").textContent = last ? "Start making music" : "Next";
      function done() { try { localStorage.setItem("yobeat-studio-tour", "1"); } catch (e) {} sQ("#st-modal").hidden = true; }
      c.querySelector("#sm-x").onclick = done; c.querySelector("#sm-g").onclick = function () { done(); gdSheet(true); }; c.querySelector("#sm-b").hidden = i === 0;
      c.querySelector("#sm-b").onclick = function () { sTour(i - 1); }; c.querySelector("#sm-n").onclick = function () { if (last) done(); else sTour(i + 1); };
    });
  }
  function sFlags() {
    var q = sQ;
    q("#st-loop").setAttribute("aria-pressed", ST.loop ? "true" : "false");
    q("#st-metro").setAttribute("aria-pressed", ST.metro ? "true" : "false");
    q("#st-count").setAttribute("aria-pressed", ST.count ? "true" : "false");
    q("#st-punch").setAttribute("aria-pressed", ST.punch ? "true" : "false");
    q("#st-play").innerHTML = ST.playing ? "&#9632;" : "&#9654;";
    q("#st-play").setAttribute("aria-label", ST.playing ? "Stop" : "Play");
    q("#st-rec").setAttribute("aria-pressed", ST.rec ? "true" : "false");
    q("#st-undo").disabled = !ST.undo.length; q("#st-redo").disabled = !ST.redo.length;
    SU.el.querySelectorAll(".st-tabs [data-tab]").forEach(function (b) { b.setAttribute("aria-selected", b.getAttribute("data-tab") === SU.tab ? "true" : "false"); });
  }
  function sOpen() {
    initAudio();
    if (!SU.el) buildStudio();
    SU.open = true; SU.el.hidden = false; document.body.classList.add("stage-open");
    stMidiInit();
    var go = function () { sHeads(); sSize(); sPanel(); sFlags(); sFields(); SU.need = true; sLoop(); var seen = false; try { seen = localStorage.getItem("yobeat-studio-tour"); } catch (e) {} if (!seen) sTour(0); };
    if (ST.proj) { go(); return; }
    var last = null; try { last = localStorage.getItem("yobeat-studio-last"); } catch (e) {}
    stList().catch(function () { return []; }).then(function (all) {
      var found = (last && all.filter(function (p) { return p.id === last; })[0]) || all[0]; /* newest if none was noted */
      if (found) return stLoadProject(found);
      ST.proj = sTemplate("pop"); ST.sel = ST.proj.tracks[0].id; stEnsure(); stRebuild(); stChanged();
    }).then(go);
  }
  function sClose() {
    stAllOff(); stStop(); stSave(); sPrevStop();
    sRemember();
    SU.open = false; SU.el.hidden = true; document.body.classList.remove("stage-open"); cancelAnimationFrame(SU.raf);
  }
  /* note the open song as we go: a phone can kill the app without the Studio ever being closed */
  function sRemember() { try { if (ST.proj) localStorage.setItem("yobeat-studio-last", ST.proj.id); } catch (e) {} }
  function sFields() {
    var p = ST.proj;
    sQ("#st-song").value = p.name; sQ("#st-bpm").value = p.bpm; sQ("#st-key").value = String(p.key); sQ("#st-scale").value = p.scale;
  }

  /* ---------- track list (left of the timeline) ---------- */
  function sHeads() {
    sFields();
    var wrap = sQ("#st-hin"); wrap.innerHTML = "";
    var hr = sEl("div", "st-hr"), sb = sEl("button", "st-secbtn", "Sections");
    sb.title = "Select whole bars across all tracks"; sb.setAttribute("aria-pressed", SU.secOn ? "true" : "false"); sb.onclick = sSectionToggle;
    hr.appendChild(sb); wrap.appendChild(hr);
    ST.proj.tracks.forEach(function (t) {
      var h = sEl("div", "st-h" + (t.id === ST.sel ? " sel" : ""));
      h.style.height = SU.lh + "px"; h.style.setProperty("--tc", t.color);
      h.innerHTML = "<div class=\"st-h1\"><input class=\"st-tn\" value=\"\" aria-label=\"Track name\"><button class=\"stb sm\" data-a=\"menu\" aria-label=\"Track options\">&#8943;</button></div>" +
        "<div class=\"st-h2\"><span class=\"st-kind\">" + ST_KINDS[t.kind].n + "</span><button class=\"stb sm rarm\" data-a=\"arm\" aria-pressed=\"" + t.arm + "\" title=\"Record arm\">R</button><button class=\"stb sm\" data-a=\"mute\" aria-pressed=\"" + t.mute + "\" title=\"Mute\">M</button><button class=\"stb sm\" data-a=\"solo\" aria-pressed=\"" + t.solo + "\" title=\"Solo\">S</button></div>";
      h.querySelector(".st-tn").value = t.name;
      h.querySelector(".st-tn").onchange = function (e) { stPush(); t.name = e.target.value.trim() || t.name; };
      h.onclick = function (e) {
        var a = e.target.getAttribute && e.target.getAttribute("data-a");
        if (a === "arm") { stPush(); t.arm = !t.arm; if (t.arm) ST.proj.tracks.forEach(function (o) { if (o !== t && ((o.kind === "audio") === (t.kind === "audio"))) o.arm = false; }); sHeads(); stMonRefresh(); return; }
        if (a === "mute") { t.mute = !t.mute; stFxAll(); sHeads(); sPanel(true); return; }
        if (a === "solo") { t.solo = !t.solo; stFxAll(); sHeads(); sPanel(true); return; }
        if (a === "menu") { sTrackMenu(t, e.target); return; }
        if (e.target.tagName === "INPUT") { ST.sel = t.id; sSel(); return; }
        ST.sel = t.id; sSel();
      };
      wrap.appendChild(h);
    });
    var add = sEl("button", "st-add", "+ Add track"); add.onclick = sAddMenu; wrap.appendChild(add);
    stFxAll(); sFlags();
  }
  function sSel() {
    SU.el.querySelectorAll(".st-h").forEach(function (h, i) { h.classList.toggle("sel", ST.proj.tracks[i] && ST.proj.tracks[i].id === ST.sel); });
    SU.selClip = null; SU.selNotes = {}; sNeed(); sPanel();
  }
  function sMenu(anchor, items) {
    var old = document.getElementById("st-menu"); if (old) old.remove();
    var m = sEl("div", "st-menu"); m.id = "st-menu";
    items.forEach(function (it) { var b = sEl("button", "", it[0]); b.onclick = function () { m.remove(); it[1](); }; m.appendChild(b); });
    SU.el.appendChild(m);
    var r = anchor.getBoundingClientRect(); m.style.left = Math.min(window.innerWidth - 190, r.left) + "px"; m.style.top = Math.min(window.innerHeight - 40 - items.length * 38, r.bottom + 4) + "px";
    setTimeout(function () { document.addEventListener("pointerdown", function once(ev) { if (!m.contains(ev.target)) { m.remove(); document.removeEventListener("pointerdown", once); } }); }, 0);
  }
  function sAddTrack(kind) {
    stPush(); stEnsure(); var t = stNewTrack(kind); ST.proj.tracks.push(t); ST.sel = t.id; stRebuild(); sHeads(); sSize(); sNeed(); sPanel();
    if (kind !== "audio" && !ST.proj.tracks.some(function (o) { return o.arm; })) { }
  }
  function sAddMenu(ev) {
    sMenu(ev.target, [
      ["Audio (voice or recording)", function () { sAddTrack("audio"); }], ["Grand piano", function () { sAddTrack("piano"); }], ["Guitar", function () { sAddTrack("guitar"); }],
      ["E-piano", function () { sAddTrack("keys"); }], ["Bass", function () { sAddTrack("bass"); }], ["Drums", function () { sAddTrack("drums"); }],
      ["Strings pad", function () { sAddTrack("pad"); }], ["Synth lead", function () { sAddTrack("lead"); }], ["Organ", function () { sAddTrack("organ"); }], ["Marimba pluck", function () { sAddTrack("pluck"); }], ["808 sub bass", function () { sAddTrack("sub"); }],
      ["Sampler (your own sound)", function () { sAddTrack("sampler"); }], ["Import an audio file...", sImport]
    ]);
  }
  function sTrackMenu(t, anchor) {
    sMenu(anchor, [
      ["Duplicate track", function () { stPush(); var c = JSON.parse(JSON.stringify(t)); c.id = stId(); c.name = t.name + " copy"; c.arm = false; c.notes.forEach(function (n) { n.id = stId(); }); c.clips.forEach(function (k) { k.id = stId(); }); ST.proj.tracks.splice(ST.proj.tracks.indexOf(t) + 1, 0, c); stRebuild(); sHeads(); sSize(); sNeed(); }],
      ["Clear track", function () { stPush(); t.notes = []; t.clips = []; t.blocks = []; sNeed(); sPanel(); }],
      ["Delete track", function () { stPush(); ST.proj.tracks.splice(ST.proj.tracks.indexOf(t), 1); if (ST.sel === t.id) ST.sel = ST.proj.tracks.length ? ST.proj.tracks[0].id : null; stRebuild(); sHeads(); sSize(); sNeed(); sPanel(); }]
    ]);
  }
  function sImport() {
    var inp = sEl("input"); inp.type = "file"; inp.accept = "audio/*";
    inp.onchange = function () {
      var f = inp.files[0]; if (!f) return;
      stEnsure(); sToast("Loading " + f.name + "...");
      f.arrayBuffer().then(function (ab) { return new Promise(function (ok, no) { ctx.decodeAudioData(ab, ok, no); }); }).then(function (b) {
        stPush(); var t = stNewTrack("audio"); t.name = f.name.replace(/\.[^.]+$/, "").slice(0, 24); var id = stId(); ST.abuf[id] = b;
        t.clips.push({ id: stId(), buf: id, start: Math.max(0, Math.round(ST.pos * 4) / 4), off: 0, dur: b.duration, gain: 1 });
        var need = Math.ceil((t.clips[0].start + b.duration / stSpb()) / stBpb()); if (need > ST.proj.bars) ST.proj.bars = Math.min(128, need + 1);
        ST.proj.tracks.push(t); ST.sel = t.id; stRebuild(); sHeads(); sSize(); sNeed(); sPanel(); sToast("Added " + t.name);
      }).catch(function () { sToast("That file could not be read as audio."); });
    };
    inp.click();
  }

  /* ---------- timeline canvas ---------- */
  function sBeats() { return ST.proj.bars * stBpb(); }
  function sSize() {
    if (!ST.proj) return;
    var sc = sQ("#st-scroll"), g = sQ("#st-ghost");
    g.style.width = (sBeats() * ST.zoom + 120) + "px"; g.style.height = (26 + ST.proj.tracks.length * SU.lh + 60) + "px";
    var cv = sQ("#st-cv"), dpr = window.devicePixelRatio || 1, w = sc.clientWidth, h = sc.clientHeight;
    cv.style.width = w + "px"; cv.style.height = h + "px"; cv.width = Math.max(1, Math.floor(w * dpr)); cv.height = Math.max(1, Math.floor(h * dpr));
    sNeed();
  }
  function sPeaks(id) {
    if (SU.peaks[id]) return SU.peaks[id];
    var b = ST.abuf[id]; if (!b) return null;
    var d = b.getChannelData(0), step = 256, n = Math.ceil(d.length / step), mx = new Float32Array(n), mn = new Float32Array(n);
    for (var i = 0; i < n; i++) { var lo = 1, hi = -1; for (var k = i * step; k < Math.min(d.length, (i + 1) * step); k += 4) { var v = d[k]; if (v < lo) lo = v; if (v > hi) hi = v; } mn[i] = lo; mx[i] = hi; }
    return (SU.peaks[id] = { mn: mn, mx: mx, step: step });
  }
  function sCss(n) { return getComputedStyle(SU.el).getPropertyValue(n).trim() || "#fff"; }
  function sDraw() {
    if (!ST.proj) return;
    var cv = sQ("#st-cv"), c = cv.getContext("2d"), dpr = window.devicePixelRatio || 1, W = cv.width / dpr, H = cv.height / dpr;
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
    var z = ST.zoom, sx = SU.scrollX, sy = SU.scrollY, lh = SU.lh, top = 26, total = sBeats();
    c.fillStyle = "#0B1411"; c.fillRect(0, 0, W, H);
    ST.proj.tracks.forEach(function (t, i) {
      var y = top + i * lh - sy; if (y + lh < top || y > H) return;
      c.fillStyle = t.id === ST.sel ? "#14231D" : (i % 2 ? "#0E1814" : "#0C1612"); c.fillRect(0, y, W, lh);
    });
    for (var b = Math.max(0, Math.floor(sx / z)); b <= Math.min(total, Math.ceil((sx + W) / z)); b++) {
      var x = b * z - sx, bar = b % stBpb() === 0;
      c.fillStyle = bar ? "rgba(255,255,255,0.14)" : "rgba(255,255,255,0.05)"; c.fillRect(Math.round(x), top, 1, H - top);
    }
    ST.proj.tracks.forEach(function (t, i) {
      var y = top + i * lh - sy; if (y + lh < top || y > H) return;
      c.save(); c.beginPath(); c.rect(0, top, W, H - top); c.clip();
      if (t.kind === "audio") {
        var LN = sLanes(t), nL = LN.n, spb = stSpb();
        t.clips.forEach(function (k) {
          var x0 = k.start * z - sx, wd = k.dur / spb * z; if (x0 + wd < 0 || x0 > W) return;
          var gap = (lh - 8) / nL, ly = y + 4 + LN.map[k.id] * gap, lhh = gap - (nL > 1 ? 1 : 0), sel = SU.selClip === k.id;
          c.globalAlpha = k.mute ? 0.4 : 1;
          c.fillStyle = t.color + "55"; c.fillRect(x0, ly, wd, lhh);
          c.strokeStyle = sel ? "#fff" : t.color; c.lineWidth = sel ? 2 : 1; if (k.mute) c.setLineDash([4, 3]); c.strokeRect(x0 + 0.5, ly + 0.5, wd - 1, lhh - 1); c.setLineDash([]);
          var pk = sPeaks(k.buf); if (pk) {
            c.fillStyle = t.color; var mid = ly + lhh / 2, amp = (lhh - 6) / 2, per = pk.step / ABUF_SR(k.buf);
            for (var px = Math.max(0, Math.floor(-x0)); px < Math.min(wd, W - x0); px += 1) {
              var tt = (px / z * spb + k.off) / per, i0 = Math.floor(tt), i1 = Math.max(i0 + 1, Math.floor(tt + spb / z / per)), lo = 1, hi = -1;
              for (var q = i0; q < i1 && q < pk.mx.length; q++) { if (pk.mn[q] < lo) lo = pk.mn[q]; if (pk.mx[q] > hi) hi = pk.mx[q]; }
              if (hi >= lo) c.fillRect(x0 + px, mid - hi * amp, 1, Math.max(1, (hi - lo) * amp));
            }
          }
          var fiPx = (k.fi || 0) / spb * z, foPx = (k.fo || 0) / spb * z;
          c.fillStyle = "rgba(255,255,255,0.18)";
          if (fiPx > 1) { c.beginPath(); c.moveTo(x0, ly); c.lineTo(x0 + fiPx, ly); c.lineTo(x0, ly + lhh); c.fill(); }
          if (foPx > 1) { c.beginPath(); c.moveTo(x0 + wd, ly); c.lineTo(x0 + wd - foPx, ly); c.lineTo(x0 + wd, ly + lhh); c.fill(); }
          if (sel && !k.mute) { c.fillStyle = "#fff"; [[x0 + 13 + fiPx], [x0 + wd - 13 - foPx]].forEach(function (h) { c.beginPath(); c.arc(h[0], ly + 7, 4, 0, 6.3); c.fill(); }); }
          c.globalAlpha = 1;
        });
      } else {
        stBlocks(t).forEach(function (bk) {
          var bx = bk.start * z - sx, bw = bk.len * z, on = SU.selBlk === bk.id && ST.sel === t.id; if (bx + bw < 0 || bx > W) return;
          c.fillStyle = t.color + (on ? "55" : "26"); c.fillRect(bx + 1, y + 3, bw - 2, lh - 6);
          c.strokeStyle = on ? "#fff" : t.color; c.lineWidth = on ? 2 : 1; c.strokeRect(bx + 1.5, y + 3.5, bw - 3, lh - 7);
        });
        var lo = 127, hi = 0; t.notes.forEach(function (n) { lo = Math.min(lo, n.m); hi = Math.max(hi, n.m); });
        var rng = Math.max(11, hi - lo), ph = lh - 14;
        c.fillStyle = t.color;
        t.notes.forEach(function (n) {
          var x0 = n.t * z - sx, wd = Math.max(2, n.d * z); if (x0 + wd < 0 || x0 > W) return;
          var ny = t.kind === "drums" ? y + 7 + (n.m / 7) * (ph - 4) : y + 7 + (1 - (n.m - lo) / rng) * (ph - 4);
          c.fillRect(x0, ny, wd, 3);
        });
      }
      c.restore();
    });
    var selT = stTrack(ST.sel);
    if (SU.tab === "auto" && selT) {
      var ai = ST.proj.tracks.indexOf(selT), ay = top + ai * lh - sy, A = ST_AUTO[SU.autoK || "vol"], pts = stAutoPts(selT, SU.autoK || "vol");
      if (pts && pts.length) {
        c.save(); c.beginPath(); c.rect(0, top, W, H - top); c.clip(); c.strokeStyle = "#FFD54A"; c.lineWidth = 2; c.beginPath();
        var yy = function (v) { return ay + 6 + (1 - (v - A.min) / (A.max - A.min)) * (lh - 12); };
        c.moveTo(0, yy(pts[0].v)); pts.forEach(function (q) { c.lineTo(q.t * z - sx, yy(q.v)); }); c.lineTo(W, yy(pts[pts.length - 1].v)); c.stroke();
        c.fillStyle = "#FFD54A"; pts.forEach(function (q) { c.beginPath(); c.arc(q.t * z - sx, yy(q.v), 3.5, 0, 6.3); c.fill(); }); c.restore();
      }
    }
    var lr = stLoopRange();
    c.fillStyle = "#101C17"; c.fillRect(0, 0, W, top);
    (ST.proj.marks || []).forEach(function (mk) { c.font = "bold 10px sans-serif"; c.fillStyle = "#F2B33D"; c.fillText(mk.name, mk.t * z - sx + 4, top - 3); });
    if (SU.secOn && SU.sec) { var s0 = SU.sec[0] * z - sx, sw = (SU.sec[1] - SU.sec[0]) * z; c.fillStyle = "rgba(120,180,255,0.45)"; c.fillRect(s0, 0, sw, top); c.fillStyle = "rgba(120,180,255,0.14)"; c.fillRect(s0, top, sw, H - top); }
    if (stPunchOk() || (ST.punch && ST.punchA != null)) { c.fillStyle = "rgba(229,72,77,0.28)"; c.fillRect(ST.punchA * z - sx, 0, (ST.punchB - ST.punchA) * z, top); c.fillStyle = "rgba(229,72,77,0.08)"; c.fillRect(ST.punchA * z - sx, top, (ST.punchB - ST.punchA) * z, H - top); c.fillStyle = "#E5484D"; c.fillRect(ST.punchA * z - sx, 0, 2, H); c.fillRect(ST.punchB * z - sx - 2, 0, 2, H); }
    if (lr) { c.fillStyle = "rgba(221,178,82,0.25)"; c.fillRect(lr[0] * z - sx, 0, (lr[1] - lr[0]) * z, top); c.fillStyle = "rgba(221,178,82,0.07)"; c.fillRect(lr[0] * z - sx, top, (lr[1] - lr[0]) * z, H - top); }
    c.fillStyle = "#9DB1A7"; c.font = "11px ui-monospace, monospace"; c.textBaseline = "middle";
    for (var b2 = Math.max(0, Math.floor(sx / z)); b2 <= Math.min(total, Math.ceil((sx + W) / z)); b2++) {
      var x2 = b2 * z - sx;
      if (b2 % stBpb() === 0) { c.fillRect(Math.round(x2), 6, 1, top - 6); c.fillText(String(b2 / stBpb() + 1), x2 + 4, 13); }
      else c.fillRect(Math.round(x2), top - 7, 1, 7);
    }
    var pos = ST.playing ? stPosNow() : ST.pos, px2 = pos * z - sx;
    if (pos >= 0 && px2 >= -2 && px2 <= W + 2) { c.fillStyle = "#FFD54A"; c.fillRect(px2 - 1, 0, 2, H); c.beginPath(); c.moveTo(px2 - 6, 0); c.lineTo(px2 + 6, 0); c.lineTo(px2, 9); c.fill(); }
  }
  /* when takes overlap they stack in lanes, active ones first */
  function sLanes(t) {
    var map = {}, ends = [];
    [t.clips.filter(function (c) { return !c.mute; }), t.clips.filter(function (c) { return c.mute; })].forEach(function (g) {
      g.sort(function (a, b) { return a.start - b.start; }).forEach(function (c) {
        var L = 0; while (ends[L] != null && ends[L] > c.start + 1e-6) L++;
        ends[L] = stClipEnd(c); map[c.id] = L;
      });
    });
    return { map: map, n: Math.max(1, ends.length) };
  }
  function sClipHit(t, ti, p) {
    var LN = sLanes(t), nL = LN.n, z = ST.zoom, spb = stSpb(), gap = (SU.lh - 8) / nL, best = null;
    t.clips.forEach(function (k) {
      var x0 = k.start * z - SU.scrollX, x1 = x0 + k.dur / spb * z, ly = 26 + ti * SU.lh - SU.scrollY + 4 + LN.map[k.id] * gap;
      if (p.y < ly || p.y > ly + gap || p.x < x0 - 4 || p.x > x1 + 4) return;
      var sel = SU.selClip === k.id, z2 = "B";
      if (sel && !k.mute && Math.abs(p.y - (ly + 7)) < 9 && Math.abs(p.x - (x0 + 13 + (k.fi || 0) / spb * z)) < 6) z2 = "FI";
      else if (sel && !k.mute && Math.abs(p.y - (ly + 7)) < 9 && Math.abs(p.x - (x1 - 13 - (k.fo || 0) / spb * z)) < 6) z2 = "FO";
      else if (Math.abs(p.x - x0) < 7 && x1 - x0 > 24) z2 = "L";
      else if (Math.abs(p.x - x1) < 7 && x1 - x0 > 24) z2 = "R";
      if (!best || (!k.mute && best.c.mute) || sel) best = { c: k, z: z2 };
    });
    return best;
  }
  function ABUF_SR(id) { var b = ST.abuf[id]; return b ? b.sampleRate : 44100; }
  function sTimelinePointer(cv) {
    var drag = null;
    function pt(e) { var r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
    function snapB(b) { return Math.round(b * 4) / 4; }
    cv.addEventListener("pointerdown", function (e) {
      var p = pt(e), z = ST.zoom, beat = (p.x + SU.scrollX) / z;
      cv.setPointerCapture(e.pointerId);
      if (p.y < 26) {
        if (SU.secOn) { var bar0 = Math.max(0, Math.min(ST.proj.bars - 1, Math.floor(beat / stBpb()))); drag = { k: "sec", a: bar0 }; SU.sec = [bar0 * stBpb(), bar0 * stBpb() + stBpb()]; sSectionBar(); sNeed(); }
        else if (e.altKey) { drag = { k: "punch", a: snapB(beat) }; ST.punchA = drag.a; ST.punchB = drag.a; ST.punch = true; sFlags(); }
        else if (e.shiftKey) { drag = { k: "loop", a: snapB(beat) }; ST.loopA = drag.a; ST.loopB = drag.a; ST.loop = true; }
        else { drag = { k: "seek" }; sSeek(Math.max(0, snapB(beat))); }
        return;
      }
      var i = Math.floor((p.y - 26 + SU.scrollY) / SU.lh), t = ST.proj.tracks[i];
      if (!t) return;
      if (ST.sel !== t.id) { ST.sel = t.id; sHeadsSel(); }
      if (t.kind === "audio") {
        var h = sClipHit(t, i, p);
        if (h) {
          var k = h.c, spb0 = stSpb(), before = stSnap(); SU.selClip = k.id; ST.sel = t.id;
          if (h.z === "L") drag = { k: "trimL", clip: k, b0: beat, s0: k.start, o0: k.off, d0: k.dur };
          else if (h.z === "R") drag = { k: "trimR", clip: k, b0: beat, d0: k.dur };
          else if (h.z === "FI") drag = { k: "fi", clip: k };
          else if (h.z === "FO") drag = { k: "fo", clip: k };
          else drag = { k: "clip", clip: k, dx: beat - k.start };
          drag.before = before; void spb0; sPanel(); sNeed(); return;
        }
        SU.selClip = null; sPanel(); sNeed(); return;
      }
      var hit = stBlocks(t).filter(function (b) { return beat >= b.start && beat < b.start + b.len; })[0];
      SU.selBlk = hit ? hit.id : null;
      SU.selClip = null; SU.tab = SU.tab === "mixer" || SU.tab === "fx" || SU.tab === "keys" || SU.tab === "rec" || SU.tab === "auto" || SU.tab === "pitch" || SU.tab === "chords" || SU.tab === "loops" ? SU.tab : "edit"; sPanel(); sNeed();
      drag = hit ? { k: "block", t: t, b: hit, off: beat - hit.start, before: stSnap() } : { k: "seek2", x: p.x };
    });
    cv.addEventListener("pointermove", function (e) {
      if (!drag && e.pointerType === "mouse") {
        var pp = pt(e), ii = Math.floor((pp.y - 26 + SU.scrollY) / SU.lh), tt = ST.proj.tracks[ii], hh = tt && tt.kind === "audio" && pp.y > 26 ? sClipHit(tt, ii, pp) : null;
        cv.style.cursor = hh ? (hh.z === "L" || hh.z === "R" ? "ew-resize" : hh.z === "FI" || hh.z === "FO" ? "pointer" : "grab") : "default";
      }
      if (!drag) return; var p = pt(e), beat = (p.x + SU.scrollX) / ST.zoom;
      if (drag.k === "sec") { var bn = Math.max(0, Math.min(ST.proj.bars - 1, Math.floor(beat / stBpb()))); SU.sec = [Math.min(drag.a, bn) * stBpb(), Math.max(drag.a, bn) * stBpb() + stBpb()]; sSectionBar(); sNeed(); }
      else if (drag.k === "block") {
        var to = Math.max(0, Math.round((beat - drag.off) / stBpb()) * stBpb());
        if (to + drag.b.len <= 512 && stBlockMove(drag.t, drag.b, to)) { if (to + drag.b.len > sBeats()) { ST.proj.bars = Math.ceil((to + drag.b.len) / stBpb()); sSize(); } sNeed(); }
      }
      else if (drag.k === "seek") sSeek(Math.max(0, snapB(beat)));
      else if (drag.k === "loop") { var b = snapB(beat); ST.loopA = Math.min(drag.a, b); ST.loopB = Math.max(drag.a, b); sNeed(); }
      else if (drag.k === "punch") { var pb = snapB(beat); ST.punchA = Math.min(drag.a, pb); ST.punchB = Math.max(drag.a, pb); sNeed(); }
      else if (drag.k === "clip") { drag.clip.start = Math.max(0, snapB(beat - drag.dx)); sNeed(); }
      else if (drag.k === "trimL") {
        var k = drag.clip, sp = stSpb(), d = Math.max(-drag.o0 / sp, Math.min((drag.d0 - 0.05) / sp, beat - drag.b0));
        k.start = Math.max(0, drag.s0 + d); d = k.start - drag.s0; k.off = drag.o0 + d * sp; k.dur = drag.d0 - d * sp; sNeed();
      } else if (drag.k === "trimR") {
        var k2 = drag.clip, sp2 = stSpb(), bf = ST.abuf[k2.buf]; k2.dur = Math.max(0.05, Math.min(bf ? bf.duration - k2.off : 1e9, drag.d0 + (beat - drag.b0) * sp2)); sNeed();
      } else if (drag.k === "fi") { var k3 = drag.clip; k3.fi = Math.max(0, Math.min(k3.dur * 0.9, (beat - k3.start - 13 / ST.zoom) * stSpb())); sNeed(); }
      else if (drag.k === "fo") { var k4 = drag.clip; k4.fo = Math.max(0, Math.min(k4.dur * 0.9, (stClipEnd(k4) - beat - 13 / ST.zoom) * stSpb())); sNeed(); }
    });
    cv.addEventListener("pointerup", function () { if (drag && drag.before) stCommit(drag.before); if (drag && drag.k !== "seek" && drag.k !== "seek2" && drag.k !== "loop" && drag.k !== "sec") { stChanged(); if (drag.k === "punch") { sFlags(); if (SU.tab === "rec") sPanel(); } else sPanel(true); } drag = null; });
    cv.addEventListener("dblclick", function () { SU.tab = "edit"; sView("edit"); });
    cv.addEventListener("pointercancel", function () { if (drag && drag.before) stCommit(drag.before); drag = null; });
    /* on touch screens a finger on the selected block moves it; anywhere else still scrolls */
    cv.addEventListener("touchstart", function (e) {
      var b = sBlockSel(), p = pt(e.touches[0]);
      if (SU.secOn && p.y < 26) { e.preventDefault(); return; }
      if (!b) return;
      var i = ST.proj.tracks.indexOf(stTrack(ST.sel)), y = 26 + i * SU.lh - SU.scrollY, beat = (p.x + SU.scrollX) / ST.zoom;
      if (p.y >= y && p.y < y + SU.lh && beat >= b.start && beat < b.start + b.len) e.preventDefault();
    }, { passive: false });
  }
  function sHeadsSel() { SU.el.querySelectorAll(".st-h").forEach(function (h, i) { h.classList.toggle("sel", ST.proj.tracks[i] && ST.proj.tracks[i].id === ST.sel); }); }
  function sSeek(b) {
    var was = ST.playing && !ST.rec;
    if (ST.playing && !ST.rec) { stStop(); ST.pos = b; stPlay(b); } else ST.pos = b;
    sNeed();
  }
  function sLoop() {
    cancelAnimationFrame(SU.raf);
    (function frame() {
      if (!SU.open) return;
      if (ST.playing || SU.need) {
        var pos = ST.playing ? stPosNow() : ST.pos;
        if (ST.playing) {
          var sc = sQ("#st-scroll"), px = pos * ST.zoom;
          if (px > SU.scrollX + sc.clientWidth - 60 || px < SU.scrollX) sc.scrollLeft = Math.max(0, px - 80);
        }
        sQ("#st-pos").textContent = sBeatTxt(pos); sQ("#st-time").textContent = sTimeTxt(pos);
        sDraw(); SU.need = false;
        if (SU.roll) sRollDraw();
      }
      sMeter();
      SU.raf = requestAnimationFrame(frame);
    })();
  }
  function sInMeter() {
    var cv = document.getElementById("st-inm"); if (!cv || !SU.open) return;
    var c = cv.getContext("2d"), W = cv.width, H = cv.height; c.clearRect(0, 0, W, H); c.fillStyle = "#16241F"; c.fillRect(0, 0, W, H);
    var pk = 0;
    if (ST.inp) { var d = SU.ibuf || (SU.ibuf = new Uint8Array(1024)); ST.inp.an.getByteTimeDomainData(d); for (var i = 0; i < d.length; i++) pk = Math.max(pk, Math.abs(d[i] - 128) / 128); }
    SU.ilev = Math.max(pk, (SU.ilev || 0) * 0.92); SU.ipk = Math.max(pk, (SU.ipk || 0) * 0.995);
    c.fillStyle = SU.ilev > 0.95 ? "#E8502B" : SU.ilev > 0.7 ? "#E69210" : "#4FD38A"; c.fillRect(0, 0, W * Math.min(1, SU.ilev), H);
    c.fillStyle = "#fff"; c.fillRect(Math.min(W - 2, W * SU.ipk), 0, 2, H);
    var h = document.getElementById("st-inh"); if (h && ST.inp) h.textContent = SU.ipk > 0.97 ? "Too loud: it is clipping. Lower the input gain or move back from the mic." : (SU.ipk < 0.05 ? "No sound yet. Speak or play." : "Level is good when the bar stays in the green and orange.");
  }
  function sMeter() {
    sInMeter();
    if (!ST.g) return;
    var cv = sQ("#st-meter"), c = cv.getContext("2d"), d = SU.mbuf || (SU.mbuf = new Uint8Array(ST.g.an.fftSize));
    ST.g.an.getByteTimeDomainData(d); var pk = 0; for (var i = 0; i < d.length; i++) pk = Math.max(pk, Math.abs(d[i] - 128) / 128);
    SU.mlev = Math.max(pk, (SU.mlev || 0) * 0.9);
    c.clearRect(0, 0, 60, 28); c.fillStyle = "#16241F"; c.fillRect(0, 10, 60, 8);
    c.fillStyle = SU.mlev > 0.95 ? "#E8502B" : SU.mlev > 0.7 ? "#E69210" : "#4FD38A"; c.fillRect(0, 10, 60 * Math.min(1, SU.mlev), 8);
  }

  /* ---------- bottom panel ---------- */
  function sPanel(light) {
    var p = sQ("#st-panel"); SU.roll = null; sFlags();
    if (light && SU.tab !== "mixer" && SU.tab !== "fx" && SU.tab !== "auto") return;
    if (p.querySelector(".st-kb .down")) stAllOff();
    p.innerHTML = "";
    sViewSync(); sBlockBar();
    var t = stTrack(ST.sel);
    if (SU.tab === "mixer") sMixer(p);
    else if (SU.tab === "fx") sFx(p, t);
    else if (SU.tab === "keys") sKeys(p, t);
    else if (SU.tab === "rec") sRecord(p, t);
    else if (SU.tab === "auto") sAuto(p, t);
    else if (SU.tab === "pitch") sPitch(p, t);
    else if (SU.tab === "chords") sChords(p, t);
    else if (SU.tab === "loops") sLoops(p, t);
    else if (!t) p.appendChild(sEl("p", "st-hint", "Add a track to start."));
    else if (t.kind === "audio") sClipTools(p, t);
    else if (t.kind === "drums" && sDrumMode() === "steps") { sSteps(p, t); sFeelBar(p, t); }
    else { if (t.kind === "drums") sDrumSwitch(p); if (t.kind === "sampler") sSamplerBar(p, t); sFeelBar(p, t); sRoll(p, t); }
  }
  function sSlider(label, val, min, max, step, on, fmt) {
    var w = sEl("label", "st-sl"), v = sEl("b", "", fmt ? fmt(val) : String(val)), i = sEl("input"); i.type = "range"; i.min = min; i.max = max; i.step = step; i.value = val;
    w.appendChild(sEl("span", "", label)); w.appendChild(i); w.appendChild(v);
    var before = null; /* the song as it was before this slider was touched, for undo */
    i.oninput = function () { if (before == null && ST.proj) before = stSnap(); v.textContent = fmt ? fmt(Number(i.value)) : i.value; on(Number(i.value), false); };
    i.onchange = function () { ST.pre = before; try { on(Number(i.value), true); } finally { ST.pre = null; before = null; } sFlags(); };
    return w;
  }
  function sFxTarget(sel) {
    var tg = SU.fxTarget;
    if (tg === "master") return { kind: "master" };
    var bus = tg && stBuses().filter(function (x) { return x.id === tg; })[0];
    return bus ? { kind: "bus", o: bus } : (sel ? { kind: "track", o: sel } : null);
  }
  function sOpenFx(target) { SU.fxTarget = target; SU.tab = "fx"; sView("mix"); }
  function sMixer(p) {
    var row = sEl("div", "st-mix"), buses = stBuses();
    function strip(t, isBus) {
      var s = sEl("div", "st-strip" + (!isBus && t.id === ST.sel ? " sel" : "") + (isBus ? " bus" : "")); s.style.setProperty("--tc", t.color);
      s.appendChild(sEl("b", "", t.name));
      var vol = sSlider("Volume", Math.round(t.vol * 100), 0, 100, 1, function (v, fin) { if (fin) stPush(); t.vol = v / 100; stFx(t); }, function (v) { return v + "%"; });
      var fr = sEl("div", "st-fader"), lvl = sEl("div", "st-lvl"); lvl.dataset.id = t.id; lvl.appendChild(sEl("i")); fr.appendChild(vol); fr.appendChild(lvl); s.appendChild(fr);
      if (!SU.metering) { SU.metering = true; requestAnimationFrame(sMeters); }
      var knobs = sEl("div", "st-knobs"); s.appendChild(knobs);
      knobs.appendChild(sKnob(sSlider("Pan", Math.round(t.pan * 100), -100, 100, 1, function (v, fin) { if (fin) stPush(); t.pan = v / 100; stFx(t); }, function (v) { return v === 0 ? "C" : (v < 0 ? "L" : "R") + Math.abs(v); })));
      knobs.appendChild(sKnob(sSlider("Reverb", t.fx.rev, 0, 1, 0.05, function (v, fin) { if (fin) stPush(); t.fx.rev = v; stFx(t); }, function (v) { return Math.round(v * 100) + "%"; })));
      knobs.appendChild(sKnob(sSlider("Echo", t.fx.dly, 0, 1, 0.05, function (v, fin) { if (fin) stPush(); t.fx.dly = v; stFx(t); }, function (v) { return Math.round(v * 100) + "%"; })));
      if (!isBus && buses.length) {
        var o = sEl("select"); o.setAttribute("aria-label", "Output of " + t.name);
        var m = sEl("option", "", "Out: Master"); m.value = ""; o.appendChild(m);
        buses.forEach(function (bb) { var x = sEl("option", "", "Out: " + bb.name); x.value = bb.id; o.appendChild(x); });
        o.value = t.out || ""; o.onchange = function () { stPush(); t.out = o.value || null; stReroute(t); stChanged(); }; s.appendChild(o);
      }
      var b = sEl("div", "st-sb");
      [["M", "mute"]].concat(isBus ? [] : [["S", "solo"]]).forEach(function (x) { var bt = sEl("button", "stb sm", x[0]); bt.setAttribute("aria-pressed", !!t[x[1]]); bt.onclick = function () { t[x[1]] = !t[x[1]]; stFxAll(); sHeads(); sPanel(true); bt.setAttribute("aria-pressed", !!t[x[1]]); stChanged(); }; b.appendChild(bt); });
      var fb = sEl("button", "stb sm wd", "FX" + ((t.fx.ins && t.fx.ins.length) ? " (" + t.fx.ins.length + ")" : "")); fb.onclick = function () { if (!isBus) { ST.sel = t.id; sSel(); } sOpenFx(isBus ? t.id : null); }; b.appendChild(fb);
      if (isBus) { var x = sEl("button", "stb sm", "\u2715"); x.title = "Delete group"; x.onclick = function () { stPush(); ST.proj.buses = buses.filter(function (q) { return q !== t; }); ST.proj.tracks.forEach(function (tt) { if (tt.out === t.id) tt.out = null; }); if (SU.fxTarget === t.id) SU.fxTarget = null; stRebuild(); stChanged(); sPanel(); }; b.appendChild(x); }
      s.insertBefore(b, s.children[1]);
      s.onclick = function (e) { if (!isBus && (e.target.tagName === "DIV" || e.target.tagName === "B")) { ST.sel = t.id; sSel(); } };
      return s;
    }
    ST.proj.tracks.forEach(function (t) { row.appendChild(strip(t, false)); });
    buses.forEach(function (bb) { row.appendChild(strip(bb, true)); });
    var add = sEl("button", "st-add st-addbus", "+ Group bus"); add.title = "Send several tracks through one shared channel (for example all drums)";
    add.onclick = function () { stPush(); var n = buses.length + 1; buses.push({ id: stId(), kind: "bus", name: "Group " + n, color: ST_COL[(ST.proj.tracks.length + n + 3) % ST_COL.length], vol: 0.8, pan: 0, mute: false, solo: false, fx: { hp: 20, eq: [0, 0, 0], comp: 0, rev: 0, dly: 0, dlyT: 0.5, ins: [] } }); stRebuild(); stChanged(); sPanel(); };
    row.appendChild(add);
    var m = sEl("div", "st-strip master"); m.appendChild(sEl("b", "", "Master"));
    m.appendChild(sSlider("Volume", Math.round(ST.proj.master * 100), 0, 100, 1, function (v, fin) { ST.proj.master = v / 100; if (ST.g) ST.g.master.gain.value = ST.proj.master; if (fin) { stPush(); if (ST.g) stMasterSet(ST.g); } }, function (v) { return v + "%"; }));
    var mb = sEl("button", "stb sm wd", "Master FX"); mb.onclick = function () { sOpenFx("master"); }; m.appendChild(mb);
    row.appendChild(m); p.appendChild(row);
  }
  function sFmt(u) {
    return u === "%" ? function (v) { return Math.round(v * 100) + "%"; } : u === "dB" ? function (v) { return (v > 0 ? "+" : "") + v + " dB"; } : u === "x" ? function (v) { return v + ":1"; } : function (v) { return v + " " + u; };
  }
  function sFx(p, t) {
    var tgt = sFxTarget(t);
    var top = sEl("div", "st-rbar"), tsel = sEl("select"); tsel.setAttribute("aria-label", "Edit effects of");
    ST.proj.tracks.forEach(function (x) { var o = sEl("option", "", x.name); o.value = "t:" + x.id; tsel.appendChild(o); });
    stBuses().forEach(function (x) { var o = sEl("option", "", x.name + " (group)"); o.value = "b:" + x.id; tsel.appendChild(o); });
    var om = sEl("option", "", "Master (whole song)"); om.value = "master"; tsel.appendChild(om);
    tsel.value = !tgt ? "master" : tgt.kind === "master" ? "master" : tgt.kind === "bus" ? "b:" + tgt.o.id : "t:" + tgt.o.id;
    tsel.onchange = function () { var v = tsel.value; if (v === "master") SU.fxTarget = "master"; else if (v.indexOf("b:") === 0) SU.fxTarget = v.slice(2); else { SU.fxTarget = null; ST.sel = v.slice(2); sSel(); } sPanel(); };
    top.appendChild(sEl("span", "st-f", "Editing")); top.appendChild(tsel); p.appendChild(top);
    if (!tgt) { p.appendChild(sEl("p", "st-hint", "Select a track.")); return; }
    if (tgt.kind === "master") { sMasterFx(p); return; }
    var o = tgt.o, f = o.fx, box = sEl("div", "st-fx");
    var pre = sEl("div", "st-pre"); pre.appendChild(sEl("span", "", "Presets"));
    Object.keys(ST_PRESETS).forEach(function (k) { var b = sEl("button", "chip small", k); b.onclick = function () { stPush(); var s = ST_PRESETS[k]; f.hp = s.hp; f.eq = s.eq.slice(); f.comp = s.comp; f.rev = s.rev; f.dly = s.dly; stFx(o); sPanel(); stChanged(); }; pre.appendChild(b); });
    box.appendChild(pre);
    var g = sEl("div", "st-fxg");
    var db = function (v) { return (v > 0 ? "+" : "") + v + " dB"; }, pc = function (v) { return Math.round(v * 100) + "%"; };
    g.appendChild(sSlider("Low cut", f.hp, 20, 600, 5, function (v, fin) { if (fin) stPush(); f.hp = v; stFx(o); }, function (v) { return v + " Hz"; }));
    g.appendChild(sSlider("Bass", f.eq[0], -12, 12, 1, function (v, fin) { if (fin) stPush(); f.eq[0] = v; stFx(o); }, db));
    g.appendChild(sSlider("Mid", f.eq[1], -12, 12, 1, function (v, fin) { if (fin) stPush(); f.eq[1] = v; stFx(o); }, db));
    g.appendChild(sSlider("Treble", f.eq[2], -12, 12, 1, function (v, fin) { if (fin) stPush(); f.eq[2] = v; stFx(o); }, db));
    g.appendChild(sSlider("Compressor", f.comp, 0, 1, 0.05, function (v, fin) { if (fin) stPush(); f.comp = v; stFx(o); }, pc));
    g.appendChild(sSlider("Reverb send", f.rev, 0, 1, 0.05, function (v, fin) { if (fin) stPush(); f.rev = v; stFx(o); }, pc));
    g.appendChild(sSlider("Echo send", f.dly, 0, 1, 0.05, function (v, fin) { if (fin) stPush(); f.dly = v; stFx(o); }, pc));
    var dt = sEl("label", "st-sl"); dt.appendChild(sEl("span", "", "Echo time"));
    var sel = sEl("select"); [[0.25, "1/16"], [0.5, "1/8"], [0.75, "Dotted 1/8"], [1, "1/4"]].forEach(function (x) { var op = sEl("option", "", x[1]); op.value = x[0]; sel.appendChild(op); });
    sel.value = String(f.dlyT || 0.5); sel.onchange = function () { stPush(); f.dlyT = Number(sel.value); stFx(o); };
    dt.appendChild(sel); g.appendChild(dt);
    box.appendChild(g); p.appendChild(box);
    sInserts(p, o);
  }
  /* the effects chain: processed top to bottom */
  function sInserts(p, o) {
    var f = o.fx; if (!f.ins) f.ins = [];
    var sec = sEl("div", "st-tools st-chain"); sec.appendChild(sEl("h4", "", "Effects chain (top to bottom)"));
    var bar = sEl("div", "row"), add = sEl("select"); add.setAttribute("aria-label", "Add an effect");
    var o0 = sEl("option", "", "+ Add effect"); o0.value = ""; add.appendChild(o0);
    Object.keys(ST_FX).forEach(function (k) { var op = sEl("option", "", ST_FX[k].n); op.value = k; add.appendChild(op); });
    add.onchange = function () { if (!add.value) return; stPush(); stAddIns(o, add.value); stInsRewire(o); stChanged(); sPanel(); };
    bar.appendChild(add);
    Object.keys(ST_CHAINS).forEach(function (k) { var b = sEl("button", "chip small", k); b.onclick = function () { stPush(); f.ins = []; ST_CHAINS[k].forEach(function (x) { stAddIns(o, x[0], x[1]); }); stInsRewire(o); stChanged(); sPanel(); }; bar.appendChild(b); });
    sec.appendChild(bar);
    if (!f.ins.length) sec.appendChild(sEl("p", "st-hint", "No effects yet. Add a compressor, de-esser, chorus, distortion and more, or pick a ready-made chain."));
    f.ins.forEach(function (e, idx) {
      var d = ST_FX[e.type]; if (!d) return;
      var card = sEl("div", "st-ins" + (e.on === false ? " off" : "")), head = sEl("div", "st-ins-h");
      head.appendChild(sEl("b", "", d.n));
      function btn(label, title, fn) { var b = sEl("button", "stb sm", label); b.title = title; b.setAttribute("aria-label", title); b.onclick = fn; head.appendChild(b); return b; }
      var on = btn(e.on === false ? "Off" : "On", "Switch on or off", function () { stPush(); e.on = e.on === false; stInsRewire(o); stChanged(); sPanel(); }); on.setAttribute("aria-pressed", e.on !== false);
      btn("\u2191", "Move up", function () { if (idx < 1) return; stPush(); f.ins.splice(idx - 1, 0, f.ins.splice(idx, 1)[0]); stInsRewire(o); stChanged(); sPanel(); });
      btn("\u2193", "Move down", function () { if (idx >= f.ins.length - 1) return; stPush(); f.ins.splice(idx + 1, 0, f.ins.splice(idx, 1)[0]); stInsRewire(o); stChanged(); sPanel(); });
      btn("\u2715", "Remove", function () { stPush(); f.ins.splice(idx, 1); stInsRewire(o); stChanged(); sPanel(); });
      card.appendChild(head);
      var grid = sEl("div", "st-fxg"), vals = stFxVals(e);
      d.params.forEach(function (q) {
        grid.appendChild(sSlider(q[1], vals[q[0]], q[2], q[3], q[4], function (v, fin) { if (fin) stPush(); if (!e.p) e.p = {}; e.p[q[0]] = v; stInsSet(o, e); if (fin) stChanged(); }, sFmt(q[5])));
      });
      card.appendChild(grid); sec.appendChild(card);
    });
    p.appendChild(sec);
  }
  var ST_MASTERS = { "Flat": { eq: [0, 0, 0], comp: 0, ceil: -3 }, "Warm": { eq: [3, -1, -2], comp: 0.3, ceil: -3 }, "Bright": { eq: [-1, 1, 4], comp: 0.3, ceil: -3 }, "Loud and punchy": { eq: [2, 0, 2], comp: 0.7, ceil: -1.5 } };
  function sMasterFx(p) {
    var m = stMfx(), box = sEl("div", "st-fx"), pc = function (v) { return Math.round(v * 100) + "%"; }, db = function (v) { return (v > 0 ? "+" : "") + v + " dB"; };
    function up(fin) { if (ST.g) stMasterSet(ST.g); if (fin) stChanged(); }
    var pre = sEl("div", "st-pre"); pre.appendChild(sEl("span", "", "Mastering"));
    Object.keys(ST_MASTERS).forEach(function (k) { var b = sEl("button", "chip small", k); b.onclick = function () { stPush(); var s2 = ST_MASTERS[k]; m.eq = s2.eq.slice(); m.comp = s2.comp; m.ceil = s2.ceil; up(true); sPanel(); }; pre.appendChild(b); });
    box.appendChild(pre);
    var g = sEl("div", "st-fxg");
    g.appendChild(sSlider("Bass", m.eq[0], -12, 12, 1, function (v, fin) { if (fin) stPush(); m.eq[0] = v; up(fin); }, db));
    g.appendChild(sSlider("Mid", m.eq[1], -12, 12, 1, function (v, fin) { if (fin) stPush(); m.eq[1] = v; up(fin); }, db));
    g.appendChild(sSlider("Treble", m.eq[2], -12, 12, 1, function (v, fin) { if (fin) stPush(); m.eq[2] = v; up(fin); }, db));
    g.appendChild(sSlider("Glue compressor", m.comp, 0, 1, 0.05, function (v, fin) { if (fin) stPush(); m.comp = v; up(fin); }, pc));
    g.appendChild(sSlider("Limiter ceiling", m.ceil, -12, 0, 0.5, function (v, fin) { if (fin) stPush(); m.ceil = v; up(fin); }, db));
    g.appendChild(sSlider("Echo repeats", m.fb, 0, 0.85, 0.05, function (v, fin) { if (fin) stPush(); m.fb = v; up(fin); }, pc));
    g.appendChild(sSlider("Reverb size", m.size, 0.5, 2, 0.1, function (v, fin) { if (fin) stPush(); m.size = v; if (fin) up(true); }, function (v) { return v.toFixed(1) + "x"; }));
    box.appendChild(g);
    var rr = sEl("div", "st-pre"); rr.appendChild(sEl("span", "", "Reverb room"));
    Object.keys(ST_ROOMS).forEach(function (k) { var b = sEl("button", "chip small" + (m.room === k ? " on" : ""), ST_ROOMS[k].n); b.onclick = function () { stPush(); m.room = k; up(true); sPanel(); }; rr.appendChild(b); });
    box.appendChild(rr);
    var chk = sEl("div", "st-tools"); chk.appendChild(sEl("h4", "", "Check the final level"));
    chk.appendChild(sEl("p", "st-hint", "Renders the whole song and tells you how loud it is. Peak should stay below 0 dB. Streaming songs usually sit around -14 dB average level."));
    var out = sEl("p", "st-hint"), cb = sEl("button", "cta", "Measure my song");
    cb.onclick = function () { out.textContent = "Measuring..."; setTimeout(function () { stRender().then(function (b) { var r = stMeasure(b); out.innerHTML = "Peak <b>" + r.peak.toFixed(1) + " dB</b>, average level <b>" + r.rms.toFixed(1) + " dB</b>. " + (r.peak > -0.2 ? "Very hot: lower the master volume." : r.rms > -9 ? "Loud: may sound squashed." : r.rms < -22 ? "Quiet: raise the master or the compressor." : "Good level."); }); }, 30); };
    chk.appendChild(cb); chk.appendChild(out); box.appendChild(chk);
    p.appendChild(box);
  }

  /* ---------- audio clip tools: tune, clean up, split ---------- */
  function sClip() { var t = stTrack(ST.sel); if (!t || t.kind !== "audio") return null; return t.clips.filter(function (c) { return c.id === SU.selClip; })[0] || null; }
  function sClipTools(p, t) {
    var box = sEl("div", "st-clip"), k = sClip();
    if (!t.clips.length) {
      box.appendChild(sEl("p", "st-hint", "This audio track is empty. Press the red <b>R</b> on the track, then the record button to sing or play into your microphone, or bring in a file."));
      var b = sEl("button", "chip", "Import an audio file"); b.onclick = sImport; box.appendChild(b); p.appendChild(box); return;
    }
    if (!k) { box.appendChild(sEl("p", "st-hint", "Click a recording on the timeline to edit it. Drag it to move it.")); p.appendChild(box); return; }
    var busy = sEl("div", "st-busy"); busy.hidden = true; box.appendChild(busy);
    function run(label, fn) {
      busy.hidden = false; busy.textContent = label + "...";
      setTimeout(function () {
        try { stPush(); var b = ST.abuf[k.buf], o0 = k.off, d0 = k.dur; if (!k.orig) k.orig = k.buf; var nb = fn(b); stReplaceBuf(k, nb); if (label === "Reversing") k.off = Math.max(0, b.duration - o0 - d0); SU.peaks = {}; } catch (e) { sToast("That did not work on this recording."); }
        busy.hidden = true; sNeed(); sPanel();
      }, 30);
    }
    var tune = sEl("div", "st-tune"); tune.appendChild(sEl("h4", "", "Auto-tune"));
    tune.appendChild(sEl("p", "st-hint", "Moves a sung or played note to the nearest note of the song's key (" + ST_NOTE[ST.proj.key] + " " + ST.proj.scale + "). Works best on one clear voice with no band behind it."));
    var o = { speed: SU.tuneSpeed == null ? 0.5 : SU.tuneSpeed, strength: SU.tuneStrength == null ? 1 : SU.tuneStrength };
    tune.appendChild(sSlider("Style", Math.round(o.speed * 100), 0, 100, 1, function (v) { SU.tuneSpeed = v / 100; o.speed = v / 100; }, function (v) { return v < 25 ? "Robotic" : v > 75 ? "Natural" : "Medium"; }));
    tune.appendChild(sSlider("Strength", Math.round(o.strength * 100), 10, 100, 1, function (v) { SU.tuneStrength = v / 100; o.strength = v / 100; }, function (v) { return v + "%"; }));
    var row = sEl("div", "row"), go = sEl("button", "cta", "Tune this recording"), rv = sEl("button", "chip", "Undo tuning");
    go.onclick = function () { run("Tuning", function (b) { return stAutoTune(b, { key: ST.proj.key, scale: ST.proj.scale, speed: o.speed, strength: o.strength }); }); };
    rv.onclick = function () { if (k.orig && ST.abuf[k.orig]) { stPush(); var same = ST.abuf[k.orig].length === ST.abuf[k.buf].length; k.buf = k.orig; if (!same) { k.dur = ST.abuf[k.buf].duration; k.off = 0; } SU.peaks = {}; sNeed(); sPanel(); } };
    row.appendChild(go); row.appendChild(rv); tune.appendChild(row);
    var pr = sEl("div", "row"), ph = sEl("button", "chip small", "Hear original"), pt = sEl("button", "chip small", "Hear tuned (preview)"), ps = sEl("button", "chip small", "Stop");
    ph.onclick = function () { sPlayBuf(ST.abuf[k.buf], k.off, k.dur); };
    pt.onclick = function () {
      pt.textContent = "Tuning..."; var key = JSON.stringify([k.buf, o]);
      setTimeout(function () { try { if (!SU.tp || SU.tp.key !== key) SU.tp = { key: key, buf: stAutoTune(ST.abuf[k.buf], { key: ST.proj.key, scale: ST.proj.scale, speed: o.speed, strength: o.strength }) }; sPlayBuf(SU.tp.buf, k.off, k.dur); } catch (e) { sToast("Could not preview this recording."); } pt.textContent = "Hear tuned (preview)"; }, 20);
    };
    ps.onclick = sPrevStop; pr.appendChild(ph); pr.appendChild(pt); pr.appendChild(ps); tune.appendChild(pr);
    tune.appendChild(sEl("p", "st-hint", "For control over each note, use the <b>Voice</b> tab."));
    box.appendChild(tune);
    var tools = sEl("div", "st-tools"); tools.appendChild(sEl("h4", "", "Clean up"));
    var r2 = sEl("div", "row");
    [["Normalize", function () { run("Normalizing", stNormalize); }], ["Reverse", function () { run("Reversing", stReverse); }],
     ["Remove background noise", function () { run("Cleaning", function (b) { return stGate(b, -46); }); }],
     ["Split at playhead", function () {
       var sp = stPosNow(); stPush(); var c2 = stSplitClip(t, k, sp);
       if (!c2) { ST.undo.pop(); sToast("Move the playhead inside the recording first."); return; }
       SU.selClip = c2.id; sNeed(); sPanel();
     }],
     ["Copy", function () { stPush(); var c2 = { id: stId(), buf: k.buf, start: k.start + k.dur / stSpb(), off: k.off, dur: k.dur, gain: k.gain, orig: k.orig, st: k.st && Object.assign({}, k.st) }; t.clips.push(c2); SU.selClip = c2.id; sNeed(); sPanel(); }],
     ["Delete", function () { stPush(); t.clips.splice(t.clips.indexOf(k), 1); SU.selClip = null; sNeed(); sPanel(); }]
    ].forEach(function (x) { var b = sEl("button", "chip small", x[0]); b.onclick = x[1]; r2.appendChild(b); });
    tools.appendChild(r2);
    tools.appendChild(sSlider("Clip volume", Math.round((k.gain == null ? 1 : k.gain) * 100), 0, 200, 1, function (v, fin) { if (fin) stPush(); k.gain = v / 100; }, function (v) { return v + "%"; }));
    box.appendChild(tools);
    var ed = sEl("div", "st-tools"); ed.appendChild(sEl("h4", "", "Edges, fades and takes"));
    ed.appendChild(sEl("p", "st-hint", "Drag the edges of a clip on the timeline to trim it. Drag the white dots to set fades. Recording over a clip keeps the older take underneath (muted): pick the best parts of each take."));
    ed.appendChild(sSlider("Fade in", Math.round((k.fi || 0) * 100), 0, 200, 1, function (v, fin) { if (fin) stPush(); k.fi = v / 100; sNeed(); }, function (v) { return (v / 100).toFixed(2) + " s"; }));
    ed.appendChild(sSlider("Fade out", Math.round((k.fo || 0) * 100), 0, 200, 1, function (v, fin) { if (fin) stPush(); k.fo = v / 100; sNeed(); }, function (v) { return (v / 100).toFixed(2) + " s"; }));
    var r3 = sEl("div", "row");
    var overl = t.clips.some(function (o) { return o !== k && stClipEnd(o) > k.start + 1e-6 && o.start < stClipEnd(k) - 1e-6; });
    [["Crossfade with neighbour", function () { stPush(); if (stCrossfade(t, k)) { sNeed(); sPanel(); sToast("Crossfade made."); } else { ST.undo.pop(); sToast("Overlap this clip with another one first."); } }, true],
     [k.mute ? "Use this take" : "Mute this take", function () { stPush(); if (k.mute) stPromote(t, k); else k.mute = true; sNeed(); sPanel(); }, true],
     ["Make active over this range", function () { stPush(); stPromote(t, k); sNeed(); sPanel(); }, overl && !k.mute],
     ["Remove muted takes", function () { stPush(); t.clips = t.clips.filter(function (o) { return !o.mute; }); SU.selClip = k.mute ? null : k.id; sNeed(); sPanel(); }, t.clips.some(function (o) { return o.mute; })]
    ].forEach(function (x) { if (!x[2]) return; var b = sEl("button", "chip small", x[0]); b.onclick = x[1]; r3.appendChild(b); });
    ed.appendChild(r3); box.appendChild(ed); p.appendChild(box);
  }

  /* ---------- listening to a recording before changing it ---------- */
  function sPrevStop() { if (SU.psrc) { try { SU.psrc.stop(); } catch (e) {} SU.psrc = null; } }
  function sPlayBuf(buf, off, dur) {
    if (!buf) return; sPrevStop(); if (ST.playing) stStop(true);
    stEnsure(); var s2 = ctx.createBufferSource(), g = ctx.createGain(); s2.buffer = buf; g.gain.value = 0.9; s2.connect(g); g.connect(ctx.destination);
    s2.start(0, Math.min(off || 0, buf.duration - 0.01), Math.max(0.05, dur || buf.duration)); SU.psrc = s2; s2.onended = function () { if (SU.psrc === s2) SU.psrc = null; };
  }

  /* ---------- voice tab: note-by-note pitch editor, doubles, harmonies, voice character ---------- */
  var SP_KW = 46, SP_TOP = 16, SP_RH = 16;
  function sPitchData(k) {
    if (SU.pa && SU.pa.buf === k.buf) return SU.pa;
    var an = stAnalyze(ST.abuf[k.buf]), segs = stSegments(an), lo = 127, hi = 0;
    segs.forEach(function (g) { lo = Math.min(lo, g.med); hi = Math.max(hi, g.med); });
    if (!segs.length) { lo = 55; hi = 72; }
    SU.pa = { buf: k.buf, an: an, segs: segs, lo: Math.floor(lo) - 4, hi: Math.ceil(hi) + 4, sel: null, flat: 0.7, speed: 30, snap: true, pz: 110 };
    return SU.pa;
  }
  function sPitch(p, t) {
    if (!t || t.kind !== "audio") { p.appendChild(sEl("p", "st-hint", "Select an audio track with a recording (a voice or any single melody) to correct its pitch note by note.")); return; }
    var k = sClip();
    if (!k) { p.appendChild(sEl("p", "st-hint", "Click a recording on the timeline, then open this tab. Every sung note is found automatically and shown here.")); return; }
    var busy = sEl("div", "st-busy", "Listening to the recording..."); p.appendChild(busy);
    setTimeout(function () {
      var D; try { D = sPitchData(k); } catch (e) { busy.textContent = "This recording could not be analysed."; return; }
      busy.remove();
      sPitchUI(p, t, k, D);
    }, 20);
  }
  function sPitchUI(p, t, k, D) {
    SU.roll = null;
    var bar = sEl("div", "st-rbar");
    function act(label, fn, cls) { var b = sEl("button", "chip small" + (cls ? " " + cls : ""), label); b.onclick = fn; bar.appendChild(b); return b; }
    var key = ST.proj.key, scale = ST.proj.scale;
    function drawAll() { sPitchDraw(); }
    act("Snap all to key", function () { D.segs.forEach(function (g) { g.tgt = stNearestNote(g.med, key, scale); }); drawAll(); });
    act("Snap selected", function () { if (D.sel) { D.sel.tgt = stNearestNote(D.sel.med, key, scale); drawAll(); } });
    act("\u2212 semitone", function () { if (D.sel) { D.sel.tgt -= 1; drawAll(); } });
    act("+ semitone", function () { if (D.sel) { D.sel.tgt += 1; drawAll(); } });
    act("Reset all", function () { D.segs.forEach(function (g) { g.tgt = g.med; }); drawAll(); });
    var sn = act(D.snap ? "Snap to key: on" : "Snap to key: off", function () { D.snap = !D.snap; sn.textContent = D.snap ? "Snap to key: on" : "Snap to key: off"; sn.classList.toggle("on", D.snap); }, D.snap ? "on" : "");
    p.appendChild(bar);
    p.appendChild(sEl("p", "st-hint", "Each block is a sung note. The <b>outline</b> is how it was sung and the <b>solid block</b> is where it will go. Drag a block up or down. Double-click a block to reset it."));
    var sl = sEl("div", "st-fxg");
    sl.appendChild(sSlider("Straighten wobble", Math.round(D.flat * 100), 0, 100, 1, function (v) { D.flat = v / 100; drawAll(); }, function (v) { return v < 30 ? v + "% (keeps vibrato)" : v + "%"; }));
    sl.appendChild(sSlider("Glide time", D.speed, 5, 250, 5, function (v) { D.speed = v; drawAll(); }, function (v) { return v + " ms"; }));
    p.appendChild(sl);
    var wrap = sEl("div", "st-rwrap"), scr = sEl("div", "st-rscroll st-pscroll"), gh = sEl("div", "st-ghost"), cv = sEl("canvas");
    scr.appendChild(gh); scr.appendChild(cv); wrap.appendChild(scr); p.appendChild(wrap);
    var rows = D.hi - D.lo + 1, dur = ST.abuf[k.buf].duration;
    SU.pe = { cv: cv, scr: scr, gh: gh, sx: 0, sy: 0, D: D, k: k };
    function size() {
      var dpr = window.devicePixelRatio || 1, w = scr.clientWidth, h = scr.clientHeight;
      gh.style.width = (SP_KW + dur * D.pz + 60) + "px"; gh.style.height = (SP_TOP + rows * SP_RH + 8) + "px";
      cv.style.width = w + "px"; cv.style.height = h + "px"; cv.width = Math.floor(w * dpr); cv.height = Math.floor(h * dpr); sPitchDraw();
    }
    scr.addEventListener("scroll", function () { SU.pe.sx = scr.scrollLeft; SU.pe.sy = scr.scrollTop; sPitchDraw(); });
    setTimeout(function () { size(); scr.scrollLeft = 0; var mid = D.segs.length ? D.segs.reduce(function (a, g) { return a + g.med; }, 0) / D.segs.length : 62; scr.scrollTop = Math.max(0, (D.hi - mid) * SP_RH - scr.clientHeight / 2 + SP_TOP); SU.pe.sy = scr.scrollTop; sPitchDraw(); }, 0);
    sPitchPointer(cv);
    var row = sEl("div", "row"), hearO = sEl("button", "chip small", "Hear original"), hearC = sEl("button", "chip small", "Hear corrected"), stp = sEl("button", "chip small", "Stop"), ap = sEl("button", "cta", "Apply to recording");
    function corrected() { return stPsola(D.an, stSegShift(D.an, D.segs, D.flat, D.speed), 1); }
    hearO.onclick = function () { sPlayBuf(ST.abuf[k.buf], k.off, k.dur); };
    hearC.onclick = function () { hearC.textContent = "Working..."; setTimeout(function () { try { sPlayBuf(corrected(), k.off, k.dur); } catch (e) { sToast("Could not preview."); } hearC.textContent = "Hear corrected"; }, 20); };
    stp.onclick = sPrevStop;
    ap.onclick = function () { ap.textContent = "Applying..."; setTimeout(function () { try { stPush(); if (!k.orig) k.orig = k.buf; stReplaceBuf(k, corrected()); SU.peaks = {}; SU.pa = null; SU.tp = null; sNeed(); sToast("Pitch corrected. Undo brings the original back."); } catch (e) { sToast("That did not work on this recording."); } sPanel(); }, 30); };
    row.appendChild(hearO); row.appendChild(hearC); row.appendChild(stp); row.appendChild(ap); p.appendChild(row);
    sVoiceFx(p, t, k, D);
  }
  function sNewVoiceTrack(src, label, buf, pan, vol, nudgeSec) {
    var nt = stNewTrack("audio"), id = stId(); nt.name = label; nt.pan = pan; nt.vol = vol; nt.fx.rev = Math.max(nt.fx.rev, 0.1); ST.abuf[id] = buf;
    nt.clips.push({ id: stId(), buf: id, start: src.start + (nudgeSec || 0) * ST.proj.bpm / 60, off: src.off, dur: Math.min(src.dur, buf.duration - src.off), gain: 1, fi: src.fi || 0, fo: src.fo || 0 });
    ST.proj.tracks.push(nt); return nt;
  }
  function sVoiceFx(p, t, k, D) {
    var box = sEl("div", "st-tools"); box.appendChild(sEl("h4", "", "Voice extras"));
    box.appendChild(sEl("p", "st-hint", "These make new tracks from this recording and leave it untouched."));
    var busy = sEl("div", "st-busy"); busy.hidden = true; box.appendChild(busy);
    function work(label, fn) { busy.hidden = false; busy.textContent = label + "..."; setTimeout(function () { try { stPush(); fn(); stRebuild(); stChanged(); sHeads(); sSize(); sNeed(); } catch (e) { sToast("That did not work on this recording."); } busy.hidden = true; sPanel(); }, 30); }
    var r1 = sEl("div", "row"), dbl = sEl("button", "chip", "Thicken with doubles");
    dbl.title = "Two copies, slightly out of tune and time, panned left and right";
    dbl.onclick = function () { work("Making doubles", function () { sNewVoiceTrack(k, t.name + " double L", stDouble(D.an, 1, 1.3), -0.7, 0.45, 0.014); sNewVoiceTrack(k, t.name + " double R", stDouble(D.an, -1, 2.1), 0.7, 0.45, 0.022); }); };
    r1.appendChild(dbl); box.appendChild(r1);
    var r2 = sEl("div", "row"), hs = sEl("select"), HM = [["3rd above", 2, 0.4], ["3rd below", -2, -0.4], ["5th above", 4, 0.5], ["5th below", -4, -0.5], ["Octave up", 7, 0.3], ["Octave down", -7, -0.3]];
    hs.setAttribute("aria-label", "Harmony interval"); HM.forEach(function (x, i) { var o = sEl("option", "", x[0]); o.value = i; hs.appendChild(o); });
    var hb = sEl("button", "chip", "Add harmony track");
    hb.onclick = function () { var h = HM[Number(hs.value)]; work("Making harmony", function () { sNewVoiceTrack(k, t.name + " harmony (" + h[0] + ")", stHarmony(ST.abuf[k.buf], D.an, D.segs, h[1], ST.proj.key, ST.proj.scale), h[2], 0.55, 0); }); };
    r2.appendChild(sEl("span", "st-f", "Harmony")); r2.appendChild(hs); r2.appendChild(hb); box.appendChild(r2);
    box.appendChild(sEl("p", "st-hint", "Harmonies follow the song key (" + ST_NOTE[ST.proj.key] + " " + ST.proj.scale + ") note by note. Set the key at the top first. They work best on a clean, single voice."));
    var fv = 0, r3 = sEl("div", "row");
    r3.appendChild(sSlider("Voice character", 0, -4, 4, 1, function (v) { fv = v; }, function (v) { return v === 0 ? "Natural" : v < 0 ? "Deeper " + v : "Brighter +" + v; }));
    var fb = sEl("button", "chip", "Apply voice character");
    fb.onclick = function () { if (!fv) return; busy.hidden = false; busy.textContent = "Changing voice..."; setTimeout(function () { try { stPush(); if (!k.orig) k.orig = k.buf; stReplaceBuf(k, stFormantShift(ST.abuf[k.buf], fv)); SU.peaks = {}; SU.pa = null; sNeed(); } catch (e) { sToast("That did not work on this recording."); } busy.hidden = true; sPanel(); }, 30); };
    r3.appendChild(fb); box.appendChild(r3);
    p.appendChild(box);
  }
  function sPitchY(m) { var P = SU.pe; return SP_TOP + (P.D.hi - m) * SP_RH - P.sy + SP_RH / 2; }
  function sPitchDraw() {
    var P = SU.pe; if (!P || !P.cv.isConnected) return;
    var D = P.D, c = P.cv.getContext("2d"), dpr = window.devicePixelRatio || 1, W = P.cv.width / dpr, H = P.cv.height / dpr, pz = D.pz, sx = P.sx, an = D.an, fd = an.hop / an.sr, k = P.k;
    var pcs = ST_SCALES[ST.proj.scale] || ST_SCALES.chromatic, key = ST.proj.key, black = [1, 3, 6, 8, 10];
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.fillStyle = "#0B1411"; c.fillRect(0, 0, W, H);
    for (var m = D.hi; m >= D.lo; m--) {
      var y = SP_TOP + (D.hi - m) * SP_RH - P.sy; if (y + SP_RH < SP_TOP || y > H) continue;
      var pc = ((m % 12) + 12) % 12, ins = pcs.indexOf(((m - key) % 12 + 12) % 12) >= 0;
      c.fillStyle = ins ? (black.indexOf(pc) >= 0 ? "#142a22" : "#17332a") : (black.indexOf(pc) >= 0 ? "#0a100e" : "#0d1613"); c.fillRect(SP_KW, y, W - SP_KW, SP_RH - 1);
    }
    var dur = an.N / an.sr;
    c.fillStyle = "rgba(0,0,0,0.5)"; c.fillRect(SP_KW, SP_TOP, Math.max(0, k.off * pz - sx), H); var ex = SP_KW + (k.off + k.dur) * pz - sx; if (ex < W) c.fillRect(Math.max(SP_KW, ex), SP_TOP, W, H);
    c.font = "10px ui-monospace, monospace";
    for (var s2 = 0; s2 <= Math.ceil(dur); s2++) { var gx = SP_KW + s2 * pz - sx; if (gx < SP_KW || gx > W) continue; c.fillStyle = "rgba(255,255,255,0.1)"; c.fillRect(gx, SP_TOP, 1, H); c.fillStyle = "#9DB1A7"; c.fillText(s2 + "s", gx + 3, 11); }
    /* detected pitch line */
    c.strokeStyle = "rgba(255,255,255,0.45)"; c.lineWidth = 1.2; c.beginPath(); var pen = false;
    for (var f = 0; f < an.F; f++) { var xx = SP_KW + f * fd * pz - sx; if (xx < SP_KW - 4 || xx > W + 4) { pen = false; continue; } if (an.med[f] > 0) { var yy = sPitchY(stMidiOf(an.med[f])); if (!pen) { c.moveTo(xx, yy); pen = true; } else c.lineTo(xx, yy); } else pen = false; }
    c.stroke();
    /* corrected pitch line */
    var sh = stSegShift(an, D.segs, D.flat, D.speed); c.strokeStyle = "#FFD54A"; c.lineWidth = 1.6; c.beginPath(); pen = false;
    for (var f2 = 0; f2 < an.F; f2++) { var x2 = SP_KW + f2 * fd * pz - sx; if (x2 < SP_KW - 4 || x2 > W + 4) { pen = false; continue; } if (an.med[f2] > 0 && sh[f2] !== undefined) { var y2 = sPitchY(stMidiOf(an.med[f2]) + sh[f2]); if (!pen) { c.moveTo(x2, y2); pen = true; } else c.lineTo(x2, y2); } else pen = false; }
    c.stroke();
    D.segs.forEach(function (g) {
      var x0 = SP_KW + g.a * fd * pz - sx, wd = Math.max(4, (g.b - g.a + 1) * fd * pz); if (x0 + wd < SP_KW || x0 > W) return;
      var yo = sPitchY(g.med), yt = sPitchY(g.tgt), changed = Math.abs(g.tgt - g.med) > 0.05;
      c.strokeStyle = "#9DB1A7"; c.lineWidth = 1; c.strokeRect(x0, yo - 5, wd, 10);
      if (changed) { c.strokeStyle = "rgba(255,213,74,0.5)"; c.beginPath(); c.moveTo(x0 + wd / 2, yo); c.lineTo(x0 + wd / 2, yt); c.stroke(); }
      c.fillStyle = changed ? "#FFD54A" : "rgba(232,236,233,0.35)"; c.fillRect(x0, yt - 6, wd, 12);
      if (g === D.sel) { c.strokeStyle = "#fff"; c.lineWidth = 2; c.strokeRect(x0 - 1, yt - 7, wd + 2, 14); }
    });
    c.fillStyle = "#101C17"; c.fillRect(0, 0, SP_KW, H);
    c.fillStyle = "#9DB1A7"; c.font = "10px ui-monospace, monospace";
    for (var m2 = D.hi; m2 >= D.lo; m2--) { var y3 = SP_TOP + (D.hi - m2) * SP_RH - P.sy; if (y3 + SP_RH < SP_TOP || y3 > H) continue; var pc2 = ((m2 % 12) + 12) % 12; if (pcs.indexOf(((m2 - key) % 12 + 12) % 12) >= 0 || pc2 === 0) c.fillText(ST_NOTE[pc2] + (Math.floor(m2 / 12) - 1), 4, y3 + 12); }
  }
  function sPitchPointer(cv) {
    var drag = null;
    function pt(e) { var r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
    function hit(p) {
      var P = SU.pe, D = P.D, an = D.an, fd = an.hop / an.sr, best = null;
      D.segs.forEach(function (g) { var x0 = SP_KW + g.a * fd * D.pz - P.sx, wd = Math.max(4, (g.b - g.a + 1) * fd * D.pz); if (p.x >= x0 && p.x <= x0 + wd && (Math.abs(p.y - sPitchY(g.tgt)) < 9 || Math.abs(p.y - sPitchY(g.med)) < 9)) best = g; });
      return best;
    }
    cv.addEventListener("pointerdown", function (e) { var P = SU.pe, p = pt(e), g = hit(p); if (!g) { P.D.sel = null; sPitchDraw(); return; } cv.setPointerCapture(e.pointerId); P.D.sel = g; drag = g; sPitchDraw(); });
    cv.addEventListener("pointermove", function (e) {
      if (!drag) return; var P = SU.pe, D = P.D, p = pt(e), m = D.hi - (p.y + P.sy - SP_TOP - SP_RH / 2) / SP_RH;
      drag.tgt = D.snap ? stNearestNote(m, ST.proj.key, ST.proj.scale) : Math.round(m * 4) / 4; sPitchDraw();
    });
    cv.addEventListener("pointerup", function () { drag = null; });
    cv.addEventListener("dblclick", function (e) { var g = hit(pt(e)); if (g) { g.tgt = g.med; sPitchDraw(); } });
  }

  /* ---------- record panel: input, monitoring, punch in and out, takes ---------- */
  function sRecord(p) {
    var box = sEl("div", "st-clip");
    var inp = sEl("div", "st-tools"); inp.appendChild(sEl("h4", "", "Microphone"));
    var row = sEl("div", "row"), sel = sEl("select"), test = sEl("button", "chip", ST.inp ? "Stop input test" : "Test input");
    sel.setAttribute("aria-label", "Input device");
    var o0 = sEl("option", "", "Default microphone"); o0.value = ""; sel.appendChild(o0);
    function fill() { stInputDevices().then(function (a) { sel.innerHTML = ""; sel.appendChild(o0); a.forEach(function (d, i) { if (!d.deviceId || d.deviceId === "default") return; var o = sEl("option", "", d.label || ("Input " + (i + 1))); o.value = d.deviceId; sel.appendChild(o); }); sel.value = ST.inDev || ""; }); }
    fill();
    sel.onchange = function () { ST.inDev = sel.value || null; if (ST.inp) { stInputClose(); stInputOpen().then(fill).catch(function (e) { sToast(e.message); }); } };
    test.onclick = function () {
      if (ST.inp && ST.inKeep) { ST.inKeep = false; stInputClose(); sPanel(); return; }
      ST.inKeep = true;
      stInputOpen().then(function () { fill(); sPanel(); }).catch(function (e) { ST.inKeep = false; sToast(e && e.name === "NotAllowedError" ? "Microphone blocked. Allow it in the browser to record your voice." : (e.message || "No microphone found.")); });
    };
    row.appendChild(sel); row.appendChild(test); inp.appendChild(row);
    var mc = sEl("canvas"); mc.id = "st-inm"; mc.width = 320; mc.height = 18; mc.className = "st-inm"; inp.appendChild(mc);
    var cl = sEl("small", "st-hint", ST.inp ? "Speak or play: the bar should reach the middle to the upper part but not the red." : "Press Test input to check your level before you record."); cl.id = "st-inh"; inp.appendChild(cl);
    inp.appendChild(sSlider("Input gain", Math.round(ST.inGain * 100), 0, 300, 1, function (v) { stSetInGain(v / 100); }, function (v) { return v + "%"; }));
    var r2 = sEl("div", "row"), mon = sEl("button", "chip" + (ST.monitor ? " on" : ""), ST.monitor ? "Monitoring on" : "Hear myself (monitor)");
    mon.onclick = function () { stSetMonitor(!ST.monitor); sPanel(); };
    r2.appendChild(mon); inp.appendChild(r2);
    if (ST.monitor) { inp.appendChild(sSlider("Monitor volume", Math.round(ST.monVol * 100), 0, 150, 1, function (v) { ST.monVol = v / 100; if (ST.inp && ST.inp.mon) ST.inp.mon.gain.value = ST.monVol; }, function (v) { return v + "%"; })); inp.appendChild(sEl("p", "st-hint", "Use headphones while monitoring, or the speakers will feed back into the microphone. You hear your voice through the track's effects, as you record on an armed audio track.")); }
    inp.appendChild(sSlider("Timing fix", ST.latency, -200, 300, 1, function (v) { ST.latency = v; }, function (v) { return v + " ms"; }));
    inp.appendChild(sEl("p", "st-hint", "If your recordings land late against the beat (common with Bluetooth), raise this until they line up. If they land early, lower it."));
    box.appendChild(inp);
    var pu = sEl("div", "st-tools"); pu.appendChild(sEl("h4", "", "Punch in and out"));
    pu.appendChild(sEl("p", "st-hint", "Re-record only a section. Recording starts a bar early so you can hear the lead-in, switches to recording at the punch-in, and stops at the punch-out. Set the range with Alt + drag on the ruler."));
    var pr = sEl("div", "row"), pb = sEl("button", "chip" + (ST.punch ? " on" : ""), ST.punch ? "Punch is on" : "Punch is off");
    pb.onclick = function () { sQ("#st-punch").click(); };
    pr.appendChild(pb);
    function bar(label, key) {
      var l = sEl("label", "st-f", label), n = sEl("input"); n.type = "number"; n.min = 1; n.step = 0.25; n.value = ST[key] == null ? "" : (ST[key] / stBpb() + 1).toFixed(2).replace(/\.?0+$/, "");
      n.onchange = function () { ST[key] = Math.max(0, (Number(n.value) - 1) * stBpb()); sNeed(); }; l.appendChild(n); return l;
    }
    pr.appendChild(bar("In (bar)", "punchA")); pr.appendChild(bar("Out (bar)", "punchB"));
    var b1 = sEl("button", "chip small", "Use loop"); b1.onclick = function () { if (ST.loopA != null && ST.loopB > ST.loopA) { ST.punchA = ST.loopA; ST.punchB = ST.loopB; sNeed(); sPanel(); } else sToast("Make a loop first (Shift + drag on the ruler)."); };
    var b2 = sEl("button", "chip small", "In = playhead"); b2.onclick = function () { ST.punchA = Math.round(stPosNow() * 4) / 4; if (ST.punchB <= ST.punchA) ST.punchB = ST.punchA + 4; sNeed(); sPanel(); };
    var b3 = sEl("button", "chip small", "Out = playhead"); b3.onclick = function () { ST.punchB = Math.round(stPosNow() * 4) / 4; sNeed(); sPanel(); };
    pr.appendChild(b1); pr.appendChild(b2); pr.appendChild(b3); pu.appendChild(pr);
    var r4 = sEl("div", "row"), l1 = sEl("label", "st-f", "Lead-in"), s1 = sEl("select");
    [[0, "None"], [1, "1 bar"], [2, "2 bars"]].forEach(function (x) { var o = sEl("option", "", x[1]); o.value = x[0]; s1.appendChild(o); }); s1.value = ST.preroll; s1.onchange = function () { ST.preroll = Number(s1.value); }; l1.appendChild(s1);
    var l2 = sEl("label", "st-f", "Recording over a take"), s2 = sEl("select");
    [["keep", "Keep the old take (muted)"], ["replace", "Replace it"]].forEach(function (x) { var o = sEl("option", "", x[1]); o.value = x[0]; s2.appendChild(o); }); s2.value = ST.takeMode; s2.onchange = function () { ST.takeMode = s2.value; }; l2.appendChild(s2);
    r4.appendChild(l1); r4.appendChild(l2); pu.appendChild(r4); box.appendChild(pu);
    p.appendChild(box);
  }

  /* ---------- automation: draw how volume, pan and sends change over the song ---------- */
  function sAuto(p, t) {
    if (!t) { p.appendChild(sEl("p", "st-hint", "Select a track.")); return; }
    var k = SU.autoK || (SU.autoK = "vol"), A = ST_AUTO[k];
    var bar = sEl("div", "st-rbar");
    Object.keys(ST_AUTO).forEach(function (key) { var b = sEl("button", "chip small" + (key === k ? " on" : ""), ST_AUTO[key].n); b.onclick = function () { SU.autoK = key; SU.autoSel = null; sPanel(); sNeed(); }; bar.appendChild(b); });
    var pts = stAutoPts(t, k) || [];
    var wr = sEl("button", "chip small" + (SU.autoWrite ? " on" : ""), SU.autoWrite ? "Writing" : "Write with fader"); wr.onclick = function () { SU.autoWrite = !SU.autoWrite; sPanel(); }; bar.appendChild(wr);
    var del = sEl("button", "chip small", "Delete point"); del.onclick = function () { if (SU.autoSel && pts.indexOf(SU.autoSel) >= 0) { stPush(); pts.splice(pts.indexOf(SU.autoSel), 1); SU.autoSel = null; stChanged(); sNeed(); sAutoDraw(); } }; bar.appendChild(del);
    var clr = sEl("button", "chip small", "Clear lane"); clr.onclick = function () { if (pts.length) { stPush(); t.auto[k] = []; SU.autoSel = null; stChanged(); sNeed(); sAutoDraw(); } }; bar.appendChild(clr);
    p.appendChild(bar);
    p.appendChild(sEl("p", "st-hint", "Click the line area to add a point and drag points up or down. Double-click a point to delete it. While the song plays, turn on <b>Write with fader</b> and move the fader: it records your moves for " + A.n.toLowerCase() + " on <b>" + t.name + "</b>."));
    var fv = sSlider(A.n + " fader", Math.round((pts.length ? stAutoVal(pts, ST.playing ? stPosNow() : ST.pos, A.def) : A.def) * 100), Math.round(A.min * 100), Math.round(A.max * 100), 1, function (v) {
      var val = v / 100, pos = ST.playing ? stPosNow() : ST.pos;
      if (!ST.playing || SU.autoWrite) { if (!SU.autoPush) { stPush(); SU.autoPush = 1; setTimeout(function () { SU.autoPush = 0; }, 600); } stAutoAdd(t, k, Math.max(0, Math.round(pos * 16) / 16), val); stChanged(true); sNeed(); sAutoDraw(); }
      if (ST.playing) { var ch = ST.chans[t.id], pr = ch && stAutoParam(ch, k); if (pr) { pr.cancelScheduledValues(ctx.currentTime); pr.setValueAtTime(val, ctx.currentTime); } }
    }, function (v) { return A.fmt(v / 100); });
    p.appendChild(fv);
    var wrap = sEl("div", "st-rwrap"), scr = sEl("div", "st-rscroll st-ascroll"), gh = sEl("div", "st-ghost"), cv = sEl("canvas");
    scr.appendChild(gh); scr.appendChild(cv); wrap.appendChild(scr); p.appendChild(wrap);
    SU.au = { t: t, k: k, scr: scr, cv: cv, gh: gh, sx: 0 };
    function size() {
      var dpr = window.devicePixelRatio || 1, w = scr.clientWidth, h = scr.clientHeight;
      gh.style.width = (sBeats() * ST.zoom + 60) + "px"; gh.style.height = "1px";
      cv.style.width = w + "px"; cv.style.height = h + "px"; cv.width = Math.floor(w * dpr); cv.height = Math.floor(h * dpr); sAutoDraw();
    }
    scr.addEventListener("scroll", function () { SU.au.sx = scr.scrollLeft; sAutoDraw(); });
    setTimeout(function () { SU.au.sx = scr.scrollLeft; size(); }, 0);
    sAutoPointer(cv);
  }
  function sAutoY(v, H, A) { return 8 + (1 - (v - A.min) / (A.max - A.min)) * (H - 16); }
  function sAutoDraw() {
    var a = SU.au; if (!a || !a.cv.isConnected) return;
    var c = a.cv.getContext("2d"), dpr = window.devicePixelRatio || 1, W = a.cv.width / dpr, H = a.cv.height / dpr, z = ST.zoom, sx = a.sx, A = ST_AUTO[a.k], pts = stAutoPts(a.t, a.k) || [];
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.fillStyle = "#0B1411"; c.fillRect(0, 0, W, H);
    for (var b = Math.max(0, Math.floor(sx / z)); b <= Math.min(sBeats(), Math.ceil((sx + W) / z)); b++) { c.fillStyle = b % stBpb() === 0 ? "rgba(255,255,255,0.14)" : "rgba(255,255,255,0.05)"; c.fillRect(Math.round(b * z - sx), 0, 1, H); if (b % stBpb() === 0) { c.fillStyle = "#9DB1A7"; c.font = "10px ui-monospace, monospace"; c.fillText(String(b / stBpb() + 1), b * z - sx + 3, 10); } }
    c.fillStyle = "rgba(255,255,255,0.12)"; [0, 0.5, 1].forEach(function (f) { c.fillRect(0, sAutoY(A.min + (A.max - A.min) * f, H, A), W, 1); });
    c.fillStyle = "#9DB1A7"; c.font = "10px ui-monospace, monospace"; c.fillText(A.fmt(A.max), W - 40, 12); c.fillText(A.fmt(A.min), W - 40, H - 4);
    var def = a.k === "vol" ? 1 : stAutoBase(a.t, a.k);
    c.strokeStyle = "#FFD54A"; c.lineWidth = 2; c.beginPath();
    if (!pts.length) { c.strokeStyle = "rgba(255,213,74,0.35)"; c.moveTo(0, sAutoY(def, H, A)); c.lineTo(W, sAutoY(def, H, A)); }
    else { c.moveTo(0, sAutoY(pts[0].v, H, A)); pts.forEach(function (q) { c.lineTo(q.t * z - sx, sAutoY(q.v, H, A)); }); c.lineTo(W, sAutoY(pts[pts.length - 1].v, H, A)); }
    c.stroke();
    pts.forEach(function (q) { c.fillStyle = q === SU.autoSel ? "#fff" : "#FFD54A"; c.beginPath(); c.arc(q.t * z - sx, sAutoY(q.v, H, A), q === SU.autoSel ? 6 : 4.5, 0, 6.3); c.fill(); });
    var pos = ST.playing ? stPosNow() : ST.pos, px = pos * z - sx; c.fillStyle = "#FFD54A"; c.fillRect(px - 1, 0, 2, H);
  }
  function sAutoPointer(cv) {
    var drag = null;
    function pt(e) { var r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
    function find(p) { var a = SU.au, A = ST_AUTO[a.k], pts = stAutoPts(a.t, a.k) || [], H = cv.clientHeight, hit = null; pts.forEach(function (q) { var dx = q.t * ST.zoom - a.sx - p.x, dy = sAutoY(q.v, H, A) - p.y; if (dx * dx + dy * dy < 150) hit = q; }); return hit; }
    function val(p) { var a = SU.au, A = ST_AUTO[a.k], H = cv.clientHeight, f = 1 - (p.y - 8) / (H - 16); return Math.max(A.min, Math.min(A.max, A.min + f * (A.max - A.min))); }
    cv.addEventListener("pointerdown", function (e) {
      var a = SU.au, p = pt(e), q = find(p); cv.setPointerCapture(e.pointerId); stPush();
      if (!q) { q = stAutoAdd(a.t, a.k, Math.max(0, Math.round((p.x + a.sx) / ST.zoom * 4) / 4), val(p)); }
      SU.autoSel = q; drag = q; sAutoDraw(); sNeed();
    });
    cv.addEventListener("pointermove", function (e) {
      if (!drag) return; var a = SU.au, p = pt(e), pts = stAutoPts(a.t, a.k);
      drag.t = Math.max(0, Math.round((p.x + a.sx) / ST.zoom * 4) / 4); drag.v = val(p); pts.sort(function (x, y) { return x.t - y.t; }); sAutoDraw(); sNeed();
    });
    cv.addEventListener("pointerup", function () { if (drag) { stChanged(); } drag = null; });
    cv.addEventListener("dblclick", function (e) { var a = SU.au, q = find(pt(e)), pts = stAutoPts(a.t, a.k); if (q && pts) { stPush(); pts.splice(pts.indexOf(q), 1); SU.autoSel = null; stChanged(); sAutoDraw(); sNeed(); } });
  }

  /* ---------- piano roll ---------- */
  var SR_KW = 56, SR_TOP = 18;
  function sRollRows(t) { return t.kind === "drums" ? { hi: 7, lo: 0, h: 30 } : { hi: 96, lo: 24, h: 15 }; }
  function sRoll(p, t) {
    var bar = sEl("div", "st-rbar");
    function chipSel(label, opts, cur, on) {
      var l = sEl("label", "st-f", label), s = sEl("select"); opts.forEach(function (x) { var o = sEl("option", "", x[1]); o.value = x[0]; s.appendChild(o); }); s.value = String(cur); s.onchange = function () { on(Number(s.value)); }; l.appendChild(s); return l;
    }
    bar.appendChild(chipSel("Snap", [[1, "1/4"], [0.5, "1/8"], [0.25, "1/16"], [0.125, "1/32"]], SU.snap, function (v) { SU.snap = v; }));
    bar.appendChild(chipSel("Note length", [[1, "1/4"], [0.5, "1/8"], [0.25, "1/16"], [2, "1/2"], [4, "Whole"]], SU.rl, function (v) { SU.rl = v; }));
    var act = function (label, fn) { var b = sEl("button", "stb sm wd", label); b.onclick = fn; bar.appendChild(b); };
    function selNotes() { var s = t.notes.filter(function (n) { return SU.selNotes[n.id]; }); return s.length ? s : t.notes; }
    act("Tidy timing", function () { stPush(); selNotes().forEach(function (n) { n.t = Math.round(n.t / SU.snap) * SU.snap; n.d = Math.max(SU.snap, Math.round(n.d / SU.snap) * SU.snap); }); sNeed(); });
    if (t.kind !== "drums") {
      act("\u2212 note", function () { stPush(); selNotes().forEach(function (n) { n.m = Math.max(24, n.m - 1); }); sNeed(); });
      act("+ note", function () { stPush(); selNotes().forEach(function (n) { n.m = Math.min(96, n.m + 1); }); sNeed(); });
      act("\u2212 octave", function () { stPush(); selNotes().forEach(function (n) { n.m = Math.max(24, n.m - 12); }); sNeed(); });
      act("+ octave", function () { stPush(); selNotes().forEach(function (n) { n.m = Math.min(96, n.m + 12); }); sNeed(); });
    }
    act("Copy to next bar", function () { stPush(); var s = selNotes(), m = 0; s.forEach(function (n) { m = Math.max(m, n.t + n.d); }); var st0 = Math.min.apply(null, s.map(function (n) { return n.t; })), span = Math.max(1, Math.ceil((m - st0) / stBpb()) * stBpb()); s.slice().forEach(function (n) { t.notes.push({ id: stId(), m: n.m, t: n.t + span, d: n.d, v: n.v }); }); var need = Math.ceil((m + span) / stBpb()); if (need > ST.proj.bars) { ST.proj.bars = Math.min(128, need); sSize(); } sNeed(); });
    act("Delete selected", function () { stPush(); t.notes = t.notes.filter(function (n) { return !SU.selNotes[n.id]; }); SU.selNotes = {}; sNeed(); });
    var vel = sSlider("Loudness", 80, 10, 100, 1, function (v, fin) { if (fin) stPush(); t.notes.forEach(function (n) { if (SU.selNotes[n.id]) n.v = v / 100; }); }, function (v) { return v + "%"; });
    bar.appendChild(vel);
    p.appendChild(bar);
    var wrap = sEl("div", "st-rwrap"), scr = sEl("div", "st-rscroll"), gh = sEl("div", "st-ghost"), cv = sEl("canvas");
    scr.appendChild(gh); scr.appendChild(cv); wrap.appendChild(scr); p.appendChild(wrap);
    var R = sRollRows(t), rows = R.hi - R.lo + 1;
    SU.roll = { t: t, scr: scr, cv: cv, gh: gh, R: R, sx: 0, sy: 0 };
    function size() {
      var dpr = window.devicePixelRatio || 1, w = scr.clientWidth, h = scr.clientHeight;
      if (t.kind === "drums") {
        var room = sQ("#st-panel").getBoundingClientRect().bottom - scr.getBoundingClientRect().top - 12;
        h = Math.max(SR_TOP + rows * 18 + 10, Math.min(SR_TOP + rows * (window.innerWidth <= 640 ? 44 : 30) + 10, Math.floor(room))); scr.style.height = h + "px"; h = scr.clientHeight;
        R.h = Math.max(18, Math.floor((h - SR_TOP - 4) / rows));
      }
      gh.style.width = (SR_KW + sBeats() * SU.rz + 80) + "px"; gh.style.height = (SR_TOP + rows * R.h + 10) + "px";
      cv.style.width = w + "px"; cv.style.height = h + "px"; cv.width = Math.floor(w * dpr); cv.height = Math.floor(h * dpr); sRollDraw();
    }
    SU.roll.size = size;
    scr.addEventListener("scroll", function () { if (!SU.roll || SU.roll.cv !== cv) return; SU.roll.sx = scr.scrollLeft; SU.roll.sy = scr.scrollTop; sRollDraw(); });
    setTimeout(function () {
      if (!SU.roll || SU.roll.cv !== cv) return; /* the panel was redrawn in the meantime */
      size();
      var mid = 60; if (t.notes.length) { mid = t.notes.reduce(function (a, n) { return a + n.m; }, 0) / t.notes.length; }
      scr.scrollTop = t.kind === "drums" ? 0 : Math.max(0, (R.hi - mid) * R.h - scr.clientHeight / 2 + SR_TOP);
      SU.roll.sy = scr.scrollTop; sRollDraw();
    }, 0);
    sRollPointer(cv, t);
  }
  function sRollDraw() {
    var r = SU.roll; if (!r) return;
    var c = r.cv.getContext("2d"), dpr = window.devicePixelRatio || 1, W = r.cv.width / dpr, H = r.cv.height / dpr, t = r.t, R = r.R, rz = SU.rz, sx = r.sx, sy = r.sy;
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.fillStyle = "#0B1411"; c.fillRect(0, 0, W, H);
    var pcs = ST_SCALES[ST.proj.scale], key = ST.proj.key, black = [1, 3, 6, 8, 10];
    for (var m = R.hi; m >= R.lo; m--) {
      var y = SR_TOP + (R.hi - m) * R.h - sy; if (y + R.h < SR_TOP || y > H) continue;
      var pc = ((m - key) % 12 + 12) % 12, inKey = t.kind !== "drums" && pcs.indexOf(pc) >= 0, isBk = black.indexOf(m % 12) >= 0;
      c.fillStyle = t.kind === "drums" ? (m % 2 ? "#0E1814" : "#0C1612") : (inKey ? (pc === 0 ? "#1B3A30" : "#13241E") : (isBk ? "#0A110E" : "#0D1713")); c.fillRect(SR_KW, y, W - SR_KW, R.h);
      c.fillStyle = "rgba(255,255,255,0.05)"; c.fillRect(SR_KW, y + R.h - 1, W - SR_KW, 1);
    }
    var total = sBeats();
    for (var b = Math.max(0, Math.floor(sx / rz)); b <= Math.min(total, Math.ceil((sx + W) / rz)); b++) {
      var x = SR_KW + b * rz - sx; if (x < SR_KW) continue;
      c.fillStyle = b % stBpb() === 0 ? "rgba(255,255,255,0.18)" : "rgba(255,255,255,0.07)"; c.fillRect(Math.round(x), SR_TOP, 1, H - SR_TOP);
      if (SU.snap < 1 && rz >= 40) { for (var s = 1; s < 1 / SU.snap; s++) { c.fillStyle = "rgba(255,255,255,0.025)"; c.fillRect(Math.round(x + s * SU.snap * rz), SR_TOP, 1, H - SR_TOP); } }
    }
    t.notes.forEach(function (n) {
      var x0 = SR_KW + n.t * rz - sx, wd = Math.max(4, n.d * rz), y0 = SR_TOP + (R.hi - n.m) * R.h - sy;
      if (x0 + wd < SR_KW || x0 > W || y0 + R.h < SR_TOP || y0 > H || n.m > R.hi || n.m < R.lo) return;
      c.fillStyle = t.color; c.globalAlpha = 0.4 + 0.6 * (n.v == null ? 0.8 : n.v); c.fillRect(x0, y0 + 1, wd, R.h - 2); c.globalAlpha = 1;
      if (SU.selNotes[n.id]) { c.strokeStyle = "#fff"; c.lineWidth = 2; c.strokeRect(x0 + 1, y0 + 2, wd - 2, R.h - 4); }
    });
    c.fillStyle = "#101C17"; c.fillRect(0, 0, W, SR_TOP);
    c.fillStyle = "#9DB1A7"; c.font = "10px ui-monospace, monospace"; c.textBaseline = "middle";
    for (var b2 = Math.max(0, Math.floor(sx / rz)); b2 <= Math.min(total, Math.ceil((sx + W) / rz)); b2++) { if (b2 % stBpb() === 0) { var xx = SR_KW + b2 * rz - sx; if (xx >= SR_KW) c.fillText(String(b2 / stBpb() + 1), xx + 3, 9); } }
    c.fillStyle = "#0E1714"; c.fillRect(0, SR_TOP, SR_KW, H - SR_TOP);
    for (var m2 = R.hi; m2 >= R.lo; m2--) {
      var y2 = SR_TOP + (R.hi - m2) * R.h - sy; if (y2 + R.h < SR_TOP || y2 > H) continue;
      if (t.kind === "drums") { c.fillStyle = "#cfd8d3"; c.fillText(ST_DRUM[m2], 4, y2 + R.h / 2); }
      else {
        var bk = black.indexOf(m2 % 12) >= 0; c.fillStyle = bk ? "#15191a" : "#EDE8D6"; c.fillRect(0, y2, bk ? SR_KW * 0.62 : SR_KW, R.h - 1);
        if (!bk && R.h >= 12) { c.fillStyle = "#333"; c.fillText(ST_NOTE[m2 % 12] + (m2 % 12 === 0 ? Math.floor(m2 / 12) - 1 : ""), SR_KW - 22, y2 + R.h / 2); }
      }
    }
    var pos = ST.playing ? stPosNow() : ST.pos, px = SR_KW + pos * rz - sx;
    if (pos >= 0 && px > SR_KW) { c.fillStyle = "#FFD54A"; c.fillRect(px - 1, 0, 2, H); }
  }
  function sRollPointer(cv, t) {
    var drag = null, R = SU.roll.R;
    function pt(e) { var r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
    function at(p) {
      var rz = SU.rz, beat = (p.x - SR_KW + SU.roll.sx) / rz, m = R.hi - Math.floor((p.y - SR_TOP + SU.roll.sy) / R.h);
      return { beat: beat, m: m };
    }
    function hit(p) {
      var a = at(p), found = null;
      t.notes.forEach(function (n) { if (n.m === a.m && a.beat >= n.t && a.beat <= n.t + Math.max(n.d, 4 / SU.rz)) found = n; });
      return found;
    }
    cv.addEventListener("pointerdown", function (e) {
      var p = pt(e); cv.setPointerCapture(e.pointerId);
      if (p.y < SR_TOP) { if (p.x > SR_KW) sSeek(Math.max(0, Math.round(((p.x - SR_KW + SU.roll.sx) / SU.rz) / SU.snap) * SU.snap)); return; }
      var a = at(p); if (a.m > R.hi || a.m < R.lo) return;
      SU.selBlk = null; var bb = sQ(".st-blockbar"); if (bb) bb.hidden = true; sNeed();
      if (p.x < SR_KW) { stLive(t.kind === "drums" ? a.m : a.m, 0.8, true); drag = { k: "key", m: a.m }; return; }
      var n = hit(p);
      var before = stSnap();
      if (n) {
        if (!e.shiftKey && !SU.selNotes[n.id]) SU.selNotes = {}; SU.selNotes[n.id] = true;
        var ex = (n.t + n.d) * SU.rz - (p.x - SR_KW + SU.roll.sx);
        drag = ex >= 0 && ex < 8 ? { k: "resize", n: n } : { k: "move", n: n, off: a.beat - n.t, m0: n.m, starts: t.notes.filter(function (q) { return SU.selNotes[q.id]; }).map(function (q) { return [q, q.t, q.m]; }), b0: a.beat };
        drag.before = before; stPlayPreview(t, n); sRollDraw(); return;
      }
      stPush(); SU.selNotes = {};
      var bt = Math.max(0, Math.floor(a.beat / SU.snap) * SU.snap), nn = { id: stId(), m: a.m, t: bt, d: Math.min(SU.rl, 16), v: 0.8 };
      if (t.kind === "drums") nn.d = 0.25;
      t.notes.push(nn); SU.selNotes[nn.id] = true; drag = { k: "resize", n: nn, fresh: true, before: before };
      var need = Math.ceil((bt + nn.d) / stBpb()); if (need > ST.proj.bars) { ST.proj.bars = Math.min(128, need); sSize(); SU.roll.size(); }
      stPlayPreview(t, nn); sRollDraw(); sNeed();
    });
    cv.addEventListener("pointermove", function (e) {
      if (!drag) return; var p = pt(e), a = at(p);
      if (drag.k === "resize") { drag.n.d = Math.max(SU.snap, Math.round((a.beat - drag.n.t) / SU.snap) * SU.snap); drag.moved = true; }
      else if (drag.k === "move") {
        var dB = Math.round((a.beat - drag.b0) / SU.snap) * SU.snap, dM = t.kind === "drums" ? 0 : a.m - drag.m0;
        drag.starts.forEach(function (s) { s[0].t = Math.max(0, s[1] + dB); s[0].m = Math.max(R.lo, Math.min(R.hi, s[2] + dM)); });
      }
      sRollDraw(); sNeed();
    });
    cv.addEventListener("pointerup", function () {
      if (drag && drag.k === "key") stLive(drag.m, 0, false);
      if (drag && drag.k === "resize" && drag.fresh && drag.moved) SU.rl = drag.n.d;
      if (drag && drag.before) stCommit(drag.before);
      drag = null; stChanged();
    });
    cv.addEventListener("pointercancel", function () { if (drag && drag.k === "key") stLive(drag.m, 0, false); if (drag && drag.before) stCommit(drag.before); drag = null; });
    cv.addEventListener("dblclick", function (e) { var n = hit(pt(e)); if (n) { stPush(); t.notes.splice(t.notes.indexOf(n), 1); delete SU.selNotes[n.id]; sRollDraw(); sNeed(); } });
    cv.addEventListener("wheel", function (e) { if (e.ctrlKey) { e.preventDefault(); SU.rz = Math.max(20, Math.min(240, SU.rz * (e.deltaY < 0 ? 1.15 : 0.87))); SU.roll.size(); } }, { passive: false });
  }
  function stPlayPreview(t, n) { stEnsure(); if (!ST.chans[t.id]) stRebuild(); stPlayNote(t, { m: n.m, t: 0, d: Math.min(n.d, 1), v: n.v }, ctx.currentTime + 0.005, ST.chans[t.id]); }

  /* ---------- on-screen keyboard and computer keys ---------- */
  var SU_KB = null;
  function sKeys(p, t) {
    var wrap = sEl("div", "st-kbw");
    var info = sEl("p", "st-hint", t && t.kind !== "audio" ? ("Playing <b>" + t.name + "</b>. Use the keys below, your computer keyboard (<b>Z X C V B N M</b> and <b>Q W E R T Y U</b>, with the number row for black keys), or a MIDI keyboard. Up and down arrows change octave. Press the red <b>R</b> on the track and then record to capture what you play.") : "Select a piano, guitar, bass or drums track to play it here.");
    wrap.appendChild(info);
    var kb = sEl("div", "st-kb"); wrap.appendChild(kb);
    var start = 12 * (SU.oct + 1), oct = 3, whites = [0, 2, 4, 5, 7, 9, 11], bk = [[1, 0], [3, 1], [6, 3], [8, 4], [10, 5]];
    if (t && t.kind === "drums") {
      ST_DRUM.forEach(function (n, i) { var b = sEl("button", "st-pad", n); b.dataset.m = i; kb.appendChild(b); });
      kb.classList.add("drums");
    } else {
      var nw = oct * 7 + 1;
      for (var i = 0; i < nw; i++) { var m = start + Math.floor(i / 7) * 12 + whites[i % 7]; var k = sEl("div", "st-wk"); k.dataset.m = m; k.style.left = (i * 100 / nw) + "%"; k.style.width = (100 / nw) + "%"; if (m % 12 === 0) k.innerHTML = "<span>C" + (Math.floor(m / 12) - 1) + "</span>"; kb.appendChild(k); }
      for (var o = 0; o < oct; o++) bk.forEach(function (b) { var wi = o * 7 + b[1], m2 = start + o * 12 + b[0], k2 = sEl("div", "st-bk"); k2.dataset.m = m2; k2.style.left = ((wi + 1) * 100 / nw - 100 / nw * 0.3) + "%"; k2.style.width = (100 / nw * 0.6) + "%"; kb.appendChild(k2); });
    }
    var down = {};
    kb.addEventListener("pointerdown", function (e) { var k = e.target.closest("[data-m]"); if (!k) return; kb.setPointerCapture(e.pointerId); var m = Number(k.dataset.m); down[e.pointerId] = m; stLive(m, 0.85, true); });
    kb.addEventListener("pointerup", function (e) { if (down[e.pointerId] != null) { stLive(down[e.pointerId], 0, false); delete down[e.pointerId]; } });
    kb.addEventListener("pointercancel", function (e) { if (down[e.pointerId] != null) { stLive(down[e.pointerId], 0, false); delete down[e.pointerId]; } });
    var oc = sEl("div", "st-rbar"); var o1 = sEl("button", "stb sm wd", "Octave \u2212"), o2 = sEl("button", "stb sm wd", "Octave +");
    o1.onclick = function () { SU.oct = Math.max(0, SU.oct - 1); sPanel(); }; o2.onclick = function () { SU.oct = Math.min(6, SU.oct + 1); sPanel(); };
    oc.appendChild(o1); oc.appendChild(o2); var ms = sEl("span", "st-hint"); ms.id = "st-midi"; ms.textContent = ST.midiAcc && ST.midiAcc.inputs.size ? "MIDI keyboard connected." : (navigator.requestMIDIAccess ? "Plug in a MIDI keyboard and it will play the selected track." : ""); oc.appendChild(ms);
    wrap.insertBefore(oc, kb); p.appendChild(wrap);
  }
  function sLiveKey(w) {
    var parts = w.split(":"), m = parts[1], d = parts[2] === "1";
    SU.el.querySelectorAll("[data-m=\"" + m + "\"]").forEach(function (k) { k.classList.toggle("down", d); });
  }
  var sCodes = {};
  function sMap(t) {
    var map = {}, wp = [0, 2, 4, 5, 7, 9, 11], hasB = [1, 1, 0, 1, 1, 1, 0];
    if (t.kind === "drums") { KB_P.low.slice(0, 8).forEach(function (c, i) { map[c] = i; }); return map; }
    [[KB_P.low, KB_P.lowB, 12 * (SU.oct + 1)], [KB_P.up, KB_P.upB, 12 * (SU.oct + 2)]].forEach(function (row) {
      row[0].forEach(function (c, i) { map[c] = row[2] + Math.floor(i / 7) * 12 + wp[i % 7]; });
      row[1].forEach(function (c, i) { if (c && hasB[i % 7]) map[c] = row[2] + Math.floor(i / 7) * 12 + wp[i % 7] + 1; });
    });
    return map;
  }
  function sKey(e) {
    if (!SU.open || (SU.el.hidden)) return;
    var tg = e.target, typing = tg && (tg.tagName === "INPUT" && tg.type !== "range" || tg.tagName === "TEXTAREA" || tg.tagName === "SELECT");
    if (typing) return;
    if (!document.getElementById("st-modal").hidden) { if (e.code === "Escape") document.getElementById("st-modal").hidden = true; return; }
    if ((e.ctrlKey || e.metaKey) && e.code === "KeyZ") { e.preventDefault(); if (e.shiftKey) stRedo(); else stUndo(); return; }
    if ((e.ctrlKey || e.metaKey) && e.code === "KeyY") { e.preventDefault(); stRedo(); return; }
    if ((e.ctrlKey || e.metaKey) && e.code === "KeyA" && SU.roll) { e.preventDefault(); SU.roll.t.notes.forEach(function (n) { SU.selNotes[n.id] = true; }); sRollDraw(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === "Space") { e.preventDefault(); sQ("#st-play").click(); return; }
    var mn = document.getElementById("st-menu"); if (e.code === "Escape" && mn) { mn.remove(); return; }
    if (e.code === "Escape") { sClose(); return; }
    if (e.code === "Home") { sQ("#st-rew").click(); return; }
    if ((e.code === "Delete" || e.code === "Backspace") && sBlockSel()) { e.preventDefault(); sBlockDo("del"); return; }
    if ((e.code === "Delete" || e.code === "Backspace") && SU.roll) { e.preventDefault(); var t0 = SU.roll.t; stPush(); t0.notes = t0.notes.filter(function (n) { return !SU.selNotes[n.id]; }); SU.selNotes = {}; sRollDraw(); sNeed(); return; }
    if ((e.code === "Delete" || e.code === "Backspace") && SU.selClip) { var ct = stTrack(ST.sel); if (ct) { stPush(); ct.clips = ct.clips.filter(function (c) { return c.id !== SU.selClip; }); SU.selClip = null; sNeed(); sPanel(); } return; }
    var tr = stLiveTrack(); if (!tr) return;
    if (e.code === "ArrowUp" || e.code === "ArrowDown") { e.preventDefault(); SU.oct = Math.max(0, Math.min(6, SU.oct + (e.code === "ArrowUp" ? 1 : -1))); sToast("Octave " + (SU.oct + 1)); if (SU.tab === "keys") sPanel(); return; }
    var m = sMap(tr)[e.code]; if (m == null || e.repeat) return;
    e.preventDefault(); sCodes[e.code] = m; stLive(m, 0.85, true);
  }
  function sKeyUp(e) { if (sCodes[e.code] != null) { stLive(sCodes[e.code], 0, false); delete sCodes[e.code]; } }

  /* ---------- songs list, export ---------- */
  function sModal(html, build) {
    var m = sQ("#st-modal"); m.hidden = false; m.innerHTML = "<div class=\"st-mc\">" + html + "</div>";
    m.onclick = function (e) { if (e.target === m) m.hidden = true; };
    if (build) build(m.firstChild);
  }
  function sProjects() {
    sModal("<div class=\"st-mh\"><h3>Your songs</h3><button class=\"stb\" id=\"sm-x\" aria-label=\"Close\">&#10005;</button></div><div class=\"row\"><button class=\"cta\" id=\"sm-pop\">New song with a starter beat</button><button class=\"chip\" id=\"sm-blank\">New blank song</button></div><div id=\"sm-list\" class=\"st-list\"><p class=\"st-hint\">Loading...</p></div>", function (c) {
      c.querySelector("#sm-x").onclick = function () { sQ("#st-modal").hidden = true; };
      function fresh(kind) { stSave().then(function () { stStop(); stEnsure(); ST.abuf = {}; ST.proj = sTemplate(kind); ST.sel = ST.proj.tracks[0].id; ST.undo = []; ST.redo = []; ST.pos = 0; stRebuild(); stChanged(); try { localStorage.setItem("yobeat-studio-last", ST.proj.id); } catch (e) {} sQ("#st-modal").hidden = true; stEmit("load"); }); }
      c.querySelector("#sm-pop").onclick = function () { fresh("pop"); }; c.querySelector("#sm-blank").onclick = function () { fresh("blank"); };
      stSave().then(stList).then(function (all) {
        var l = c.querySelector("#sm-list"); l.innerHTML = "";
        if (!all.length) l.innerHTML = "<p class=\"st-hint\">No saved songs yet.</p>";
        all.forEach(function (p) {
          var r = sEl("div", "st-li"); r.innerHTML = "<div><b></b><small>" + p.tracks.length + " tracks \u00B7 " + p.bpm + " BPM \u00B7 " + new Date(p.saved || p.made).toLocaleDateString() + "</small></div>";
          r.querySelector("b").textContent = p.name + (ST.proj && p.id === ST.proj.id ? " (open)" : "");
          var open = sEl("button", "chip small", "Open"), del = sEl("button", "chip small", "Delete");
          open.onclick = function () { stLoadProject(p).then(function () { try { localStorage.setItem("yobeat-studio-last", p.id); } catch (e) {} sQ("#st-modal").hidden = true; }); };
          del.onclick = function () { if (del.dataset.sure) { stDelete(p.id).then(function () { if (ST.proj && ST.proj.id === p.id) { ST.proj = null; stEmit("load"); sQ("#st-modal").hidden = true; sOpenFresh(); } else sProjects(); }); } else { del.dataset.sure = 1; del.textContent = "Tap again to delete"; } };
          r.appendChild(open); r.appendChild(del); l.appendChild(r);
        });
      });
    });
  }
  function sOpenFresh() { ST.proj = sTemplate("pop"); ST.sel = ST.proj.tracks[0].id; stEnsure(); stRebuild(); stChanged(); sHeads(); sSize(); sPanel(); sNeed(); }

  /* ---------- chords: a chord lane, suggestions, pattern generator, arpeggiator, feel ---------- */
  function sChords(p, t) {
    var P = ST.proj, box = sEl("div", "st-clip"), list = stChords().slice().sort(function (a, b) { return a.t - b.t; });
    var pr = sEl("div", "st-tools"); pr.appendChild(sEl("h4", "", "Chord track"));
    pr.appendChild(sEl("p", "st-hint", "Chords for the whole song in " + ST_NOTE[P.key] + " " + P.scale + ". Pick a ready-made progression, or build your own one chord at a time and let the suggestions guide you."));
    var r1 = sEl("div", "row"), ps = sEl("select"), sev = sEl("label", "st-f", "Richer chords"), sc = sEl("input"); sc.type = "checkbox"; sev.appendChild(sc);
    var o0 = sEl("option", "", "Choose a progression..."); o0.value = ""; ps.appendChild(o0);
    Object.keys(ST_PROGS).forEach(function (k) { var o = sEl("option", "", k); o.value = k; ps.appendChild(o); });
    var two = sEl("label", "st-f", "Two chords per bar"), tc = sEl("input"); tc.type = "checkbox"; two.appendChild(tc);
    ps.onchange = function () { if (!ps.value) return; stPush(); stSetProgression(ST_PROGS[ps.value], tc.checked ? 2 : 1, sc.checked); stChanged(); sPanel(); sNeed(); };
    r1.appendChild(ps); r1.appendChild(sev); r1.appendChild(two); pr.appendChild(r1);
    var strip = sEl("div", "st-chords");
    if (!list.length) strip.appendChild(sEl("p", "st-hint", "No chords yet."));
    list.forEach(function (c, i) {
      var b = sEl("button", "chip", "Bar " + (Math.floor(c.t / stBpb()) + 1) + (c.t % stBpb() ? "." + (c.t % stBpb() + 1) : "") + "  " + stChordName(c)); b.title = "Tap to hear it. Tap twice to remove.";
      b.onclick = function () { if (b.dataset.sure) { stPush(); stChords().splice(stChords().indexOf(c), 1); stChanged(); sPanel(); return; } b.dataset.sure = 1; setTimeout(function () { delete b.dataset.sure; }, 900); stEnsure(); initAudio(); var tt = ctx.currentTime + 0.02, tr = stTrack(ST.sel); if (tr && !ST.chans[tr.id]) stRebuild(); stVoicing(c.root, c.q, 55).forEach(function (m) { if (tr && tr.kind !== "audio" && tr.kind !== "drums") stPlayNote(tr, { m: m, v: 0.7, d: 2 }, tt, ST.chans[tr.id] || { in: ST.g }); else INSTR.piano(midiFreq(m), tt, 1.2); }); };
      strip.appendChild(b);
    });
    pr.appendChild(strip);
    var last = list.length ? list[list.length - 1] : null, nextT = last ? last.t + stBpb() : 0;
    pr.appendChild(sEl("h4", "", last ? "What usually comes after " + stChordName(last) : "Start with one of these"));
    var sg = sEl("div", "row");
    stSuggestNext(last, P.key, P.scale).forEach(function (c) {
      var b = sEl("button", "chip", c.roman + "  " + stChordName(c)); b.onclick = function () { if (nextT >= P.bars * stBpb()) { P.bars = Math.min(128, P.bars + 1); sSize(); } stPush(); stChords().push({ t: nextT, root: c.root, q: c.q }); stChanged(); sPanel(); sNeed(); }; sg.appendChild(b);
    });
    pr.appendChild(sg);
    var r3 = sEl("div", "row"), clr = sEl("button", "chip small", "Clear chords"); clr.onclick = function () { stPush(); stChords().length = 0; stChanged(); sPanel(); }; r3.appendChild(clr); pr.appendChild(r3);
    box.appendChild(pr);
    var g = sEl("div", "st-tools"); g.appendChild(sEl("h4", "", "Play the chords on the selected track"));
    if (!t || t.kind === "audio" || t.kind === "drums") g.appendChild(sEl("p", "st-hint", "Select a piano, guitar, bass or synth track first."));
    else {
      var bass = stIsBassKind(t.kind), styles = bass ? ST_BSTYLES : ST_CSTYLES;
      g.appendChild(sEl("p", "st-hint", "Fills " + t.name + " with notes that follow your chords. It replaces what is on that track, and Undo brings it back."));
      var gr = sEl("div", "row");
      styles.forEach(function (x) { var b = sEl("button", "chip", x[1]); b.onclick = function () { if (!stChords().length) { sToast("Add some chords first."); return; } stPush(); var n = stGenerate(t, x[0]); stChanged(); sNeed(); sToast("Added " + n + " notes to " + t.name); }; gr.appendChild(b); });
      g.appendChild(gr);
      var ar = sEl("div", "st-tools"); ar.appendChild(sEl("h4", "", "Arpeggiator"));
      ar.appendChild(sEl("p", "st-hint", "Turns every chord on this track into a run of single notes."));
      var o = SU.arp || (SU.arp = { rate: 0.5, pat: "up", oct: 1, gate: 0.9 }), r4 = sEl("div", "row");
      var rs = sEl("select"); [[1, "Quarter notes"], [0.5, "Eighths"], [0.25, "Sixteenths"], [1 / 3, "Triplets"]].forEach(function (x) { var op = sEl("option", "", x[1]); op.value = x[0]; rs.appendChild(op); }); rs.value = String(o.rate); rs.onchange = function () { o.rate = Number(rs.value); };
      var pt = sEl("select"); [["up", "Up"], ["down", "Down"], ["updown", "Up and down"], ["random", "Random"]].forEach(function (x) { var op = sEl("option", "", x[1]); op.value = x[0]; pt.appendChild(op); }); pt.value = o.pat; pt.onchange = function () { o.pat = pt.value; };
      var oc = sEl("select"); [[1, "1 octave"], [2, "2 octaves"], [3, "3 octaves"]].forEach(function (x) { var op = sEl("option", "", x[1]); op.value = x[0]; oc.appendChild(op); }); oc.value = o.oct; oc.onchange = function () { o.oct = Number(oc.value); };
      r4.appendChild(rs); r4.appendChild(pt); r4.appendChild(oc);
      var go = sEl("button", "cta", "Arpeggiate"); go.onclick = function () { stPush(); var n = stArpeggiate(t, o); stChanged(); sNeed(); sToast(n ? "Arpeggiated " + n + " chords" : "No chords found on this track. Play or generate chords first."); };
      r4.appendChild(go); ar.appendChild(r4); g.appendChild(ar);
    }
    box.appendChild(g);
    var f = sEl("div", "st-tools"); f.appendChild(sEl("h4", "", "Feel"));
    if (!t || t.kind === "audio") f.appendChild(sEl("p", "st-hint", "Select a track with notes."));
    else {
      f.appendChild(sEl("p", "st-hint", "Swing makes the off-beat eighths lazy and bouncy. Humanize adds the small timing and loudness slips of a real player."));
      var sw = 0.5, hu = 0.5;
      f.appendChild(sSlider("Swing", 50, 0, 100, 1, function (v) { sw = v / 100; }, function (v) { return v + "%"; }));
      var b1 = sEl("button", "chip", "Apply swing"); b1.onclick = function () { stPush(); var n = stSwing(t, sw); stChanged(); sNeed(); sToast(n + " notes swung"); };
      f.appendChild(b1);
      f.appendChild(sSlider("Humanize", 50, 0, 100, 1, function (v) { hu = v / 100; }, function (v) { return v + "%"; }));
      var b2 = sEl("button", "chip", "Apply humanize"); b2.onclick = function () { stPush(); stHumanize(t, hu); stChanged(); sNeed(); sToast("Humanized " + t.name); };
      f.appendChild(b2);
    }
    box.appendChild(f); p.appendChild(box);
  }

  /* ---------- loops: drum grooves, riffs and sound effects dropped in at the playhead ---------- */
  function sLoopStart() { return Math.floor(ST.pos / stBpb() + 1e-6) * stBpb(); }
  function sEnsureBars(end) { var need = Math.ceil(end / stBpb()); if (need > ST.proj.bars) { ST.proj.bars = Math.min(128, need); sSize(); } }
  function sLoops(p) {
    var box = sEl("div", "st-clip"), P = ST.proj, bars = SU.loopBars || (SU.loopBars = 2);
    var h = sEl("div", "st-tools"); h.appendChild(sEl("h4", "", "Where it goes"));
    h.appendChild(sEl("p", "st-hint", "Loops land at the start of the bar the playhead is in, on a new track, so you can move, mute or delete them freely."));
    var br = sEl("select"); [1, 2, 4, 8].forEach(function (n) { var o = sEl("option", "", n + (n === 1 ? " bar" : " bars")); o.value = n; br.appendChild(o); }); br.value = bars; br.onchange = function () { SU.loopBars = Number(br.value); };
    var lb = sEl("label", "st-f", "Length of a drum loop"); lb.appendChild(br); h.appendChild(lb); box.appendChild(h);
    var d = sEl("div", "st-tools"); d.appendChild(sEl("h4", "", "Drum grooves")); var dr = sEl("div", "row");
    stDrumStyles().forEach(function (s) { var b = sEl("button", "chip", s.name || s.id); b.onclick = function () { var st0 = sLoopStart(), n = Math.max(1, Math.min(8, SU.loopBars)); stPush(); stEnsure(); var t = stNewTrack("drums"); t.name = (s.name || s.id) + " loop"; t.notes = stDrumLoop(s.id, n, st0); ST.proj.tracks.push(t); ST.sel = t.id; sEnsureBars(st0 + n * 4); stRebuild(); sHeads(); sSize(); sNeed(); sPanel(); stChanged(); sToast("Added " + t.name); }; sPair(dr, b, function () { sPrevNotes("drums", stDrumLoop(s.id, 1, 0)); }); });
    d.appendChild(dr); box.appendChild(d);
    var find = sEl("input", "st-find"); find.type = "search"; find.placeholder = "Search sounds"; find.setAttribute("aria-label", "Search sounds");
    find.oninput = function () { var q = find.value.trim().toLowerCase(); box.querySelectorAll(".st-pair").forEach(function (c) { c.hidden = c.textContent.toLowerCase().indexOf(q) < 0; }); };
    box.insertBefore(find, box.firstChild);
    var rf = sEl("div", "st-tools"); rf.appendChild(sEl("h4", "", "Melody riffs in " + ST_NOTE[P.key] + " " + P.scale));
    rf.appendChild(sEl("p", "st-hint", "Original riffs written by scale degree, so they always fit your key. Try them on a lead, pluck or piano."));
    var rr = sEl("div", "row");
    ST_RIFFS.forEach(function (r, i) { var b = sEl("button", "chip", r.n); b.onclick = function () { var st0 = sLoopStart(); stPush(); stEnsure(); var k = SU.riffKind || "lead", t = stNewTrack(k); t.name = r.n; t.notes = stRiff(i, st0, P.key, P.scale); ST.proj.tracks.push(t); ST.sel = t.id; sEnsureBars(st0 + r.bars * 4); stRebuild(); sHeads(); sSize(); sNeed(); sPanel(); stChanged(); sToast("Added " + r.n); }; sPair(rr, b, function () { sPrevNotes(SU.riffKind || "lead", stRiff(i, 0, P.key, P.scale)); }); });
    var ks = sEl("select"); [["lead", "on a synth lead"], ["pluck", "on a marimba"], ["piano", "on a piano"], ["guitar", "on a guitar"], ["organ", "on an organ"]].forEach(function (x) { var o = sEl("option", "", x[1]); o.value = x[0]; ks.appendChild(o); }); ks.value = SU.riffKind || "lead"; ks.onchange = function () { SU.riffKind = ks.value; };
    rf.appendChild(ks); rf.appendChild(rr); box.appendChild(rf);
    var fx = sEl("div", "st-tools"); fx.appendChild(sEl("h4", "", "Sound effects"));
    fx.appendChild(sEl("p", "st-hint", "Made inside the app, no downloads and no copyright worries. Risers and snare rolls build into a drop; impacts mark it."));
    var fr = sEl("div", "row"), lens = { riser: 8, downlifter: 4, impact: 4, snareroll: 4, vinyl: 16 };
    ST_SFX.forEach(function (x) { var b = sEl("button", "chip", x[1]); b.onclick = function () { var st0 = sLoopStart(), beats = lens[x[0]]; stEnsure(); initAudio(); var buf = stSfxBuffer(x[0], beats), id = stId(); ST.abuf[id] = buf; stPush(); var t = stNewTrack("audio"); t.name = x[1].split(" (")[0]; t.clips.push({ id: stId(), buf: id, start: st0, off: 0, dur: buf.duration, gain: 1 }); ST.proj.tracks.push(t); ST.sel = t.id; sEnsureBars(st0 + beats); stRebuild(); sHeads(); sSize(); sNeed(); sPanel(); stChanged(); sToast("Added " + t.name); }; sPair(fr, b, function () { sPrev(function (out) { var n = ctx.createBufferSource(); n.buffer = stSfxBuffer(x[0], lens[x[0]]); n.connect(out); n.start(); }); }); });
    fx.appendChild(fr); box.appendChild(fx); sInstruments(box); p.appendChild(box);
  }

  /* ---------- export: MP3, stems, song files ---------- */
  function sSafeName() { return (ST.proj.name || "song").replace(/[^\w\- ]+/g, "") || "song"; }
  function sExportMp3() {
    stStop(); sToast("Rendering your song...");
    stRender().then(function (b) { sToast("Making the MP3..."); return stEncodeMp3(b, 192, function (f) { if (f > 0.99) sToast("Finishing..."); }); })
      .then(function (blob) { sDownload(blob, sSafeName() + ".mp3"); sToast("Saved " + sSafeName() + ".mp3"); })
      .catch(function (e) { sToast(e && e.message ? e.message : "Could not make the MP3."); });
  }
  function sExportStems() {
    stStop(); sToast("Rendering each track...");
    stRenderStems(function (i, n, name) { sToast("Track " + i + " of " + n + ": " + name); }).then(function (all) {
      var used = {};
      return Promise.all(all.map(function (x, i) { var nm = (x.name || "track").replace(/[^\w\- ]+/g, "") || "track"; if (used[nm]) nm += " " + (i + 1); used[nm] = 1; return stEncodeWav(x.buf).arrayBuffer().then(function (ab) { return { name: nm + ".wav", data: new Uint8Array(ab) }; }); }));
    }).then(function (files) { sDownload(stZip(files), sSafeName() + " stems.zip"); sToast("Saved " + files.length + " stems"); })
      .catch(function () { sToast("Could not make the stems."); });
  }
  function sExportProject() {
    stSave().then(function () { sDownload(stProjectBlob(), sSafeName() + ".yobeatstudio"); sToast("Saved a backup of " + ST.proj.name); }).catch(function () { sToast("Could not save the file."); });
  }
  function sImportProject() {
    var inp = sEl("input"); inp.type = "file"; inp.accept = ".yobeatstudio,.zip";
    inp.onchange = function () {
      var f = inp.files[0]; if (!f) return;
      f.arrayBuffer().then(function (ab) {
        var r = stProjectFromBuffer(ab), proj = r.project; proj.id = stId(); stStop(); stEnsure();
        return stSave().then(function () { ST.abuf = r.buffers; ST.proj = proj; ST.sel = proj.tracks.length ? proj.tracks[0].id : null; ST.undo = []; ST.redo = []; ST.pos = 0; stRebuild(); stChanged(); try { localStorage.setItem("yobeat-studio-last", proj.id); } catch (e) {} stEmit("load"); sToast("Opened " + proj.name); });
      }).catch(function (e) { sToast(e && e.message ? e.message : "That file could not be opened."); });
    };
    inp.click();
  }
  function sExportMenu(ev) {
    sMenu(ev.target, [["Save as audio file (WAV)", sExportWav], ["Save as MP3", sExportMp3], ["Save every track separately (stems)", sExportStems], ["Save notes as MIDI file", sExportMidi], ["Back up this song to a file", sExportProject], ["Open a song file...", sImportProject]]);
  }
  function sDownload(blob, name) {
    var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  }
  function sExportWav() {
    stStop(); sToast("Rendering your song...");
    stRender().then(function (b) { sDownload(stEncodeWav(b), (ST.proj.name || "song").replace(/[^\w\- ]+/g, "") + ".wav"); sToast("Saved " + ST.proj.name + ".wav"); }).catch(function () { sToast("Could not render this song."); });
  }
  function sExportMidi() {
    var ppq = 480, tracks = [];
    function vlq(n) { var b = [n & 0x7f]; while ((n >>= 7)) b.unshift((n & 0x7f) | 0x80); return b; }
    function chunk(id, data) { var l = data.length; return [].concat(id.split("").map(function (c) { return c.charCodeAt(0); }), [l >>> 24, (l >> 16) & 255, (l >> 8) & 255, l & 255], data); }
    var us = Math.round(60000000 / ST.proj.bpm), meta = [0, 0xff, 0x51, 3, (us >> 16) & 255, (us >> 8) & 255, us & 255, 0, 0xff, 0x58, 4, stSig()[0], Math.log2(stSig()[1]), 24, 8, 0, 0xff, 0x2f, 0];
    tracks.push(chunk("MTrk", meta));
    ST.proj.tracks.filter(function (t) { return t.kind !== "audio"; }).forEach(function (t, ti) {
      var ev = []; t.notes.forEach(function (n) { var m = t.kind === "drums" ? [36, 38, 42, 46, 45, 49, 39, 70][n.m] : n.m, v = Math.round(30 + 97 * (n.v == null ? 0.8 : n.v)); ev.push([Math.round(n.t * ppq), 1, m, v], [Math.round((n.t + n.d) * ppq), 0, m, 0]); });
      ev.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
      var data = [0, 0xff, 0x03, Math.min(t.name.length, 30)].concat(t.name.slice(0, 30).split("").map(function (c) { return c.charCodeAt(0) & 127; })), last = 0, chn = t.kind === "drums" ? 9 : Math.min(ti, 8);
      ev.forEach(function (e) { data = data.concat(vlq(e[0] - last), [(e[1] ? 0x90 : 0x80) | chn, e[2], e[3]]); last = e[0]; });
      data = data.concat([0, 0xff, 0x2f, 0]); tracks.push(chunk("MTrk", data));
    });
    var head = chunk("MThd", [0, 1, 0, tracks.length, ppq >> 8, ppq & 255]), all = head.concat.apply(head, tracks);
    sDownload(new Blob([new Uint8Array(all)], { type: "audio/midi" }), (ST.proj.name || "song").replace(/[^\w\- ]+/g, "") + ".mid"); sToast("Saved the MIDI file");
  }
