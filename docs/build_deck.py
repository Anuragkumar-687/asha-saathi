import sys
from reportlab.pdfgen import canvas
from reportlab.lib import colors
from reportlab.lib.styles import ParagraphStyle
from reportlab.platypus import Paragraph, Table, TableStyle
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfbase.pdfmetrics import registerFontFamily

OUT = sys.argv[1]
W, H = 960, 540  # 16:9

SUP = "/System/Library/Fonts/Supplemental/"
pdfmetrics.registerFont(TTFont("R", SUP + "Arial.ttf"))
pdfmetrics.registerFont(TTFont("B", SUP + "Arial Bold.ttf"))
pdfmetrics.registerFont(TTFont("I", SUP + "Arial Italic.ttf"))
registerFontFamily("R", normal="R", bold="B", italic="I", boldItalic="B")

TEAL = colors.HexColor("#0E3B3C")
ROSE = colors.HexColor("#C2185B")
PAPER = colors.HexColor("#FBF6EF")
INK = colors.HexColor("#17201F")
MUTED = colors.HexColor("#56605D")
LINE = colors.HexColor("#E6DDD0")
PINK = colors.HexColor("#F7C9D6")

body = ParagraphStyle("b", fontName="R", fontSize=15, leading=21, textColor=INK)
small = ParagraphStyle("s", fontName="R", fontSize=11.5, leading=15.5, textColor=MUTED)
cell = ParagraphStyle("c", fontName="R", fontSize=11.5, leading=15, textColor=INK)
cellh = ParagraphStyle("ch", fontName="B", fontSize=11.5, leading=15, textColor=colors.white)
bullet = ParagraphStyle("bl", parent=body, leftIndent=16, bulletIndent=2, spaceAfter=7)

c = canvas.Canvas(OUT, pagesize=(W, H))
c.setTitle("ASHA Saathi - Pitch Deck")
c.setAuthor("Team Room_Mates")
c.setSubject("India Runs on Voice - Healthcare access")
page = [0]


def frame(kicker, title):
    if page[0]:
        c.showPage()
    page[0] += 1
    c.setFillColor(PAPER); c.rect(0, 0, W, H, fill=1, stroke=0)
    c.setFillColor(ROSE); c.rect(0, H - 6, W, 6, fill=1, stroke=0)
    c.setFont("B", 11); c.setFillColor(ROSE); c.drawString(56, H - 52, kicker.upper())
    c.setFont("B", 30); c.setFillColor(TEAL); c.drawString(56, H - 92, title)
    c.setFont("R", 9); c.setFillColor(MUTED)
    c.drawString(56, 24, "ASHA Saathi  ·  Team Room_Mates  ·  India Runs on Voice (Scaler x Wispr Flow)  ·  Healthcare access")
    c.drawRightString(W - 56, 24, str(page[0]))


def dark_page():
    if page[0]:
        c.showPage()
    page[0] += 1
    c.setFillColor(TEAL); c.rect(0, 0, W, H, fill=1, stroke=0)
    c.setFillColor(ROSE); c.rect(0, H - 8, W, 8, fill=1, stroke=0)


def para(text, x, y_top, w, style=body):
    p = Paragraph(text, style)
    _, h = p.wrap(w, 1000)
    p.drawOn(c, x, y_top - h)
    return y_top - h


def bullets(items, x, y_top, w, style=bullet):
    y = y_top
    for it in items:
        p = Paragraph(it, style, bulletText="•")
        _, h = p.wrap(w, 1000)
        p.drawOn(c, x, y - h)
        y -= h + style.spaceAfter
    return y


def table(rows, x, y_top, widths):
    data = [[Paragraph(v, cellh if r == 0 else cell) for v in row] for r, row in enumerate(rows)]
    t = Table(data, colWidths=widths)
    st = [("VALIGN", (0, 0), (-1, -1), "TOP"), ("LINEBELOW", (0, 0), (-1, -1), 0.5, LINE),
          ("TOPPADDING", (0, 0), (-1, -1), 5), ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
          ("LEFTPADDING", (0, 0), (-1, -1), 7), ("RIGHTPADDING", (0, 0), (-1, -1), 7),
          ("BACKGROUND", (0, 0), (-1, 0), TEAL)]
    for i in range(2, len(rows), 2):
        st.append(("BACKGROUND", (0, i), (-1, i), colors.HexColor("#F4EEE5")))
    t.setStyle(TableStyle(st))
    _, h = t.wrap(sum(widths), 1000)
    t.drawOn(c, x, y_top - h)
    return y_top - h


