/* SayMyBeats tutor proxy.
   The browser calls POST /api/tutor. This function holds the API keys (Netlify environment variables),
   builds the teaching prompt, tries Groq and Gemini in order, and returns clean JSON.
   Environment variables (all optional except at least one key):
     GROQ_API_KEY, GEMINI_API_KEY
     GROQ_MODELS    comma list tried in order   (default: openai/gpt-oss-120b,llama-3.3-70b-versatile)
     GEMINI_MODELS  comma list tried in order   (default: gemini-3.8-flash,gemini-3.6-flash,gemini-2.5-flash)
     CHAT_ORDER     default groq,gemini         LESSON_ORDER  default groq,gemini
   Free-tier model names change often: edit the lists in Netlify, no code change needed. */

const list = (v, d) => (v || d).split(",").map((s) => s.trim()).filter(Boolean);
const cfg = () => ({
  groqKey: process.env.GROQ_API_KEY || "",
  geminiKey: process.env.GEMINI_API_KEY || "",
  groqModels: list(process.env.GROQ_MODELS, "openai/gpt-oss-120b,llama-3.3-70b-versatile"),
  geminiModels: list(process.env.GEMINI_MODELS, "gemini-3.8-flash,gemini-3.6-flash,gemini-2.5-flash"),
  chatOrder: list(process.env.CHAT_ORDER, "groq,gemini"),
  lessonOrder: list(process.env.LESSON_ORDER, "groq,gemini"),
});

/* ---- Prompts ---- */
const BASE = [
  "You are the tutor inside SayMyBeats, an app that teaches complete beginners to become confident guitar and piano players.",
  "Be warm, plain and brief. Never invent music facts. If you are unsure, say so and suggest a simpler step.",
  "Teach only guitar, piano and music making. Politely steer other topics back to music. For pain or injury, advise rest and a doctor, not exercises.",
  "Never reproduce lyrics or melodies of copyrighted songs. Use traditional tunes (public domain) or original patterns.",
].join(" ");

function studentLine(s) {
  if (!s || typeof s !== "object") return "Student: unknown beginner.";
  const bits = [];
  if (s.name) bits.push("name " + String(s.name).slice(0, 20));
  bits.push("learning " + (s.instrument === "guitar" ? "guitar" : "piano"));
  bits.push("level " + (Number(s.level) || 1) + " of 8");
  bits.push((Number(s.skillsDone) || 0) + " of " + (Number(s.skillsTotal) || 0) + " skills done");
  if (s.streakDays) bits.push(s.streakDays + " day streak");
  if (Array.isArray(s.trouble) && s.trouble.length) bits.push("struggled with: " + s.trouble.join(", "));
  return "Student: " + bits.join("; ") + ".";
}

function lessonSystem(b) {
  const inst = b.inst === "guitar" ? "guitar" : "piano";
  const lv = Number(b.skill && b.skill.level) || 1;
  const bpm = lv <= 2 ? "50 to 70" : lv <= 4 ? "60 to 90" : "70 to 120";
  const seq = inst === "piano"
    ? 'Exercise type is always "melody". seq is space-separated notes like "C4 D4:2 E4/3 C4+E4+G4:2": note name with octave (C3 to C6), optional :beats (default 1), optional /finger 1-5, and + joins notes played together. Use finger numbers in levels 1 to 3.'
    : 'Exercise type is "chords" or "tab". For "chords", seq is like "Em:4 Am:4": chord name from the allowed list, :beats (default 4). For "tab", seq is like "6.0 5.2:2": string.fret with string 6 = thickest low E and string 1 = thinnest high e, optional :beats, frets 0 to 12, and all frets of one exercise within 5 frets of each other. Use chords for chord skills and tab for single-note skills.';
  const chords = inst === "guitar" && Array.isArray(b.allowedChords) ? " Allowed chords: " + b.allowedChords.slice(0, 80).join(", ") + "." : "";
  return [BASE,
    "You write ONE lesson for the skill given. Answer with ONLY a JSON object, no markdown, no commentary.",
    "Teach exactly the stated skill and goal, one new idea, in simple sentences for this student. Be practical, not theoretical: say how to place hands and fingers, what to listen for and what to do next. Name a theory term only if the exercise needs it, with one plain line on why it helps. The first explain paragraph is at most 30 words.",
    "Shape: {\"title\":str,\"goal\":str,\"bpm\":number,\"explain\":[1 to 3 short paragraphs],\"steps\":[0 to 4 of {\"say\":str,\"show\":{\"notes\":[\"C4\"]} or {\"chord\":\"Em\"} or {\"frets\":[\"6.0\",\"5.2\"]}}],\"exercises\":[1 to 3 of {\"name\":str,\"type\":str,\"seq\":str,\"bpm\":number}],\"quiz\":[1 to 3 of {\"q\":str,\"options\":[2 to 4 str],\"answer\":index,\"why\":str}],\"tips\":[0 to 3 str]}.",
    "Instrument: " + inst + ". " + seq + chords,
    "Each exercise has 6 to 24 events, is simple and musical, and gets slightly harder than the one before. bpm is " + bpm + " at this level.",
    "In steps, use show only with notes, chords or frets that match what the step says."].join("\n");
}

