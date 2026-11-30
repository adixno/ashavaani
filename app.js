import {
  FIELDS, OPTIONS, DANGER, NORMAL,
  parseFields, parseYesNo, parseCommand, parseQuery, matchName, parseDays, isNewBaby,
} from "./parser.js";
import { LANGS, STRINGS } from "./i18n.js";

const VISIT_DAYS = [3, 7, 14, 21, 28, 42];
const INCENTIVE = 250; // rupees per completed newborn-care schedule
const STORE = "ashavaani.v1";
const params = new URLSearchParams(location.search);
const QUIET = params.has("quiet"); // no speech out, for testing

// ---------- dates ----------
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const parseISO = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parseISO(s); d.setDate(d.getDate() + n); return iso(d); };
const daysBetween = (a, b) => Math.round((parseISO(b) - parseISO(a)) / 86400000);
const today = () => iso(new Date());

// ---------- data ----------
function seed() {
  const t = today();
  const v = (extra = {}) => ({
    weight: 2.9, temperature: "normal", feeding: "well", cord: "dry", skin: "normal",
    jaundice: "none", breathing: "normal", notes: "", referral: false, signs: [], ...extra,
  });
  const visitsUpTo = (dob, days, w0) =>
    Object.fromEntries(days.map((d, i) => [d, v({ date: addDays(dob, d), weight: +(w0 + i * 0.25).toFixed(2) })]));
  const meenaDob = addDays(t, -7);
  const priyaDob = addDays(t, -19);
  const lakshmiDob = addDays(t, -2);
  const kavyaDob = addDays(t, -45);
  return [
    { id: "b1", mother: "Meena", names: { en: "Meena", hi: "मीना", ta: "மீனா" }, dob: meenaDob, visits: visitsUpTo(meenaDob, [3], 2.7) },
    { id: "b2", mother: "Priya", names: { en: "Priya", hi: "प्रिया", ta: "பிரியா" }, dob: priyaDob, visits: visitsUpTo(priyaDob, [3, 7], 3.0) },
    { id: "b3", mother: "Lakshmi", names: { en: "Lakshmi", hi: "लक्ष्मी", ta: "லட்சுமி" }, dob: lakshmiDob, visits: {} },
    { id: "b4", mother: "Kavya", names: { en: "Kavya", hi: "काव्या", ta: "காவ்யா" }, dob: kavyaDob, visits: visitsUpTo(kavyaDob, VISIT_DAYS, 2.8) },
  ];
}

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(STORE));
    if (s && Array.isArray(s.babies)) return s;
  } catch {}
  return { lang: "en", geminiKey: "", babies: seed() };
}
const data = load();
function persist() {
  try { localStorage.setItem(STORE, JSON.stringify(data)); } catch {}
}

const S = () => STRINGS[data.lang];
const nameOf = (b) => (b.names && b.names[data.lang]) || b.mother;
const aliases = (b) => Object.values(b.names || {}).concat(b.aliases || []);

// Status of each scheduled visit for a baby.
function schedule(b) {
  const t = today();
  return VISIT_DAYS.map((d) => {
    const date = addDays(b.dob, d);
    const off = daysBetween(date, t); // >0 means the due date has passed
    let status = "upcoming";
    if (b.visits[d]) status = "done";
    else if (off > 2) status = "missed";
    else if (off >= -1) status = "due";
    return { day: d, date, off, status, visit: b.visits[d] };
  });
}
// The visit she would be logging now: the first one not done and not missed.
const currentVisit = (b) => schedule(b).find((s) => s.status === "due" || s.status === "upcoming") || null;
const isComplete = (b) => VISIT_DAYS.every((d) => b.visits[d]);

function whenWord(s) {
  if (s.off > 0) return S().overdue;
  if (s.off === 0) return S().today;
  if (s.off === -1) return S().tomorrow;
  return spokenDate(s.date);
}
const spokenDate = (d) => parseISO(d).toLocaleDateString(LANGS[data.lang].speech, { day: "numeric", month: "long" });

function monthStats() {
  const ym = today().slice(0, 7);
  let schedules = 0, visits = 0, referrals = 0;
  const done = [];
  for (const b of data.babies) {
    for (const [d, v] of Object.entries(b.visits)) {
      if (v.date.slice(0, 7) !== ym) continue;
      visits++;
      if (v.referral) referrals++;
      if (+d === 42 && isComplete(b)) { schedules++; done.push(b); }
    }
  }
  return { schedules, visits, referrals, amount: schedules * INCENTIVE, done };
}

// ---------- speech out ----------
let speakToken = 0;
// Robotic formant synthesizers (eSpeak on Linux, etc.) are worse than silence for Hindi and Tamil.
const ROBOTIC = /espeak|mbrola|festival|flite|pico/i;
let voices = [];
function loadVoices() { if ("speechSynthesis" in window) voices = speechSynthesis.getVoices(); }
// The best natural-sounding voice for a language, or null to show captions only.
function pickVoice(lang) {
  const want = LANGS[lang].speech.toLowerCase();
  const ok = voices.filter((v) => v.lang.replace("_", "-").toLowerCase().startsWith(want.slice(0, 2)) && !ROBOTIC.test(v.name + " " + v.voiceURI));
  if (!ok.length) return null;
  const score = (v) =>
    (v.lang.replace("_", "-").toLowerCase() === want ? 2 : 0) + (/google|natural|neural|microsoft|samsung/i.test(v.name) ? 1 : 0);
  return ok.sort((a, b) => score(b) - score(a))[0];
}

function say(text, then) {
  logLine("app", text);
  convo.lastSay = text;
  const token = ++speakToken;
  let finished = false;
  const done = () => {
    if (finished || token !== speakToken) return;
    finished = true;
    setMic("idle");
    then && then();
  };
  const voice = QUIET || data.speak === false ? null : pickVoice(data.lang);
  if (!voice) { setTimeout(done, 50); return; } // captions only
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = LANGS[data.lang].speech;
  u.voice = voice;
  u.rate = 0.9;
  u.onend = done;
  u.onerror = done;
  setMic("speaking");
  speechSynthesis.speak(u);
  // Some phones never fire onend; don't let the conversation hang on it.
  setTimeout(done, 1800 + text.length * 110);
}

