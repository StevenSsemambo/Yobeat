  /* ---------- Saved lessons: kept on the device so practice works with no internet ---------- */
  var LIB = { items: {}, db: null, ok: false };
  function libInit(done) {
    try {
      var raw = JSON.parse(localStorage.getItem("yobeat-lib") || "{}");
      if (raw && typeof raw === "object") LIB.items = raw;
    } catch (e) {}
    if (!window.indexedDB) { done && done(); return; }
    var req;
    try { req = indexedDB.open("yobeat", 1); } catch (e) { done && done(); return; }
    req.onupgradeneeded = function () { req.result.createObjectStore("lessons", { keyPath: "id" }); };
    req.onerror = function () { done && done(); };
    req.onsuccess = function () {
      LIB.db = req.result; LIB.ok = true;
      try {
        var all = LIB.db.transaction("lessons").objectStore("lessons").getAll();
        all.onsuccess = function () {
          all.result.forEach(function (it) { LIB.items[it.id] = it; });
          done && done();
        };
        all.onerror = function () { done && done(); };
      } catch (e) { done && done(); }
    };
  }
  function libFallbackSave() { try { localStorage.setItem("yobeat-lib", JSON.stringify(LIB.items)); } catch (e) {} }
  function libPut(skillId, lesson) {
    var it = { id: skillId, inst: lesson.inst, title: lesson.title, savedAt: Date.now(), lesson: lesson };
    LIB.items[skillId] = it;
    if (LIB.db) { try { LIB.db.transaction("lessons", "readwrite").objectStore("lessons").put(it); } catch (e) { libFallbackSave(); } }
    else libFallbackSave();
  }
  function libDel(skillId) {
    delete LIB.items[skillId];
    if (LIB.db) { try { LIB.db.transaction("lessons", "readwrite").objectStore("lessons").delete(skillId); } catch (e) { libFallbackSave(); } }
    else libFallbackSave();
  }
  function libGet(skillId) { return LIB.items[skillId] ? LIB.items[skillId].lesson : null; }
  function libAll() { return Object.keys(LIB.items).map(function (k) { return LIB.items[k]; }).sort(function (a, b) { return b.savedAt - a.savedAt; }); }

