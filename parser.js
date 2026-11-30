// Rule-based understanding of what the ASHA says, in English, Hindi and Tamil
// (Latin, Devanagari or Tamil script, mixed freely). Works offline, no AI needed.
// The optional Gemini layer in app.js improves on this but never replaces it.

export const FIELDS = ["weight", "temperature", "feeding", "cord", "skin", "jaundice", "breathing"];

export const OPTIONS = {
  temperature: ["normal", "cold", "fever"],
  feeding: ["well", "poorly", "not"],
  cord: ["dry", "red", "pus"],
  skin: ["normal", "pustules"],
  jaundice: ["none", "face", "palms"],
  breathing: ["normal", "fast", "indrawing"],
};

export const NORMAL = {
  temperature: "normal", feeding: "well", cord: "dry", skin: "normal", jaundice: "none", breathing: "normal",
};

// A value that is a danger sign in the newborn-care protocol, per field.
export const DANGER = {
  temperature: ["cold", "fever"],
  feeding: ["not"],
  breathing: ["fast", "indrawing"],
  jaundice: ["palms"],
};

const r = (s) => new RegExp(s, "i");

// Latin words need word boundaries; Indian scripts are matched as substrings.
const NEG = r("\\b(no|not|nahi|nahin|nai|nhi|illa|illai|none)\\b|नहीं|नही|இல்ல|இல்லை|ಇಲ್ಲ");
const OKAY = r("\\b(normal|fine|ok|okay|good|well|theek|thik|sahi|nalla|nallaa|sari|seri|correct)\\b|ठीक|सही|अच्छ|நார்மல்|நல்லா|நல்ல|சரி|நார்மல");

const KEY = {
  weight: r("\\b(weight|wt|vajan|wajan|vazan|wazan|edai|kg|kgs|kilo|kilos|kilogram|grams?)\\b|वज़न|वजन|किलो|ग्राम|எடை|கிலோ|கிராம்"),
  temperature: r("\\b(temp|temperature|fever|bukhar|bukhaar|cold|thanda|thandi|garam|hot|kaichal|kaychal|jillunu|chillunu|soodu|body heat)\\b|बुखार|ठंड|गरम|गर्म|तापमान|காய்ச்சல்|சூடு|சில்லு|ஜில்லு"),
  feeding: r("\\b(feed|feeding|feeds|drinking|milk|doodh|dudh|breastfeed\\w*|paal|kudikk\\w*|pee raha|pee rahi|pi raha|pi rahi|suck\\w*)\\b|दूध|पी रह|पीता|पीती|स्तनपान|பால்|குடிக்|குடிச்"),
  cord: r("\\b(cord|naal|nal|navel|nabhi|thoppul|kodi|umbilical)\\b|नाल|नाभि|தொப்புள்|கொடி"),
  skin: r("\\b(skin|twacha|thol|pustules?|boils?|daane|dane|fode|phode|rash|spots?|koppulam|blisters?)\\b|त्वचा|दाने|फोड़|फोड|चमड़ी|தோல்|கொப்புள"),
  jaundice: r("\\b(jaundice|yellow|peela|peeli|pila|piliya|manjal|manjala)\\b|पील|மஞ்சள்"),
  breathing: r("\\b(breath\\w*|saans|sans|moochu|moochi|chest|pasli|nenju|respiration)\\b|साँस|सांस|सास|पसली|மூச்சு|நெஞ்சு"),
  fits: r("\\b(fits?|seizures?|convuls\\w*|jhatke|jhatka|daure|daura|valippu)\\b|झटक|दौर|वलिप|வலிப்பு"),
  limp: r("\\b(limp|lethargic|unresponsive|floppy|sust|dheela|sorvaa|sorva|very sleepy|too sleepy|bahut so)\\b|सुस्त|ढील|बहुत सो|சோர்வ|துவண்"),
};