// ---------- speech in ----------
// Two ways to hear her:
//  "browser": the phone's own recognizer (Chrome / Edge, incl. Android Chrome). Fast, streams words live.
//  "gemini":  record the audio here and have Gemini transcribe it. Works in any browser with a mic
//             (e.g. Firefox, which has no recognizer) and copes well with mixed languages. Needs the free key.
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null; // whatever is listening now; has abort()
let browserVoiceBroken = false; // the recognizer exists but failed (e.g. Chromium without Google's service)

function voiceMode() {
  if (data.voice === "gemini" && data.geminiKey && window.MediaRecorder) return "gemini";
  if (SR && !browserVoiceBroken) return "browser";
  if (window.MediaRecorder && navigator.mediaDevices?.getUserMedia && data.geminiKey) return "gemini";
  return "none";
}

function noVoice(reason) {
  convo.paused = true;
  setMic("idle");
  const msg = reason || "Voice input needs Chrome or Edge, or a free Gemini key under “Settings and privacy” on the home screen. Meanwhile, use “Type instead” below the mic.";
  logLine("sys", msg);
  $("#typed").focus();
}

function listen() {
  if (convo.paused || QUIET) return;
  stopListening();
  const mode = voiceMode();
  if (mode === "browser") return listenBrowser();
  if (mode === "gemini") return listenGemini();
  noVoice();
}

function listenBrowser() {
  const r = new SR();
  rec = r;
  r.lang = LANGS[data.lang].speech;
  r.interimResults = true;
  r.maxAlternatives = 1;
  let final = null, heardAnything = false, fatal = null;
  const timer = setTimeout(() => { if (!heardAnything) r.abort(); }, 6000);
  r.onresult = (e) => {
    heardAnything = true;
    let text = "";
    for (const x of e.results) text += x[0].transcript;
    $("#interim").textContent = text;
    const last = e.results[e.results.length - 1];
    if (last.isFinal) final = { text, confidence: last[0].confidence };
  };
  r.onerror = (e) => {
    if (["network", "service-not-allowed", "language-not-supported", "audio-capture"].includes(e.error)) fatal = e.error;
    if (e.error === "not-allowed") fatal = "not-allowed";
  };
  r.onend = () => {
    clearTimeout(timer);
    $("#interim").textContent = "";
    if (rec === r) rec = null;
    setMic("idle");
    if (convo.paused) return;
    if (fatal === "not-allowed") return noVoice("The microphone is blocked. Allow it for this site in the browser's address bar, then tap the mic.");
    if (fatal) {
      // The browser has a recognizer but it doesn't work here; fall back to Gemini if we can.
      browserVoiceBroken = true;
      if (voiceMode() === "gemini") return listen();
      return noVoice(`This browser's speech recognizer failed (${fatal}). Add a free Gemini key under "Settings and privacy" to use voice here, or use Chrome.`);
    }
    if (final && final.text.trim()) handle(final.text, final.confidence);
    else notHeard();
  };
  setMic("listening");
  try { r.start(); } catch { setMic("idle"); }
}

let micStream = null;
async function listenGemini() {
  try {
    if (!micStream || !micStream.active) micStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  } catch {
    return noVoice("The microphone is blocked or missing. Allow it for this site, then tap the mic.");
  }
  const type = ["audio/ogg;codecs=opus", "audio/webm;codecs=opus", "audio/webm", "audio/mp4"].find((t) => MediaRecorder.isTypeSupported(t)) || "";
  const mr = new MediaRecorder(micStream, type ? { mimeType: type } : undefined);
  const chunks = [];
  mr.ondataavailable = (e) => e.data.size && chunks.push(e.data);

  // Decide when she has finished: wait for speech, then stop after ~1.4 s of quiet.
  const ctx = new AudioContext();
  const src = ctx.createMediaStreamSource(micStream);
  const an = ctx.createAnalyser();
  an.fftSize = 1024;
  src.connect(an);
  const buf = new Float32Array(an.fftSize);
  const t0 = performance.now();
  let noise = 0.01, spoke = false, lastLoud = 0, aborted = false;
  const tick = setInterval(() => {
    an.getFloatTimeDomainData(buf);
    let sum = 0;
    for (const v of buf) sum += v * v;
    const rms = Math.sqrt(sum / buf.length);
    const now = performance.now() - t0;
    if (now < 400) { noise = Math.max(noise, rms); return; } // learn the room's noise first
    if (rms > Math.max(0.02, noise * 2.5)) { spoke = true; lastLoud = now; }
    if (!spoke && now > 6000) stop();
    else if (spoke && now - lastLoud > 1400) stop();
    else if (now > 15000) stop();
  }, 100);
  function stop() { clearInterval(tick); if (mr.state !== "inactive") mr.stop(); }

  rec = { abort() { aborted = true; stop(); }, finish() { spoke = true; stop(); } };
  mr.onstop = async () => {
    ctx.close();
    if (rec && !aborted) rec = null;
    if (aborted || convo.paused) { setMic("idle"); return; }
    if (!spoke) { setMic("idle"); return notHeard(); }
    setMic("thinking");
    try {
      const blob = new Blob(chunks, { type: mr.mimeType || type });
      const text = await geminiTranscribe(blob);
      setMic("idle");
      if (text) handle(text, 1);
      else notHeard();
    } catch (e) {
      setMic("idle");
      noVoice("Couldn't reach Gemini to understand the audio: " + e.message);
    }
  };
  mr.start();
  setMic("listening");
}

function stopListening() {
  if (rec) { const r = rec; rec = null; r.onend = null; try { r.abort(); } catch {} }
  setMic("idle");
}

// ---------- the conversation ----------
const convo = {
  step: "idle", baby: null, day: null, form: {}, signs: [], announced: [], asking: null,
  failures: 0, lastSay: "", pending: null, candidates: [], newMother: null, backToReadback: false, paused: false,
};

function resetConvo() {
  Object.assign(convo, {
    step: "idle", baby: null, day: null, form: {}, signs: [], announced: [], asking: null,
    failures: 0, pending: null, candidates: [], newMother: null, backToReadback: false, paused: false,
  });
  $("#log").innerHTML = "";
  clearCaptions();
}

function ask(text, step) {
  if (step) convo.step = step;
  render();
  say(text, listen);
}

function startConversation() {
  resetConvo();
  show("visit");
  ask(S().whose, "baby");
}

