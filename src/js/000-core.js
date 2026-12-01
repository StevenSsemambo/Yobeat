  /* ---------- Core: shared constants and the small saved play state ---------- */
  var NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  var SCALES = { major: { name: "Major", per: 7, iv: [0, 2, 4, 5, 7, 9, 11, 12] } };
  var INSTS = { keys: [["piano", "Piano"], ["keys", "E-piano"], ["guitar", "Guitar"]] };
  function pickInst(v) {
    return INSTS.keys.some(function (x) { return x[0] === v; }) ? v : "piano";
  }

  /* state.inst.keys: the sound used for playing. state.root and scale drive the "key guide" on the stage (C major). */
  var state = { inst: { keys: "piano" }, master: 0.85, vol: { keys: 0.85 }, root: 0, scale: "major" };
  var STATE_KEY = "yobeat-play";
  function save() {
    try { localStorage.setItem(STATE_KEY, JSON.stringify({ inst: state.inst.keys, master: state.master })); } catch (e) {}
  }
  function load() {
    try {
      var s = JSON.parse(localStorage.getItem(STATE_KEY) || "null");
      if (!s) return;
      state.inst.keys = pickInst(s.inst);
      if (typeof s.master === "number" && s.master >= 0.1 && s.master <= 1) state.master = s.master;
    } catch (e) {}
  }
