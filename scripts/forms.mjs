// Synthetic regression files. No government artwork, real people or identifying records.
import { chromium } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { writeFile } from 'node:fs/promises'
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
const page = await browser.newPage()
const canvasImage = async (kind) =>
  page.evaluate((kind) => {
    const canvas = document.createElement('canvas')
    canvas.width = kind === 'portrait' ? 168 : 324
    canvas.height = kind === 'portrait' ? 210 : 82
    const ctx = canvas.getContext('2d')
    if (kind === 'portrait') {
      const g = ctx.createLinearGradient(0, 0, 160, 180)
      g.addColorStop(0, '#d4e4fa')
      g.addColorStop(1, '#97aed1')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, 168, 210)
      const oval = (x, y, w, h, color) => {
        ctx.fillStyle = color
        ctx.beginPath()
        ctx.ellipse(x, y, w, h, 0, 0, Math.PI * 2)
        ctx.fill()
      }
      oval(84, 218, 74, 69, '#305373')
      oval(84, 138, 19, 38, '#b0785d')
      oval(84, 86, 57, 71, '#342f38')
      oval(84, 95, 44, 55, '#dda17d')
      oval(110, 49, 35, 21, '#342f38')
      for (const x of [67, 101]) oval(x, 93, 5, 6, '#342f38')
      ctx.lineWidth = 3
      ctx.strokeStyle = '#724439'
      ctx.beginPath()
      ctx.arc(84, 107, 18, 0.5, 2.65)
      ctx.stroke()
    } else {
      ctx.strokeStyle = '#264882'
      ctx.lineWidth = 5
      ctx.beginPath()
      ctx.moveTo(15, 54)
      ctx.bezierCurveTo(104, -100, 18, 120, 96, 42)
      ctx.bezierCurveTo(182, -2, 67, 99, 187, 43)
      ctx.bezierCurveTo(237, 40, 187, 82, 311, 12)
      ctx.stroke()
    }
    return canvas.toDataURL()
  }, kind)
const photo = await canvasImage('portrait'),
  sig = await canvasImage('signature')
const base = `<meta charset="utf-8"><style>
@page { size:600pt 840pt;margin:0 }
*{box-sizing:border-box}
body{margin:0;font:9pt 'Liberation Sans','Noto Sans Devanagari',sans-serif;color:#14253e}
article{position:relative;width:600pt;height:840pt;overflow:hidden;break-after:page}
header{background:#e4f1f4;color:#086570;text-align:center;position:absolute;font-weight:bold;font-size:11pt;letter-spacing:1pt;left:30pt;top:35pt;width:540pt;padding:12pt}
h1{font-size:14pt;text-align:center;position:absolute;width:100%;top:78pt;margin:0}
div{position:absolute;white-space:nowrap}
</style>`
const at = (x, y, text, extra = '') => `<div style="left:${x}pt;top:${y}pt;${extra}">${text}</div>`
const img = (url, w, h) => `<img src="${url}" style="width:${w}pt;height:${h}pt">`
const cell = (x, y, w, t, h = 25) =>
  at(
    x,
    y,
    t,
    `border:0.6pt solid #8ab2dd;width:${w}pt;height:${h}pt;display:flex;align-items:center;padding:4pt`,
  )
const section = (y, t) =>
  at(
    30,
    y,
    t,
    'width:540pt;background:#105284;color:white;text-align:center;height:20pt;padding:4pt;font-weight:bold',
  )
const half = (y, a, b) => cell(30, y, 270, a) + cell(300, y, 270, b)
const split = (y) =>
  cell(30, y, 155, 'First Name : KAVYA') +
  cell(185, y, 225, 'Middle Name : NILA') +
  cell(410, y, 160, 'Last Name : IYER')
const foot = (n) =>
  at(12, 811, 'URN: 80423719061') +
  at(251, 811, 'Fictional data only') +
  at(535, 811, 'Page ' + n + ' of 2')