function startVisit(baby, intro = "", carry = null) {
  const cur = currentVisit(baby);
  if (!cur) {
    convo.step = "idle";
    say(intro + S().noVisitDue(nameOf(baby)));
    return;
  }
  Object.assign(convo, { baby, day: cur.day, form: { notes: "" }, signs: [], announced: [], failures: 0, changed: null });
  show("visit");
  // She named the baby and the findings in one breath: use both.
  if (carry) { convo.step = "report"; return onReport(carry, 1, `${intro}${S().babyOf(nameOf(baby))}, ${S().day} ${cur.day}. `); }
  ask(intro + S().visitStart(nameOf(baby), cur.day), "report");
}

async function handle(text, confidence = 1) {
  text = text.trim();
  if (!text) return;
  logLine("her", text);
  convo.paused = false;

  const c = parseCommand(text);
  if (c?.cmd === "stop") { convo.paused = true; stopListening(); say(S().paused); return; }
  if (c?.cmd === "repeat") { say(convo.lastSay, listen); return; }
  if (c?.cmd === "change" && convo.baby) {
    convo.backToReadback = convo.step === "readback" || convo.backToReadback;
    convo.form[c.field] = undefined;
    convo.changed = [c.field];
    askField(c.field);
    return;
  }

  switch (convo.step) {
    case "idle":
    case "baby": return onBaby(text);
    case "chooseBaby": return onChooseBaby(text);
    case "newMother": return onNewMother(text);
    case "newAge": return onNewAge(text);
    case "report": return onReport(text, confidence);
    case "field": return onField(text, confidence);
    case "confirmWeight": return onConfirmWeight(text);
    case "readback": return onReadback(text, confidence);
    case "fix": return onReport(text, confidence);
  }
}

function onBaby(text) {
  const q = parseQuery(text);
  const matches = matchName(text, data.babies);
  if (q && matches[0].score < 0.75) return answerQuery(q);
  if (isNewBaby(text)) return ask(S().newMother, "newMother");
  if (matches[0].score >= 0.75 && matches[0].score - matches[1].score >= 0.1) {
    const p = parseFields(text);
    const carry = Object.keys(p.fields).length || p.fits || p.limp ? text : null;
    return startVisit(matches[0].baby, "", carry);
  }
  if (matches[0].score >= 0.5) {
    convo.candidates = matches.slice(0, 2).filter((m) => m.score >= 0.5).map((m) => m.baby);
    const q = convo.candidates.length === 2
      ? S().which(...convo.candidates.map(nameOf))
      : S().babyOf(nameOf(convo.candidates[0])) + "?";
    return ask(q, "chooseBaby");
  }
  convo.failures++;
  ask(S().noMatch, "baby");
}

function onChooseBaby(text) {
  if (isNewBaby(text)) return ask(S().newMother, "newMother");
  const yn = parseYesNo(text);
  if (convo.candidates.length === 1 && yn === "yes") return startVisit(convo.candidates[0]);
  if (convo.candidates.length === 1 && yn === "no") return ask(S().noMatch, "baby");
  const m = matchName(text, convo.candidates);
  if (m[0].score >= 0.6) return startVisit(m[0].baby);
  const n = text.match(/\b(1|one|first|pehla|pehli|mudhal)\b|पहल|முதல்/i) ? 0 : text.match(/\b(2|two|second|doosra|doosri|rendaavadhu)\b|दूसर|ரெண்டாவது/i) ? 1 : -1;
  if (n >= 0) return startVisit(convo.candidates[n]);
  onBaby(text);
}

function onNewMother(text) {
  convo.newMother = text.replace(/^(her name is|naam|name|पेरु|பேரு)\s*/i, "").replace(/[.?!।]+$/, "").trim();
  ask(S().newAge, "newAge");
}

function onNewAge(text) {
  const n = parseDays(text);
  if (n === null || n > 60) return ask(S().didntGet + " " + S().newAge, "newAge");
  const name = convo.newMother.charAt(0).toUpperCase() + convo.newMother.slice(1);
  const baby = { id: "b" + Date.now(), mother: name, names: {}, dob: addDays(today(), -n), visits: {} };
  data.babies.push(baby);
  persist();
  startVisit(baby, S().added(name) + " ");
}

// Merge what was understood into the visit form. Returns true if anything new was filled.
function merge(parsed) {
  let got = false;
  for (const [f, v] of Object.entries(parsed.fields)) {
    if (f === "weight") continue; // weight goes through the sanity check
    if (convo.form[f] !== v) { convo.form[f] = v; got = true; }
  }
  if (parsed.allOk) {
    for (const f of FIELDS) if (f !== "weight" && convo.form[f] == null) { convo.form[f] = NORMAL[f]; got = true; }
  }
  for (const s of ["fits", "limp"]) if (parsed[s] && !convo.signs.includes(s)) { convo.signs.push(s); got = true; }
  if (parsed.note) { convo.form.notes = (convo.form.notes ? convo.form.notes + "; " : "") + parsed.note; got = true; }
  return got;
}

function dangerSigns() {
  const out = [];
  for (const [f, bad] of Object.entries(DANGER)) if (bad.includes(convo.form[f])) out.push(`${f}:${convo.form[f]}`);
  for (const s of convo.signs) out.push(s);
  return out;
}

// Prefix the danger warning once for each new danger sign.
function dangerPrefix() {
  const fresh = dangerSigns().filter((d) => !convo.announced.includes(d));
  if (!fresh.length) return "";
  convo.announced.push(...fresh);
  return S().danger + " ";
}

async function understand(text, asking) {
  const rules = parseFields(text, asking);
  if (!data.geminiKey || rules.note) return rules;
  try {
    const ai = await geminiExtract(text, asking);
    return {
      fields: { ...rules.fields, ...ai.fields },
      fits: rules.fits || ai.fits, limp: rules.limp || ai.limp,
      allOk: rules.allOk || ai.allOk, note: rules.note,
    };
  } catch (e) {
    console.warn("Gemini unavailable, using offline understanding:", e.message);
    return rules;
  }
}

// Weight is the one number that matters most; never save an unlikely or misheard one silently.
function checkWeight(parsed, confidence) {
  const w = parsed.fields.weight;
  if (w === undefined) return false;
  if (w < 1 || w > 6 || (confidence > 0 && confidence < 0.6)) {
    convo.pending = w;
    return true;
  }
  convo.form.weight = w;
  return false;
}

// No newborn in the first six weeks weighs under half a kilo or over seven: never save that, even on "yes".
const impossibleWeight = (w) => w < 0.5 || w > 7;
function askWeightCheck(prefix = "") {
  const w = convo.pending;
  if (impossibleWeight(w)) {
    convo.pending = null;
    return askField("weight", prefix + S().impossibleWeight(w) + " " + S().sayAgainWeight);
  }
  return ask(prefix + S().confirmWeight(w), "confirmWeight");
}