const SUB = {
  fever: r("\\b(fever|bukhar|bukhaar|garam|hot|kaichal|kaychal|heat)\\b|बुखार|गरम|गर्म|காய்ச்சல்|சூடா|சூடு"),
  cold: r("\\b(cold|thanda|thandi|cool|jillunu|chillunu)\\b|ठंड|சில்லு|ஜில்லு"),
  feedNot: r("not feeding|no feeding|not drinking|not taking|nahi pee|nahi pi|pee nahi|pi nahi|doodh nahi|kudikkala|kudikkalai|kudikkavillai|नहीं पी|पी नहीं|पीता नहीं|पीती नहीं|दूध नहीं|குடிக்கல|குடிக்கவில்லை|குடிக்க மாட்|பால் குடிக்கல"),
  feedPoorNeg: r("not (feeding|drinking|sucking) (well|properly)|theek se nahi|thik se nahi|sariya kudikkala|ठीक से नहीं|अच्छे से नहीं|சரியா குடிக்கல|ஒழுங்கா குடிக்கல"),
  feedPoor: r("\\b(poor|poorly|less|little|weak|kam|thoda|kammi|konjam|not well)\\b|कम |कम$|थोड़ा|கம்மி|கொஞ்சம்"),
  pus: r("\\b(pus|peep|mavaad|mawad|discharge|seezh|seel)\\b|मवाद|पीप|சீழ்|சீல்"),
  red: r("\\b(red|redness|laal|lal|swollen|swelling|sivappu|sivandhu)\\b|लाल|सूज|சிவப்|சிவந்|வீங்"),
  dry: r("\\b(dry|dried|sukhi|sukha|sookhi|kaanjirukku|kanjiruchu|clean|fallen|fell off|gir gayi)\\b|सूख|गिर|காய்ஞ்|காஞ்ச|காய்ந்|விழுந்"),
  pustule: r("\\b(pustules?|boils?|daane|dane|fode|phode|rash|spots?|koppulam|blisters?)\\b|दाने|फोड़|फोड|கொப்புள"),
  palms: r("\\b(palms?|soles?|feet|foot|hands?|hatheli|haath|talwe|talve|pair|ullangai|paadham|kaal)\\b|हथेल|तलव|हाथ|पैर|உள்ளங்கை|பாதம்|கால்"),
  face: r("\\b(face|eyes?|chehra|chehre|aankh|mugam|mugatthula|kann)\\b|चेहर|आँख|आंख|முகம்|முகத்|கண்"),
  indrawing: r("\\b(chest|indrawing|in-drawing|pasli|nenju|retraction|pulling in)\\b|पसली|नेंजु|நெஞ்சு"),
  fast: r("\\b(fast|rapid|quick|tez|tej|jaldi|vegama|vegamaa|speed)\\b|तेज़|तेज|जल्दी|வேகம"),
};

const ALL_OK = r("\\b(everything|all|sab|baaki|baki|rest|ellam|ellaam|mattha|matha)\\b.*(normal|fine|ok|okay|good|theek|thik|nalla|sari)|(सब|बाकी).*(ठीक|नॉर्मल|सही)|(எல்லாம்|மத்த).*(நார்மல்|நல்லா|சரி|ஓகே)");

const NUM_WORDS = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ek: 1, do: 2, teen: 3, char: 4, chaar: 4, paanch: 5, panch: 5, chhe: 6, che: 6, saat: 7, aath: 8, nau: 9,
  "एक": 1, "दो": 2, "तीन": 3, "चार": 4, "पांच": 5, "पाँच": 5, "छह": 6, "छः": 6, "सात": 7, "आठ": 8, "नौ": 9, "शून्य": 0,
  das: 10, pathu: 10, "दस": 10, "பத்து": 10,
  onnu: 1, rendu: 2, moonu: 3, naalu: 4, anju: 5, aaru: 6, ezhu: 7, ettu: 8, onbadhu: 9,
  "ஒன்னு": 1, "ஒன்று": 1, "ரெண்டு": 2, "இரண்டு": 2, "மூணு": 3, "மூன்று": 3, "நாலு": 4, "நான்கு": 4,
  "அஞ்சு": 5, "ஐந்து": 5, "ஆறு": 6, "ஏழு": 7, "எட்டு": 8, "ஒன்பது": 9,
};
const POINT = r("^(point|dot|decimal|dashamlav|pulli)$|^(पॉइंट|प्वाइंट|दशमलव|பாயிண்ட்|புள்ளி)$");