def box(x, y, w, h, title, text):
    c.setFillColor(colors.white); c.roundRect(x, y, w, h, 12, fill=1, stroke=0)
    c.setFont("B", 14); c.setFillColor(TEAL); c.drawString(x + 14, y + h - 26, title)
    para(text, x + 14, y + h - 36, w - 28, small)


# 1. Title
dark_page()
c.setFont("B", 12); c.setFillColor(PINK); c.drawString(64, 400, "INDIA RUNS ON VOICE  ·  HEALTHCARE ACCESS  ·  TEAM ROOM_MATES")
c.setFont("B", 64); c.setFillColor(colors.white); c.drawString(64, 320, "ASHA Saathi")
c.setFont("R", 24); c.setFillColor(colors.HexColor("#DDEBEA"))
c.drawString(64, 276, "Voice-first home-visit records for India's ASHA workers.")
para("<font color='#F7C9D6'><b>She speaks one sentence in Hindi.</b></font> <font color='#FFFFFF'>The record fills itself, she confirms by voice, "
     "and danger signs are flagged for referral on the spot.</font>", 64, 240, 760,
     ParagraphStyle("t", fontName="R", fontSize=18, leading=26))
c.setFont("R", 11); c.setFillColor(PINK)
c.drawString(64, 60, "Working prototype: docker compose up  ·  Hindi + Hinglish  ·  21 automated tests  ·  never diagnoses")

# 2. Problem
frame("The problem", "Every home visit ends in paperwork")
y = para("India has <b>more than 10.4 lakh ASHA workers</b> (government factsheet). Each serves roughly 1,000 people in her village "
         "and is the first contact for pregnant women, newborns and young children.", 56, H - 120, 520)
bullets([
    "After each visit she fills a long register or an English-heavy app: name, pregnancy month, BP, weight, vaccines, warning signs.",
    "She is standing in a courtyard with a BP machine in her hand, on a low-cost phone, often a slow typist and more at ease in Hindi or Bhojpuri.",
    "So records are written hours or days later from memory, fields are left blank, vaccine dates are missed.",
    "Worst of all, a danger sign such as <b>high BP with swelling and headache</b> can be written down and never acted on.",
], 56, y - 16, 520)
box(612, 300, 292, 120, "The person", "An ASHA in a village in Bihar or Uttar Pradesh. Visits several homes every working day. "
    "Earns a fixed Rs 3,500 per month plus task incentives, so time spent on forms is time not spent on care.")
box(612, 160, 292, 120, "How often it hurts", "Every visit, every day. Paperwork piles up at the end of the day, and the "
    "supervisor (ANM, PHC) sees late or incomplete data, so missed vaccines and late referrals go unnoticed.")

# 3. Solution
frame("The solution", "One sentence in, one complete record out")
steps = [
    ("1  Interview", "She taps one mic. The app asks aloud, like the register's columns: \"Mareez ka naam?\", \"Kaunsa mahina?\", \"BP kitna?\", \"Koi takleef?\", \"Koi teeka?\" She answers by voice, or says the whole visit at once."),
    ("2  Understand", "Speech becomes a structured record: name, visit type, month, BP, weight, symptoms, vaccine. Anything not said stays empty. It never guesses."),
    ("3  Read back", "The app reads the record aloud in Hindi and shows a large card: \"... kya yeh sahi hai?\""),
    ("4  Confirm", "\"Haan\" saves. \"Nahin, aath mahine\" changes only that field and reads it back. \"Dobara\" starts again."),
    ("5  Danger check", "Referral rules run on save. A red banner and a spoken instruction: refer to the ANM or PHC today, or call 108 for urgent signs."),
]
for i, (t, d) in enumerate(steps):
    bx = 56 + i * 172
    c.setFillColor(TEAL if i != 4 else ROSE); c.roundRect(bx, 150, 160, 230, 14, fill=1, stroke=0)
    c.setFont("B", 15); c.setFillColor(colors.white); c.drawString(bx + 12, 352, t)
    para(f"<font color='#EAF3F2'>{d}</font>", bx + 12, 336, 136, ParagraphStyle("st", fontName="R", fontSize=11.5, leading=15.5))