async function onReport(text, confidence, lead = "") {
  const parsed = await understand(text, null);
  merge(parsed);
  convo.failures = 0;
  if (checkWeight(parsed, confidence)) return askWeightCheck(lead + dangerPrefix());
  next(lead + dangerPrefix());
}

async function onField(text, confidence) {
  const asking = convo.asking;
  const parsed = await understand(text, asking);
  merge(parsed);
  const needConfirm = checkWeight(parsed, confidence);
  if (needConfirm) return askWeightCheck(dangerPrefix());
  if (convo.form[asking] == null) {
    convo.failures++;
    if (convo.failures >= 2) return showTapButtons(asking, S().didntGet + " " + S().tapInstead);
    return ask(S().didntGet + " " + S().ask[asking], "field");
  }
  convo.failures = 0;
  next(dangerPrefix());
}

function onConfirmWeight(text) {
  const yn = parseYesNo(text);
  const again = parseFields(text, "weight").fields.weight;
  if (yn === "yes") { convo.form.weight = convo.pending; convo.pending = null; return next(""); }
  if (again !== undefined && again >= 1 && again <= 6) { convo.form.weight = again; convo.pending = null; return next(""); }
  if (again !== undefined) { convo.pending = again; return askWeightCheck(); }
  convo.pending = null;
  askField("weight", S().sayAgainWeight);
}

function next(prefix = "") {
  if (convo.backToReadback) {
    const missing = FIELDS.find((f) => convo.form[f] == null);
    if (missing) return askField(missing, prefix);
    convo.backToReadback = false;
    const only = convo.changed || FIELDS;
    convo.changed = null;
    return ask(prefix + readback(only) + " " + S().shallSave, "readback");
  }
  const missing = FIELDS.find((f) => convo.form[f] == null);
  if (missing) return askField(missing, prefix);
  ask(prefix + readback(FIELDS, !prefix.includes(nameOf(convo.baby))) + " " + S().shallSave, "readback");
}

function askField(f, prefix = "") {
  convo.asking = f;
  ask(prefix + (prefix.endsWith(S().sayAgainWeight) ? "" : S().ask[f]), "field");
}

function valueText(f, v) {
  if (f === "weight") return `${v} ${S().kilos}`;
  return S().val[f][v];
}

function readback(fields, withHead = true) {
  const s = S();
  const head = withHead && fields.length === FIELDS.length ? `${s.babyOf(nameOf(convo.baby))}, ${s.day} ${convo.day}. ` : "";
  const parts = fields.map((f) => `${s.label[f]}: ${valueText(f, convo.form[f])}`);
  const signs = convo.signs.map((x) => s.sign[x]);
  return head + parts.concat(signs).join(". ") + ".";
}

async function onReadback(text, confidence) {
  const yn = parseYesNo(text);
  const parsed = await understand(text, null);
  const changed = Object.keys(parsed.fields).filter((f) => f === "weight" || parsed.fields[f] !== convo.form[f]);
  if (changed.length) {
    // "No, weight 2.6": update only that, and read only that back.
    const before = { ...convo.form };
    merge(parsed);
    if (checkWeight(parsed, confidence)) {
      convo.backToReadback = true;
      convo.changed = ["weight"];
      return askWeightCheck();
    }
    const really = changed.filter((f) => before[f] !== convo.form[f]);
    return ask(dangerPrefix() + readback(really.length ? really : changed) + " " + S().shallSave, "readback");
  }
  if (yn === "yes") return save();
  if (yn === "no") return ask(S().whatChange, "fix");
  ask(S().shallSave, "readback");
}

function save() {
  const b = convo.baby;
  const signs = dangerSigns();
  b.visits[convo.day] = {
    ...Object.fromEntries(FIELDS.map((f) => [f, convo.form[f]])),
    notes: convo.form.notes || "",
    date: today(),
    referral: signs.length > 0,
    signs,
  };
  persist();
  const nxt = currentVisit(b);
  const tail = nxt ? S().nextVisit(nxt.day, spokenDate(nxt.date)) : S().allDone;
  convo.step = "saved";
  render();
  toast(S().ui.savedPhone);
  say(`${S().saved} ${tail}`);
}

function answerQuery(q) {
  convo.step = "idle";
  if (q === "money") {
    const m = monthStats();
    return say(S().money(m.schedules, m.amount, m.visits));
  }
  const items = data.babies
    .map((b) => ({ b, s: currentVisit(b) }))
    .filter(({ s }) => s && s.status === "due")
    .map(({ b, s }) => S().dueItem(nameOf(b), s.day, whenWord(s)));
  say(items.length ? S().dueList(items) : S().dueNone);
}

function notHeard() {
  if (["idle", "saved"].includes(convo.step) || convo.paused) return;
  convo.failures++;
  if (convo.failures >= 2 && convo.step === "field") return showTapButtons(convo.asking, S().tapInstead);
  if (convo.failures >= 3) { convo.paused = true; return say(S().paused); }
  say(S().notHeard, listen);
}

function showTapButtons(f, line) {
  convo.step = "field";
  convo.asking = f;
  convo.tap = true;
  render();
  say(line);
}

function tapAnswer(f, v) {
  convo.tap = false;
  convo.failures = 0;
  stopListening();
  logLine("her", valueText(f, v));
  convo.form[f] = v;
  next(dangerPrefix());
}

