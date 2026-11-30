import sys, os
from reportlab.pdfgen import canvas
from reportlab.lib import colors
from reportlab.lib.styles import ParagraphStyle
from reportlab.platypus import Paragraph
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfbase.pdfmetrics import registerFontFamily
from reportlab.graphics.barcode import qr
from reportlab.graphics.shapes import Drawing
from reportlab.graphics import renderPDF

OUT = sys.argv[1]
IMG = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'images')
W, H = 960, 540
SUP = "/System/Library/Fonts/Supplemental/"
pdfmetrics.registerFont(TTFont("R", SUP + "Arial.ttf"))
pdfmetrics.registerFont(TTFont("B", SUP + "Arial Bold.ttf"))
registerFontFamily("R", normal="R", bold="B", italic="R", boldItalic="B")

TEAL = colors.HexColor("#0E3B3C"); ROSE = colors.HexColor("#C2185B"); BG = colors.HexColor("#EEF3F1")
INK = colors.HexColor("#14211F"); MUTED = colors.HexColor("#56645F"); LINE = colors.HexColor("#DCE5E2")
PINK = colors.HexColor("#F7C9D6"); RED = colors.HexColor("#C62828"); GREEN = colors.HexColor("#1E7B4B"); WHITE = colors.white

LIVE = "https://asha-saathi-28s3.onrender.com"; VIDEO = "https://youtu.be/1Tok8a6V0V4"; GIT = "github.com/Anuragkumar-687/asha-saathi"

body = ParagraphStyle("b", fontName="R", fontSize=17, leading=24, textColor=INK)
small = ParagraphStyle("s", fontName="R", fontSize=13, leading=18, textColor=MUTED)
c = canvas.Canvas(OUT, pagesize=(W, H))
c.setTitle("ASHA Saathi - Pitch Deck"); c.setAuthor("Team Room_Mates")
page = [0]

def new_page(dark=False):
    if page[0]: c.showPage()
    page[0] += 1
    c.setFillColor(TEAL if dark else BG); c.rect(0, 0, W, H, fill=1, stroke=0)
    c.setFillColor(ROSE); c.rect(0, H - 6, W, 6, fill=1, stroke=0)
    if not dark:
        c.setFont("R", 9); c.setFillColor(MUTED)
        c.drawString(48, 20, "ASHA Saathi  ·  Team Room_Mates  ·  India Runs on Voice (Scaler x Wispr Flow)")
        c.drawRightString(W - 48, 20, str(page[0]))

def head(kicker, title, x=48, w=None):
    c.setFont("B", 11); c.setFillColor(ROSE); c.drawString(x, H - 48, kicker.upper())
    para(f"<b>{title}</b>", x, H - 62, w or (W - 2 * x), ParagraphStyle("t", fontName="B", fontSize=30, leading=35, textColor=TEAL))

def para(text, x, y_top, w, style=body):
    p = Paragraph(text, style); _, h = p.wrap(w, 1000); p.drawOn(c, x, y_top - h); return y_top - h

def points(items, x, y, w, gap=12, style=body):
    for it in items:
        c.setFillColor(ROSE); c.circle(x + 5, y - 11, 4, fill=1, stroke=0)
        y = para(it, x + 20, y, w - 20, style) - gap
    return y

def phone(name, x, y, h=360):
    path = os.path.join(IMG, name + ".png")
    from reportlab.lib.utils import ImageReader
    ir = ImageReader(path); iw, ih = ir.getSize(); w = h * iw / ih
    c.setFillColor(colors.HexColor("#0D1413")); c.roundRect(x - 2, y - 2, w + 4, h + 4, 26, fill=1, stroke=0)
    c.drawImage(ir, x, y, w, h, mask='auto')
    return w

def caption(text, x, y, w):
    para(text, x, y, w, ParagraphStyle("cap", fontName="R", fontSize=11.5, leading=15, textColor=MUTED, alignment=1))

