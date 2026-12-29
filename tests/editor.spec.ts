import { expect, test, type Page } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { inflateSync } from 'node:zlib'
import { readFile } from 'node:fs/promises'

function button(page: Page, name: string) {
  return page.getByRole('button', { name, exact: true })
}
async function load(page: Page) {
  await page.goto('/')
  await expect(button(page, 'Redact all 5')).toBeVisible()
}
async function download(page: Page, type = 'PDF') {
  const ready = page.waitForEvent('download')
  await page.getByRole('link', { name: 'Download ' + type }).click()
  const file = await ready
  expect(file.suggestedFilename()).toBe('redacted.' + type.toLowerCase())
  return readFile(await file.path())
}

// Independent of the editor and PDF.js. Inflate the actual exported RGB streams.
function images(bytes: Buffer) {
  const data = bytes.toString('latin1')
  expect(data).not.toMatch(/\/Annots|\/Font|\/AcroForm|\/Info|\/EmbeddedFiles|PRIVATE-|example.org/)
  return [
    ...data.matchAll(/\/Subtype \/Image \/Width (\d+) \/Height (\d+).*?\/Length (\d+) >>\nstream\n/g),
  ].map((m) => {
    const start = m.index + m[0].length
    const rgb = inflateSync(bytes.subarray(start, start + Number(m[3])))
    expect(rgb.byteLength).toBe(Number(m[1]) * Number(m[2]) * 3)
    return { rgb, width: Number(m[1]), height: Number(m[2]) }
  })
}

test('a suggestion needs a deliberate edit, undo works and export has only edited pixels', async ({
  page,
}) => {
  await load(page)
  await button(page, 'Export').click()
  await expect(page.getByText('Choose what to redact')).toBeVisible()
  await page.keyboard.press('Escape')
  await button(page, 'Redact Name on page 1').click()
  await button(page, 'Export').click()
  await expect(page.getByText(/4 detected items are still visible/)).toBeVisible()
  await button(page, 'Redact remaining').click()
  await expect(page.locator('.mask')).toHaveCount(5)
  await button(page, 'Undo').click()
  await expect(page.locator('.mask')).toHaveCount(1)
  await button(page, 'Redo').click()
  await button(page, 'Preview').click()
  await expect(page.locator('.hit')).toHaveCount(0)
  await expect(page.getByText('Alex Morgan')).toHaveCount(0)
  await button(page, 'Export').click()
  const flat = images(await download(page))
  expect(flat).toHaveLength(1)
  const { rgb, width } = flat[0]
  for (const [x, y] of [
    [58, 385],
    [375, 390],
    [200, 463],
    [433, 465],
    [640, 413],
  ]) {
    const offset = (Math.round(y * 2.5) * width + Math.round(x * 2.5)) * 3
    expect([...rgb.subarray(offset, offset + 3)]).toEqual([0, 0, 0])
  }
  expect([...rgb.subarray(-3)]).toEqual([255, 255, 255])
})

test('search crosses pages, batches into one undo, and strips metadata, links and form fields', async ({
  page,
}) => {
  const requests: string[] = []
  page.on('request', (r) => {
    if (r.url().startsWith('http')) requests.push(r.method() + ' ' + r.url())
  })
  await load(page)
  await page.locator('input[type=file]').setInputFiles('tests/fixtures/records.pdf')
  await expect(page.locator('.filename')).toContainText('records.pdf')
  await page.keyboard.press('/')
  const search = page.getByRole('textbox')
  await expect(search).toBeFocused()
  await search.fill('hARBor')
  await expect(button(page, 'Redact all 2 matches')).toBeVisible()
  await button(page, 'Redact all 2 matches').click()
  await button(page, 'Clear search').click()
  await button(page, 'Next page').click()
  await expect(page.locator('.mask')).toHaveCount(1)
  await page.keyboard.press('Control+z')
  await expect(page.locator('.mask')).toHaveCount(0)
  await button(page, 'Redo').click()
  await button(page, 'Redact all 2').click()
  await button(page, 'Export').click()
  const flat = images(await download(page))
  expect(flat).toHaveLength(2)
  expect(requests.every((url) => url.startsWith('GET http://127.0.0.1:4317/'))).toBeTruthy()
  expect(requests.join(' ')).not.toMatch(/records|example|harbor/i)
  await button(page, 'Back to editor').click()
  await button(page, 'Close file').click()
  await page.getByRole('dialog').getByRole('button', { name: 'Close file' }).click()
  await expect(button(page, 'Redact all 5')).toBeVisible()
  await expect(button(page, 'Undo')).toBeDisabled()
})

