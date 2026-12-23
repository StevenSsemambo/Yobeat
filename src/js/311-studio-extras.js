  /* ---------- step sequencer, sound previews and mixer knobs ---------- */
  function sDrumMode() { return SU.drum || (SU.drum = window.innerWidth <= 640 ? "steps" : "grid"); }
  function sDrumSwitch(p) {
    var row = sEl("div", "st-modes");
    ["steps", "grid"].forEach(function (m) {
      var b = sEl("button", "stb sm wd", m === "steps" ? "Steps" : "Grid"); b.setAttribute("aria-pressed", sDrumMode() === m ? "true" : "false");
      b.onclick = function () { SU.drum = m; sPanel(); }; row.appendChild(b);
    });
    p.appendChild(row); return row;
  }
  function sSteps(p, t) {
    var cols = window.innerWidth <= 640 ? 8 : 16, len = cols * 0.25, pages = Math.ceil(ST.proj.bars * stBpb() / len);
    var page = SU.step = Math.max(0, Math.min(pages - 1, SU.step || 0)), from = page * len, row = sDrumSwitch(p);
    [["\u2039", -1], ["\u203a", 1]].forEach(function (x, i) {
      var b = sEl("button", "stb sm", x[0]); b.setAttribute("aria-label", i ? "Next steps" : "Earlier steps"); b.onclick = function () { SU.step += x[1]; sPanel(); }; row.appendChild(b);
    });
    row.appendChild(sEl("span", "", "Bar " + (Math.floor(from / stBpb()) + 1) + (len < stBpb() ? ", beats " + (from % stBpb() + 1) + "\u2013" + (from % stBpb() + len) : "")));
    var grid = sEl("div", "st-steps"); grid.style.setProperty("--cols", cols);
    ST_DRUM.forEach(function (name, lane) {
      grid.appendChild(sEl("span", "", name));
      for (var i = 0; i < cols; i++) (function (at) {
        function hits() { return t.notes.filter(function (n) { return n.m === lane && Math.abs(n.t - at) < 0.12; }); }
        var b = sEl("button", Math.floor(at) % 2 ? "alt" : ""); b.setAttribute("aria-label", name + " at beat " + (at + 1)); b.setAttribute("aria-pressed", hits().length ? "true" : "false");
        b.onclick = function () {
          var h = hits(); stPush();
          if (h.length) t.notes = t.notes.filter(function (n) { return h.indexOf(n) < 0; });
          else { t.notes.push({ id: stId(), m: lane, t: at, d: 0.25, v: 0.8 }); sPrevNotes("drums", [{ m: lane, t: 0, d: 0.25, v: 0.8 }]); }
          b.setAttribute("aria-pressed", h.length ? "false" : "true"); stChanged(); sNeed();
        };
        grid.appendChild(b);
      })(from + i * 0.25);
    });
    p.appendChild(grid);
  }
  /* previews play through their own gain, so starting one silences the last */
  function sPrev(play) {
    stEnsure(); initAudio();
    if (SU.pv) SU.pv.disconnect();
    SU.pv = ctx.createGain(); SU.pv.gain.value = 0.8; SU.pv.connect(ctx.destination); play(SU.pv);
  }
  function sPrevNotes(kind, notes, track) {
    sPrev(function (out) {
      var t0 = ctx.currentTime + 0.05, spb = stSpb();
      notes.forEach(function (n) { stPlayNote(track || { kind: kind }, n, t0 + n.t * spb, { in: out }); });
    });
  }
  function sPair(row, chip, play) {
    var w = sEl("span", "st-pair"), b = sEl("button", "st-pv", "\u25b6"); b.setAttribute("aria-label", "Preview " + chip.textContent);
    b.onclick = play; w.appendChild(b); w.appendChild(chip); row.appendChild(w);
  }
  function sInstruments(box) {
    var s = sEl("div", "st-tools"), r = sEl("div", "row"); s.appendChild(sEl("h4", "", "Instruments"));
    Object.keys(ST_KINDS).forEach(function (k) {
      if (k === "audio" || k === "drums" || k === "sampler") return;
      var b = sEl("button", "chip", ST_KINDS[k].n);
      b.onclick = function () { stPush(); var t = stNewTrack(k); ST.proj.tracks.push(t); ST.sel = t.id; stRebuild(); sHeads(); sSize(); sPanel(); stChanged(); sToast("Added " + t.name); };
      var low = k === "bass" || k === "sub" ? 36 : 60;
      sPair(r, b, function () { sPrevNotes(k, [0, 4, 7].map(function (i, n) { return { m: low + i, t: n * 0.5, d: 0.6, v: 0.8 }; })); });
    });
    s.appendChild(r); box.appendChild(s);
  }
  function sKnob(el) {
    var i = el.querySelector("input"), dial = sEl("span", "st-dial");
    function turn() { dial.style.transform = "rotate(" + (-135 + 270 * (i.value - i.min) / (i.max - i.min)) + "deg)"; }
    el.classList.add("st-knob"); el.insertBefore(dial, i); i.addEventListener("input", turn); turn(); return el;
  }
