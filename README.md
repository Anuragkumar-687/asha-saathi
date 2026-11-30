# ASHA Saathi · आशा साथी

**Voice-first home-visit records for India's ASHA workers.**
She speaks one sentence in Hindi. The record fills itself, she confirms by voice, and danger signs are flagged for referral on the spot.

> **Live demo:** https://asha-saathi-28s3.onrender.com (open in Chrome, allow the microphone; the free server may take ~30 s to wake up)
>
> Built for **India Runs on Voice** (Scaler × Wispr Flow), theme: **Healthcare access**. Team: Room_Mates.

---

## The problem

India has more than **10 lakh ASHA workers**, the first point of contact for mother and child health in villages. After every home visit she fills a long register or an English-heavy app: name, month of pregnancy, BP, weight, vaccines, warning signs. She is standing in someone's courtyard, holding a BP machine or a baby's card, often typing slowly on a low-cost phone.

The result: records written days later from memory, blank fields, missed vaccine dates, and danger signs such as high BP with swelling that are written down but not acted on.

## What ASHA Saathi does

One core flow, end to end, by voice:

1. **A voice interview, like the register's columns.** She taps the big mic and the app asks, aloud, one question at a time about the patient she just visited: *"मरीज़ का नाम बताइए"*, *"कौन सा महीना चल रहा है?"*, *"बीपी कितना है?"*, *"कोई तकलीफ़?"*, *"आज कोई टीका लगा?"*. She answers by voice; *"नहीं"* / *"कुछ नहीं"* skips a question.
   An experienced worker can say the whole visit in one go (*"सुनीता देवी सात महीने की गर्भवती बीपी 150 बाय 100 पैरों में सूजन…"*) and the app asks only what is still missing.
2. **Understand.** Answers become a structured record: name, visit type, pregnancy month, BP, weight, symptoms, vaccine. Fields she did not mention stay empty. The app never guesses.
3. **Read back.** The app reads the record aloud in Hindi: *"सुनीता देवी, 7 महीने की गर्भवती, बीपी 150 बटा 100, … क्या यह सही है?"*
4. **Correct by voice.** She says *"हाँ"* to save, or a fix like *"नहीं, आठ महीने"*. Only that field changes and is read back. *"दोबारा"* starts over.
5. **Danger check.** On save, referral rules run. High BP with swelling and headache shows a red banner and is spoken aloud: *"खतरे का संकेत … कृपया आज ही एएनएम या पीएचसी को रेफ़र करें।"* Urgent signs (bleeding, convulsions, a newborn not feeding) tell her to call 108. The app **never names a disease or suggests medicine**.

It also follows through after the visit:

- **Closes the referral loop by voice.** Every day the app asks: *"मीना देवी को 2 दिन पहले रेफ़र किया था। क्या वे पीएचसी पहुँचीं?"* (Meena Devi was referred 2 days ago. Did she reach the PHC?) *"हाँ, पहुँच गई"* closes the referral; *"नहीं"* logs the attempt and reminds her tomorrow. After 3 days it tells her to inform the ANM. Say *"रेफ़रल के बारे में पूछो"* or tap **पूछें / Ask** on the plan.
- **Keeps each patient's history.** Tap any name: all her visits, a BP chart against the 140/90 lines, weight change, and the next check-up or vaccine date, read aloud on request.
- **Warns when BP is rising** across visits, even before it crosses the referral line: *"पिछली विज़िट से बीपी बढ़ रहा है: 120/78 से 150/100"*.
- **Installs like an app and works offline.** Add it to the home screen. With no network it still opens and saves visits (typed input, on-device parser); speech comes back when the network does.

And:

- **Asks only for what is missing.** No name? *"मरीज़ का नाम क्या है?"*
- **Questions impossible numbers.** *"BP 310 बताया, क्या यह सही है?"*
- **Plans her day by voice.** *"आज किसके घर जाना है?"* reads out open referrals, pregnancy check-ups that are due, and child vaccines due within 7 days (from the national immunisation schedule).
- **Finds records by voice.** *"मीना देवी का रिकॉर्ड दिखाओ"*.
- **Exports CSV** for her supervisor (ANM / PHC).
- Understands **Devanagari and Roman script, Hindi and Hinglish**, mixed in one sentence ("BP 130 by 90", "बीपी 130 बटा 90", "130 upar 90").

## Run it

```bash
docker compose up
```

Open **http://localhost:3000** in **Chrome or Edge** (they support Hindi speech recognition) and allow the microphone.

