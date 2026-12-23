  /* ---------- time signature: a bar is stBpb() quarter-note beats long ----------
     Only signatures whose bar is a whole number of beats are offered (7/8 and 9/8 are not). */
  var ST_SIGS = [[2, 4], [3, 4], [4, 4], [5, 4], [6, 4], [7, 4], [6, 8], [12, 8]];
  function stSig() { return (ST.proj && ST.proj.sig) || [4, 4]; }
  function stBpb() { var s = stSig(); return s[0] * 4 / s[1]; }
  function stClickStep() { return stSig()[1] === 8 ? 1.5 : 1; } /* 6/8 and 12/8 are felt in dotted quarters */
  function stOnBar(b) { var p = b % stBpb(); return Math.abs(p) < 1e-6 || Math.abs(p - stBpb()) < 1e-6; }
  function sSigBuild() {
    var sel = sQ("#st-sig"); if (sel.options.length) return;
    ST_SIGS.forEach(function (s) { var o = sEl("option", "", s[0] + "/" + s[1]); o.value = s.join("/"); sel.appendChild(o); });
    sel.onchange = function () {
      var s = sel.value.split("/").map(Number), old = stBpb(); if (ST.rec) { sel.value = stSig().join("/"); return; }
      if (ST.playing) stStop(true);
      stPush(); ST.proj.sig = s; ST.proj.marks = ST.proj.marks || [];
      var beats = Math.round(ST.proj.bars * old); ST.proj.bars = Math.max(1, Math.min(128, Math.ceil(beats / stBpb()))); /* the song keeps its length */
      SU.sec = null; stChanged(); stRebuild(); sSize(); sPanel(); sSectionBar(); sNeed();
      sToast("Now in " + s[0] + "/" + s[1] + ". Notes stay on their beats and the bar lines move.");
    };
  }
  function sSigShow() { sQ("#st-sig").value = stSig().join("/"); }
