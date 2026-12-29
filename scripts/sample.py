"""Rebuild the fictional itinerary. Run from the repository root after npm ci."""

import itertools
from io import BytesIO
from random import Random

from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from reportlab.graphics.barcode.qr import QrCodeWidget
from reportlab.lib.colors import HexColor
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont as PDFont
from reportlab.pdfgen import canvas

rng = Random(37)
W, H = 800, 562
c = canvas.Canvas("public/flight-itinerary.pdf", pagesize=(W, H), invariant=1)
c.setTitle("Flight itinerary (fictional sample)")
c.setAuthor("Inkveil")
for weight in (450, 570, 660, 740):
    font = TTFont(
        "node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2"
    )
    font.flavor = None
    instantiateVariableFont(font, {"wght": weight}, inplace=True)
    font["name"].setName("Inter-" + str(weight), 6, 3, 1, 0x409)
    buf = BytesIO()
    font.save(buf)
    buf.seek(0)
    pdfmetrics.registerFont(PDFont(str(weight), buf))

navy, blue, gray, rule = "#102B4B", "#1D446A", "#51677F", "#D1DBE5"


def ink(fill):
    c.setFillColor(HexColor(fill))


def text(x, y, s, pt, weight=450, fill=navy):
    ink(fill)
    c.setFont(str(weight), pt)
    c.drawString(x, H - y, s)


def line(x, y, x2, y2, fill=rule, width=1):
    c.setStrokeColor(HexColor(fill))
    c.setLineWidth(width)
    c.line(x, H - y, x2, H - y2)


def poly(v, color):
    p = c.beginPath()
    p.moveTo(v[0][0], H - v[0][1])
    for x, y in v[1:]:
        p.lineTo(x, H - y)
    p.close()
    ink(color)
    c.drawPath(p, stroke=0, fill=1)


def ridge(anchors, color, noise=2):
    pts = []
    for (x, y), (x2, y2) in itertools.pairwise(anchors):
        for i in range(x, x2, 2):
            pts.append(
                (i, y + (y2 - y) * (i - x) / (x2 - x) + rng.uniform(-noise, noise))
            )
    poly(pts + [anchors[-1], (800, 164), (anchors[0][0], 164)], color)
    return pts


def pine(x, y, h, fill):
    a, b = [(x, y - h)], []
    for i in range(1, 13):
        r = h * (i + 1) / 85
        for j, scale in ((0, 1), (0.36, 0.46)):
            a.append((x - r * scale * rng.uniform(0.85, 1.2), y - h + (i - j) * h / 15))
            b.append((x + r * scale * rng.uniform(0.85, 1.2), y - h + (i - j) * h / 15))
    poly(
        a
        + [
            (x - h * 0.019, y - 0.3 * h),
            (x - h * 0.022, y),
            (x + h * 0.022, y),
            (x + h * 0.018, y - 0.3 * h),
        ]
        + b[::-1],
        fill,
    )


# Print-style landscape. Everything is drawn here, including the snow and the trees.
c.saveState()
p = c.beginPath()
p.rect(0, H - 164, W, 164)
c.clipPath(p, stroke=0)
c.linearGradient(245, H, 680, H - 620, [HexColor("#EAF3F8"), HexColor("#ADCEE7")])
ink("#FF754D")
c.circle(674, H - 64, 39, fill=1, stroke=0)
for x, y, l, t in [
    (336, 93, 160, 2),
    (377, 90, 45, 2),
    (705, 34, 86, 1.6),
    (726, 31, 32, 2),
    (633, 52, 107, 2.2),
    (660, 49, 44, 2),
    (523, 35, 71, 1),
    (702, 95, 150, 2),
]:
    ink("#F8F7EA")
    c.roundRect(x, H - y, l, t, t / 2, fill=1, stroke=0)