test('drawing, resizing, moving and deleting boxes are reversible', async ({ page }) => {
  await load(page)
  await button(page, 'Zoom in').click()
  await button(page, 'Draw box').click()
  const rect = (await page.locator('.paper').boundingBox())!
  const x = rect.x + rect.width * 0.43,
    y = rect.y + rect.height * 0.43
  const drag = async (x: number, y: number, dx: number, dy: number) => {
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + dx, y + dy, { steps: 6 })
    await page.mouse.up()
  }
  await drag(x, y, -90, -30)
  const mask = page.locator('.mask')
  await expect(mask).toHaveCount(1)
  const before = (await mask.boundingBox())!
  await button(page, 'Select').click()
  await drag(x - 40, y - 10, 42, 20)
  const moved = (await mask.boundingBox())!
  expect(moved.x - before.x).toBeCloseTo(42, 0)
  expect(moved.y - before.y).toBeCloseTo(20, 0)
  const handle = (await page.locator('.se').boundingBox())!
  await drag(handle.x + 5, handle.y + 5, 40, 15)
  expect((await mask.boundingBox())!.width).toBeGreaterThan(moved.width + 35)
  await page.keyboard.press('Delete')
  await expect(mask).toHaveCount(0)
  await button(page, 'Undo').click()
  await expect(mask).toHaveCount(1)
  await button(page, 'Fit page').click()
  await button(page, 'Redacted 1').click()
  await button(page, 'Remove Drawn area').click()
  await expect(mask).toHaveCount(0)
})

test('image OCR finds an address and a transparent screenshot exports as opaque PNG', async ({
  page,
}) => {
  await load(page)
  const base64 = await page.evaluate(() => {
    const el = document.createElement('canvas')
    el.width = 800
    el.height = 240
    const ctx = el.getContext('2d')!
    ctx.font = '40px sans-serif'
    ctx.fillText('hello@example.org', 50, 130)
    return el.toDataURL().split(',')[1]
  })
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'screen.png', mimeType: 'image/png', buffer: Buffer.from(base64, 'base64') })
  await expect(page.getByText('No text layer')).toBeVisible()
  await button(page, 'Scan text with OCR').click()
  await page.getByRole('dialog').getByRole('button', { name: 'Scan page' }).click()
  await expect(button(page, 'Redact Email address')).toBeVisible({ timeout: 25000 })
  await button(page, 'Redact Email address').click()
  await button(page, 'Export').click()
  const bytes = await download(page, 'PNG')
  expect(bytes.readUInt32BE(16)).toBe(800)
  const samples = await page.evaluate(async (b64) => {
    const img = new Image()
    img.src = 'data:image/png;base64,' + b64
    await img.decode()
    const el = document.createElement('canvas')
    el.width = img.width
    el.height = img.height
    const ctx = el.getContext('2d')!
    ctx.drawImage(img, 0, 0)
    return [
      [0, 0],
      [150, 118],
    ].map(([x, y]) => [...ctx.getImageData(x, y, 1, 1).data])
  }, bytes.toString('base64'))
  expect(samples).toEqual([
    [255, 255, 255, 255],
    [0, 0, 0, 255],
  ])
})

test('rejects renamed junk without losing the active document', async ({ page }) => {
  await load(page)
  await button(page, 'Redact Name').click()
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'junk.pdf', mimeType: 'application/pdf', buffer: Buffer.from('invalid') })
  await expect(page.getByRole('dialog')).toContainText('Open a PDF, PNG or JPEG')
  await button(page, 'Close').click()
  await expect(page.locator('.mask')).toHaveCount(1)
})