// ---------- optional AI understanding (free Gemini tier) ----------
const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/interactions";
const GEMINI_MODELS = ["gemini-3.5-flash-lite", "gemini-3.8-flash"];
const EXTRACT_SCHEMA = {
  type: "object",
  properties: {
    weight_kg: { type: "number", description: "0 if not mentioned" },
    temperature: { type: "string", enum: ["not_mentioned", ...OPTIONS.temperature] },
    feeding: { type: "string", enum: ["not_mentioned", ...OPTIONS.feeding] },
    cord: { type: "string", enum: ["not_mentioned", ...OPTIONS.cord] },
    skin: { type: "string", enum: ["not_mentioned", ...OPTIONS.skin] },
    jaundice: { type: "string", enum: ["not_mentioned", ...OPTIONS.jaundice] },
    breathing: { type: "string", enum: ["not_mentioned", ...OPTIONS.breathing] },
    fits: { type: "boolean" },
    limp_or_very_sleepy: { type: "boolean" },
    everything_else_normal: { type: "boolean" },
  },
  required: ["weight_kg", "temperature", "feeding", "cord", "skin", "jaundice", "breathing", "fits", "limp_or_very_sleepy", "everything_else_normal"],
};
const EXTRACT_SYSTEM = `You read what an ASHA health worker in India said during a home-based newborn care visit and fill a checklist.
She may speak English, Hindi, Tamil or a mix, in any script, colloquially, and speech recognition may have small errors.
Only fill a field if she actually said something about it; otherwise use "not_mentioned" (or 0 for weight).
Values: temperature normal|cold (cold to touch)|fever; feeding well|poorly|not (not feeding at all); cord dry|red|pus;
skin normal|pustules (boils, spots); jaundice none|face (yellow face or eyes)|palms (yellow palms or soles);
breathing normal|fast|indrawing (chest pulling in). Set everything_else_normal only if she says the rest is all fine.
If the app just asked about one field, a short answer like "normal", "nahi" or "illa" answers that field.`;

const TRANSCRIBE_SYSTEM = `Transcribe this short voice note from an ASHA health worker in India, exactly as spoken.
She may mix Hindi, Tamil and English in one sentence. Write Hindi words in Devanagari, Tamil words in Tamil script,
and English words in English. Write numbers as digits (e.g. 2.8). Output only the transcript, nothing else.
If there is no speech, output nothing.`;

const blobToBase64 = (blob) =>
  new Promise((ok, bad) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(",")[1]);
    r.onerror = bad;
    r.readAsDataURL(blob);
  });

async function geminiTranscribe(blob) {
  const mime = (blob.type || "audio/ogg").split(";")[0];
  const input = [
    { type: "text", text: `The app's language setting is ${LANGS[data.lang].label}.` },
    { type: "audio", data: await blobToBase64(blob), mime_type: mime },
  ];
  return (await geminiText(input, TRANSCRIBE_SYSTEM)).trim().replace(/^["“]|["”]$/g, "");
}

// One Gemini request; tries the next free model if one is busy.
async function geminiText(input, system, schema) {
  let lastErr;
  for (const model of GEMINI_MODELS) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 12000);
    try {
      const body = { model, input, system_instruction: system, store: false };
      if (schema) body.response_format = { type: "text", mime_type: "application/json", schema };
      const res = await fetch(GEMINI_URL, {
        method: "POST",
        signal: ctrl.signal,
        headers: { "Content-Type": "application/json", "x-goog-api-key": data.geminiKey },
        body: JSON.stringify(body),
      });
      let json = await res.json().catch(() => null);
      if (Array.isArray(json)) json = json[0];
      if (!res.ok) {
        const err = new Error(res.status === 400 || res.status === 403 ? "the Gemini key was rejected, check it in Settings" : json?.error?.message || `HTTP ${res.status}`);
        err.fatal = ![404, 429, 500, 503].includes(res.status);
        throw err;
      }
      const blocks = (json?.steps || json?.outputs || []).flatMap((x) => (x.content ? x.content : [x]));
      return blocks.filter((b) => b && typeof b.text === "string" && (!b.type || b.type === "text")).map((b) => b.text).join("");
    } catch (e) {
      lastErr = e.name === "AbortError" ? new Error("no answer in time, check the internet") : e;
      if (e.fatal) break;
    } finally {
      clearTimeout(t);
    }
  }
  throw lastErr;
}

async function geminiExtract(text, asking) {
  const input = [{ type: "text", text: (asking ? `The app just asked about: ${asking}.\n` : "") + `She said: "${text}"` }];
  const out = await geminiText(input, EXTRACT_SYSTEM, EXTRACT_SCHEMA);
  const j = JSON.parse(out.replace(/^```(?:json)?|```$/g, "").trim());
  const fields = {};
  if (j.weight_kg > 0) fields.weight = Math.round(j.weight_kg * 100) / 100;
  for (const f of FIELDS) if (f !== "weight" && OPTIONS[f].includes(j[f])) fields[f] = j[f];
  return { fields, fits: !!j.fits, limp: !!j.limp_or_very_sleepy, allOk: !!j.everything_else_normal };
}

// ---------- UI ----------
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
let view = "home";
let shownBaby = null;

function show(v, baby) {
  view = v;
  if (baby) shownBaby = baby;
  render();
  window.scrollTo(0, 0);
}

function setMic(state) {
  const b = $("#mic");
  b.dataset.state = state;
  const label = S().ui[{ listening: "listening", speaking: "speaking", thinking: "thinking" }[state] || "tapToSpeak"];
  $("#micLabel").textContent = label;
  b.setAttribute("aria-label", label);
}

// The conversation is shown as captions (latest line from each side), with the full log folded away.
function logLine(who, text) {
  const li = document.createElement("li");
  li.className = who;
  li.textContent = text;
  $("#log").append(li);
  if (who === "her") {
    $("#capHer").textContent = `${S().ui.youSaid}: “${text}”`;
  } else if (who === "sys") {
    $("#capSys").textContent = text;
  } else {
    $("#capApp").textContent = text;
  }
  $("#convoLog summary").textContent = S().ui.conversation($("#log").children.length);
}

function clearCaptions() {
  $("#capApp").textContent = "";
  $("#capHer").textContent = "";
  $("#capSys").textContent = "";
}

function toast(text) {
  const t = $("#toast");
  t.textContent = text;
  t.hidden = false;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => (t.hidden = true), 2600);
}

const fmtDate = (d) => spokenDate(d);

// Six marks, one per scheduled visit: filled = done, ringed = due, struck = missed, faint = later.
function track(b) {
  const s = schedule(b);
  const done = s.filter((x) => x.status === "done").length;
  return `<span class="track" role="img" aria-label="${esc(S().ui.visitsDone(done))}">${s
    .map((x) => `<i class="${x.status}"><b>${x.day}</b></i>`)
    .join("")}</span>`;
}

