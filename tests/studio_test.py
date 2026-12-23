"""Studio regression checks. Run after `node build.js`:
   pip install playwright && playwright install chromium && python3 tests/studio_test.py"""
import os, subprocess, sys, time
from playwright.sync_api import sync_playwright

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public")
HOOK = """
localStorage.setItem('yobeat-studio-tour','1');
const c = AudioNode.prototype.connect;
AudioNode.prototype.connect = function (d, ...a) { if (this instanceof AnalyserNode && d instanceof AudioDestinationNode) window.__an = this; return c.call(this, d, ...a); };
const input = { onmidimessage: null };
window.__midi = (...d) => input.onmidimessage({ data: d });
navigator.requestMIDIAccess = async () => ({ inputs: new Map([['t', input]]) });
"""
LEVEL = "(()=>{const d=new Float32Array(__an.fftSize);__an.getFloatTimeDomainData(d);return Math.max(...d.map(Math.abs))})()"
failed = []
ONLY = sys.argv[1:]  # e.g. "python3 tests/studio_test.py stretch phone"; no names runs everything
want = lambda name: not ONLY or name in ONLY

def check(name, ok):
    print(("ok   " if ok else "FAIL ") + name)
    if not ok: failed.append(name)

srv = subprocess.Popen([sys.executable, "-m", "http.server", "8799", "-d", ROOT], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
        def studio(w, h, touch=False):
            pg = b.new_page(viewport={"width": w, "height": h}, has_touch=touch)
            errors = []; pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.add_init_script(HOOK); pg.goto("http://localhost:8799"); pg.wait_for_timeout(3000)
            pg.evaluate("document.getElementById('open-studio').click()"); pg.wait_for_timeout(2000)
            return pg, errors

        if want("basics"):
            pgw = b.new_page(viewport={"width": 1366, "height": 768}); pgw.add_init_script(HOOK + "; window.Worker = function () { return { postMessage() {}, terminate() {} }; };")
            pgw.goto("http://localhost:8799"); pgw.wait_for_timeout(2500); pgw.evaluate("document.getElementById('open-studio').click()"); pgw.wait_for_timeout(1500)
            pgw.click("#st-play"); pgw.wait_for_timeout(2500); loud = 0
            for _ in range(25): pgw.wait_for_timeout(120); loud = max(loud, pgw.evaluate(LEVEL))
            check("makes sound even if the worker timer never ticks", loud > 0.01); pgw.click("#st-play"); pgw.close()
            pg, errors = studio(1366, 768)
            colours = pg.eval_on_selector_all(".st-h", "a=>a.map(e=>e.style.getPropertyValue('--tc'))")
            check("starter tracks have different colours", len(set(colours)) == 3)

            pg.click(".st-tabs [data-tab=mixer]")
            vol = lambda: pg.locator(".st-strip input[type=range]").first
            old = vol().input_value(); vol().fill("20")
            check("undo button enables after a slider", pg.is_enabled("#st-undo"))
            pg.click("#st-undo"); pg.wait_for_timeout(300)
            check("undo restores the slider", vol().input_value() == old)
            pg.click("#st-redo"); pg.wait_for_timeout(300)
            check("redo re-applies it", vol().input_value() == "20")

            pg.locator(".st-h .st-kind").nth(2).click()
            pg.click(".st-add"); pg.click("#st-menu >> text=Organ"); pg.click(".st-tabs [data-tab=keys]")
            pg.evaluate("document.activeElement.blur()")
            pg.wait_for_timeout(500)
            pg.keyboard.down("z"); pg.wait_for_timeout(1500)
            check("held organ note still sounds after 1.5 s", pg.evaluate(LEVEL) > 0.01)
            pg.keyboard.up("z"); pg.wait_for_timeout(700)
            check("it stops on release", pg.evaluate(LEVEL) < 0.005)
            pg.evaluate("__midi(0xb0,64,127); __midi(0x90,60,100); __midi(0x80,60,0)"); pg.wait_for_timeout(1200)
            check("sustain pedal holds the note", pg.evaluate(LEVEL) > 0.01)
            pg.evaluate("__midi(0xb0,64,0)"); pg.wait_for_timeout(700)
            check("pedal up releases it", pg.evaluate(LEVEL) < 0.005)

            pg.wait_for_timeout(1650)
            pg.evaluate("""() => { window.__put = IDBObjectStore.prototype.put;
              IDBObjectStore.prototype.put = function (...a) { const r = __put.apply(this, a); this.transaction.abort(); return r; }; }""")
            pg.fill("#st-song", "Full disk"); pg.locator("#st-song").blur(); pg.wait_for_timeout(2300)
            check("failed save is shown", pg.inner_text("#st-proj") == "Not saved!")
            pg.evaluate("() => { IDBObjectStore.prototype.put = __put; }")
            pg.fill("#st-song", "Space again"); pg.locator("#st-song").blur(); pg.wait_for_timeout(2300)
            check("warning clears once saving works", pg.inner_text("#st-proj") == "Songs")
            check("no page errors on desktop", not errors)

        if want("blocks"):
            pg, errors = studio(1366, 768)
            box = pg.locator("#st-cv").bounding_box()
            y = box["y"] + 26 + 70 + 12  # bass track
            x = lambda beat: box["x"] + beat * 48 + 4
            pg.mouse.click(x(2), y)
            check("clicking a block selects it", pg.is_visible(".st-blockbar"))
            pg.click("[data-blk=copy]"); pg.wait_for_timeout(1650)
            def bass():
                return pg.evaluate("""() => new Promise(ok => { indexedDB.open('yobeat-studio').onsuccess = e => {
                  e.target.result.transaction('projects').objectStore('projects').getAll().onsuccess = r => {
                    const t = r.target.result.sort((a, b) => b.saved - a.saved)[0].tracks[1];
                    ok([t.blocks.map(b => b.start).sort((a, b) => a - b), t.notes.length]); }; }; })""")
            check("repeat adds a copy with its notes", bass() == [[0, 16, 32], 36])
            pg.click("#st-undo"); pg.wait_for_timeout(1650)
            check("undo removes the copy", bass() == [[0, 16], 24])
            pg.mouse.move(x(17), y); pg.mouse.down(); pg.mouse.move(x(21), y, steps=4); pg.mouse.up(); pg.wait_for_timeout(1650)
            check("dragging moves a block by a bar", bass() == [[0, 20], 24])
            pg.keyboard.press("Delete"); pg.wait_for_timeout(1650)
            check("delete removes block and notes", bass() == [[0], 12])
            pg.screenshot(path="/tmp/blocks.png")
            check("no page errors with blocks", not errors)

        if want("sections"):
            pg, errors = studio(1366, 768)
            box = pg.locator("#st-cv").bounding_box()
            ruler = lambda bar: (box["x"] + (bar - 1) * 192 + 90, box["y"] + 12)
            def song():
                pg.wait_for_timeout(1650)
                return pg.evaluate("""() => new Promise(ok => { indexedDB.open('yobeat-studio').onsuccess = e => {
                  e.target.result.transaction('projects').objectStore('projects').getAll().onsuccess = r => {
                    const p = r.target.result.sort((a, b) => b.saved - a.saved)[0];
                    ok([p.bars, p.tracks.map(t => t.notes.map(n => [n.t, n.m]).sort((a, b) => a[0] - b[0] || a[1] - b[1]))]); }; }; })""")
            pg.click(".st-secbtn"); pg.mouse.click(*ruler(2))
            start = None
            pg.click("[data-sec=copy]"); copied = song()
            pg.click("#st-undo"); start = song()
            bar = lambda s, i: [[[t - i * 4, m] for t, m in tr if i * 4 <= t < i * 4 + 4] for tr in s[1]]
            check("section repeat adds a bar on every track", copied[0] == start[0] + 1 and bar(copied, 2) == bar(start, 1) and bar(copied, 3) == bar(start, 2))
            pg.mouse.click(*ruler(2)); pg.click("[data-sec=right]"); moved = song()
            check("later swaps with the next bar", bar(moved, 2) == bar(start, 1) and bar(moved, 1) == bar(start, 2))
            pg.click("[data-sec=left]")
            check("earlier puts it back", song() == start)
            pg.click("[data-sec=del]"); cut = song()
            check("delete closes the gap", cut[0] == start[0] - 1 and bar(cut, 1) == bar(start, 2))
            pg.screenshot(path="/tmp/sections.png")
            check("no page errors with sections", not errors)

        if want("recording"):
            pg, errors = studio(1366, 768)
            pg.evaluate("""() => {
              navigator.mediaDevices.getUserMedia = async () => { const c = new AudioContext(), o = c.createOscillator(), d = c.createMediaStreamDestination();
                o.frequency.value = 440; o.connect(d); o.start(); await c.resume(); return d.stream; };
              window.__old = 0; const f = AudioContext.prototype.createScriptProcessor;
              AudioContext.prototype.createScriptProcessor = function (...a) { window.__old++; return f.apply(this, a); }; }""")
            pg.click(".st-add"); pg.click("#st-menu >> text=Audio (voice")
            pg.locator(".st-h").last.locator("[data-a=arm]").click()
            pg.click("#st-rec"); pg.wait_for_timeout(4000)
            pg.evaluate("() => { const end = Date.now() + 1000; while (Date.now() < end) {} }")   # freeze the screen
            pg.wait_for_timeout(1000); pg.click("#st-rec"); pg.wait_for_timeout(2500)
            take = pg.evaluate("""() => new Promise(ok => { indexedDB.open('yobeat-studio').onsuccess = e => {
              e.target.result.transaction('audio').objectStore('audio').getAll().onsuccess = r => {
                const a = r.target.result[0]; if (!a) return ok(null); const d = a.ch[0]; let run = 0, worst = 0;
                for (let i = 2000; i < d.length - 2000; i++) { run = Math.abs(d[i]) < 1e-4 ? run + 1 : 0; worst = Math.max(worst, run); }
                ok({ secs: d.length / a.sr, gap: worst / a.sr }); }; }; })""")
            print("     take:", take)
            check("records on the audio thread", pg.evaluate("window.__old") == 0)
            check("take has the expected length", bool(take) and 2.8 < take["secs"] < 4.5)
            check("no holes when the screen freezes", bool(take) and take["gap"] < 0.005)
            check("no page errors while recording", not errors)

        if want("stretch"):
            pg, errors = studio(1366, 768)
            import math, struct, wave, tempfile
            tone = os.path.join(tempfile.gettempdir(), "tone.wav")
            with wave.open(tone, "wb") as w:
                w.setnchannels(1); w.setsampwidth(2); w.setframerate(44100)
                w.writeframes(b"".join(struct.pack("<h", int(9000 * math.sin(2 * math.pi * 440 * i / 44100))) for i in range(44100 * 4)))
            pg.click(".st-add")
            with pg.expect_file_chooser() as fc: pg.click("#st-menu >> text=Import an audio file")
            fc.value.set_files(tone); pg.wait_for_timeout(2500)
            def clip():
                pg.wait_for_timeout(4000)
                return pg.evaluate("""() => new Promise(ok => { indexedDB.open('yobeat-studio').onsuccess = e => { const db = e.target.result;
                  db.transaction('projects').objectStore('projects').getAll().onsuccess = r => {
                    const p = r.target.result.sort((a, b) => b.saved - a.saved)[0], c = p.tracks.flatMap(t => t.clips)[0];
                    db.transaction('audio').objectStore('audio').get(p.id + ':' + c.buf).onsuccess = a => {
                      const d = a.target.result.ch[0], sr = a.target.result.sr; let n = 0;
                      for (let i = 1; i < d.length; i++) if (d[i - 1] < 0 && d[i] >= 0) n++;
                      ok({ dur: c.dur, hz: n / (d.length / sr), buf: c.buf }); }; }; }; })""")
            def tempo(v): pg.fill("#st-bpm", str(v)); pg.locator("#st-bpm").blur()
            first = clip(); tempo(80); slow = clip(); print(end="")
            print("     stretch:", first["dur"], "->", slow["dur"], "pitch", round(slow["hz"], 1))
            check("slower tempo lengthens the recording", abs(slow["dur"] - first["dur"] * 1.25) < 0.02)
            check("pitch stays the same", abs(slow["hz"] - 440) < 4)
            tempo(100); check("original audio returns at the old tempo", clip()["buf"] == first["buf"])
            pg.click("#st-undo"); check("undo restores the stretched version", clip()["buf"] == slow["buf"])
            def keys():
                return pg.evaluate("""() => new Promise(ok => { indexedDB.open('yobeat-studio').onsuccess = e => {
                  e.target.result.transaction('audio').objectStore('audio').getAllKeys().onsuccess = r => ok(r.target.result.map(k => k.split(':')[1]).sort()); }; })""")
            pg.click("#st-undo"); tempo(120); clip(); before = keys()
            pg.reload(); pg.wait_for_timeout(2500); pg.evaluate("document.getElementById('open-studio').click()"); pg.wait_for_timeout(2500)
            now = clip(); after = keys()
            print("     audio kept:", len(before), "->", len(after))
            check("reopening removes unused audio", len(after) < len(before))
            check("audio in use and its original are kept", now["buf"] in after and now["buf"].split("@")[0] in after)
            check("no page errors when stretching", not errors)

        if want("phone"):
            pg, errors = studio(390, 780, True)
            def on_screen(s):
                r = pg.locator(s).bounding_box()
                return bool(r) and r["x"] >= 0 and r["x"] + r["width"] <= 390
            check("phone: main buttons on screen", all(on_screen(s) for s in ["#st-play", "#st-rec", "#st-export", "#st-more"]))
            pg.screenshot(path="/tmp/phone-after.png")
            pg.click(".st-nav [data-view=edit]"); pg.wait_for_timeout(500)
            check("phone: Edit fills the screen", pg.is_visible(".st-steps") and not pg.is_visible("#st-cv"))
            pg.locator(".st-steps button").nth(8).click(); pg.wait_for_timeout(200)
            check("phone: tapping a step adds a hit", pg.locator(".st-steps button").nth(8).get_attribute("aria-pressed") == "true")
            pg.click(".st-modes >> text=Grid"); pg.wait_for_timeout(400)
            kick = pg.evaluate("(()=>{const r=document.querySelector('.st-rscroll').getBoundingClientRect();return r.bottom})()")
            check("phone: whole drum grid on screen", kick <= 780)
            pg.screenshot(path="/tmp/v_edit.png")
            pg.click(".st-nav [data-view=mix]"); pg.click("#st-play"); pg.wait_for_timeout(900)
            level = pg.evaluate("Math.max(...[...document.querySelectorAll('.st-lvl i')].map(i => parseFloat(i.style.height) || 0))")
            check("phone: mixer meters move while playing", level > 5); pg.screenshot(path="/tmp/v_mix.png"); pg.click("#st-play")
            pg.click(".st-nav [data-view=sounds]"); pg.fill(".st-find", "afro")
            check("phone: sound search narrows the list", pg.locator(".st-clip .chip:visible").count() == 1)
            pg.fill(".st-find", "")
            for i in (0, pg.locator(".st-pv").count() - 1): pg.locator(".st-pv").nth(i).click(); pg.wait_for_timeout(200)
            pg.click(".st-nav [data-view=mix]")
            knob = pg.locator(".st-knob input").first; knob.fill("40"); pg.wait_for_timeout(100)
            check("knob turns with its value", "rotate(54deg)" in pg.locator(".st-dial").first.get_attribute("style"))
            pg.click(".st-nav [data-view=arrange]"); pg.click(".st-secbtn")
            box = pg.locator("#st-cv").bounding_box(); pg.mouse.click(box["x"] + 20, box["y"] + 10)
            pg.select_option(".st-secbar select", "Verse"); pg.wait_for_timeout(300); pg.screenshot(path="/tmp/v_sec.png")
            check("section name accepted", pg.is_enabled("#st-undo"))
            pg.click("[data-sec=done]")
            check("phone: Arrange shows the timeline only", pg.is_visible("#st-cv") and not pg.is_visible(".st-panel"))
            pg.click("#st-more")
            check("phone: More shows the other controls", all(on_screen(s) for s in ["#st-bpm", "#st-loop", "#st-metro", "#st-help"]))
            pg.screenshot(path="/tmp/phone-more.png")
            pg.locator("#st-zoom").evaluate("e => { e.value = 16; e.dispatchEvent(new Event('input')); }")
            box = pg.locator("#st-cv").bounding_box()
            y = box["y"] + 26 + 70 + 30
            pg.mouse.click(box["x"] + 30, y); pg.keyboard.press("Delete")   # empty the first four bars
            x = box["x"] + 16 * 16 + 6                                      # second block
            cdp = pg.context.new_cdp_session(pg)
            def touch(kind, px=None):
                cdp.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": [] if px is None else [{"x": px, "y": y}]})
            touch("touchStart", x); touch("touchEnd"); pg.wait_for_timeout(400)
            touch("touchStart", x)
            for step in range(1, 9): touch("touchMove", x - step * 14); pg.wait_for_timeout(30)
            touch("touchEnd"); pg.wait_for_timeout(1650)
            starts = pg.evaluate("""() => new Promise(ok => { indexedDB.open('yobeat-studio').onsuccess = e => {
              e.target.result.transaction('projects').objectStore('projects').getAll().onsuccess = r =>
                ok(r.target.result[0].tracks[1].blocks.map(b => b.start).sort((a, b) => a - b)); }; })""")
            check("phone: a finger drags the selected block", len(starts) == 1 and starts[0] < 16)
            check("no page errors on phone", not errors)
        if want("sampler"):
            pg, errors = studio(1366, 768)
            import math, struct, wave, tempfile
            tone = os.path.join(tempfile.gettempdir(), "pluck.wav")
            with wave.open(tone, "wb") as w:   # half a second of silence, then a decaying 330 Hz tone
                w.setnchannels(1); w.setsampwidth(2); w.setframerate(44100)
                w.writeframes(b"".join(struct.pack("<h", 0 if i < 22050 else int(12000 * math.exp(-(i - 22050) / 30000) * math.sin(2 * math.pi * 330 * i / 44100))) for i in range(44100 * 2)))
            pg.click(".st-add"); pg.click("#st-menu >> text=Sampler (your own sound)"); pg.wait_for_timeout(400)
            check("sampler asks for a sound first", "No sound yet" in pg.inner_text(".st-sampler"))
            pg.keyboard.press("z"); pg.wait_for_timeout(200); pg.keyboard.up("z")
            with pg.expect_file_chooser() as fc: pg.click(".st-sampler button:has-text(\"Import a file\")")
            fc.value.set_files(tone); pg.wait_for_timeout(1500)
            check("imported sound shows with silence trimmed", "Sample: pluck (1.5 s)" in pg.inner_text(".st-sampler") or "Sample: pluck (1.4 s)" in pg.inner_text(".st-sampler"))
            pg.evaluate("document.activeElement.blur()"); pg.keyboard.down("z"); loud = 0
            for _ in range(10): pg.wait_for_timeout(100); loud = max(loud, pg.evaluate(LEVEL))
            pg.keyboard.up("z"); check("a key plays the sample", loud > 0.01)
            pg.wait_for_timeout(2300)
            pg.evaluate("() => { window.__starts = 0; const f = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (...a) { window.__starts++; return f.apply(this, a); }; }")
            pg.click(".st-sampler button:has-text(\"Hear it\")"); pg.wait_for_timeout(500); loud = pg.evaluate("window.__starts") and 1
            check("Hear it plays the sample", loud == 1)
            pg.wait_for_timeout(2000)
            pg.reload(); pg.wait_for_timeout(1500); pg.evaluate("document.getElementById('open-studio').click()"); pg.wait_for_timeout(2500)
            kept = pg.evaluate("""() => new Promise(ok => { indexedDB.open('yobeat-studio').onsuccess = e => { const db = e.target.result;
              db.transaction('projects').objectStore('projects').getAll().onsuccess = r => {
                const p = r.target.result.sort((a, b) => b.saved - a.saved)[0], t = p.tracks.find(t => t.smp);
                db.transaction('audio').objectStore('audio').getAllKeys().onsuccess = k => ok(!!t && k.target.result.includes(p.id + ':' + t.smp.buf)); }; }; })""")
            check("the sample survives a restart and cleanup", kept)
            check("no page errors with the sampler", not errors)

        if want("looper"):
            pg, errors = studio(1366, 768)
            pg.evaluate("""() => { navigator.mediaDevices.getUserMedia = async () => { const c = new AudioContext(), o = c.createOscillator(), d = c.createMediaStreamDestination();
              o.frequency.value = 330; o.connect(d); o.start(); await c.resume(); return d.stream; }; }""")
            pg.fill("#st-bpm", "200"); pg.locator("#st-bpm").blur(); pg.wait_for_timeout(300)
            def project():
                pg.wait_for_timeout(1900)
                return pg.evaluate("""() => new Promise(ok => { indexedDB.open('yobeat-studio').onsuccess = e => {
                  e.target.result.transaction('projects').objectStore('projects').getAll().onsuccess = r => {
                    const p = r.target.result.sort((a, b) => b.saved - a.saved)[0]; ok(p.tracks.map(t => [t.name, t.kind, t.notes.length, t.clips.map(c => c.dur)])); }; }; })""")
            check("Looper button turns on a two-bar loop", (pg.click("#st-looper"), pg.get_attribute("#st-looper", "aria-pressed"))[1] == "true")
            before = [t for t in project() if t[0] == "Drums"][0][2]
            pg.locator(".st-h").first.locator("[data-a=arm]").click(); pg.evaluate("document.activeElement.blur()")
            pg.click("#st-rec"); pg.wait_for_timeout(2000)         # count-in is 1.2 s at 200 BPM, then each lap lasts 2.4 s
            pg.keyboard.press("z"); pg.wait_for_timeout(2600)       # a hit in lap 1, then lap 2 begins
            check("a layer is kept after each lap (Undo layer appears)", pg.is_visible("#st-lundo"))
            pg.keyboard.press("x"); pg.wait_for_timeout(2200)       # a hit in lap 2
            pg.click("#st-rec"); pg.wait_for_timeout(800)
            after = [t for t in project() if t[0] == "Drums"][0][2]
            check("both laps' hits were recorded", after == before + 2)
            pg.click("#st-undo"); check("one Undo removes the whole looper session", [t for t in project() if t[0] == "Drums"][0][2] == before)
            # audio: every lap becomes its own track
            pg.click(".st-add"); pg.click("#st-menu >> text=Audio (voice"); pg.locator(".st-h").last.locator("[data-a=arm]").click()
            pg.locator(".st-h").first.locator("[data-a=arm]").click()
            pg.click("#st-rec"); pg.wait_for_timeout(1200 + 2400 * 2 + 1200); pg.click("#st-rec"); pg.wait_for_timeout(1000)
            layers = [t for t in project() if "layer" in t[0]]
            print("     layers:", layers)
            check("each lap of audio becomes a layer track", len(layers) >= 2 and all(abs(t[3][0] - 2.4) < 0.01 for t in layers))
            check("no page errors with the looper", not errors)

        if want("feel"):
            pg, errors = studio(390, 780, True)
            pg.evaluate("() => { window.__st = []; const f = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (t, ...a) { window.__st.push(t); return f.call(this, t, ...a); }; }")
            pg.click(".st-nav [data-view=edit]"); pg.wait_for_timeout(500)
            pg.locator(".st-steps button").nth(6 * 8 + 1).click()      # Clap, second sixteenth (beat 0.25)
            def clap_time():
                pg.click("#st-rew"); pg.evaluate("window.__st = []"); pg.click("#st-play"); pg.wait_for_timeout(1500); pg.click("#st-play"); pg.wait_for_timeout(300)
                ts = sorted(pg.evaluate("window.__st")); t0 = ts[0]
                return [round(x - t0, 4) for x in ts if t0 + 0.1 < x < t0 + 0.27][:1]
            def feel(name, v):
                sl = pg.locator(".st-feel label", has_text=name).locator("input"); sl.fill(str(v)); pg.wait_for_timeout(200)
            straight = clap_time(); feel("Swing", 100); swung = clap_time()
            print("     clap offset:", straight, "->", swung)
            check("swing delays the off-beat sixteenth", bool(straight) and bool(swung) and 0.04 < swung[0] - straight[0] < 0.06)
            feel("Swing", 0); feel("Humanise", 100); human = clap_time()
            check("humanise shifts the note a little", bool(human) and 0.0005 < abs(human[0] - straight[0]) < 0.03)
            check("humanise repeats exactly", clap_time() == human)
            pg.click("#st-undo"); pg.wait_for_timeout(300)
            check("undo works on the feel sliders", pg.locator(".st-feel label", has_text="Humanise").locator("input").input_value() == "0")
            check("no page errors with feel", not errors)

        if want("sig"):
            pg, errors = studio(1366, 768)
            pg.evaluate("() => { window.__clk = []; const f = OscillatorNode.prototype.start; OscillatorNode.prototype.start = function (t, ...a) { const hz = this.frequency.value; if (hz === 1600 || hz === 1100) window.__clk.push([t, hz]); return f.call(this, t, ...a); }; }")
            pg.select_option("#st-sig", "3/4"); pg.wait_for_timeout(500)
            pg.click("#st-rew"); pg.click("#st-play"); pg.wait_for_timeout(4200); pg.click("#st-play")
            clk = pg.evaluate("window.__clk"); gaps = [i for i, c in enumerate(clk) if c[1] == 1600]
            check("click accents the first beat of every 3-beat bar", len(gaps) >= 2 and all(b - a == 3 for a, b in zip(gaps, gaps[1:])))
            def song():
                pg.wait_for_timeout(1900)
                return pg.evaluate("""() => new Promise(ok => { indexedDB.open('yobeat-studio').onsuccess = e => {
                  e.target.result.transaction('projects').objectStore('projects').getAll().onsuccess = r => {
                    const p = r.target.result.sort((a, b) => b.saved - a.saved)[0];
                    ok([p.sig, p.bars, p.tracks[1].notes.map(n => [n.t, n.m]).sort((a, b) => a[0] - b[0] || a[1] - b[1])]); }; }; })""")
            before = song()
            check("the song keeps its length and remembers 3/4", before[0] == [3, 4] and before[1] == 11)
            pg.click(".st-secbtn"); box = pg.locator("#st-cv").bounding_box(); pg.mouse.click(box["x"] + 3 * 48 + 40, box["y"] + 12)   # bar 2 is beats 3-6
            pg.click("[data-sec=copy]"); after = song()
            inbar = lambda s, i: [[round(t - i * 3, 3), m] for t, m in s[2] if i * 3 <= t < i * 3 + 3]
            check("repeating a bar adds exactly one 3-beat bar", after[1] == before[1] + 1 and inbar(after, 2) == inbar(before, 1) and inbar(after, 1) == inbar(before, 1))
            pg.click("#st-undo"); pg.select_option("#st-sig", "4/4"); pg.wait_for_timeout(300)
            check("switching back to 4/4 works", song()[0] == [4, 4])
            check("no page errors with time signatures", not errors)

        if want("replay"):
            pg, errors = studio(1366, 768)
            pg.locator("#st-zoom").evaluate("e => { e.value = 16; e.dispatchEvent(new Event('input')); }"); pg.wait_for_timeout(300)
            box = pg.locator("#st-cv").bounding_box(); pg.mouse.click(box["x"] + 32.4 * 16, box["y"] + 12)   # park the playhead at the end
            pg.wait_for_timeout(300); pg.evaluate("document.activeElement.blur()"); pg.click("#st-play"); loud = 0
            for _ in range(12): pg.wait_for_timeout(250); loud = max(loud, pg.evaluate(LEVEL))
            bar = int(pg.inner_text("#st-pos").split("\n")[0].split(".")[0]); pg.click("#st-play")
            check("Play at the end of the song starts again from the beginning", bar <= 3 and loud > 0.3)
            check("no page errors when replaying", not errors)

        b.close()
finally:
    srv.kill()
sys.exit(1 if failed else 0)