para("Also by voice: <b>\"Aaj kiske ghar jaana hai?\"</b> reads out today's plan (open referrals, check-ups due, child vaccines due "
     "within 7 days). <b>\"Meena Devi ka record dikhao\"</b> opens her record. A missing name or an impossible number is asked back.", 56, 128, 850, small)

# 4. Why voice first
frame("Why voice comes first", "Speaking is how she already works")
bullets([
    "<b>Her hands and eyes are busy.</b> She is holding a BP cuff or a baby's card inside someone's home. Typing a long form there is slow and error-prone.",
    "<b>She already reports by speaking</b>, to her ANM at monthly meetings. We capture that habit instead of replacing it with a form.",
    "<b>Language and literacy.</b> Hindi, Bhojpuri-leaning Hindi and English medical words are mixed in one sentence (\"BP 130 by 90\", \"TT ka teeka\"). The app accepts all of it, in Devanagari or Roman script.",
    "<b>The whole loop is voice:</b> input, read-back, correction, confirmation, the danger warning and the morning plan are all spoken. Buttons and typing exist only as a fallback.",
    "<b>Without voice this is just another form she will not have time to fill.</b>",
], 56, H - 126, 850)

# 5. Prototype
frame("What works today", "A working prototype, one core flow end to end")
table([
    ["Feature", "Status in the submitted build"],
    ["Voice interview", "The app asks one question at a time (name, type, month, BP, weight, symptoms, vaccine) and skips what she already said; \"nahin\" skips a question"],
    ["Hindi speech in, Hindi speech out", "Continuous recognition (hi-IN) that waits for a real pause; natural Google Hindi voice; live transcript on screen"],
    ["Visit parsing", "Hindi/Hinglish rule parser (no key needed), or Claude via structured outputs when a key is set, with automatic fallback"],
    ["Read-back and voice correction", "Only the corrected field changes and is highlighted; a missing name is asked; an impossible BP or weight is questioned"],
    ["Danger-sign rules", "11 rules as data: high or very high BP, swelling with headache or blurred vision, bleeding, convulsions, fever, reduced baby movement, newborn not feeding, fast breathing"],
    ["Today's plan by voice", "Open referrals, pregnancy check-ups (monthly, fortnightly from month 8), child vaccines from the immunisation schedule"],
    ["Records", "Voice search, referral filter, patient history, CSV export for the supervisor"],
    ["Engineering", "docker compose up with no .env; 26 automated tests; installable, opens offline; data stays on the device; synthetic demo patients"],
], 56, H - 118, [260, 588])

# 5b. Beyond one visit
frame("Beyond one visit", "From recording a visit to following it through")
table([
    ["Feature", "What it does", "Why it matters"],
    ["Referral follow-up by voice", "Every day the app asks: \"Meena Devi was referred 2 days ago. Did she reach the PHC?\" \"Haan\" closes it; \"nahi\" logs the attempt; after 3 days it tells her to inform the ANM", "Most referrals are lost after the advice is given. The loop is closed only when the family reaches care"],
    ["Patient history", "Tap any name: all visits, a BP chart against the 140/90 lines, weight change, next check-up or vaccine date; read aloud on request", "Single visits become a running health record"],
    ["Rising BP warning", "On save, BP is compared with her earlier visits: \"BP rising, 120/78 to 150/100\"", "Catches a worsening trend before it crosses the referral line"],
    ["Installable, works offline", "Add to the home screen; opens and saves visits with no network (typed input, on-device parser); speech returns when online", "Villages have patchy networks; the record is never lost"],
], 56, H - 118, [190, 380, 278])

