# AshaVaani

A voice visit log for ASHA workers doing home-based newborn care (HBNC) visits.
She speaks the visit in Hindi, Tamil, English or a mix; the app fills the newborn
checklist, asks aloud only for what is missing, flags danger signs for same-day
referral, reads the record back before saving, and totals her monthly incentive.

Static web app, no build step, no keys needed to start.

Run it: `docker compose up`, then open http://localhost:8080 in Chrome. Or serve the folder with any web server (`python3 -m http.server`).

- Speech in and out: the browser's Web Speech API. Voice input needs Chrome or Edge
  (Android Chrome is the target); other browsers fall back to the "type here" box.
- Understanding: `parser.js` handles English, Hindi and Tamil (Latin, Devanagari and
  Tamil script, colloquial forms) on the phone with no internet. An optional free
  Google Gemini key (Settings, or a `#setup=<key>` link) adds an AI pass for unusual phrasing.
- Data: stored on the phone (localStorage), seeded with four sample babies.

Testing: `?quiet` turns off speech output; `?say=a|b|c` plays utterances through the
conversation, e.g. `?quiet&say=Meena's baby, weight 2.8 kilo|yes`. `?lang=hi|ta`,
`?view=month`, `?baby=b1` open specific screens.