function renderHome() {
  const u = S().ui;
  const rows = data.babies.map((b) => ({ b, s: currentVisit(b) }));
  const due = rows.filter(({ s }) => s && s.status === "due");
  $("#home").innerHTML = `
    <h2>${esc(u.todayH)}</h2>
    ${due.length
      ? `<ul class="duelist">${due
          .map(({ b, s }) => `<li>
            <div class="who"><strong>${esc(S().babyOf(nameOf(b)))}</strong>
              <span class="when ${s.off > 0 ? "late" : ""}">${esc(S().ui.visitMeta(s.day, whenWord(s)))}</span></div>
            <button class="primary" data-start="${b.id}">${esc(u.startDay(s.day))}</button>
          </li>`)
          .join("")}</ul>`
      : `<p class="muted">${esc(u.noneDue)}</p>`}

    <h2>${esc(u.allBabies)} <span class="count">${data.babies.length}</span></h2>
    <ul class="register">${rows
      .map(({ b, s }) => {
        const missed = schedule(b).filter((x) => x.status === "missed").map((x) => x.day);
        return `<li><button class="regrow" data-baby="${b.id}">
          <span class="who"><strong>${esc(S().babyOf(nameOf(b)))}</strong>
            <span class="muted">${esc(u.daysOld(daysBetween(b.dob, today())))}${missed.length ? ` · <span class="late">${esc(u.missedDays(missed))}</span>` : ""}</span></span>
          ${track(b)}
          <span class="next">${s ? esc(u.nextDue(s.day, whenWord(s))) : esc(u.complete)}</span>
        </button></li>`;
      })
      .join("")}</ul>

    <p class="muted small">${esc(u.ask)}</p>
    <button class="link" data-view="settings">${esc(u.settingsLink)}</button>`;
}

function renderBaby() {
  const b = shownBaby;
  if (!b) return;
  const u = S().ui;
  const cur = currentVisit(b);
  $("#baby").innerHTML = `
    <h2>${esc(S().babyOf(nameOf(b)))}</h2>
    <p class="muted">${esc(u.born(fmtDate(b.dob), daysBetween(b.dob, today())))}</p>
    ${track(b)}
    <ol class="schedule">${schedule(b)
      .map((x) => `<li class="${x.status}">
        <span class="sday">${esc(S().day)} ${x.day}</span>
        <span class="sbody">
          <span class="sline"><span class="status ${x.status}">${esc(u[x.status])}</span> <span class="muted">${esc(fmtDate(x.date))}</span></span>
          ${x.visit
            ? `<span class="svals">${FIELDS.map((f) => `<span>${esc(S().label[f])}: <b>${esc(valueText(f, x.visit[f]))}</b></span>`).join("")}</span>
               ${x.visit.referral ? `<span class="late strong">${esc(u.referral)}</span>` : ""}
               ${x.visit.notes ? `<span class="muted">${esc(S().label.notes)}: ${esc(x.visit.notes)}</span>` : ""}`
            : ""}
        </span></li>`)
      .join("")}</ol>
    ${cur ? `<button class="primary wide" data-start="${b.id}">${esc(u.startDay(cur.day))}</button>` : `<p class="ok strong">${esc(u.complete)}</p>`}`;
}

function renderMonth() {
  const u = S().ui;
  const m = monthStats();
  const month = new Date().toLocaleDateString(LANGS[data.lang].speech, { month: "long" });
  const open = data.babies.filter((b) => !isComplete(b));
  $("#month").innerHTML = `
    <h2>${esc(u.claimTitle(month))}</h2>
    <p class="amount">₹${m.amount}</p>
    <p class="muted">${esc(u.earned(m.schedules))}</p>

    <h3>${esc(u.completedH)}</h3>
    ${m.done.length
      ? `<ul class="claims">${m.done
          .map((b) => `<li><span>${esc(S().babyOf(nameOf(b)))} <span class="muted">${esc(u.completedOn(fmtDate(b.visits[42].date)))}</span></span><b>₹${INCENTIVE}</b></li>`)
          .join("")}</ul>`
      : `<p class="muted">${esc(u.nothingYet)}</p>`}

    <h3>${esc(u.inProgressH)}</h3>
    <p class="muted small">${esc(u.payOnComplete(INCENTIVE))}</p>
    <ul class="claims">${open
      .map((b) => {
        const done = Object.keys(b.visits).length;
        const missed = schedule(b).filter((x) => x.status === "missed").map((x) => x.day);
        return `<li><span>${esc(S().babyOf(nameOf(b)))} <span class="muted">${esc(u.visitsOf(done))}</span>
          ${missed.length ? `<span class="late"> · ${esc(u.missedDays(missed))}</span>` : ""}</span>
          ${track(b)}</li>`;
      })
      .join("")}</ul>
    <p class="muted small">${esc(u.logged(m.visits, m.referrals))}</p>
    <button class="primary" data-view="claim">${esc(u.openClaim)}</button>`;
}

// ---------- claim form ----------
// One row per baby with a visit this month, shaped like the paper HBNC register the ANM verifies.
function claimRows() {
  const ym = today().slice(0, 7);
  return data.babies
    .filter((b) => Object.values(b.visits).some((v) => v.date.slice(0, 7) === ym))
    .map((b) => {
      const sch = schedule(b);
      const logged = VISIT_DAYS.filter((d) => b.visits[d]);
      const last = logged.length ? b.visits[logged[logged.length - 1]] : null;
      const referred = Object.values(b.visits).some((v) => v.referral);
      const claim = isComplete(b) && b.visits[42].date.slice(0, 7) === ym ? INCENTIVE : 0;
      return { b, sch, weight: last?.weight, referred, claim };
    });
}

