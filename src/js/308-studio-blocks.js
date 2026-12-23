  /* ---------- music blocks: movable sections on instrument tracks ----------
     Notes keep their absolute times (playback and export are unchanged). A block is a span of beats
     that owns the notes starting inside it. Songs saved without blocks get them when first drawn. */
  function stInBlock(n, b) { return n.t >= b.start - 1e-6 && n.t < b.start + b.len - 1e-6; }
  function stBlockNotes(t, b) { return t.notes.filter(function (n) { return stInBlock(n, b); }); }
  function stBlockFree(t, start, len, except) {
    return start >= 0 && !(t.blocks || []).some(function (b) { return b !== except && start < b.start + b.len - 1e-6 && start + len > b.start + 1e-6; });
  }
  /* cover any loose notes: whole bars, at most four bars to a new block */
  function stBlocks(t) {
    var list = t.blocks || (t.blocks = []);
    t.notes.filter(function (n) { return !list.some(function (b) { return stInBlock(n, b); }); })
      .sort(function (a, b) { return a.t - b.t; })
      .forEach(function (n) {
        var bar = Math.max(0, Math.floor(n.t / stBpb()) * stBpb()), last = list.filter(function (b) { return stInBlock(n, b); })[0];
        if (last) return;
        var prev = list.filter(function (b) { return b.auto && b.start <= bar && bar < b.start + 4 * stBpb() && b.start + b.len >= bar; })[0];
        if (prev && stBlockFree(t, prev.start, bar + stBpb() - prev.start, prev)) { prev.len = bar + stBpb() - prev.start; return; }
        var start = bar, end = bar + stBpb();
        list.forEach(function (b) { if (b.start + b.len <= n.t + 1e-6) start = Math.max(start, b.start + b.len); else if (b.start > n.t) end = Math.min(end, b.start); });
        list.push({ id: stId(), start: start, len: end - start, auto: true });
      });
    return list;
  }
  function stBlockMove(t, b, start) {
    if (start === b.start || !stBlockFree(t, start, b.len, b)) return false;
    var d = start - b.start;
    stBlockNotes(t, b).forEach(function (n) { n.t += d; });
    b.start = start; delete b.auto; return true;
  }
  function stBlockCopy(t, b) {
    var at = b.start + b.len;
    while (!stBlockFree(t, at, b.len)) at += stBpb();
    if (Math.ceil((at + b.len) / stBpb()) > 128) return null;
    var notes = stBlockNotes(t, b).map(function (n) { return { id: stId(), m: n.m, t: n.t + at - b.start, d: n.d, v: n.v }; });
    var c = { id: stId(), start: at, len: b.len };
    delete b.auto; t.blocks.push(c); t.notes = t.notes.concat(notes);
    ST.proj.bars = Math.max(ST.proj.bars, Math.ceil((at + b.len) / stBpb()));
    return c;
  }
  function stBlockSplit(t, b, at) {
    if (at <= b.start || at >= b.start + b.len) return null;
    var c = { id: stId(), start: at, len: b.start + b.len - at };
    b.len = at - b.start; delete b.auto; t.blocks.push(c); return c;
  }
  function stBlockDelete(t, b) {
    t.notes = t.notes.filter(function (n) { return !stInBlock(n, b); });
    t.blocks.splice(t.blocks.indexOf(b), 1);
  }
  function sBlockSel() {
    var t = ST.proj && stTrack(ST.sel);
    return t && t.kind !== "audio" ? (t.blocks || []).filter(function (b) { return b.id === SU.selBlk; })[0] || null : null;
  }
  function sBlockDo(what) {
    var t = stTrack(ST.sel), b = sBlockSel(); if (!b) return;
    var before = stSnap(), ok = true;
    if (what === "copy") { var c = stBlockCopy(t, b); ok = !!c; if (c) SU.selBlk = c.id; }
    else if (what === "split") { ok = !!stBlockSplit(t, b, Math.round(stPosNow())); if (!ok) sToast("Move the playhead inside the block first."); }
    else { stBlockDelete(t, b); SU.selBlk = null; }
    if (ok) stCommit(before);
    sSize(); sPanel(); sNeed();
  }
  function sBlockBar() {
    var bar = sQ(".st-blockbar"); bar.hidden = !sBlockSel(); bar.innerHTML = "";
    bar.appendChild(sEl("b", "", "Block"));
    [["Repeat", "copy"], ["Split at playhead", "split"], ["Delete block", "del"]].forEach(function (x) {
      var btn = sEl("button", "stb sm wd", x[0]); btn.setAttribute("data-blk", x[1]); btn.onclick = function () { sBlockDo(x[1]); }; bar.appendChild(btn);
    });
  }