test('keyboard and mobile layout checks', async ({ page }) => {
  await load(page)
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()
  expect(result.violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([])
  for (const width of [1440, 1024, 870, 760, 412, 375, 320]) {
    await page.setViewportSize({ width, height: 800 })
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
      .toBeTruthy()
    await expect(button(page, 'Export')).toBeVisible()
  }
})

test('JPEG paste supports manual redaction even if OCR is unavailable', async ({ page }) => {
  await load(page)
  await page.route('**/vendor/eng.traineddata.gz', (route) => route.abort())
  await page.evaluate(async () => {
    const target = document.createElement('canvas')
    target.width = 540
    target.height = 320
    const context = target.getContext('2d')!
    context.fillStyle = '#f0ab66'
    context.fillRect(0, 0, 540, 320)
    const blob = await new Promise<Blob>((resolve) => target.toBlob((b) => resolve(b!), 'image/jpeg'))
    const data = new DataTransfer()
    data.items.add(new File([blob], 'receipt.jpg', { type: 'image/jpeg' }))
    window.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data }))
  })
  await expect(page.locator('.filename')).toContainText('receipt.jpg')
  await button(page, 'Scan page').click()
  await page.getByRole('dialog').getByRole('button', { name: 'Scan page' }).click()
  await expect(page.getByRole('dialog')).toContainText('Text recognition failed')
  await button(page, 'Close').click()
  const box = (await page.locator('.paper').boundingBox())!
  await page.mouse.move(box.x + 10, box.y + 10)
  await page.mouse.down()
  await page.mouse.move(box.x + 75, box.y + 60)
  await page.mouse.up()
  await button(page, 'Export').click()
  expect((await download(page, 'PNG')).readUInt32BE(16)).toBe(540)
})

test('rail sample finds both passengers and exports opaque boxes over both names', async ({ page }) => {
  await load(page)
  await button(page, 'Try rail ticket').click()
  await expect(button(page, 'Redact all 11')).toBeVisible()
  await expect(button(page, 'Redact Name')).toHaveCount(2)
  for (const label of ['PNR', 'Transaction ID', 'QR code'])
    await expect(button(page, 'Redact ' + label)).toBeVisible()
  for (const label of ['Age', 'Gender', 'Coach / berth'])
    await expect(button(page, 'Redact ' + label)).toHaveCount(2)
  await button(page, 'Redact all 11').click()
  await button(page, 'Export').click()
  const [{ rgb, width }] = images(await download(page))
  function pixel(x: number, y: number) {
    const offset = 3 * (Math.round(y * 2.5) * width + Math.round(x * 2.5))
    return [...rgb.subarray(offset, offset + 3)]
  }
  for (const y of [298, 317]) {
    for (let x = 56; x <= 118; x++) expect(pixel(x, y)).toEqual([0, 0, 0])
    expect(pixel(185, y)).toEqual([255, 255, 255])
  }
  for (const [x, y] of [
    [135, 176],
    [150, 357],
    [730, 408],
  ])
    expect(pixel(x, y)).toEqual([0, 0, 0])
})

test('scanned rail slip separates train name, passengers, PNR and transaction ID', async ({ page }) => {
  await load(page)
  await page.locator('input[type=file]').setInputFiles('tests/fixtures/rail-scan.png')
  await expect(page.locator('.filename')).toContainText('rail-scan.png')
  await expect(button(page, 'Redact QR code')).toBeVisible()
  await button(page, 'Scan text with OCR').click()
  await page.getByRole('dialog').getByRole('button', { name: 'Scan page' }).click()
  await expect(button(page, 'Rescan with OCR')).toBeVisible({ timeout: 30000 })
  const names = page.locator('.entry').filter({ hasText: /^Name/ })
  await expect(names).toHaveCount(2)
  await expect(names.locator('span')).toHaveText(['DEVIKA RAI', 'KUNAL JAIN'])
  await expect(page.locator('.entry').filter({ hasText: 'PNR' })).toContainText('8724321401')
  await expect(page.locator('.entry').filter({ hasText: 'Transaction ID' })).toContainText(
    '100012341234567',
  )
  await expect(button(page, 'Redact Phone number')).toHaveCount(0)
  await expect(button(page, 'Redact Payment card')).toHaveCount(0)
  await expect(button(page, 'Redact Gender')).toHaveCount(2)
  await expect(button(page, 'Redact Age')).toHaveCount(2)
  await expect(button(page, 'Redact Coach / berth')).toHaveCount(2)
})