ridge(
    [
        (300, 161),
        (415, 112),
        (436, 118),
        (496, 94),
        (540, 116),
        (640, 120),
        (710, 89),
        (734, 97),
        (793, 72),
        (801, 69),
    ],
    "#9CBDD9",
)
mount = [
    (335, 160),
    (430, 122),
    (488, 93),
    (522, 67),
    (548, 43),
    (556, 34),
    (563, 34),
    (568, 36),
    (581, 34),
    (588, 41),
    (600, 53),
    (628, 74),
    (659, 89),
    (708, 112),
    (768, 132),
    (800, 145),
]
ridge(mount, "#5787B9", 1)
poly(
    [
        (390, 155),
        (488, 93),
        (522, 67),
        (548, 43),
        (556, 34),
        (563, 34),
        (548, 61),
        (534, 84),
        (507, 103),
        (508, 108),
        (477, 125),
        (472, 138),
    ],
    "#85ABCF",
)
poly(
    [
        (579, 36),
        (590, 53),
        (609, 70),
        (610, 75),
        (629, 90),
        (623, 88),
        (684, 122),
        (755, 140),
        (806, 150),
        (708, 112),
        (659, 89),
        (628, 74),
        (600, 53),
        (581, 34),
    ],
    "#356397",
)
poly(
    [
        (569, 37),
        (578, 69),
        (572, 63),
        (574, 75),
        (570, 70),
        (569, 93),
        (563, 116),
        (573, 106),
        (567, 123),
        (587, 120),
        (597, 132),
        (638, 141),
        (583, 64),
    ],
    "#38689F",
)
for i in range(95):
    x = rng.uniform(531, 607)
    y = 43 + abs(x - 571) * 0.77 + rng.uniform(0, 18)
    d = rng.uniform(4, 27)
    dx = ((x - 571) / 24) * d
    poly(
        [
            (x, y),
            (x + dx * 0.6 - 1, y + d * 0.6),
            (x + dx, y + d),
            (x + dx * 0.45 + 1, y + d * 0.47),
        ],
        rng.choice(["#A8C7DF", "#81A9D2", "#4575AC", "#386799"]),
    )
poly(
    [
        (488, 94),
        (522, 66),
        (547, 43),
        (556, 33),
        (563, 33),
        (568, 35),
        (581, 33),
        (589, 41),
        (601, 53),
        (627, 73),
        (645, 82),
        (626, 76),
        (604, 63),
        (612, 73),
        (597, 61),
        (599, 67),
        (585, 53),
        (592, 70),
        (577, 47),
        (579, 58),
        (573, 51),
        (569, 65),
        (565, 59),
        (561, 79),
        (558, 71),
        (555, 82),
        (556, 65),
        (551, 71),
        (556, 49),
        (546, 67),
        (547, 57),
        (515, 88),
        (536, 61),
        (520, 75),
        (524, 69),
    ],
    "#FFFDF3",
)
for pts in [
    [(561, 39), (555, 47), (549, 60)],
    [(574, 42), (575, 47), (581, 54)],
    [(564, 45), (562, 48), (559, 60)],
    [(581, 36), (581, 40), (597, 55)],
    [(551, 46), (543, 52), (527, 71)],
]:
    poly(pts, "#B5D4E8")
ridge(
    [
        (300, 166),
        (401, 132),
        (438, 129),
        (456, 122),
        (474, 125),
        (495, 119),
        (538, 114),
        (580, 105),
        (645, 116),
        (680, 109),
        (720, 96),
        (745, 101),
        (786, 87),
        (802, 86),
    ],
    "#3E73A9",
    1.4,
)
ridge(
    [
        (282, 166),
        (374, 146),
        (385, 141),
        (398, 142),
        (431, 136),
        (458, 134),
        (491, 137),
        (540, 130),
        (610, 128),
        (670, 113),
        (710, 118),
        (762, 95),
        (787, 91),
        (800, 92),
    ],
    "#285782",
)
ink("#94BAD9")
c.rect(344, H - 164, 455, 26, stroke=0, fill=1)
for i in range(100):
    x = rng.uniform(355, 726)
    line(
        x,
        r := rng.uniform(139, 164),
        x + rng.uniform(5, 51),
        r,
        rng.choice(["#DCEBF6", "#669DC1"]),
        0.64,
    )
for x, y, l in [
    (375, 113, 85),
    (429, 111, 26),
    (518, 99, 120),
    (551, 97, 38),
    (618, 100, 81),
    (686, 83, 100),
]:
    line(x, y, x + l, y, "#EDF5F9", 1.45)
