  /* ---------- Pages: Settings, Help, About, Privacy and Terms ---------- */
  var APP_VERSION = "1.0.0";
  var PG = {};
  function pgEl(tag, cls, text) { return mk(tag, cls || "", text); }
  function pgH(t) { return pgEl("h3", "", t); }
  function pgP(t) { return pgEl("p", "", t); }
  function pgList(items) { var u = pgEl("ul"); items.forEach(function (t) { u.appendChild(pgEl("li", "", t)); }); return u; }
  function pgDetails(q, a) { var d = pgEl("details", "faq"); d.appendChild(pgEl("summary", "", q)); d.appendChild(pgP(a)); return d; }

  PG.settings = { title: "Settings", build: function (b) {
    b.appendChild(pgH("Your name"));
    var nm = pgEl("input", "txt"); nm.id = "st-name"; nm.maxLength = 20; nm.value = STU.name || ""; nm.setAttribute("aria-label", "Your name"); nm.placeholder = "Your name (optional)";
    nm.addEventListener("change", function () { STU.name = nm.value.trim().slice(0, 20); stuSave(); lrnRefresh(); });
    b.appendChild(nm);
    b.appendChild(pgH("Instrument"));
    var seg = pgEl("div", "seg"); seg.setAttribute("role", "group");
    ["piano", "guitar"].forEach(function (i) {
      var x = pgEl("button", "", i === "piano" ? "Piano" : "Guitar"); x.setAttribute("aria-pressed", STU.inst === i ? "true" : "false");
      x.addEventListener("click", function () { STU.inst = i; stuSave(); lrnSel.lv = STU.lv[i] || 1; lrnRefresh(); Array.prototype.forEach.call(seg.children, function (y) { y.setAttribute("aria-pressed", y === x ? "true" : "false"); }); });
      seg.appendChild(x);
    });
    b.appendChild(seg);
    b.appendChild(pgH("Colour theme"));
    var th = pgEl("div", "seg"); th.setAttribute("role", "group");
    THEME_LABELS.forEach(function (l, i) {
      var x = pgEl("button", "", l); x.setAttribute("aria-pressed", themeGet() === i ? "true" : "false");
      x.addEventListener("click", function () { themeSet(i); Array.prototype.forEach.call(th.children, function (y) { y.setAttribute("aria-pressed", y === x ? "true" : "false"); }); });
      th.appendChild(x);
    });
    b.appendChild(th);
    b.appendChild(pgH("Volume"));
    var vol = pgEl("input"); vol.type = "range"; vol.min = "10"; vol.max = "100"; vol.value = String(Math.round(state.master * 100)); vol.setAttribute("aria-label", "Volume");
    vol.addEventListener("input", function () { setMaster(Number(vol.value) / 100); });
    vol.addEventListener("change", function () { initAudio(); lrnVoice(STU.inst); playMidi(60, ctx.currentTime + 0.02, 0.5, 0.8); });
    b.appendChild(vol);
    b.appendChild(pgH("Your data"));
    b.appendChild(pgP("Everything is saved on this device only."));
    var row = pgEl("div", "chips");
    var rl = pgEl("button", "chip", "Delete saved lessons");
    rl.addEventListener("click", function () {
      if (!rl.getAttribute("data-sure")) { rl.setAttribute("data-sure", "1"); rl.textContent = "Tap again to delete them"; return; }
      libAll().forEach(function (it) { libDel(it.id); }); rl.removeAttribute("data-sure"); rl.textContent = "Deleted"; lrnRefresh();
    });
    var rp = pgEl("button", "chip", "Reset my progress");
    rp.addEventListener("click", function () {
      if (!rp.getAttribute("data-sure")) { rp.setAttribute("data-sure", "1"); rp.textContent = "Tap again to reset"; return; }
      lsStars = {}; lsSaveStars(); STU.lv = { piano: 1, guitar: 1 }; STU.mins = 0; STU.streak = 0; STU.last = ""; STU.sessions = 0; STU.mistakes = {}; stuSave();
      lrnSel.lv = 1; rp.removeAttribute("data-sure"); rp.textContent = "Progress reset"; lrnRefresh();
    });
    row.appendChild(rl); row.appendChild(rp); b.appendChild(row);
  } };

  PG.help = { title: "Help and how it works", build: function (b) {
    b.appendChild(pgH("How YoBeat teaches"));
    b.appendChild(pgP("Each lesson starts with playing. Tap Play on an exercise and the instrument lights up where to put your fingers. Read the short note under it only when you need it."));
    b.appendChild(pgDetails("What are Wait for me and Keep time?", "Wait for me pauses until you play the right note, so you can go at your own speed. Keep time plays along at a steady tempo with a count-in and scores your timing from one to three stars."));
    b.appendChild(pgDetails("How do I move up a level?", "Finish the exercises in a skill and the next skill opens. Each level has six skills. You can open any skill at any time."));
    b.appendChild(pgDetails("What does the tutor do?", "The tutor writes extra lessons for any skill, answers questions, and can play or show anything on the instrument. It needs an internet connection. Lessons you save from it work offline."));
    b.appendChild(pgDetails("Does it work offline?", "Yes. After the first visit the built-in lessons, saved lessons, instruments, tuner and metronome work with no internet. Only the tutor chat and new lessons need a connection."));
    b.appendChild(pgDetails("The instrument is too small on my phone", "Turn your phone sideways. The instrument shows more keys or frets and the controls move to the side."));
    b.appendChild(pgDetails("I hear no sound", "Check the volume and that silent mode is off. Browsers start sound only after you tap something, so tap a key once. In Settings you can raise the app volume."));
    b.appendChild(pgDetails("The tuner does not hear my instrument", "Allow the microphone when asked. Play one note at a time in a quiet room and hold it. If you blocked the microphone, allow it again in your browser's site settings."));
    b.appendChild(pgDetails("How do I install it?", "On iPhone: tap Share, then Add to Home Screen. On Android or desktop Chrome: open the browser menu and choose Install app."));
    b.appendChild(pgH("Practice tips"));
    b.appendChild(pgList(["Practise a little every day. Ten minutes beats one long session a week.", "Go slowly first. Speed comes from playing without tension.", "Keep going after a mistake. Keeping the beat matters more than a perfect note."]));
  } };

  PG.about = { title: "About YoBeat", build: function (b) {
    var h = pgEl("div", "about-head"); h.innerHTML = document.querySelector(".brand svg").outerHTML.replace('class="logo"', 'class="about-logo"').replace(/id="b_logo"/g, 'id="b_about"').replace(/url\(#b_logo\)/g, "url(#b_about)");
    var hw = pgEl("div"); hw.appendChild(pgEl("strong", "", "YoBeat")); hw.appendChild(pgEl("small", "", "Version " + APP_VERSION)); h.appendChild(hw);
    b.appendChild(h);
    b.appendChild(pgP("YoBeat takes you from your first note to making your own music on guitar and piano. You learn by playing, with a path of short practical lessons and an AI tutor that explains, shows and plays alongside you."));
    b.appendChild(pgH("What is inside"));
    b.appendChild(pgList(["Eight levels for piano and eight for guitar, from first sounds to writing a song.", "Real-feel piano and guitar with lights that show where to play.", "A tutor that writes lessons for you and answers questions.", "A tuner, a metronome and a chord and scale finder.", "Offline use, so you can practise anywhere."]));
    b.appendChild(pgH("Good to know"));
    b.appendChild(pgP("The piano uses recorded notes of a real grand piano and the other sounds are made in your browser, so they are close to the real instrument. The AI tutor can make mistakes. If something it says does not feel right, ask your teacher or try another source."));
    b.appendChild(pgH("Credits"));
    b.appendChild(pgP("Piano sound: Salamander Grand Piano by Alexander Holm, licensed under Creative Commons Attribution 3.0 (creativecommons.org/licenses/by/3.0). The recordings were shortened and converted for use in this app."));
    b.appendChild(pgP("Guitar sound: classical guitar from the University of Iowa Electronic Music Studios Musical Instrument Samples, prepared as single notes by the Tonejs-Instruments project (Creative Commons Attribution 3.0). The recordings were shortened and converted for use in this app."));
    b.appendChild(pgP("MP3 export in the Studio uses lamejs, a JavaScript port of the LAME encoder, licensed under the GNU Lesser General Public License 3.0 (github.com/zhuker/lamejs). It is loaded only when you save an MP3."));
    b.appendChild(pgP("Drum sounds for the backing beat: Pearl Master Studio drum kit by enoe, licensed under Creative Commons Attribution 3.0. The recordings were shortened and converted for use in this app."));
  } };

  PG.privacy = { title: "Privacy", build: function (b) {
    b.appendChild(pgP("Short version: YoBeat has no accounts, no ads and no tracking. Your progress stays on your device."));
    b.appendChild(pgH("Stored on your device"));
    b.appendChild(pgList(["Your name (if you give one), instrument, level, stars, practice time and saved lessons.", "Settings such as theme and volume."]));
    b.appendChild(pgP("You can remove all of this in Settings, or by clearing the site data in your browser."));
    b.appendChild(pgH("The tutor"));
    b.appendChild(pgP("When you ask the tutor for a lesson or send it a message, YoBeat sends your message, the skill you are on and a short progress summary (first name, instrument, level, streak, what you found hard) to our server. The server forwards it to an AI provider (Groq or Google Gemini) to write the answer. Do not type private information into the chat."));
    b.appendChild(pgH("Microphone"));
    b.appendChild(pgP("The tuner listens through your microphone only while it is on. The sound is analysed on your device and is never recorded or uploaded."));
    b.appendChild(pgH("Fonts"));
    b.appendChild(pgP("The app loads its fonts from Google Fonts the first time it opens online, which lets Google see your network address as for any website. After that the fonts are kept for offline use."));
  } };

  PG.terms = { title: "Terms of use", build: function (b) {
    b.appendChild(pgP("YoBeat is a learning tool. By using it you agree to these simple terms."));
    b.appendChild(pgList(["Use it for your own learning and practice.", "The lessons and the AI tutor give general guidance. They may contain mistakes and are not a replacement for a teacher.", "Stop playing and rest if your hands, wrists or ears hurt. See a doctor for pain or injury.", "Do not misuse the tutor or try to overload it. Requests may be limited to keep it free for everyone.", "The app is provided as it is, without promises that it is always available or error free."]));
    b.appendChild(pgP("These terms may change as the app grows. Continuing to use YoBeat means you accept the latest version."));
  } };

  function pgOpen(id) {
    var p = PG[id]; if (!p) return;
    $id("pg-title").textContent = p.title;
    var b = $id("pg-body"); b.innerHTML = "";
    p.build(b);
    $id("pg-sheet").hidden = false; b.scrollTop = 0;
    document.body.classList.add("sheet-open");
  }
  function pgClose() {
    $id("pg-sheet").hidden = true;
    if ($id("lesson-sheet").hidden && $id("tutor-sheet").hidden) document.body.classList.remove("sheet-open");
  }
  function buildPages() {
    Array.prototype.forEach.call(document.querySelectorAll("[data-page]"), function (b) {
      b.addEventListener("click", function () { pgOpen(b.getAttribute("data-page")); });
    });
    $id("pg-close").addEventListener("click", pgClose);
    document.addEventListener("keydown", function (e) { if (e.code === "Escape" && !$id("pg-sheet").hidden) pgClose(); });
  }
