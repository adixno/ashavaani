// Phrases an ASHA might actually say, in English, Hindi, Tamil and the mixes in between.
// Run with: npm test   (or: node --test tests/)
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parseFields, parseWeight, parseYesNo, parseCommand, parseQuery, matchName, parseDays, isNewBaby,
} from "../parser.js";

// [what she says, field the app just asked about (or null), fields we expect, flags we expect]
const REPORTS = [
  // English
  ["weight 2.8 kg, feeding well, cord dry", null, { weight: 2.8, feeding: "well", cord: "dry" }],
  ["baby is 2 kilo 750 gram", null, { weight: 2.75 }],
  ["2800 grams", null, { weight: 2.8 }],
  ["she has fever and is not feeding", null, { temperature: "fever", feeding: "not" }],
  ["not feeding well", null, { feeding: "poorly" }],
  ["cord is red, some yellow on the face", null, { cord: "red", jaundice: "face" }],
  ["yellow palms and soles", null, { jaundice: "palms" }],
  ["breathing fast, chest indrawing", null, { breathing: "indrawing" }],
  ["body feels cold", null, { temperature: "cold" }],
  ["some pus there", null, { cord: "pus" }],
  ["no pus, cord is dry", null, { cord: "dry" }],
  ["few boils on the skin", null, { skin: "pustules" }],
  ["skin is fine, no rash", null, { skin: "normal" }],

  // Hinglish, Latin script
  ["vajan 2.6 kilo, doodh theek pee raha hai", null, { weight: 2.6, feeding: "well" }],
  ["bukhar nahi hai, naal sukhi hai", null, { temperature: "normal", cord: "dry" }],
  ["doodh nahi pee raha", null, { feeding: "not" }],
  ["thoda peela hai chehre pe", null, { jaundice: "face" }],
  ["saans tez chal rahi hai", null, { breathing: "fast" }],

  // Hindi, Devanagari
  ["वजन ढाई किलो है", null, { weight: 2.5 }],
  ["बुखार है और दूध नहीं पी रहा", null, { temperature: "fever", feeding: "not" }],
  ["नाल सूखी है, त्वचा ठीक है", null, { cord: "dry", skin: "normal" }],
  ["हथेली पीली है", null, { jaundice: "palms" }],
  ["डेढ़ किलो", null, { weight: 1.5 }],
  ["saadhe teen kilo", null, { weight: 3.5 }],
  ["पौने तीन किलो", null, { weight: 2.75 }],
  ["sawa do kilo", null, { weight: 2.25 }],

  // Tamil, colloquial, Tamil script and Latin
  ["எடை மூணு கிலோ, பால் நல்லா குடிக்குது", null, { weight: 3, feeding: "well" }],
  ["காய்ச்சல் இல்ல, தொப்புள் காஞ்சிருக்கு", null, { temperature: "normal", cord: "dry" }],
  ["பால் குடிக்கல", null, { feeding: "not" }],
  ["edai 2.9 kilo, paal nalla kudikkudhu", null, { weight: 2.9, feeding: "well" }],
  ["kaichal illa", null, { temperature: "normal" }],
  ["ரெண்டரை கிலோ", null, { weight: 2.5 }],
  ["எடை ரெண்டே முக்கால் கிலோ", null, { weight: 2.75 }],
  ["moone kaal kilo", null, { weight: 3.25 }],
  ["edai rende mukkaal kilo", null, { weight: 2.75 }],
  ["weight das kilo", null, { weight: 10 }],
  ["udambu jillunu irukku", null, { temperature: "cold" }],

  // Short answers to the question just asked
  ["normal", "temperature", { temperature: "normal" }],
  ["nahi", "jaundice", { jaundice: "none" }],
  ["haan", "jaundice", { jaundice: "face" }],
  ["இல்ல", "skin", { skin: "normal" }],
  ["theek hai", "breathing", { breathing: "normal" }],
  ["2.4", "weight", { weight: 2.4 }],
  ["மூணு", "weight", { weight: 3 }],
];