const profile =
  `<article><header>DEMO &nbsp; / &nbsp; FICTIONAL APPLICATION</header><h1>Universal Registration and Common Application Form (CAF) Details</h1>` +
  section(113, 'Identity and profile declared by the candidate') +
  [
    ['Universal Registration Number', '80423719061'],
    ['Full Name as declared by Candidate', 'KAVYA NILA IYER'],
    ['E - mail ID', 'kavya@example.org'],
    ['Mobile Number', '9890112233'],
  ]
    .map(([a, b], i) => cell(30, 133 + i * 25, 212, a) + cell(242, 133 + i * 25, 218, b))
    .join('') +
  cell(460, 133, 110, '', 100) +
  at(479, 138, img(photo, 72, 90)) +
  section(244, 'Identity Profile') +
  split(264) +
  cell(30, 289, 540, 'Is the above name the same as the name on the school record? Yes') +
  split(314) +
  cell(30, 339, 270, 'Gender : Female', 36) +
  cell(
    300,
    339,
    270,
    'Date of Birth : 14/04/1997<br>In words: (FOURTEENTH APRIL NINETEEN NINETY SEVEN)',
    36,
  ) +
  half(375, 'Father’s Name : ARUN IYER', "Mother's Name : MAYA SEN") +
  cell(30, 400, 540, "Guardian's Name : VARUN RAO") +
  section(438, 'Secondary school and examination details') +
  half(458, 'Country of examination', 'India') +
  half(483, 'State of examination', 'Kerala') +
  half(508, 'Passing Certificate No. as on secondary school<br>Examination Certificate', '7358024') +
  half(
    533,
    '10th Class / Matriculation / Equivalent Roll Number as per<br>10th Board Examination Certificate',
    '14290584',
  ) +
  half(558, 'Class X Certificate Issue date (dd/mm/yyyy)', '13/05/2013') +
  half(583, 'School Name', 'Misty Valley Academy') +
  half(608, 'School UDISE Code', '88994011235') +
  half(633, 'Percentage of Marks', '87.5') +
  foot(1) +
  '</article><article><header>DEMO &nbsp; / &nbsp; FICTIONAL APPLICATION</header>' +
  section(113, 'Contact details') +
  half(133, 'Permanent Address', '72 Lake View, Sample Town') +
  half(158, 'PIN Code', '610002') +
  half(183, 'Aadhaar Number', '9999 0000 1111') +
  half(208, 'Passport Number', 'Z9911223') +
  at(35, 282, 'I, Kavya Nila Iyer, confirm the information on this application.') +
  at(35, 330, '80423719061') +
  at(420, 358, img(sig, 110, 30)) +
  at(418, 395, 'Signature of candidate') +
  foot(2) +
  '</article>'
const qrBytes = execFileSync('python3', [
  '-c',
  `from reportlab.graphics.barcode.qr import QrCodeWidget
import sys
qr=QrCodeWidget(value="EXAMPLE ONLY 992031").qr
qr.make()
for j in range(qr.getModuleCount()):
 print(''.join('1' if qr.isDark(j,i) else '0' for i in range(qr.getModuleCount())))`,
])
  .toString()
  .trim()
  .split('\n')
const qr = await page.evaluate((rows) => {
  const c = document.createElement('canvas')
  c.width = c.height = rows.length * 6
  const ctx = c.getContext('2d')
  rows.forEach((row, y) => {
    ;[...row].forEach((v, x) => {
      if (v === '1') ctx.fillRect(6 * x, 6 * y, 6, 6)
    })
  })
  return c.toDataURL()
}, qrBytes)
const certificate =
  '<article><header>SAMPLE ONLY &nbsp; / &nbsp; अमान्य उदाहरण</header><h1>नमूना प्रमाण पत्र</h1>' +
  at(44, 162, 'प्रमाण-पत्र संख्या : TEST/2026/004835', 'font-size:11pt') +
  at(433, 162, 'दिनांक : 17/06/2026', 'font-size:11pt') +
  [
    'प्रमाणित किया जाता है कि सुश्री काव्या निला अय्यर (Kavya Nila Iyer), पिता का नाम अरुण अय्यर',
    '(Arun Iyer), माता का नाम माया सेन (Maya Sen), ग्राम वार्ड संख्या १२, डाकघर नमूना नगर,',
    'थाना उदाहरण, जिला कल्पना, राज्य बिहार की निवासी हैं। यह केवल परीक्षण के लिए एक नमूना है।',
    'यह किसी व्यक्ति के लिए जारी किया हुआ असली दस्तावेज नहीं है।',
  ]
    .map((line, i) => at(45, 219 + i * 17, line, 'font-size:11pt'))
    .join('') +
  at(45, 326, 'यह भी प्रमाणित किया जाता है कि यह विवरण केवल उदाहरण है।', 'font-size:11pt') +
  at(44, 401, 'स्थान : नमूना नगर', 'font-size:11pt') +
  at(44, 421, 'दिनांक : 17/06/2026', 'font-size:11pt') +
  at(44, 454, img(qr, 99, 99)) +
  at(410, 475, 'Digitally signed by Asha Roy', 'font-size:8pt') +
  at(410, 490, 'Date: 2026.06.17 10:25:00', 'font-size:8pt') +
  at(450, 520, '(हस्ताक्षर)') +
  at(
    20,
    809,
    'Reference No: TEST/2026/004835   To View: https://demo.invalid/view/4ZD9K2   Token No: AB7K1P5',
    'font-size:8pt',
  ) +
  '</article>'
try {
  for (const [name, html] of [
    ['profile', profile],
    ['certificate', certificate],
  ]) {
    await page.setContent(base + html)
    await page.evaluate(() => document.fonts.ready)
    await writeFile(
      'tests/fixtures/' + name + '.pdf',
      await page.pdf({ preferCSSPageSize: true, printBackground: true }),
    )
  }
} finally {
  await browser.close()
}
