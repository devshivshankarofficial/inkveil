"""Fictional railway slip and scan-only dialogue pages for regression tests."""

from io import BytesIO

import fitz
from reportlab.graphics import renderPDF
from reportlab.graphics.barcode.qr import QrCodeWidget
from reportlab.graphics.shapes import Drawing, Ellipse, Rect, String
from reportlab.lib.colors import HexColor, black, white
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas

w, h = 842, 595
c = canvas.Canvas("public/rail-ticket.pdf", pagesize=(w, h), invariant=1)
c.setTitle("Rail cancellation • Fictional sample")
navy = "#142F36"
mint = "#006756"
muted = "#516669"
light = "#C8D8D5"
for name in ("Regular", "Bold"):
    pdfmetrics.registerFont(
        TTFont(
            name,
            "node_modules/pdfjs-dist/standard_fonts/LiberationSans-" + name + ".ttf",
        )
    )


def text(x, y, value, size=12, weight="Regular", color=navy, center=False):
    c.setFillColor(HexColor(color))
    c.setFont(weight, size)
    (c.drawCentredString if center else c.drawString)(x, h - y, value)


def rule(y):
    c.setStrokeColor(HexColor(light))
    c.setLineWidth(1)
    c.line(28, h - y, w - 28, h - y)


def field(x, y, label, value):
    text(x, y, label, 11, "Bold", muted, True)
    text(x, y + 19, value, 13, "Bold", mint, True)


c.setFillColor(HexColor("#DFF3EA"))
c.rect(0, h - 88, w, 88, fill=1, stroke=0)
c.setFillColor(HexColor(mint))
c.roundRect(29, h - 64, 43, 45, 10, fill=1, stroke=0)
c.setFillColor(HexColor("#E0FFF3"))
c.roundRect(36, h - 43, 29, 15, 3, fill=1, stroke=0)
for x in (40, 61):
    c.circle(x, h - 53, 3, fill=1, stroke=0)
text(87, 35, "Lakeside Rail", 14, "Bold", mint)
text(87, 61, "Electronic cancellation slip", 22, "Bold")
text(636, 48, "SAMPLE   /   NOT VALID FOR TRAVEL", 10, "Bold", mint)
field(139, 111, "Booked from", "Mumbai Central (MMCT)")
field(421, 111, "Boarding at", "Surat (ST)")
field(698, 111, "To", "Jaipur Junction (JP)")
rule(144)
field(139, 161, "PNR", "8724321401")
field(421, 161, "Train No. / Name", "02681   /   Desert Express")
field(698, 161, "Class", "AC three tier (3A)")
field(139, 206, "Quota", "General")
field(421, 206, "Distance", "769 km")
field(698, 206, "Booking date", "16 Feb 2026")
rule(239)
text(29, 260, "Passenger details", 14, "Bold")
for x, label in [
    (30, "#"),
    (56, "Name"),
    (215, "Age"),
    (280, "Gender"),
    (369, "Booking Status"),
    (619, "Current Status"),
]:
    text(x, 282, label, 11, "Bold", muted)
for i, (name, age, gender, seat) in enumerate(
    [
        ("DEVIKA RAI", "51", "F", "CNF/B2/41/SIDE LOWER"),
        ("KUNAL JAIN", "22", "M", "CNF/B2/42/SIDE UPPER"),
    ]
):
    for x, value in [
        (30, str(i + 1) + "."),
        (56, name),
        (218, age),
        (295, gender),
        (369, seat),
        (638, "CAN"),
    ]:
        text(x, 302 + 19 * i, value, 11)
rule(336)
text(29, 361, "Transaction ID:", 11, "Bold")
text(112, 361, "100012341234567", 11)
text(29, 392, "Refund details", 14, "Bold")
for i, (label, value) in enumerate(
    [
        ("Total collected fare", "INR 3,680.00"),
        ("Cancellation fee", "INR 360.00"),
        ("Refund amount", "INR 3,320.00"),
    ]
):
    text(29, 415 + i * 20, label, 11)
    text(310, 415 + i * 20, value, 11, "Bold")
qr = QrCodeWidget(
    value="SAMPLE ONLY / LAKESIDE RAIL / 8724321401 / DEVIKA RAI / KUNAL JAIN / CANCELLED"
).qr
qr.make()
s = 114 / qr.getModuleCount()
c.setFillColor(HexColor(navy))
for i in range(qr.getModuleCount()):
    for j in range(qr.getModuleCount()):
        if qr.isDark(i, j):
            c.rect(
                677 + j * s, h - 359 - (i + 1) * s, s + 0.08, s + 0.08, stroke=0, fill=1
            )
rule(495)
text(
    29,
    520,
    "This is a cancellation receipt. It cannot be used for boarding.",
    12,
    "Bold",
)
text(
    29,
    541,
    "Any refund will be returned to the original payment method.",
    11,
    "Regular",
    muted,
)
text(
    29,
    567,
    "Fictional document for testing. All names, numbers and service details are illustrative.",
    10,
    "Regular",
    muted,
)
c.showPage()
c.save()

# The PDF has no selectable text. Black rules, outlined bubbles and italic
# capitals exercise OCR without storing any real images or customer records.
c = canvas.Canvas("tests/fixtures/dialogue.pdf", pagesize=(410, 570), invariant=1)
for first, second in [("CARRY MY", "GREEN BAG"), ("MEET AT", "SUNRISE")]:
    sheet = Drawing(410, 570)
    for y in (12, 288):
        sheet.add(
            Rect(
                12,
                y,
                386,
                268,
                strokeColor=black,
                strokeWidth=2,
                fillColor=HexColor("#d8dcdf"),
            )
        )
        for offset in range(30, 360, 35):
            sheet.add(
                Rect(
                    12 + offset,
                    y,
                    2,
                    268,
                    strokeColor=None,
                    fillColor=HexColor("#adb2bb"),
                )
            )
    sheet.add(
        Ellipse(205, 420, 111, 71, strokeWidth=2, strokeColor=black, fillColor=white)
    )
    sheet.add(
        Ellipse(231, 142, 116, 59, strokeWidth=2, strokeColor=black, fillColor=white)
    )
    for x, y, s in [(205, 425, first), (205, 398, second), (231, 135, "ALL RIGHT!")]:
        sheet.add(
            String(
                x,
                y,
                s,
                fontName="Helvetica-BoldOblique",
                fontSize=20,
                textAnchor="middle",
            )
        )
    source = fitz.open(stream=renderPDF.drawToString(sheet), filetype="pdf")
    raster = source[0].get_pixmap(matrix=fitz.Matrix(2, 2)).tobytes("png")
    c.drawImage(ImageReader(BytesIO(raster)), 0, 0, width=410, height=570)
    c.showPage()
c.save()