// How weights are really said: "ढाई किलो" (2½), "साढ़े तीन" (3½), "पौने तीन" (2¾),
// "ரெண்டரை" (2½), "ரெண்டே முக்கால்" (2¾), "மூணே கால்" (3¼).
const TA_ROOT = { "ஒன்ற": 1, "ரெண்ட": 2, "இரண்ட": 2, "மூண": 3, "மூன்ற": 3, "நால": 4, rend: 2, irend: 2, moon: 3, naal: 4, onn: 1 };
const numOf = (w) => NUM_WORDS[w.toLowerCase()] ?? (/^\d+$/.test(w) ? +w : undefined);
function fractions(text) {
  let t = text
    .replace(/\b(dedh|derh|dedd)\b|डेढ़|डेढ/gi, "1.5")
    .replace(/\b(dhai|dhaai|adhai)\b|ढाई/gi, "2.5");
  t = t.replace(/(?:\b(sawa|sava|saadhe|sadhe|sade|paune|pone)\b|(सवा|साढ़े|साढे|पौने))\s+(\S+)/gi, (all, lat, dev, num) => {
    const n = numOf(num);
    if (n === undefined) return all;
    const mod = (lat || dev).toLowerCase();
    const d = /sawa|sava|सवा/.test(mod) ? 0.25 : /paune|pone|पौने/.test(mod) ? -0.25 : 0.5;
    return String(n + d);
  });
  // Tamil: root + அரை / arai (half), root + ே கால் (quarter), root + ே முக்கால் (three quarters).
  t = t.replace(/(ஒன்ற|ரெண்ட|இரண்ட|மூண|மூன்ற|நால)ரை|\b(onn|irend|rend|moon|naal)arai\b/gi, (all, ta, lat) => String(TA_ROOT[(ta || lat).toLowerCase()] + 0.5));
  t = t.replace(/(\S+?)ே?\s+(முக்கால்|கால்)(?=\s|$)/g, (all, num, frac) => {
    const n = numOf(num) ?? numOf(num.replace(/ே$/, "") + "ு");
    return n === undefined ? all : String(n + (frac === "கால்" ? 0.25 : 0.75));
  });
  t = t.replace(/\b(\S+?)e\s+(mukk?aa?l|kaa?l)\b/gi, (all, num, frac) => {
    const n = numOf(num + "u") ?? numOf(num);
    return n === undefined ? all : String(n + (/mukk/i.test(frac) ? 0.75 : 0.25));
  });
  return t;
}

// Turn spelled-out numbers into digits: "two point eight" -> "2.8", "दो पॉइंट आठ" -> "2.8".
export function normaliseNumbers(text) {
  const words = fractions(text).split(/\s+/);
  const out = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i].toLowerCase().replace(/[,.।]+$/, "");
    const n = NUM_WORDS[w];
    const isDigit = /^\d+$/.test(w);
    if ((n !== undefined || isDigit) && POINT.test((words[i + 1] || "").toLowerCase())) {
      const nextW = (words[i + 2] || "").toLowerCase().replace(/[,.।]+$/, "");
      const m = /^\d+$/.test(nextW) ? nextW : NUM_WORDS[nextW];
      if (m !== undefined) {
        out.push(`${isDigit ? w : n}.${m}`);
        i += 2;
        continue;
      }
    }
    out.push(n !== undefined ? String(n) : words[i]);
  }
  return out.join(" ");
}

export function parseWeight(text, forced) {
  const t = normaliseNumbers(text);
  // "2 kilo 800 gram"
  let m = t.match(/(\d+)\s*(?:kg|kgs|kilo\w*|किलो|கிலோ)\s*(\d{2,3})\s*(?:g|gm|grams?|ग्राम|கிராம்)?/i);
  if (m) return +m[1] + +m[2].padEnd(3, "0") / 1000;
  // A number followed by a unit, else a number soon after the word "weight", else (when asked) any number.
  m =
    t.match(/(\d+(?:[.,]\d+)?)\s*(?:kgs?\b|kilo\w*|किलो|கிலோ|gm?\b|grams?\b|ग्राम|கிராம்)/i) ||
    t.match(/(?:weight|wt|vajan|wajan|vazan|wazan|edai|वज़न|वजन|எடை)\D{0,15}?(\d+(?:[.,]\d+)?)/i) ||
    (forced ? t.match(/(\d+(?:[.,]\d+)?)/) : null);
  if (!m) return null;
  let v = parseFloat(m[1].replace(",", "."));
  if (/gram|ग्राम|கிராம்/i.test(t) || v >= 400) v = v / 1000;
  return Math.round(v * 100) / 100;
}