for (const [said, asking, want] of REPORTS) {
  test(`report: "${said}"${asking ? ` (asked ${asking})` : ""}`, () => {
    const got = parseFields(said, asking).fields;
    for (const [k, v] of Object.entries(want)) assert.equal(got[k], v, `${k} in ${JSON.stringify(got)}`);
  });
}

test("danger flags: fits and limp", () => {
  assert.equal(parseFields("baby had fits last night").fits, true);
  assert.equal(parseFields("no fits").fits, false);
  assert.equal(parseFields("bachcha sust hai, dheela pad gaya").limp, true);
});

test("everything fine fills the rest", () => {
  for (const s of ["sab theek hai", "everything normal", "எல்லாம் நார்மல்", "सब ठीक है"]) {
    assert.equal(parseFields(s).allOk, true, s);
  }
});

test("a note is kept as written", () => {
  assert.equal(parseFields("note: mother wants a follow-up call").note, "mother wants a follow-up call");
});

test("weight is not taken from a visit day", () => {
  assert.equal(parseWeight("day 7 visit for Meena"), null);
  assert.equal(parseFields("Meena's baby, day 7, feeding well").fields.weight, undefined);
});

test("yes and no in three languages", () => {
  for (const s of ["yes", "haan", "हाँ", "aama", "ஆமா", "சரி", "save karo"]) assert.equal(parseYesNo(s), "yes", s);
  for (const s of ["no", "nahi", "नहीं", "illa", "இல்ல", "galat hai", "வேண்டாம்"]) assert.equal(parseYesNo(s), "no", s);
  assert.equal(parseYesNo("2.8 kilo"), null);
});

test("commands", () => {
  assert.deepEqual(parseCommand("ruko"), { cmd: "stop" });
  assert.deepEqual(parseCommand("நிறுத்து"), { cmd: "stop" });
  assert.deepEqual(parseCommand("phir se bolo"), { cmd: "repeat" });
  assert.deepEqual(parseCommand("weight galat hai"), { cmd: "change", field: "weight" });
  assert.deepEqual(parseCommand("எடை தப்பு"), { cmd: "change", field: "weight" });
});

test("questions she can ask the app", () => {
  assert.equal(parseQuery("aaj kiska visit hai"), "due");
  assert.equal(parseQuery("இன்னைக்கு யாரு"), "due");
  assert.equal(parseQuery("is mahine kitna paisa milega"), "money");
  assert.equal(parseQuery("எவ்வளவு காசு வரும்"), "money");
});

const BABIES = [
  { id: "b1", mother: "Meena", names: { hi: "मीना", ta: "மீனா" } },
  { id: "b2", mother: "Priya", names: { hi: "प्रिया", ta: "பிரியா" } },
  { id: "b3", mother: "Lakshmi", names: { hi: "लक्ष्मी", ta: "லட்சுமி" }, aliases: ["laxmi"] },
];

test("names: exact, misheard and in other scripts", () => {
  const top = (s) => matchName(s, BABIES)[0];
  assert.equal(top("Meena's baby").baby.id, "b1");
  assert.equal(top("Mina ka bachcha").baby.id, "b1");
  assert.equal(top("மீனா குழந்தை").baby.id, "b1");
  assert.equal(top("प्रिया").baby.id, "b2");
  assert.equal(top("Laxmi").baby.id, "b3");
  assert.ok(top("Lakshmy").score >= 0.5);
});

test("new baby and age", () => {
  assert.equal(isNewBaby("naya bachcha hai"), true);
  assert.equal(isNewBaby("புது குழந்தை"), true);
  assert.equal(parseDays("3 din"), 3);
  assert.equal(parseDays("பத்து நாள்"), 10);
  assert.equal(parseDays("aaj hua"), 0);
  assert.equal(parseDays("नेत्तु"), null);
});