**Using it (also shown in the app's first-run guide):**

1. Tap the pink mic.
2. Answer the questions the app asks about the patient (name, month, BP, symptoms, vaccine). Pauses are fine; the app waits for a real silence. Tap **Done** to finish an answer early, **Skip** to move on, **फिर सुनें** to hear the question again.
3. The app reads the record back in Hindi. Say **"हाँ"** to save, or correct it ("नहीं, आठ महीने").

The app speaks with the natural *Google हिन्दी* voice when the browser has it, and shows the voice in use in the side panel.

- No `.env` and no API keys are needed. The app starts and the full voice loop works with the built-in Hindi/Hinglish parser.
- No mic, or another browser? Every step also accepts typing, and the **sample visits** on the home screen run the exact same pipeline.
- **Live link:** the repo includes `render.yaml`. On [Render](https://render.com), choose New > Blueprint and pick this repository; it builds the same Docker image on the free plan with HTTPS (browsers need HTTPS for the microphone).
- Optional: copy `.env.example` to `.env` and set `ANTHROPIC_API_KEY` to parse visits with Claude. If the call fails, times out or is declined, the app falls back to the rule parser automatically.

Without Docker: `npm install && npm start`. Tests: `npm test`.

## How it works

```
 mic ──► browser speech recognition (hi-IN) ──► transcript
                                                   │
                         POST /api/parse ◄─────────┘
                         ├─ Claude (structured output, if a key is set)
                         └─ rule parser (always available, also runs in the browser if offline)
                                                   │
 speaker ◄── Hindi read-back ◄── review card ◄─────┘
                                     │  "हाँ" / correction / "दोबारा"
                                     ▼
                          danger-sign rules ──► referral banner + spoken instruction
                                     │
                          on-device record store ──► today's plan, search, CSV
```

| Part | File | Notes |
|---|---|---|
| Voice loop and screens | `public/js/app.js` | Hands-free state machine: listen, understand, read back, confirm, check |
| Speech in / out | `public/js/voice.js` | Web Speech API recognition and synthesis; typed input resolves the same promise |
| Hindi/Hinglish parser | `public/js/core/parser.js` | Names, BP, weight, months, days, symptoms, vaccines, corrections; shared by browser and server |
| Vocabulary | `public/js/core/lexicon.js` | Devanagari and Roman forms of numbers, symptoms and UIP vaccines |
| Referral rules | `public/js/core/rules.js` | Rules are data, so a block health officer can change them without code |
| Voice interview | `public/js/core/interview.js` | Question order, skip words, fills only what is still empty, never takes a name from a symptom answer |
| Referral follow-up | `public/js/core/followup.js` | Open referrals, yes/no answers in Hindi and Hinglish, follow-up log, escalation to the ANM after 3 days |
| Patient history | `public/js/core/timeline.js` | Visits per patient, BP trend, next check-up or vaccine, spoken summary |
| Offline | `public/sw.js`, `public/manifest.webmanifest` | Installable app; network first, cached copy when offline; API calls never cached |
| Intents and day plan | `public/js/core/assistant.js` | "हाँ", "दोबारा", "आज किसके घर…", search; check-up and vaccine due dates |
| Server | `server/index.js` | Small Node HTTP server: static files, `/api/parse`, `/api/health` |
| Claude extractor | `server/claude.js` | Official Anthropic SDK, zod schema via structured outputs, safe fallback |
| Tests | `test/core.test.js` | 26 tests: parsing, corrections, interview, rules, intents, read-back, day plan, referral follow-up, patient history |

## Safety and privacy

- **No diagnosis, no medicine.** Rules only flag a visit for referral, and a test checks that the referral sentence never names a disease.
- **Never guess.** A value she did not say stays empty, and impossible values are asked back.
- **Data stays on the phone** in this prototype (browser storage). Only the transcript text is sent to the parser endpoint. All patients in the demo are synthetic.

## Honest limits and what's next

- Browser speech recognition handles Hindi well, but not Bhojpuri, Maithili or other dialects, and it needs a connection. **Next:** an Indic speech model (Sarvam, AI4Bharat or Bhashini) for dialects and noisy rooms.
- Offline mode saves visits on the phone, but Chrome's Hindi speech recognition needs a network; offline she types, or waits for the network.
- Records are per device. **Next:** sync to the government system through the block office, so the ASHA's own workflow stays the same.
- Referral thresholds follow common maternal and newborn danger signs and must be validated with the state health department before real use.

## License

MIT