function renderClaim() {
  const u = S().ui;
  const p = data.profile || {};
  const rows = claimRows();
  const total = rows.reduce((a, r) => a + r.claim, 0);
  const month = new Date().toLocaleDateString(LANGS[data.lang].speech, { month: "long", year: "numeric" });
  const short = (d) => parseISO(d).toLocaleDateString(LANGS[data.lang].speech, { day: "numeric", month: "short" });
  const cell = (s) =>
    s.status === "done" ? `<td>${esc(short(s.visit.date))}</td>`
    : s.status === "missed" ? `<td class="late">${esc(u.missedMark)}</td>`
    : `<td></td>`;
  const field = (k, label) =>
    `<label class="ff"><span>${esc(label)}</span><input data-profile="${k}" value="${esc(p[k] || "")}" autocomplete="off"></label>`;
  $("#claim").innerHTML = `
    <div class="paper">
      <h2>${esc(u.claimForm)}</h2>
      <div class="formhead">
        ${field("name", u.ashaName)}${field("village", u.village)}${field("subcentre", u.subCentre)}
        <div class="ff"><span>${esc(u.monthCol)}</span><b>${esc(month)}</b></div>
      </div>
      <div class="regwrap" tabindex="0" aria-label="${esc(u.claimRows(rows.length))}">
        <table class="claimtable">
          <thead><tr>
            <th scope="col">#</th><th scope="col">${esc(u.colMother)}</th><th scope="col">${esc(u.colBorn)}</th>
            ${VISIT_DAYS.map((d) => `<th scope="col">${esc(u.dayCol(d))}</th>`).join("")}
            <th scope="col">${esc(u.colWeight)}</th><th scope="col">${esc(u.colReferred)}</th><th scope="col" class="num">${esc(u.colClaim)}</th>
          </tr></thead>
          <tbody>${rows.map((r, i) => `<tr>
            <td>${i + 1}</td><th scope="row">${esc(nameOf(r.b))}</th><td>${esc(short(r.b.dob))}</td>
            ${r.sch.map(cell).join("")}
            <td>${r.weight ? esc(r.weight.toFixed(2)) + " kg" : ""}</td>
            <td${r.referred ? ' class="late"' : ""}>${r.referred ? esc(u.yes) : "–"}</td>
            <td class="num">${r.claim ? "₹" + r.claim : "–"}</td>
          </tr>`).join("")}</tbody>
          <tfoot><tr><th scope="row" colspan="${VISIT_DAYS.length + 5}">${esc(u.total)}</th><td class="num"><b>₹${total}</b></td></tr></tfoot>
        </table>
      </div>
      <p class="claimtotal"><span>${esc(u.total)}</span><span>₹${total}</span></p>
      <div class="signs">
        <div><span class="sigline"></span>${esc(u.signAsha)}</div>
        <div><span class="sigline"></span>${esc(u.signAnm)}</div>
      </div>
      <p class="muted small">${esc(u.claimNote)}</p>
    </div>
    <div class="actions">
      <button class="primary" id="printClaim">${esc(u.printClaim)}</button>
      <button class="secondary" id="shareClaim">${esc(u.shareClaim)}</button>
      <button class="link" data-view="month">${esc(u.backMonth)}</button>
    </div>`;
}

// Plain-text version for WhatsApp or SMS to the ANM.
function claimText() {
  const u = S().ui;
  const p = data.profile || {};
  const rows = claimRows();
  const month = new Date().toLocaleDateString(LANGS[data.lang].speech, { month: "long", year: "numeric" });
  const lines = [`${u.claimForm}: ${month}`, [p.name, p.village, p.subcentre].filter(Boolean).join(", "), ""];
  rows.forEach((r, i) => {
    const done = r.sch.filter((s) => s.status === "done").map((s) => s.day);
    const missed = r.sch.filter((s) => s.status === "missed").map((s) => s.day);
    lines.push(`${i + 1}. ${nameOf(r.b)}: ${u.visitsOf(done.length)}${missed.length ? `, ${u.missedDays(missed)}` : ""}` +
      `${r.referred ? `, ${u.colReferred}` : ""}${r.claim ? `, ₹${r.claim}` : ""}`);
  });
  lines.push("", `${u.total}: ₹${rows.reduce((a, r) => a + r.claim, 0)}`);
  return lines.filter((l, i) => l || i > 1).join("\n");
}

function dangerText() {
  const s = S();
  return dangerSigns()
    .map((d) => (d.includes(":") ? valueText(...d.split(":")) : s.sign[d]))
    .join(", ");
}

function renderVisit() {
  const s = S();
  const u = s.ui;
  const b = convo.baby;
  if (!b) {
    $("#sheet").innerHTML = `
      <h2>${esc(s.whose)}</h2>
      <p class="muted">${esc(u.whoseHint)}</p>
      <div class="choices">${data.babies
        .filter((x) => currentVisit(x))
        .map((x) => `<button class="secondary" data-start="${x.id}">${esc(nameOf(x))}</button>`)
        .join("")}</div>`;
  } else {
    const signs = dangerSigns();
    $("#sheet").innerHTML = `
      <div class="sheethead">
        <div><h2>${esc(s.babyOf(nameOf(b)))}</h2>
        <p class="muted">${esc(u.visitMeta(convo.day, fmtDate(today())))}</p></div>
        ${track(b)}
      </div>
      ${signs.length ? `<div class="alert" role="alert"><strong>${esc(u.dangerTitle)}: ${esc(dangerText())}.</strong> ${esc(u.referToday)}</div>` : ""}
      <dl class="rows">${FIELDS.map((f) => {
        const v = convo.form[f];
        const bad = DANGER[f]?.includes(v);
        const asking = convo.step === "field" && convo.asking === f;
        return `<div class="row ${v != null ? "filled" : ""} ${bad ? "bad" : ""} ${asking ? "asking" : ""}">
          <dt>${esc(s.label[f])}</dt>
          <dd>${v != null ? esc(valueText(f, v)) : `<span class="muted">${esc(asking ? u.askingNow : u.notYet)}</span>`}</dd></div>`;
      }).join("")}
      ${convo.signs.map((x) => `<div class="row filled bad"><dt>${esc(u.dangerTitle)}</dt><dd>${esc(s.sign[x])}</dd></div>`).join("")}
      ${convo.form.notes ? `<div class="row filled"><dt>${esc(s.label.notes)}</dt><dd>${esc(convo.form.notes)}</dd></div>` : ""}
      </dl>`;
  }

  const tap = $("#tap");
  if (convo.tap && convo.asking) {
    const f = convo.asking;
    tap.hidden = false;
    tap.innerHTML =
      f === "weight"
        ? `<label class="weight"><input id="wIn" type="number" inputmode="decimal" step="0.05" min="1" max="6" aria-label="${esc(s.label.weight)}"> ${esc(s.kilos)}</label><button class="primary" data-weight>${esc(u.useWeight)}</button>`
        : OPTIONS[f].map((v) => `<button class="secondary" data-tap="${f}:${v}">${esc(valueText(f, v))}</button>`).join("");
  } else {
    tap.hidden = true;
    tap.innerHTML = "";
  }
  $("#saveBtns").hidden = convo.step !== "readback";
  $("#saveYes").textContent = u.saveVisit;
  $("#saveNo").textContent = u.changeSomething;
  $("#endBtn").textContent = u.leave;
  $("#convoLog").hidden = !$("#log").children.length;
}