for side, col in [
    (
        [(250, 167), (374, 145), (415, 148), (437, 152), (484, 161), (491, 164)],
        "#204874",
    ),
    (
        [
            (556, 165),
            (612, 152),
            (660, 143),
            (691, 145),
            (718, 136),
            (749, 118),
            (778, 111),
            (800, 110),
        ],
        "#15395F",
    ),
]:
    pts = ridge(side, col, 1)
    for x, y in pts:
        if rng.random() < 0.72:
            pine(x, y + 4, rng.uniform(6, 10 + max(0, (x - 626) / 10)), col)
for x, y, h in [
    (798, 137, 97),
    (750, 149, 37),
    (773, 149, 68),
    (730, 158, 32),
    (788, 151, 68),
    (760, 170, 58),
    (696, 169, 37),
    (812, 164, 81),
    (721, 163, 46),
    (743, 174, 54),
]:
    pine(x, y, h, "#0E2C4A")
ridge([(635, 164), (691, 154), (726, 149), (745, 147), (801, 130)], "#0E2C4A", 1)
for x, y, s in [(438, 60, 1), (408, 72, 0.65), (472, 50, 0.54)]:
    poly(
        [
            (x + s * a, y + b * s)
            for a, b in [
                (-11, -4),
                (-4, -3),
                (0, 0),
                (5, -4),
                (11, -5),
                (4, -2),
                (0, 2),
                (-5, -2),
            ]
        ],
        navy,
    )
c.restoreState()

# Original paper bird logomark
poly([(40, 32), (61, 40), (78, 26), (69, 50), (52, 46)], navy)
poly([(52, 49), (66, 53), (60, 59)], "#FF704C")
poly([(66, 38), (78, 26), (85, 30), (79, 30)], navy)
text(92, 52, "Sora Air", 24, 740)
text(40, 119, "Flight itinerary", 36, 660)

text(43, 233, "SFO", 42, 660)
text(44, 260, "San Francisco", 15, 450, gray)
text(275, 233, "HND", 42, 660)
text(275, 260, "Tokyo Haneda", 15, 450, gray)
c.setDash(3, 3)
line(155, 219, 193, 219, "#7391AD", 1.5)
line(231, 219, 265, 219, "#7391AD", 1.5)
c.setDash()
poly(
    [
        (211 + x * 0.8, 219 + y * 0.8)
        for x, y in [
            (-17, -7),
            (-14, -7),
            (-9, -2),
            (-2, -2),
            (-9, -16),
            (-5, -16),
            (7, -2),
            (14, -2),
            (18, 0),
            (14, 2),
            (7, 2),
            (-5, 16),
            (-9, 16),
            (-2, 2),
            (-9, 2),
            (-14, 7),
            (-17, 7),
            (-15, 0),
        ]
    ],
    navy,
)
line(422, 199, 422, 261)
for x, label, value in [
    (462, "Flight", "SA 026"),
    (564, "Departure", "18 Oct 2026"),
    (703, "Seat", "14A"),
]:
    text(x, 220, label, 14, 450, gray)
    text(x, 248, value, 17.5, 660)
line(44, 289, 756, 289)
text(44, 329, "Passenger details", 20, 660)
for x, y, label, value in [
    (44, 365, "Passenger name", "Alex Morgan"),
    (339, 365, "Booking reference", "K7X9PQ"),
    (44, 441, "Email address", "alex.morgan@example.com"),
    (339, 441, "Phone number", "+1 (415) 555-0142"),
]:
    text(x, y, label, 14, 450, gray)
    text(x, y + 30, value, 17.5, 570)
line(585, 343, 585, 475)
qr = QrCodeWidget(value="SAMPLE K7X9PQ ALEX MORGAN").qr
qr.make()
n = qr.getModuleCount()
ink(navy)
for a in range(n):
    for b in range(n):
        if qr.isDark(a, b):
            c.rect(
                670 + (b - n / 2) * 5,
                H - (396 + (a - n / 2) * 5) - 5,
                5.06,
                5.06,
                stroke=0,
                fill=1,
            )
text(627, 480, "Check-in QR", 14, 450, gray)
line(44, 502, 756, 502)
c.setStrokeColor(HexColor(gray))
c.circle(52, H - 532, 8, stroke=1, fill=0)
line(52, 527, 52, 532, gray, 1.4)
line(52, 532, 55, 534, gray, 1.4)
text(70, 537, "Boarding closes 20 minutes before departure.", 13.5, 450, gray)
text(622, 537, "All times are local.", 13.5, 450, gray)
c.showPage()
c.save()