test('two pages of illustrated dialogue are readable and redactable with zero privacy matches', async ({
  page,
}) => {
  await load(page)
  await page.locator('input[type=file]').setInputFiles('tests/fixtures/dialogue.pdf')
  await expect(page.getByText('0 of 2 pages with text')).toBeVisible()
  await button(page, 'Scan text with OCR').click()
  await page.getByRole('radio', { name: /All pages/ }).check()
  await button(page, 'Scan all pages').click()
  await expect(page.getByText('2 of 2 pages with text')).toBeVisible({ timeout: 30000 })
  await expect(button(page, 'Detected 0')).toBeVisible()
  await expect(page.locator('.text-content')).toHaveText(['CARRY MY', 'GREEN BAG', 'ALL RIGHT!'])
  await button(page, 'Words').click()
  await button(page, 'Redact GREEN').click()
  await expect(page.locator('.mask')).toHaveCount(1)
  await expect(button(page, 'Redact GREEN')).toHaveCount(0)
  await button(page, 'Undo').click()
  await button(page, 'Next page').click()
  await expect(button(page, 'Redact SUNRISE')).toBeVisible()
  await page.getByRole('textbox').fill('All right')
  await button(page, 'Redact all 2 matches').click()
  await button(page, 'Clear search').click()
  await expect(page.locator('.mask')).toHaveCount(1)
  await button(page, 'Previous page').click()
  await expect(page.locator('.mask')).toHaveCount(1)
  await page.getByRole('textbox').fill('my green')
  await button(page, 'Redact all 2 matches').click()
  await expect(page.locator('.mask')).toHaveCount(3)
})

test('selecting an OCR area reads only that area and leaves the rest available for review', async ({
  page,
}) => {
  await load(page)
  await page.locator('input[type=file]').setInputFiles('tests/fixtures/dialogue.pdf')
  await expect(page.locator('.filename')).toContainText('dialogue.pdf')
  await button(page, 'Scan text with OCR').click()
  await page.getByRole('radio', { name: /Select an area/ }).check()
  await button(page, 'Choose area').click()
  await expect(page.getByText('Drag around the text')).toBeVisible()
  const r = (await page.locator('.paper').boundingBox())!
  await page.mouse.move(r.x + (r.width * 150) / 410, r.y + (r.height * 403) / 570)
  await page.mouse.down()
  await page.mouse.move(r.x + (r.width * 312) / 410, r.y + (r.height * 455) / 570, { steps: 6 })
  await page.mouse.up()
  await expect(page.locator('.text-content')).toHaveText(['ALL RIGHT!'], { timeout: 20000 })
  await expect(page.locator('.mask')).toHaveCount(0)
  await button(page, 'Redact ALL RIGHT!').click()
  await button(page, 'Scan missing').click()
  await button(page, 'Scan missing pages').click()
  await expect(page.getByText('2 of 2 pages with text')).toBeVisible({ timeout: 20000 })
  await expect(page.locator('.mask')).toHaveCount(1)
  await expect(page.getByText('Recognized text covered')).toBeVisible()
  await button(page, 'Next page').click()
  await expect(button(page, 'Redact SUNRISE')).toBeVisible()
})