# 6. Architecture
frame("How it is built", "Simple, offline-tolerant, swappable parts")
bullets([
    "<b>Front end:</b> mobile-first installable web app (no app store), opens and saves offline, large text, one mic button, Hindi first with an English toggle. Runs in Chrome on a low-cost Android phone.",
    "<b>Voice:</b> Web Speech API for recognition (hi-IN) and synthesis. Typed input feeds the same pipeline, so the app never dead-ends.",
    "<b>Understanding:</b> POST /api/parse. With ANTHROPIC_API_KEY set, Claude extracts the record against a strict schema (never guess, never diagnose). Without a key, or on any error, a deterministic Hindi/Hinglish parser does the job. The same parser runs in the browser if the server is unreachable.",
    "<b>Safety logic:</b> referral rules, read-back sentences, intents and the day plan are plain, tested functions shared by browser and server.",
    "<b>Data:</b> records stay in on-device storage in the prototype; only transcript text reaches the parser endpoint.",
], 56, H - 126, 850)

# 7. Market
frame("Addressable market", "Every ASHA is a daily user; the state is the buyer")
table([
    ["Layer", "Size", "Basis"],
    ["Users (TAM)", "10.4 lakh ASHA workers", "Government factsheet figure for ASHAs working in rural India"],
    ["People reached", "Roughly 1,000 people per ASHA", "ASHA norm under the National Health Mission (about one per 1,000 rural population)"],
    ["Serviceable first market (SAM)", "Hindi-speaking states", "Bihar, Uttar Pradesh, Madhya Pradesh, Rajasthan, Jharkhand, Chhattisgarh, where Hindi recognition works today"],
    ["Obtainable (SOM, year 1)", "1 block, then 1 district, then 1 state", "Pilot of about 200 ASHAs (about 2 lakh people), then district-wide through the same block office"],
    ["Revenue model", "Rs 100 per ASHA per month, paid by the state NHM or a CSR partner", "Free for the ASHA. At full national scale: 10.4 lakh x Rs 1,200 = about Rs 125 crore a year"],
], 56, H - 118, [190, 250, 408])
para("The price is our assumption, set to cover speech and hosting costs (next slide) with margin. ASHAs never pay.", 56, 120, 848, small)

# 8. Dependencies
frame("Third-party dependencies", "What we rely on, what it costs, what can go wrong")
table([
    ["Dependency", "Used for", "Cost", "Availability / risk", "Mitigation"],
    ["Browser speech recognition (Chrome / Edge)", "Hindi speech to text in the prototype", "Free", "Needs internet; Chrome/Edge only; no Bhojpuri; vendor can change terms", "Typed fallback today; move to an Indic STT for production"],
    ["Indic STT (Sarvam, AI4Bharat or Bhashini)", "Dialects, noisy rooms", "Sarvam lists Rs 30 per hour of audio; Bhashini is a government platform", "Price changes, rate limits, accuracy on dialects", "Keep STT behind one interface; benchmark on real ASHA audio before choosing"],
    ["Claude API (optional)", "Robust extraction of the record from messy speech", "About 1,500 input + 200 output tokens per visit; cents per ASHA per month on a small model", "Transcript leaves the device; outages; refusals", "Rule parser is the default and the automatic fallback"],
    ["Hosting", "Static app + one API endpoint", "Low (single container)", "Uptime", "App keeps working with on-device parsing if the server is down"],
    ["Low-cost Android phones", "The ASHA's own device", "Already owned", "Old browsers, storage limits", "No install, small bundle, small records"],
], 56, H - 112, [150, 150, 170, 190, 188])
para("Audio per ASHA: about 250 visits a month x 30 seconds is about 2 hours, so roughly Rs 60 a month at Sarvam's listed rate before any volume discount.", 56, 92, 848, small)

