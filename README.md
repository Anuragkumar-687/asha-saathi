# ASHA Saathi · आशा साथी

**Speak. The record writes itself.**

A phone app for India's ASHA health workers. After a home visit she simply talks in Hindi. The app fills in the record, reads it back to her, and warns her about danger signs so the patient gets help the same day.

| ▶ Live demo | 🎬 2-minute video | 📊 Pitch deck |
|---|---|---|
| [asha-saathi-28s3.onrender.com](https://asha-saathi-28s3.onrender.com)<br><sub>Open in Chrome, allow the microphone. The free server may take ~30 s to wake up.</sub> | [youtu.be/1Tok8a6V0V4](https://youtu.be/1Tok8a6V0V4) | [docs/ASHA-Saathi-Pitch-Deck.pdf](docs/ASHA-Saathi-Pitch-Deck.pdf) |

> Built for **India Runs on Voice** (Scaler × Wispr Flow), theme **Healthcare access**, by Team Room_Mates.

![ASHA Saathi on a laptop: the story on the left, the phone app on the right](docs/images/desktop.jpg)

---

## The problem, in one minute

India has more than **10 lakh ASHA workers**. They are the first health contact for pregnant women, new mothers and babies in villages.

After every home visit, an ASHA has to **write everything in a paper register**: name, month of pregnancy, BP, weight, health problems, vaccines. She does this standing in a courtyard, often hours later, from memory.

So records are late or incomplete, and **danger signs get missed**, like very high BP with swelling in a pregnant woman.

## Our answer: a short conversation instead of a form

| 1. The app asks | 2. She answers | 3. It reads back | 4. It checks for danger |
|:---:|:---:|:---:|:---:|
| <img src="docs/images/q1.png" width="190" alt="The app asks the patient's name"> | <img src="docs/images/bp.png" width="190" alt="She answers by voice and the record fills in"> | <img src="docs/images/review.png" width="190" alt="The full record is read back"> | <img src="docs/images/result.png" width="190" alt="A danger sign is shown and spoken"> |
| Out loud, in Hindi, one question at a time: *"मरीज़ का नाम बताइए"* (What is the patient's name?) | In her own words: "सुनीता देवी", "सात" (seven), "150 बाय 100". Each answer appears as a green chip. | *"…क्या यह सही है?"* (Is this correct?) She says **"हाँ"** to save. | A red warning appears **and is spoken**: refer to the ANM or PHC today. |

- **"नहीं" (no) skips a question.** Didn't check weight? Just say "nahin".
- **Fixing a mistake is just talking.** She says *"नहीं, आठ महीने"* (no, eight months) and only that one field changes. It is highlighted in yellow.
- **Say it all at once if you like.** An experienced worker can say the whole visit in one sentence, and the app asks only what is still missing.
- **It never guesses.** If she didn't say something, it stays empty. Impossible numbers (like BP 310) are asked again.

## After the visit: it remembers and follows up

| Patient history | Referral follow-up | Today's plan | All records |
|:---:|:---:|:---:|:---:|
| <img src="docs/images/history.png" width="190" alt="Patient history with BP chart"> | <img src="docs/images/followup.png" width="190" alt="The app asks if the patient reached the PHC"> | <img src="docs/images/home.png" width="190" alt="Today's plan"> | <img src="docs/images/records.png" width="190" alt="Records list"> |
| Tap any name: every visit, a BP chart, weight change, and the next check-up date. | Next morning: *"Did Meena Devi reach the PHC?"* "Haan" closes it. After 3 days it tells her to inform the ANM. | *"आज किसके घर जाना है?"* (Whose homes today?) Open referrals, check-ups and vaccines that are due. | Search by voice, filter referrals, download everything as a spreadsheet (CSV) for her supervisor. |

It also **warns when BP is rising across visits**, even before it crosses the danger line, and it **installs like an app and works offline** (visits are saved on the phone; speech itself needs internet, so offline she can type).

## Safety first

- **Never diagnoses.** It never names a disease or suggests medicine. It only says "refer today". A test checks this.
- **Never guesses.** Unsaid fields stay empty.
- **Data stays on her phone** in this prototype. All patients in the demo are made up.
- Before real use, the danger-sign rules must be reviewed by doctors and the state health department.

## Try it yourself

**Easiest:** open the [live demo](https://asha-saathi-28s3.onrender.com) in **Chrome**, allow the microphone, and tap the pink mic.

**On your computer (one command, no keys needed):**

```bash
docker compose up
```

Then open **http://localhost:3000** in Chrome or Edge.

- No microphone? Every step also accepts typing, and the **sample visits** on the home screen run the exact same flow.
- Without Docker: `npm install && npm start`. Run the tests with `npm test` (26 tests).
- Optional: copy `.env.example` to `.env` and add `ANTHROPIC_API_KEY` to let Claude understand messy speech. If it fails, the app falls back to its built-in rules automatically.

## How it works inside

![Under the hood: what she said, the structured record, and the rules that ran](docs/images/under-the-hood.jpg)

```
 her voice ──► Chrome speech-to-text (Hindi) ──► text
                                                  │
                          understand (our Hindi/Hinglish rules, or Claude if a key is set)
                                                  │
 her ear  ◄── read back in Hindi ◄── record card ◄┘
                                     │  "हाँ" / a correction
                                     ▼
                        11 danger-sign rules ──► spoken warning + referral
                                     │
                        saved on the phone ──► history, follow-up, today's plan, CSV
```

| Part | File | What it does |
|---|---|---|
| Screens and voice loop | `public/js/app.js` | Asks, listens, reads back, saves, shows warnings |
| Speaking and listening | `public/js/voice.js` | Hindi speech in and out, natural voice, waits for a real pause |
| Voice interview | `public/js/core/interview.js` | Which question comes next; "nahin" skips; never takes a name from a symptom answer |
| Understanding Hindi | `public/js/core/parser.js`, `lexicon.js` | Names, BP ("130 by 90", "130 बटा 90"), months, symptoms, vaccines, corrections |
| Danger-sign rules | `public/js/core/rules.js` | 11 rules stored as data, easy for health officers to review |
| Follow-up | `public/js/core/followup.js` | Open referrals, yes/no answers, tell the ANM after 3 days |
| Patient history | `public/js/core/timeline.js` | Visits per patient, BP trend, next due date |
| Today's plan | `public/js/core/assistant.js` | Who to visit today; voice commands |
| Works offline | `public/sw.js`, `public/manifest.webmanifest` | Installable app, opens without internet |
| Server | `server/index.js`, `server/claude.js` | Serves the app; optional Claude understanding with safe fallback |
| Tests | `test/core.test.js` | 26 tests for parsing, corrections, interview, rules, follow-up, history |

## What's next

- **More languages:** Bhojpuri and other dialects with Indian speech models (Bhashini, AI4Bharat, Sarvam).
- **Supervisor screen:** ANMs see open referrals and missed vaccines for all their ASHAs.
- **Government link:** send records in the official RCH / ANMOL format, so nothing is entered twice.
- **Pilot:** 5 ASHAs for 2 weeks, measuring time saved and referrals that actually reach care.

## License

MIT