// Positions come from the fictional source layout in scripts/forms.mjs, never
// from the detector. Check the far edges as well as the middle of each value.
function checkAreas(image: ReturnType<typeof images>[number], areas: number[][]) {
  const { rgb, width, height } = image
  for (const [x0, y0, x1, y1] of areas) {
    for (let y = Math.ceil((y0 * height) / 840); y < Math.floor((y1 * height) / 840); y++) {
      const line = rgb.subarray(
        3 * (y * width + Math.ceil((x0 * width) / 600)),
        3 * (y * width + Math.floor((x1 * width) / 600)),
      )
      expect(line.length).toBeGreaterThan(0)
      expect(
        line.some((v) => v !== 0),
        'Exposed pixel in ' + [x0, y0, x1, y1] + ' at line ' + y,
      ).toBe(false)
    }
  }
}
test('application exports cover values and pictures across pages while preserving the question', async ({
  page,
}) => {
  await load(page)
  await page.locator('input[type=file]').setInputFiles('tests/fixtures/profile.pdf')
  await expect(page.locator('.filename')).toContainText('profile.pdf')
  const entries = page.locator('.entry')
  await expect(entries.filter({ hasText: 'as declared' })).toHaveCount(0)
  await expect(entries.filter({ hasText: 'KAVYA NILA IYER' })).toHaveCount(2)
  await expect(button(page, 'Redact Registration number')).toHaveCount(4)
  await expect(button(page, 'Redact Phone number')).toHaveCount(1)
  await expect(button(page, 'Redact Family member')).toHaveCount(3)
  for (const kind of [
    'Possible photo',
    'Possible signature',
    'Birth date in words',
    'Roll number',
    'School code',
    'Certificate number',
    'Gender',
  ])
    await expect(button(page, 'Redact ' + kind)).toHaveCount(1)
  await page.locator('.bulk .primary').click()
  await expect(page.getByText('Review what’s still visible')).toBeVisible()
  await button(page, 'Export').click()
  const flat = images(await download(page))
  expect(flat).toHaveLength(2)
  checkAreas(flat[0], [
    [247, 143, 301, 149],
    [247, 167, 320, 174],
    [247, 193, 328, 198],
    [247, 217, 296, 223],
    [479, 138, 550, 227],
    [85, 274, 114, 279],
    [251, 274, 273, 279],
    [465, 274, 485, 279],
    [251, 324, 273, 329],
    [72, 355, 103, 360],
    [362, 349, 407, 354],
    [346, 359, 555, 365],
    [100, 385, 151, 390],
    [371, 385, 415, 390],
    [111, 409, 164, 415],
    [305, 518, 339, 523],
    [306, 543, 344, 548],
    [305, 617, 359, 623],
    [36, 813, 90, 818],
  ])
  checkAreas(flat[1], [
    [305, 143, 416, 149],
    [305, 168, 334, 174],
    [305, 193, 367, 198],
    [305, 218, 343, 223],
    [41, 284, 106, 290],
    [35, 332, 90, 338],
    [421, 359, 529, 387],
  ])
  const label = flat[0].rgb.subarray(
    3 * (Math.round(170 * 2.5) * flat[0].width + 95),
    3 * (Math.round(170 * 2.5) * flat[0].width + 400),
  )
  expect(label.some((v) => v === 255)).toBe(true)
  expect(label.some((v) => v < 150)).toBe(true)
})

test('automatic bilingual OCR repairs a broken PDF layer and protects the certificate footer', async ({
  page,
}) => {
  test.setTimeout(70000)
  const requests: string[] = []
  page.on('request', (r) => {
    if (r.url().startsWith('http')) requests.push(r.method() + ' ' + r.url())
  })
  await load(page)
  await page.locator('input[type=file]').setInputFiles('tests/fixtures/certificate.pdf')
  await expect(page.locator('.filename')).toContainText('certificate.pdf', { timeout: 45000 })
  await expect(button(page, 'Rescan with OCR')).toBeVisible()
  await expect(button(page, 'Redact Certificate details').first()).toBeVisible()
  await expect(button(page, 'Redact Certificate number')).toHaveCount(2)
  for (const label of ['Verification link', 'Verification token', 'Signed by', 'Place', 'QR code'])
    await expect(button(page, 'Redact ' + label)).toHaveCount(1)
  await page.locator('.bulk .primary').click()
  await button(page, 'Export').click()
  const [flat] = images(await download(page))
  checkAreas(flat, [
    [120, 167, 213, 172],
    [469, 167, 523, 172],
    [46, 221, 436, 278],
    [74, 405, 114, 412],
    [44, 454, 143, 552],
    [477, 477, 510, 482],
    [75, 812, 142, 817],
    [178, 812, 295, 817],
    [337, 812, 369, 817],
  ])
  expect(requests.every((url) => url.startsWith('GET http://127.0.0.1:4317/'))).toBeTruthy()
  expect(requests.join(' ')).not.toMatch(/demo\.invalid|004835|AB7K1P5|Iyer/i)
})