# 9. Go to market
frame("Go-to-market", "Through the system she already works in")
bullets([
    "<b>Month 0-3: one-block pilot.</b> Partner with a block health office or a health NGO that already trains ASHAs. Train in the ASHA's monthly meeting; the app is one button and spoken Hindi.",
    "<b>Measure against paper</b> in a comparable block: time per record under 1 minute; 90% of visits recorded the same day with key fields; 80% of flagged danger signs referred within 24 hours; on-time vaccination up 10 percentage points; 70% weekly use after 2 months.",
    "<b>Month 3-12: district, then state.</b> Take pilot results to the District Programme Manager and the state NHM. Pay per active ASHA from NHM digital-health budgets or CSR.",
    "<b>Fit the existing system:</b> CSV export to the supervisor today; sync to state reporting through the block office next, so the ASHA's workflow stays one sentence.",
    "<b>Champions:</b> ASHA facilitators and ANMs see referrals the same day; that is the hook for supervisors.",
], 56, H - 126, 850)

# 10. Risks & safety
frame("Risks and safety", "Built to help her, never to replace judgement")
table([
    ["Risk", "How we handle it"],
    ["A misheard number hides a danger sign", "Every record is read back before saving; impossible values are asked back; unclear audio saves nothing and asks again"],
    ["Overstepping into diagnosis", "The app never names a disease or suggests medicine; it only flags visits for referral (checked by a test)"],
    ["Wrong thresholds", "Rules are data, reviewable and changeable by the state health department before rollout"],
    ["Privacy of patient data", "Data stays on the phone in the prototype; production needs consent, encryption and state data-protection approval"],
    ["Adoption: double work if paper is still demanded", "Pilot only with the block office on board from day one, so the app replaces the register rather than adding to it"],
], 56, H - 118, [300, 548])

# 11. Roadmap
frame("Next", "What Round 3 and the next 3 months add")
bullets([
    "<b>Bhojpuri and noisy rooms:</b> plug an Indic STT model in behind the existing voice interface and test on recorded ASHA audio.",
    "<b>Screen-off, earphone mode:</b> the loop already listens for \"haan\" after every read-back; next, keep it running with the phone in her pocket.",
    "<b>Supervisor view:</b> a block dashboard of open referrals and missed vaccines, built from the same records.",
    "<b>Sync:</b> secure sync to state reporting through the block office.",
    "<b>Field test:</b> 20 ASHAs for 2 weeks, measured against the targets on the go-to-market slide.",
], 56, H - 126, 850)

# 11b. Path to product
frame("Path to product", "What turns the prototype into a deployed service")
table([
    ["Area", "What we add", "Status"],
    ["Trust and safety", "Danger-sign thresholds reviewed by a doctor and the state health department; PIN lock, encryption on the phone, patient consent, DPDP Act compliance", "Rules already stored as data for review"],
    ["Government systems", "Export in the RCH / ANMOL format and ABHA ID linking, so nothing is entered twice", "CSV export works today"],
    ["Why ASHAs keep using it", "Monthly view of completed tasks and the incentive they earn (rates configurable per state)", "Built on the same records"],
    ["Supervisor (ANM)", "One screen with open referrals and missed vaccines for 10 to 15 ASHAs", "Follow-up log already stored per referral"],
    ["Dialects and devices", "Indic STT for Bhojpuri and noisy rooms; IVR for basic phones", "Voice layer is one swappable module"],
    ["Proof", "Pilot: 5 ASHAs for 2 weeks, then 200 in one block; measure time per visit and referrals closed", "Working build and demo ready"],
], 56, H - 118, [170, 470, 208])

# 12. Close
dark_page()
c.setFont("B", 40); c.setFillColor(colors.white); c.drawString(64, 330, "One sentence. One complete record.")
c.setFont("R", 22); c.setFillColor(colors.HexColor("#DDEBEA")); c.drawString(64, 290, "And no danger sign left unacted on.")
para("<font color='#F7C9D6'>Try it:</font> <font color='#FFFFFF'>docker compose up, open http://localhost:3000 in Chrome, tap the mic and speak a visit in Hindi. "
     "The code, the demo video and this deck describe the same product: ASHA Saathi.</font>", 64, 230, 820,
     ParagraphStyle("cl", fontName="R", fontSize=15, leading=22))
c.setFont("R", 11); c.setFillColor(PINK)
c.drawString(64, 60, "Team Room_Mates  ·  India Runs on Voice (Scaler x Wispr Flow)  ·  Healthcare access  ·  Synthetic data only")

c.save()
print("pages", page[0])