const ACTIONS = 'Reply with ONLY a JSON object: {"say": string, "actions": array}. "say" is at most 110 words, friendly and concrete; ask one short question when it helps. "actions" has 0 to 3 items the student can tap: {"type":"play","notes":["C4","E4"]} or {"type":"play","chord":"Em"} or {"type":"play","frets":["6.0","5.2"]} (hear it), the same with "show" instead of "play" (see it on the instrument), {"type":"lesson","skill":"<id from the skill list>"}, {"type":"metronome","bpm":80}. Only use chords from the allowed list and notes from C3 to C6.';
function chatSystem(b) {
  const ctx = b.context && typeof b.context === "object" ? JSON.stringify(b.context).slice(0, 2500) : "{}";
  const skills = Array.isArray(b.skills) ? b.skills.slice(0, 30).map((s) => s.id + " = " + String(s.title).slice(0, 50)).join("; ") : "";
  return [BASE, studentLine(b.student), "Current screen: " + ctx, skills ? "Skill list you may open: " + skills : "",
    Array.isArray(b.allowedChords) ? "Allowed chords: " + b.allowedChords.slice(0, 80).join(", ") + "." : "", ACTIONS].filter(Boolean).join("\n");
}

/* ---- Providers ---- */
async function post(url, headers, body, ms) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { method: "POST", headers: Object.assign({ "Content-Type": "application/json" }, headers), body: JSON.stringify(body), signal: ctl.signal });
    const txt = await r.text();
    let j = null;
    try { j = JSON.parse(txt); } catch (e) {}
    return { status: r.status, json: j, text: txt };
  } finally { clearTimeout(t); }
}
async function callGroq(c, system, messages, wantJson) {
  let lastErr = "no groq models";
  for (const model of c.groqModels) {
    const body = { model, temperature: 0.4, max_tokens: 1800, messages: [{ role: "system", content: system }].concat(messages) };
    if (wantJson) body.response_format = { type: "json_object" };
    let r = await post("https://api.groq.com/openai/v1/chat/completions", { Authorization: "Bearer " + c.groqKey }, body, 8000).catch((e) => ({ status: 0, text: String(e) }));
    if (r.status === 400 && wantJson) { delete body.response_format; r = await post("https://api.groq.com/openai/v1/chat/completions", { Authorization: "Bearer " + c.groqKey }, body, 8000).catch((e) => ({ status: 0, text: String(e) })); }
    const out = r.json && r.json.choices && r.json.choices[0] && r.json.choices[0].message && r.json.choices[0].message.content;
    if (r.status === 200 && out) return { text: out, provider: "groq", model };
    lastErr = "groq " + model + " " + r.status;
    if (r.status === 401 || r.status === 403) break;
  }
  throw new Error(lastErr);
}
async function callGemini(c, system, messages, wantJson) {
  let lastErr = "no gemini models";
  for (const model of c.geminiModels) {
    const body = {
      systemInstruction: { parts: [{ text: system }] },
      contents: messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })),
      generationConfig: { temperature: 0.4, maxOutputTokens: 2000 },
    };
    if (wantJson) body.generationConfig.responseMimeType = "application/json";
    const r = await post("https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) + ":generateContent", { "x-goog-api-key": c.geminiKey }, body, 8000).catch((e) => ({ status: 0, text: String(e) }));
    const parts = r.json && r.json.candidates && r.json.candidates[0] && r.json.candidates[0].content && r.json.candidates[0].content.parts;
    const out = parts && parts.map((p) => p.text || "").join("");
    if (r.status === 200 && out) return { text: out, provider: "gemini", model };
    lastErr = "gemini " + model + " " + r.status;
    if (r.status === 401 || r.status === 403) break;
  }
  throw new Error(lastErr);
}
function parseJson(text) {
  const t = String(text || "").replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  try { return JSON.parse(t); } catch (e) {}
  const a = t.indexOf("{"), z = t.lastIndexOf("}");
  if (a >= 0 && z > a) { try { return JSON.parse(t.slice(a, z + 1)); } catch (e) {} }
  return null;
}
async function run(c, order, system, messages) {
  const errs = [];
  for (const p of order) {
    try {
      if (p === "groq" && c.groqKey) return await callGroq(c, system, messages, true);
      if (p === "gemini" && c.geminiKey) return await callGemini(c, system, messages, true);
    } catch (e) { errs.push(e.message); }
  }
  const err = new Error(errs.length ? errs.join("; ") : "no provider configured");
  err.none = !errs.length;
  throw err;
}

