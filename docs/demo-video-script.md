# ASHA Saathi: demo video script (under 3 minutes)

Upload to YouTube as **Unlisted** (or Public). Not Vimeo or Drive. Keep it **under 3:00**.

## Before you record

1. `docker compose up`, open http://localhost:3000 in **Chrome**, allow the microphone.
2. Click **↺** (top right of the app) to reset the sample data.
3. Use a quiet room and a headset or the laptop mic. Turn the volume up so the app's Hindi read-back is heard in the recording.
4. Record the full browser window with QuickTime (File, New Screen Recording) or OBS, with **system audio and mic** both on.

## Script

| Time | On screen | What you say / do |
|---|---|---|
| 0:00–0:20 | Desktop view: story panel + phone | "India has more than 10 lakh ASHA workers. After every home visit she fills a long register or an English app, standing in someone's courtyard. Records get written late, and danger signs get missed. This is ASHA Saathi: she just speaks." |
| 0:20–0:35 | Today screen | "Her day starts with today's plan." Click the mic and **say**: *"आज किसके घर जाना है?"* The app reads out 3 homes: Meena Devi's referral, Sunita Devi's check-up, Rani Devi's vaccine. |
| 0:35–1:20 | Tap mic: the voice interview | The app asks aloud, one question at a time. **Answer**: *"सुनीता देवी"* → *"गर्भवती"* → *"सात"* → *"150 बाय 100"* → *"नहीं"* (weight skipped) → *"पैरों में सूजन और सिर दर्द"* → *"टीटी का दूसरा"*. Point at the "Filled so far" chips and the "Under the hood" record on the left. Then it reads the whole record back in Hindi. (Optional: "Experienced workers can say it all at once.") |
| 1:20–1:45 | Correction | When it asks *"क्या यह सही है?"*, **say**: *"नहीं, आठ महीने"*. Only the month changes, highlighted in yellow, and it reads back again. |
| 1:45–2:10 | Save + danger | **Say** *"हाँ"*. Saved, and the red **खतरे का संकेत** banner appears and is spoken: high BP, swelling with headache, refer to the ANM or PHC today. "It never names a disease. It only tells her to refer, the same day." |
| 2:10–2:25 | Tap the yellow "BP rising" note | Sunita's history opens: the BP chart climbs 120 → 124 → 150 across three visits. "It remembers every patient, so a worsening trend is visible." |
| 2:25–2:45 | Close, Today screen: tap **पूछें** next to Meena Devi | The app asks *"मीना देवी को 2 दिन पहले रेफ़र किया था। क्या वे पीएचसी पहुँचीं?"* **Say** *"हाँ, पहुँच गई"*. "A referral is only done when the family reaches care. The app asks every day, and after 3 days tells her to inform the ANM." |
| 2:45–2:55 | Point at the install icon (top bar) | "It installs like an app and keeps working offline. It runs with docker compose up, needs no API key, and has 26 automated tests." |
| 2:55–3:00 | Title | "ASHA Saathi. Team Room_Mates." Stop. |

## If speech recognition misbehaves while recording

- Speak a little slower, with short pauses between parts.
- If a word is misheard, use it: correct it by voice. That shows the read-back loop working.
- If the mic fails completely, use a **sample visit** card and type the correction. Judges score how truly voice-first the product is, so keep at least the main visit spoken live if you possibly can.
