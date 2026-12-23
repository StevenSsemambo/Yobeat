  /* ---------- sections: a range of whole bars across every track ----------
     Everything is cut at the range edges, then positions (in beats) are re-mapped:
     notes, blocks, recordings, chords and automation all travel together. */
  function stSectionCut(x) {
    if (x <= 0) return;
    ST.proj.tracks.forEach(function (t) {
      if (t.kind === "audio") t.clips.slice().forEach(function (c) { stSplitClip(t, c, x); });
      else {
        t.notes.forEach(function (n) { if (n.t < x && n.t > x - 0.1) n.t = x; }); /* a slightly early (humanized) note stays with its bar */
        stBlocks(t).slice().forEach(function (b) { stBlockSplit(t, b, x); });
      }
      Object.keys(t.auto || {}).forEach(function (k) {
        var pts = t.auto[k]; if (!pts || !pts.length) return;
        var v = stAutoVal(pts, x, 0), before = stAutoVal(pts, x - 0.001, 0);
        t.auto[k] = pts.filter(function (q) { return Math.abs(q.t - x) > 0.002; }).concat([{ t: x - 0.001, v: before }, { t: x, v: v }]).sort(function (p, q) { return p.t - q.t; });
      });
    });
    var ch = stChords(), last = null;
    ch.forEach(function (c) { if (c.t <= x && (!last || c.t > last.t)) last = c; });
    if (last && last.t < x) ch.push({ t: x, root: last.root, q: last.q });
  }
  /* op: "copy" (insert a repeat after), "del" (remove and close the gap), "left" / "right" (swap with the neighbour) */
  function stSection(op, a, b) {
    var L = b - a, end = ST.proj.bars * stBpb();
    if (op === "left" && a < L) return null;
    if (op === "right" && b >= end) return null;
    if (op === "copy" && (end + L) / stBpb() > 128) return null;
    stSectionCut(a); stSectionCut(b);
    if (op === "left") stSectionCut(a - L);
    if (op === "right") stSectionCut(b + L);
    function map(p) {
      var inside = p >= a && p < b;
      if (op === "copy") return inside ? [p, p + L] : [p >= b ? p + L : p];
      if (op === "del") return inside ? [] : [p >= b ? p - L : p];
      if (op === "left") return [inside ? p - L : p >= a - L && p < a ? p + L : p];
      return [inside ? p + L : p >= b && p < b + L ? p - L : p];
    }
    function remap(list, key) {
      var out = [];
      (list || []).forEach(function (o) {
        map(o[key]).forEach(function (p, i) {
          var c = i ? Object.assign({}, o) : o; if (i && c.id) c.id = stId();
          c[key] = p; out.push(c);
        });
      });
      return out.sort(function (x, y) { return x[key] - y[key]; });
    }
    ST.proj.tracks.forEach(function (t) {
      t.notes = remap(t.notes, "t"); t.clips = remap(t.clips, "start");
      if (t.blocks) t.blocks = remap(t.blocks, "start");
      Object.keys(t.auto || {}).forEach(function (k) { t.auto[k] = remap(t.auto[k], "t"); });
    });
    ST.proj.chords = remap(stChords(), "t");
    ST.proj.marks = remap(ST.proj.marks, "t");
    if (op === "copy") ST.proj.bars += L / stBpb();
    if (op === "del") ST.proj.bars = Math.max(1, ST.proj.bars - L / stBpb());
    if (op === "right") ST.proj.bars = Math.max(ST.proj.bars, (b + L) / stBpb());
    return op === "copy" ? [b, b + L] : op === "left" ? [a - L, a] : op === "right" ? [a + L, b + L] : [];
  }
  function sSectionDo(op) {
    if (!SU.sec) { sToast("Drag along the bar numbers to choose bars first."); return; }
    if (ST.rec) return;
    if (ST.playing) stStop(true);
    var before = stSnap(), r = stSection(op, SU.sec[0], SU.sec[1]);
    if (!r) { sToast(op === "copy" ? "The song is at its longest." : "There is nothing on that side to swap with."); return; }
    stCommit(before);
    SU.sec = r.length ? r : null; SU.selBlk = null; SU.selClip = null; SU.selNotes = {};
    ST.pos = Math.min(ST.pos, ST.proj.bars * stBpb()); stRebuild(); sSize(); sPanel(); sSectionBar(); sNeed();
  }
  function sSectionBar() {
    var bar = sQ(".st-secbar");
    bar.hidden = !SU.secOn;
    var btn = sQ(".st-secbtn"); if (btn) btn.setAttribute("aria-pressed", SU.secOn ? "true" : "false");
    bar.querySelector("b").textContent = !SU.sec ? "Drag along the bar numbers" : SU.sec[1] - SU.sec[0] === stBpb() ? "Bar " + (SU.sec[0] / stBpb() + 1) : "Bars " + (SU.sec[0] / stBpb() + 1) + "\u2013" + SU.sec[1] / stBpb();
  }
  function sSectionToggle() { SU.secOn = !SU.secOn; SU.sec = null; sSectionBar(); sSize(); sNeed(); }
  function sSectionBuild() {
    var bar = sEl("div", "st-secbar"); bar.hidden = true; bar.appendChild(sEl("b", ""));
    [["Repeat", "copy"], ["\u2190 Earlier", "left"], ["Later \u2192", "right"], ["Delete bars", "del"], ["Done", "done"]].forEach(function (x) {
      var b = sEl("button", "stb sm wd", x[0]); b.setAttribute("data-sec", x[1]);
      b.onclick = function () { if (x[1] === "done") sSectionToggle(); else sSectionDo(x[1]); }; bar.appendChild(b);
    });
    var sel = sEl("select"); sel.setAttribute("aria-label", "Name this section");
    ["Name\u2026", "Intro", "Verse", "Chorus", "Bridge", "Outro", "No name"].forEach(function (n) { var o = sEl("option", "", n); o.value = n; sel.appendChild(o); });
    sel.onchange = function () {
      var n = sel.value; sel.selectedIndex = 0;
      if (!SU.sec) { sToast("Drag along the bar numbers to choose bars first."); return; }
      stPush(); ST.proj.marks = (ST.proj.marks || []).filter(function (m) { return m.t !== SU.sec[0]; });
      if (n !== "No name") ST.proj.marks.push({ t: SU.sec[0], name: n });
      stChanged(); sNeed();
    };
    bar.insertBefore(sel, bar.children[1]);
    SU.el.insertBefore(bar, sQ(".st-tabs"));
  }