function render() {
  for (const v of ["home", "baby", "month", "claim", "visit", "settings"]) $("#" + v).hidden = v !== view;
  const u = S().ui;
  for (const n of document.querySelectorAll(".navbtn")) {
    n.textContent = u[n.dataset.view];
    const here = n.dataset.view === view || (view === "claim" && n.dataset.view === "month");
    n.setAttribute("aria-current", here ? "page" : "false");
  }
  for (const l of document.querySelectorAll("[data-lang]")) l.setAttribute("aria-pressed", String(l.dataset.lang === data.lang));
  $("#dateline").textContent = new Date().toLocaleDateString(LANGS[data.lang].speech, { weekday: "long", day: "numeric", month: "long" });
  $("#typeBox summary").textContent = u.typeLink;
  $("#typed").placeholder = u.typeHint;
  $("#sendBtn").textContent = u.sendTyped;
  $("#caption").hidden = view !== "visit";
  document.documentElement.lang = data.lang;
  if (view === "home") renderHome();
  if (view === "baby") renderBaby();
  if (view === "month") renderMonth();
  if (view === "claim") renderClaim();
  if (view === "visit") renderVisit();
  if (view === "settings") {
    $("#keyIn").value = data.geminiKey;
    $("#voiceSel").value = data.voice || "auto";
    $("#speakSel").value = data.speak === false ? "off" : "on";
    const v = pickVoice(data.lang);
    $("#speakNow").textContent = v
      ? `Replies in ${LANGS[data.lang].label} are spoken with “${v.name}”.`
      : `This device has no natural-sounding ${LANGS[data.lang].label} voice, so replies are shown as captions only. Android phones with Google's speech services have one.`;
    const m = voiceMode();
    $("#voiceNow").textContent =
      m === "browser" ? "Right now: using this browser's speech recognition." :
      m === "gemini" ? "Right now: recording here, Gemini writes out what you said." :
      "Right now: voice is off. This browser has no speech recognition (Firefox doesn't), so add a Gemini key above or use Chrome.";
  }
  setMic($("#mic").dataset.state || "idle");
}

// ---------- wiring ----------
document.addEventListener("click", (e) => {
  const t = e.target.closest("button");
  if (!t) return;
  if (t.dataset.view) {
    stopListening();
    if (t.dataset.view !== "visit" && convo.step !== "idle" && view === "visit") resetConvo();
    return show(t.dataset.view);
  }
  if (t.dataset.baby) return show("baby", data.babies.find((b) => b.id === t.dataset.baby));
  if (t.dataset.start) { resetConvo(); return startVisit(data.babies.find((b) => b.id === t.dataset.start)); }
  if (t.id === "printClaim") return window.print();
  if (t.id === "shareClaim") return shareClaim();
  if (t.dataset.tap) { const [f, v] = t.dataset.tap.split(":"); return tapAnswer(f, v); }
  if (t.hasAttribute("data-weight")) {
    const v = parseFloat($("#wIn").value);
    if (v >= 1 && v <= 6) tapAnswer("weight", v);
    return;
  }
});

$("#mic").addEventListener("click", () => {
  if (rec?.finish) { rec.finish(); return; } // recording: tap again = "I'm done"
  if (rec) { stopListening(); return; }
  if ("speechSynthesis" in window) speechSynthesis.cancel();
  if (view !== "visit" || convo.step === "idle" || convo.step === "saved") return startConversation();
  convo.paused = false;
  listen();
});

$("#typeForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const v = $("#typed").value;
  $("#typed").value = "";
  stopListening();
  if (view !== "visit") { resetConvo(); show("visit"); convo.step = "baby"; }
  if (convo.step === "saved") convo.step = "idle";
  handle(v, 1);
});

async function shareClaim() {
  const text = claimText();
  try {
    if (navigator.share) return await navigator.share({ text });
  } catch (e) {
    if (e.name === "AbortError") return;
  }
  try {
    await navigator.clipboard.writeText(text);
    toast(S().ui.copied);
  } catch {
    prompt("", text);
  }
}
// Her name, village and sub-centre: typed once on the claim form, remembered after.
document.addEventListener("input", (e) => {
  const k = e.target.dataset?.profile;
  if (!k) return;
  data.profile = { ...(data.profile || {}), [k]: e.target.value };
  persist();
});

$("#saveYes").addEventListener("click", () => { stopListening(); logLine("her", S().ui.saveVisit); save(); });
$("#saveNo").addEventListener("click", () => { stopListening(); logLine("her", S().ui.changeSomething); ask(S().whatChange, "fix"); });
$("#endBtn").addEventListener("click", () => {
  stopListening();
  if ("speechSynthesis" in window) speechSynthesis.cancel();
  resetConvo();
  show("home");
});
for (const l of document.querySelectorAll("[data-lang]"))
  l.addEventListener("click", () => { data.lang = l.dataset.lang; persist(); render(); });
$("#keyForm").addEventListener("submit", (e) => {
  e.preventDefault();
  data.geminiKey = $("#keyIn").value.trim();
  data.voice = $("#voiceSel").value;
  data.speak = $("#speakSel").value === "on";
  browserVoiceBroken = false;
  persist();
  toast("Settings saved");
  render();
});
$("#resetBtn").addEventListener("click", () => {
  if (!confirm("Reset to the sample babies? Visits you logged will be deleted.")) return;
  data.babies = seed();
  persist();
  show("home");
});

if (location.hash.startsWith("#setup=")) {
  data.geminiKey = decodeURIComponent(location.hash.slice(7));
  persist();
  history.replaceState(null, "", location.pathname + location.search);
}
if (params.get("lang") in LANGS) data.lang = params.get("lang");
if ("speechSynthesis" in window) {
  loadVoices();
  speechSynthesis.addEventListener?.("voiceschanged", () => { loadVoices(); if (view === "settings") render(); });
}
if ("serviceWorker" in navigator && location.protocol !== "file:") navigator.serviceWorker.register("sw.js").catch(() => {});
render();
// Keep page content clear of the fixed dock, whose height changes with the captions.
new ResizeObserver(() => (document.body.style.paddingBottom = $("#dock").offsetHeight + 16 + "px")).observe($("#dock"));

// Testing: ?quiet&say=Meena's baby|weight 2.8|yes plays utterances through the conversation.
if (params.has("say")) {
  resetConvo();
  show("visit");
  convo.step = "baby";
  for (const u of params.get("say").split("|")) await handle(u, 1);
}
if (params.get("view") in { home: 1, month: 1, claim: 1, settings: 1 }) show(params.get("view"));
if (params.get("baby")) show("baby", data.babies.find((b) => b.id === params.get("baby")));

// For testing in a browser console or headless run.
window.ashavaani = { handle, data, convo, startConversation };