function classify(field, c, forced) {
  const neg = NEG.test(c);
  const ok = OKAY.test(c);
  switch (field) {
    case "temperature":
      if (SUB.fever.test(c)) return neg ? "normal" : "fever";
      if (SUB.cold.test(c)) return neg ? "normal" : "cold";
      if (ok || (forced && neg)) return "normal";
      return null;
    case "feeding":
      if (SUB.feedPoorNeg.test(c)) return "poorly";
      if (SUB.feedNot.test(c)) return "not";
      if (SUB.feedPoor.test(c)) return "poorly";
      if (neg && !ok) return forced || KEY.feeding.test(c) ? "not" : null;
      if (ok || (!forced && KEY.feeding.test(c))) return "well";
      return null;
    case "cord":
      if (SUB.pus.test(c)) return neg ? "dry" : "pus";
      if (SUB.red.test(c)) return neg ? "dry" : "red";
      if (SUB.dry.test(c) || ok || (forced && neg)) return "dry";
      return null;
    case "skin":
      if (SUB.pustule.test(c)) return neg ? "normal" : "pustules";
      if (ok || neg) return "normal";
      return null;
    case "jaundice":
      if (neg) return "none";
      if (SUB.palms.test(c)) return "palms";
      if (SUB.face.test(c)) return "face";
      if (KEY.jaundice.test(c)) return "face";
      if (ok) return "none";
      return null;
    case "breathing":
      if (SUB.indrawing.test(c)) return neg ? "normal" : "indrawing";
      if (SUB.fast.test(c)) return neg ? "normal" : "fast";
      if (ok || (forced && neg)) return "normal";
      return null;
  }
  return null;
}

function clauses(text) {
  return text
    .split(/,|;|।|\?|!|\.(?!\d)|\band\b|\baur\b|\bphir\b|\bthen\b|और|फिर|அப்புறம்/i)
    .map((s) => s.trim())
    .filter(Boolean);
}

// Pull checklist values out of one utterance.
// `asking` is the field the app just asked about, so a bare "normal" or "nahi" answers it.
// Returns { fields: {...}, fits, limp, allOk, note }.
export function parseFields(text, asking = null) {
  const out = { fields: {}, fits: false, limp: false, allOk: false, note: null };
  const raw = text.trim();
  const noteM = raw.match(/^(?:note|नोट|நோட்)\s*[:,-]?\s*(.+)$/i);
  if (noteM) {
    out.note = noteM[1];
    return out;
  }

  const w = parseWeight(raw, asking === "weight");
  if (w !== null) out.fields.weight = w;

  const parts = clauses(raw);
  for (const c of parts) {
    if (ALL_OK.test(c)) out.allOk = true;
    if (KEY.fits.test(c) && !NEG.test(c)) out.fits = true;
    if (KEY.limp.test(c) && !NEG.test(c)) out.limp = true;
    // "some pus" with no field word: pus only ever means the cord here.
    if (SUB.pus.test(c) && !NEG.test(c) && !KEY.cord.test(c)) out.fields.cord = "pus";
    for (const f of FIELDS) {
      if (f === "weight") continue;
      if (!KEY[f].test(c)) continue;
      const v = classify(f, c, false);
      if (v) out.fields[f] = v;
    }
  }

  // A short answer to the question just asked, with no field word in it.
  if (asking && asking !== "weight" && out.fields[asking] === undefined) {
    const v = classify(asking, raw, true);
    if (v) out.fields[asking] = v;
    else if (YES.test(raw) && (asking === "jaundice" || asking === "skin")) {
      out.fields[asking] = asking === "jaundice" ? "face" : "pustules";
    }
  }
  return out;
}

