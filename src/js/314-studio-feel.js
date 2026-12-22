  /* ---------- feel: swing and humanise, applied as the notes are played (the notes themselves never change) ----------
     Swing delays the off-beat sixteenths (100 = a triplet feel). Humanise adds a small, repeatable lateness
     and softness to each note, so it grooves the same way every time you play or export. */
  function stRnd(id, k) {
    var x = k * 7919;
    for (var i = 0; i < String(id).length; i++) x = (Math.imul(x, 31) + String(id).charCodeAt(i)) | 0;
    x ^= x >>> 13; x = Math.imul(x, 0x5bd1e995); x ^= x >>> 15;
    return (x >>> 0) / 4294967296;
  }
  function stFeel(tr, n) {
    var dt = 0, v = n.v;
    if (tr.swing) { var q = (n.t * 4) % 2; if (q > 0.8 && q < 1.2) dt += tr.swing / 100 / 12; }
    if (tr.human) { var h = tr.human / 100; dt += h * 0.03 * stRnd(n.id, 1); v = Math.max(0.05, (v == null ? 0.8 : v) * (1 - h * 0.25 * stRnd(n.id, 2))); }
    return dt || v !== n.v ? { dt: dt, n: Object.assign({}, n, { v: v }) } : { dt: 0, n: n };
  }
  function sFeelBar(p, t) {
    var bar = sEl("div", "st-feel");
    bar.appendChild(sSlider("Swing", t.swing || 0, 0, 100, 5, function (v, fin) { if (fin) stPush(); t.swing = v; stChanged(); }, function (v) { return v ? v + "%" : "Straight"; }));
    bar.appendChild(sSlider("Humanise", t.human || 0, 0, 100, 5, function (v, fin) { if (fin) stPush(); t.human = v; stChanged(); }, function (v) { return v ? v + "%" : "Exact"; }));
    p.appendChild(bar);
  }