def card(x, y, w, h, title, text, color=TEAL):
    c.setFillColor(WHITE); c.setStrokeColor(LINE); c.roundRect(x, y, w, h, 14, fill=1, stroke=1)
    c.setFillColor(color); c.rect(x, y + h - 5, w, 5, fill=1, stroke=0)
    para(f"<b>{title}</b>", x + 16, y + h - 18, w - 32, ParagraphStyle("ct", fontName="B", fontSize=16, leading=20, textColor=color))
    para(text, x + 16, y + h - 46, w - 32, ParagraphStyle("cb", fontName="R", fontSize=13, leading=18, textColor=INK))

def qrcode(url, x, y, size):
    w = qr.QrCodeWidget(url); b = w.getBounds(); bw, bh = b[2] - b[0], b[3] - b[1]
    d = Drawing(size, size, transform=[size / bw, 0, 0, size / bh, 0, 0]); d.add(w); renderPDF.draw(d, c, x, y)

# 1. Cover
new_page(dark=True)
c.setFillColor(PINK); c.setFont("B", 13); c.drawString(60, H - 70, "INDIA RUNS ON VOICE  ·  HEALTHCARE ACCESS  ·  TEAM ROOM_MATES")
c.setFillColor(WHITE); c.setFont("B", 58); c.drawString(60, H - 150, "ASHA Saathi")
para("<font color='#F7C9D6'><b>Speak. The record writes itself.</b></font>", 60, H - 175, 560, ParagraphStyle("cv", fontName="B", fontSize=30, leading=36))
para("<font color='#DDEBEA'>A phone app for India's ASHA health workers. She talks in Hindi after a home visit. The app fills the record, reads it back, and warns her about danger signs so the patient gets help the same day.</font>", 60, H - 260, 520, ParagraphStyle("cv2", fontName="R", fontSize=17, leading=25))
c.setFillColor(WHITE); c.roundRect(60, 60, 110, 110, 10, fill=1, stroke=0); qrcode(LIVE, 66, 66, 98)
para(f"<font color='#FFFFFF'><b>Try it live</b> (scan or open in Chrome)<br/>{LIVE}<br/><br/><b>Demo video:</b> {VIDEO}<br/><b>Code:</b> {GIT}</font>", 186, 168, 400, ParagraphStyle("lk", fontName="R", fontSize=12.5, leading=17))
phone("home", 700, 60, 420)

# 2. Meet Rekha
new_page(); head("The person we built for", "Meet Rekha, an ASHA worker in Bihar")
points([
    "She visits <b>pregnant women, new mothers and babies</b> in her village every day.",
    "At each house she checks BP and weight, asks about health problems, and notes vaccines.",
    "Then she must <b>write it all in a paper register</b>, standing in a courtyard, often hours later from memory.",
    "If a warning sign (like very high BP with swelling) is missed, a mother or baby can be in <b>real danger</b>.",
], 48, H - 120, 520)
card(600, 280, 312, 150, "What she needs", "Something as easy as talking. In her own language. That never makes her type.", ROSE)
card(600, 100, 312, 150, "What she has", "A low-cost Android phone, patchy internet, and very little time between houses.", TEAL)

# 3. Problem in numbers
new_page(); head("The problem", "Every home visit ends in paperwork")
for i, (num, txt, col) in enumerate([("10.4 lakh", "ASHA workers in India, the first health contact for mothers and children", TEAL), ("~1,000", "people each ASHA looks after, all recorded by hand", ROSE), ("11", "danger signs we check that must never be missed", RED)]):
    x = 48 + i * 292
    c.setFillColor(WHITE); c.setStrokeColor(LINE); c.roundRect(x, 230, 270, 170, 16, fill=1, stroke=1)
    c.setFillColor(col); c.setFont("B", 44); c.drawString(x + 22, 340, num)
    para(txt, x + 22, 320, 226, ParagraphStyle("n", fontName="R", fontSize=15, leading=20, textColor=INK))
para("Records are written late, fields are left empty, and warning signs are written down but <b>not acted on</b>. Apps that exist are in English and full of forms.", 48, 200, 860)
para("Source for 10.4 lakh: Government of India factsheet. The 11 danger signs are the rules inside our app.", 48, 110, 860, small)