const YES = r("^\\s*(yes|yeah|yep|haan|haa|ha|han|ji|ji haan|aama|aamaa|aamam|aam|sari|seri|ok|okay|save|correct|theek hai|save karo|save pannu)\\b|हाँ|हां|जी|ठीक है|सेव|ஆமா|ஆமாம்|சரி|ஓகே|சேவ்");
const NO = r("^\\s*(no|nope|nahi|nahin|nai|na|illa|illai|venda|vendam|wrong|galat)\\b|नहीं|नही|ना\\b|गलत|ग़लत|இல்ல|இல்லை|வேண்டா|தப்பு");

export function parseYesNo(text) {
  const t = text.trim().toLowerCase();
  if (NO.test(t)) return "no";
  if (YES.test(t)) return "yes";
  return null;
}

const STOP = r("^\\s*(stop|ruko|ruk jao|bas|niruthu|nirutthu|pause|wait)\\b|रुको|रुक जाओ|बस|நிறுத்து|நில்லு|போதும்");
const REPEAT = r("\\b(repeat|again|phir se|fir se|dobara|thirumba sollu|thirumba|once more)\\b|फिर से|दोबारा|திரும்ப சொல்|மறுபடி");
const CHANGE = r("\\b(change|galat|wrong|edit|maathu|mathu|maattu|thappu|correct the)\\b|गलत|ग़लत|बदल|மாத்து|மாற்று|தப்பு");
const DUE = r("\\b(due|today|aaj|innaikku|inniki|indru)\\b|आज|இன்னைக்கு|இன்று");
const WHO = r("\\b(who|whose|kis|kiska|kiski|kaun|yaar|yaaru|which)\\b|किस|कौन|யார|யாரு");
const MONEY = r("\\b(how much|kitna|kitne|incentive|paisa|paise|money|evvalavu|evlo|kaasu|panam|salary|rupees?)\\b|कितना|कितने|पैसा|पैसे|எவ்வளவு|எவ்ளோ|காசு|பணம்");
const NEW_BABY = r("\\b(new baby|new child|naya bachcha|naya baccha|naye|pudhu|puthu)\\b|नया|नई|புது|புதிய");

export function parseCommand(text) {
  const t = text.trim();
  if (STOP.test(t)) return { cmd: "stop" };
  if (REPEAT.test(t) && t.split(/\s+/).length <= 4) return { cmd: "repeat" };
  if (CHANGE.test(t)) {
    const field = FIELDS.find((f) => KEY[f].test(t));
    if (field) return { cmd: "change", field };
  }
  return null;
}

export function parseQuery(text) {
  if (MONEY.test(text)) return "money";
  if (DUE.test(text) || WHO.test(text)) return "due";
  return null;
}

export const isNewBaby = (text) => NEW_BABY.test(text);

// ---------- names ----------

function lev(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

const FILLER = r("\\b(baby|babies|child|bachcha|baccha|bachche|ka|ki|ke|ko|kuzhandhai|kuzhandai|papa|paapa|visit|of|the|s)\\b|बच्चा|बच्चे|का|की|के|குழந்தை|பாப்பா");

// Score each baby against what was said. Returns [{baby, score}] best first, score 0..1.
export function matchName(text, babies) {
  const clean = text.toLowerCase().replace(/'s\b/g, "").replace(/[.,?!।]/g, " ");
  const tokens = clean.split(/\s+/).filter((t) => t && !FILLER.test(t) && t.length > 1);
  return babies
    .map((baby) => {
      let best = 0;
      for (const alias of [baby.mother, ...Object.values(baby.names || {}), ...(baby.aliases || [])]) {
        const a = alias.toLowerCase();
        if (clean.includes(a)) best = 1;
        for (const t of tokens) {
          const s = 1 - lev(t, a) / Math.max(t.length, a.length);
          if (s > best) best = s;
        }
      }
      return { baby, score: best };
    })
    .sort((x, y) => y.score - x.score);
}

// "10 days", "दस दिन", "பத்து நாள்" -> number of days, for a new baby's age.
export function parseDays(text) {
  const t = normaliseNumbers(text.replace(/\b(ten|das)\b|दस|பத்து/gi, "10"));
  const m = t.match(/\d+/);
  if (m) return +m[0];
  if (/\b(today|aaj|innaikku)\b|आज|இன்னைக்கு/i.test(text)) return 0;
  if (/\b(yesterday|kal|nethu)\b|कल|நேத்து/i.test(text)) return 1;
  return null;
}
