# AshaVaani

A voice visit log for ASHA workers doing home-based newborn care (HBNC) visits on days 3, 7, 14, 21, 28 and 42.

She says the visit out loud in Hindi, Tamil, English or a mix of them ("Meena ka baby, vajan dhai kilo, doodh theek pee raha, naal sukhi"). The app fills the newborn checklist, asks only for what she left out, warns her the moment she mentions a danger sign, reads the record back, and saves it after she says yes. At the end of the month it turns her visits into the register and incentive claim her ANM verifies.

**Try it:** https://adixno.github.io/ashavaani/ (Chrome on Android works best; it starts with four sample babies.)

## Run it

```
docker compose up --build
```

Then open http://localhost:8080. No keys or accounts are needed. Without Docker, serve the folder with any static server, e.g. `python3 -m http.server`.

Run the language tests (Node 20 or newer, no install step):

```
npm test
```

## What a visit sounds like

| She says | The app does |
| --- | --- |
| "Meena's baby" | Finds Meena (also from "Mina", "मीना", "மீனா"), sees day 7 is due, asks for the weight |
| "ढाई किलो, दूध ठीक पी रहा है" | Records 2.5 kg and feeding well, then asks about temperature |
| "bukhar hai" | Records fever, says it is a danger sign and to refer today, then carries on |
| "sab theek hai" | Marks everything not yet said as normal |
| "weight galat hai" | Asks for the weight again, reads back only what changed |
| "ஆமா" / "haan" / "yes" | Saves the visit |
| "aaj kiska visit hai?" | Reads out who is due today |
| "is mahine kitna paisa?" | Reads out this month's incentive |

## How it works

| File | What it does |
| --- | --- |
| `parser.js` | Understands what she said, with no internet and no AI: weights in digits, words and fractions (2.8, "two point eight", "ढाई", "ரெண்டே முக்கால்"), checklist answers, yes and no, corrections, questions, and mothers' names with fuzzy matching. English, Hindi and Tamil, in Latin, Devanagari or Tamil script. |
| `app.js` | The conversation (which field to ask next, danger-sign rules, weight sanity checks, read-back), the visit schedule, the incentive total, the claim form, and the screens. |
| `i18n.js` | Everything the app says and shows, in English, Hindi and colloquial Tamil. |
| `sw.js` | Caches the app so it opens and works with no signal. |
| `tests/parser.test.js` | 51 tests built from real phrasings in all three languages. |

Speech goes in through the browser's speech recognizer (Chrome and Android). In browsers without one, such as Firefox, the app records the audio and, if a Gemini key is set, has Gemini write out what was said. Replies are spoken only when the phone has a natural-sounding voice for the language; otherwise they appear as captions, because a robotic Tamil or Hindi voice is worse than none.

## What it depends on, and what happens without it

| Dependency | Used for | If it fails or gets expensive |
| --- | --- | --- |
| Browser speech recognition (Google, built into Chrome and Android) | Hearing her | Free on the phone. Without it, recording plus Gemini, or the type-in box. |
| Phone text-to-speech | Speaking replies | Captions only. |
| Google Gemini API (optional, her own free key) | Unusual phrasing; transcription in Firefox | Everything core runs on `parser.js` with no key. |
| No server of our own | | Nothing to go down. Records stay on the phone. |

## Limits (honest ones)

- The parser was tested against typed phrases, not yet against a range of real voices in noisy homes.
- Records live in the phone's browser storage. Clearing browser data deletes them, and there is no sync or backup yet.
- The incentive is a flat ₹250 per completed schedule. Real rates and rules differ by state.
- The claim form follows the shape of an HBNC register, not any one state's official format.
- Sample data only. This is a hackathon prototype, not an approved health record.

## Testing hooks

`?quiet` turns off speech; `?say=a|b|c` plays utterances through the conversation, e.g. `?quiet&say=Meena's baby, weight 2.8 kilo|yes`. `?lang=hi|ta`, `?view=month|claim|settings` and `?baby=b1` open a given screen.