test('scanned form keeps the end of the full name and marks the portrait without PDF image objects', async ({
  page,
}) => {
  test.setTimeout(70000)
  await load(page)
  await page.locator('input[type=file]').setInputFiles('tests/fixtures/profile-scan.png')
  await expect(page.locator('.filename')).toContainText('profile-scan.png')
  await button(page, 'Scan text with OCR').click()
  await page.locator('dialog button.dark').click()
  await expect(page.getByText('KAVYA NILA IYER', { exact: true })).toBeVisible({ timeout: 47000 })
  await expect(button(page, 'Redact Possible photo')).toHaveCount(1)
  await expect(button(page, 'Redact Family member')).toHaveCount(3)
  await page.locator('.bulk .primary').click()
  await button(page, 'Export').click()
  const file = await download(page, 'PNG')
  const covered = await page.evaluate(async (b64) => {
    const img = new Image()
    img.src = 'data:image/png;base64,' + b64
    await img.decode()
    const c = document.createElement('canvas')
    c.width = img.width
    c.height = img.height
    const ctx = c.getContext('2d')!
    ctx.drawImage(img, 0, 0)
    return [
      [248, 170],
      [319, 170],
      [480, 139],
      [549, 226],
      [555, 362],
    ].map(([x, y]) =>
      Array.from(
        ctx.getImageData(Math.floor((x * c.width) / 600), Math.floor((y * c.height) / 840), 1, 1).data,
      ),
    )
  }, file.toString('base64'))
  for (const pixel of covered) expect(pixel).toEqual([0, 0, 0, 255])
})

test('preview OCR reads the edited pixels and can cover an overlooked line', async ({ page }) => {
  await load(page)
  const base64 = await page.evaluate(() => {
    const c = document.createElement('canvas')
    c.width = 900
    c.height = 500
    const ctx = c.getContext('2d')!
    ctx.font = '48px sans-serif'
    ctx.fillText('hidden@example.org', 64, 132)
    ctx.fillText('RIVER MARKET', 64, 355)
    return c.toDataURL().split(',')[1]
  })
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'review.png', mimeType: 'image/png', buffer: Buffer.from(base64, 'base64') })
  await expect(page.locator('.filename')).toContainText('review.png')
  await button(page, 'Scan text with OCR').click()
  await page.locator('dialog button.dark').click()
  await button(page, 'Redact Email address').click()
  await button(page, 'Preview').click()
  await button(page, 'Scan visible text').click()
  await expect(button(page, 'Cover line RIVER MARKET')).toBeVisible({ timeout: 25000 })
  await expect(page.locator('.visible-review')).not.toContainText('hidden')
  await button(page, 'Cover line RIVER MARKET').click()
  await expect(page.locator('.mask')).toHaveCount(2)
  await expect(button(page, 'Cover line RIVER MARKET')).toHaveCount(0)
})

test('export identifies untouched pages without revealing values and returns to the correct page', async ({
  page,
}) => {
  await load(page)
  await page.locator('input[type=file]').setInputFiles('tests/fixtures/profile.pdf')
  await button(page, 'Redact Possible photo').click()
  await button(page, 'Preview').click()
  await button(page, 'Export').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText('Review before sharing')).toBeVisible()
  await expect(dialog.locator('li').filter({ hasText: 'Review page 2' })).toContainText('No redactions')
  await expect(dialog).not.toContainText('KAVYA')
  await button(page, 'Review page 2').click()
  await expect(page.locator('.pager')).toContainText('Page 2 of 2')
  await expect(button(page, 'Export')).toBeVisible()
  await page.locator('.bulk .primary').click()
  await button(page, 'Export').click()
  await expect(dialog.getByText('Redacted copy ready')).toBeVisible()
  await expect(dialog.getByRole('region', { name: 'Pages to review' })).toHaveCount(0)
})