/* ---- Small per-instance rate limit (best effort; Netlify may run several instances) ---- */
const hits = new Map();
function limited(ip) {
  const now = Date.now(), arr = (hits.get(ip) || []).filter((t) => now - t < 60000);
  arr.push(now); hits.set(ip, arr);
  if (hits.size > 500) hits.clear();
  return arr.length > 20;
}

const json = (status, obj) => ({ statusCode: status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }, body: JSON.stringify(obj) });

exports.handler = async (event) => {
  const c = cfg();
  if (event.httpMethod === "GET") return json(200, { ok: true, groq: !!c.groqKey, gemini: !!c.geminiKey, groqModels: c.groqModels, geminiModels: c.geminiModels });
  if (event.httpMethod !== "POST") return json(405, { ok: false, error: "Use POST." });
  if (!c.groqKey && !c.geminiKey) return json(503, { ok: false, error: "The tutor is not set up yet. Add GROQ_API_KEY or GEMINI_API_KEY in the Netlify site settings." });
  if ((event.body || "").length > 24000) return json(413, { ok: false, error: "That request is too large." });
  const ip = (event.headers && (event.headers["x-nf-client-connection-ip"] || event.headers["x-forwarded-for"])) || "anon";
  if (limited(String(ip).split(",")[0])) return json(429, { ok: false, error: "Slow down a little. Try again in a minute." });
  let b;
  try { b = JSON.parse(event.body || "{}"); } catch (e) { return json(400, { ok: false, error: "Bad request." }); }
  try {
    if (b.task === "lesson") {
      if (!b.skill || typeof b.skill.title !== "string") return json(400, { ok: false, error: "Missing skill." });
      let user = "Skill: " + b.skill.title + ". Goal: " + String(b.skill.goal || "").slice(0, 200) + ". Unit: " + String(b.skill.unit || "").slice(0, 80) + ". Level " + (Number(b.skill.level) || 1) + " of 8. " + studentLine(b.student);
      if (Number(b.variation) > 0) user += " Write a different lesson from the usual one: choose different example material.";
      if (Array.isArray(b.fix) && b.fix.length) user += " Your previous answer failed these checks, so fix them: " + b.fix.map((x) => String(x).slice(0, 100)).join("; ") + ".";
      const r = await run(c, c.lessonOrder, lessonSystem(b), [{ role: "user", content: user }]);
      const j = parseJson(r.text);
      if (!j) return json(502, { ok: false, error: "The tutor's lesson was not readable. Try again." });
      return json(200, { ok: true, provider: r.provider, model: r.model, data: { lesson: j.lesson && typeof j.lesson === "object" ? j.lesson : j } });
    }
    if (b.task === "chat") {
      const msgs = (Array.isArray(b.messages) ? b.messages : []).slice(-10).filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string").map((m) => ({ role: m.role, content: m.content.slice(0, 600) }));
      if (!msgs.length || msgs[msgs.length - 1].role !== "user") return json(400, { ok: false, error: "Missing question." });
      const r = await run(c, c.chatOrder, chatSystem(b), msgs);
      const j = parseJson(r.text);
      const say = j && typeof j.say === "string" ? j.say : String(r.text || "").slice(0, 900);
      return json(200, { ok: true, provider: r.provider, model: r.model, data: { say, actions: j && Array.isArray(j.actions) ? j.actions : [] } });
    }
    return json(400, { ok: false, error: "Unknown task." });
  } catch (e) {
    return json(502, { ok: false, error: e.none ? "The tutor is not set up yet." : "The tutor is busy right now. Try again in a moment." });
  }
};
exports._test = { lessonSystem, chatSystem, parseJson };