# 4. The idea
new_page(); head("Our idea", "A short conversation instead of a form")
steps = [("q1", "1. The app asks", "Out loud, in Hindi, one question at a time."), ("bp", "2. She answers", "In her own words. The record fills itself."), ("review", "3. It reads back", "She says \"haan\" to save, or fixes it by voice."), ("result", "4. It checks danger", "Warning signs are shown and spoken.")]
for i, (img, t, d) in enumerate(steps):
    x = 60 + i * 225
    w = phone(img, x + 20, 150, 250)
    para(f"<b>{t}</b>", x, 135, 200, ParagraphStyle("st", fontName="B", fontSize=15, leading=19, textColor=ROSE))
    para(d, x, 112, 200, ParagraphStyle("sd", fontName="R", fontSize=12.5, leading=16, textColor=INK))

# 5. Step 1-2
new_page(); head("Step 1 and 2", "The app asks. She answers.", w=560)
points([
    "The app speaks: <b>\"Mareez ka naam bataiye\"</b> (What is the patient's name?). Then pregnancy month, BP, weight, problems, vaccine.",
    "She answers naturally: \"Sunita Devi\", \"saat\" (seven), \"150 by 100\".",
    "Each answer appears at once as a green chip, so she can <b>see</b> what was understood.",
    "Did not check weight? She says <b>\"nahin\"</b> and it moves on. An experienced worker can say the whole visit in one go, and the app asks only what is missing.",
], 48, H - 125, 530)
phone("q1", 596, 90, 340); phone("bp", 776, 90, 340)

# 6. Step 3
new_page(); head("Step 3", "It reads back. Fixing is just talking.", w=560)
points([
    "Before saving, the app reads the full record aloud: \"Sunita Devi, 7 months pregnant, BP 150 by 100... is this correct?\"",
    "She says <b>\"haan\"</b> (yes) to save.",
    "If something is wrong she simply says <b>\"nahin, aath mahine\"</b> (no, eight months). Only that one field changes, and it is highlighted.",
    "Impossible numbers (like BP 310) are questioned. Nothing is guessed.",
], 48, H - 125, 530)
phone("review", 596, 90, 340); phone("fixed", 776, 90, 340)

# 7. Step 4
new_page(); head("Step 4", "Danger signs caught on the spot", w=640)
points([
    "When she saves, <b>11 simple rules</b> check the record. Example: high BP + swelling + headache in pregnancy.",
    "A red warning appears <b>and is spoken</b>: \"Danger sign. Please refer to the ANM or PHC today.\" For the most serious signs it says call 108.",
    "It also notices when BP has been <b>rising across visits</b>, even before it crosses the danger line.",
    "It <b>never names a disease and never suggests medicine</b>. It only says: get her checked today.",
], 48, H - 130, 600)
phone("result", 730, 60, 400)

# 8. After the visit
new_page(); head("After the visit", "It remembers and it follows up", w=560)
points([
    "<b>Patient history:</b> tap any name to see all visits, a BP chart, weight change and the next check-up date.",
    "<b>Referral follow-up:</b> next morning the app asks, \"Meena Devi was referred 2 days ago. Did she reach the PHC?\"",
    "\"Haan\" closes it. \"Nahin\" means it asks again tomorrow. After 3 days it tells her to <b>inform the ANM</b> (her supervisor).",
    "A referral is only finished when the family actually reaches care.",
], 48, H - 125, 530)
phone("history", 596, 90, 340); phone("followup", 776, 90, 340)

# 9. Her day
new_page(); head("Her whole day", "Plan, search, share. Works offline.", w=560)
points([
    "<b>Today's plan:</b> \"Aaj kiske ghar jaana hai?\" (Whose homes today?) It lists open referrals, check-ups due and vaccines due.",
    "<b>Voice search:</b> say a name to open her record.",
    "<b>Share with supervisor:</b> one tap downloads all records as a spreadsheet (CSV).",
    "<b>Installs like an app</b> and opens with no internet. Visits are saved on the phone. (Speech needs internet; offline she can type.)",
], 48, H - 125, 530)
phone("home", 596, 90, 340); phone("records", 776, 90, 340)

# 10. How it works inside
new_page(); head("How it works inside", "Simple parts that each do one job")
boxes = [("Listen", "Chrome turns her Hindi speech into text"), ("Understand", "Our Hindi/Hinglish rules turn text into a record. Claude AI is used if a key is added."), ("Read back", "The record is spoken back in a natural Hindi voice"), ("Check", "11 danger-sign rules run on save"), ("Save", "Stored on her phone; export to CSV")]
for i, (t, d) in enumerate(boxes):
    x = 48 + i * 176
    card(x, 250, 160, 160, t, d, ROSE if i == 3 else TEAL)
    if i < 4:
        c.setFillColor(MUTED); c.setFont("B", 22); c.drawString(x + 162, 320, "›")
points([
    "<b>Works with no AI key at all.</b> The built-in rules understand Devanagari and Roman Hindi, like \"BP 130 by 90\" or \"saat mahine\".",
    "<b>Easy to run:</b> one command (docker compose up). <b>26 automated tests</b> check the parsing, the rules and the follow-up logic.",
], 48, 220, 860, gap=8)

# 11. Safety
new_page(); head("Safety and trust", "Built to help her, never to replace a doctor")
card(48, 250, 270, 160, "Never diagnoses", "It never names a disease or suggests medicine. It only says: refer today.", RED)
card(345, 250, 270, 160, "Never guesses", "If she did not say it, the field stays empty. Strange numbers are asked again.", TEAL)
card(642, 250, 270, 160, "Data stays with her", "Records stay on her phone. Demo patients are made up, not real people.", GREEN)
para("Before real use: the danger-sign rules must be reviewed by doctors and the state health department, and we need patient consent, a phone lock and data protection approval (DPDP Act).", 48, 210, 860)

# 12. Who pays, how it grows
new_page(); head("Who pays and how it grows", "Free for the ASHA. Paid by the health system.")
points([
    "<b>Who uses it:</b> ASHA workers, first in Hindi-speaking states (Bihar, UP, MP, Rajasthan, Jharkhand, Chhattisgarh).",
    "<b>Who pays:</b> the state National Health Mission or a CSR / NGO partner. Our assumed price: Rs 100 per ASHA per month.",
    "<b>How it grows:</b> 5 ASHAs for 2 weeks, then 200 in one block, then a district, then a state.",
    "<b>What we will measure:</b> time per visit record, visits recorded the same day, and how many referrals actually reach care.",
    "<b>Why she will keep using it:</b> less writing, and a clear daily plan. Next we show the work she completed each month, which is how ASHAs are paid.",
], 48, H - 120, 860)

# 13. What's next
new_page(); head("What we add next", "From working prototype to real service")
card(48, 260, 270, 150, "More languages", "Bhojpuri and other dialects with Indian speech models (Bhashini, AI4Bharat, Sarvam).", TEAL)
card(345, 260, 270, 150, "Supervisor screen", "ANMs see open referrals and missed vaccines for all their ASHAs.", ROSE)
card(642, 260, 270, 150, "Government link", "Send records in the official RCH / ANMOL format, so nothing is entered twice.", GREEN)
para("<b>Already done in this build:</b> voice interview, read-back and voice correction, 11 danger rules, patient history, daily referral follow-up, today's plan, voice search, CSV export, works offline, live online demo.", 48, 225, 860)

# 14. Close
new_page(dark=True)
c.setFillColor(WHITE); c.setFont("B", 40); c.drawString(60, 380, "One conversation. One complete record.")
c.setFillColor(PINK); c.setFont("B", 26); c.drawString(60, 338, "And no danger sign left behind.")
c.setFillColor(WHITE); c.roundRect(60, 90, 150, 150, 12, fill=1, stroke=0); qrcode(LIVE, 68, 98, 134)
para(f"<font color='#FFFFFF'><b>Scan to try it now</b><br/>{LIVE}<br/><br/><b>Watch the 2-minute demo:</b> {VIDEO}<br/><b>Read the code:</b> {GIT}<br/><br/>Team Room_Mates · India Runs on Voice (Scaler x Wispr Flow)</font>", 232, 238, 600, ParagraphStyle("end", fontName="R", fontSize=15, leading=21))
c.save()
print("pages", page[0])
