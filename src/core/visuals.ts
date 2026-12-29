import { bounds, enclose, keyOf, type Mark, type Box, type Size } from './geometry.ts'
import type { Line } from './text.ts'

export function isProfile(lines: Line[]) {
  const text = lines.map((l) => l.text).join('\n')
  return (
    /\b(?:identity profile|universal registration|common application form|registration number|candidate details|passport size|personal details|applicant details|signature of (?:applicant|candidate))\b/i.test(
      text,
    ) ||
    (/\b(?:full|first|middle|last) name\b/i.test(text) &&
      /\b(?:gender|date of birth|mobile|mother|father|guardian)\b/i.test(text))
  )
}

// PDF.js records three normalized corners of each painted image. Recover the
// fourth before making the box, including for rotated and clipped images.
export function imageBoxes(coords: ArrayLike<number> | null, page: Size) {
  const boxes: Box[] = []
  for (let i = 0; coords && i + 5 < coords.length; i += 6) {
    const points = [0, 2, 4].map((k) => ({
      x: coords[i + k] * page.width,
      y: coords[i + k + 1] * page.height,
      width: 0,
      height: 0,
    }))
    const [a, b, c] = points
    const frame = bounds(
      enclose([...points, { x: b.x + c.x - a.x, y: b.y + c.y - a.y, width: 0, height: 0 }]),
      page,
    )
    if (frame.width > 0 && frame.height > 0) boxes.push(frame)
  }
  return boxes
}

// Scans have no image objects for individual photographs. Look for dense,
// varied rectangles in a thumbnail. This locates regions, never identities.
export function denseImages(ctx: CanvasRenderingContext2D): Box[] {
  const page = ctx.canvas
  const scale = Math.min(1, 512 / Math.max(page.width, page.height))
  const w = Math.round(page.width * scale),
    h = Math.round(page.height * scale)
  if (w < 60 || h < 60) return []
  const small = document.createElement('canvas')
  small.width = w
  small.height = h
  const draw = small.getContext('2d')!
  draw.drawImage(page, 0, 0, w, h)
  const pixels = draw.getImageData(0, 0, w, h).data
  small.width = 0
  const mask = new Uint8Array(w * h)
  for (let i = 0; i < mask.length; i++) {
    const c = i * 4
    if (Math.min(pixels[c], pixels[c + 1], pixels[c + 2]) < 220) mask[i] = 1
  }
  const dense = new Uint8Array(w * h)
  for (let y = 2; y < h - 2; y++)
    for (let x = 2; x < w - 2; x++) {
      const i = y * w + x
      let sum = 0
      for (let r = i - w * 2; r <= i + w * 2; r += w)
        sum += mask[r - 2] + mask[r - 1] + mask[r] + mask[r + 1] + mask[r + 2]
      if (sum >= 19) dense[i] = 1
    }
  const result: Box[] = []
  const stack = new Int32Array(w * h)
  const neighbors = [-1, 1, -w, w]
  for (let i = 0; i < dense.length; i++) {
    if (!dense[i]) continue
    let x0 = w,
      x1 = 0,
      y0 = h,
      y1 = 0
    let count = 1,
      min = 255,
      max = 0
    stack[0] = i
    dense[i] = 0
    for (let j = 0; j < count; j++) {
      const n = stack[j],
        x = n % w,
        y = Math.floor(n / w)
      x0 = Math.min(x, x0)
      x1 = Math.max(x, x1)
      y0 = Math.min(y, y0)
      y1 = Math.max(y, y1)
      min = Math.min(min, pixels[4 * n + 1])
      max = Math.max(max, pixels[4 * n + 1])
      for (const step of neighbors)
        if (dense[n + step]) {
          stack[count++] = n + step
          dense[n + step] = 0
        }
    }
    const width = x1 - x0 + 1,
      height = y1 - y0 + 1
    if (
      width < 0.044 * w ||
      height < 0.055 * h ||
      width / height < 0.43 ||
      width / height > 1.24 ||
      count < width * height * 0.42 ||
      max - min < 44
    )
      continue
    const sx = page.width / w,
      sy = page.height / h
    result.push(
      bounds(
        { x: x0 * sx, y: y0 * sy, width: width * sx, height: height * sy },
        page,
        Math.max(sx * 3, sx * width * 0.12),
        Math.max(sy * 3, sy * height * 0.08),
      ),
    )
  }
  return result
}
function overlap(a: Box, b: Box) {
  const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)
  const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y)
  return w > 0 && h > 0 && w * h > 0.25 * Math.min(a.width * a.height, b.width * b.height)
}
type VisualPage = Size & { lines: Line[]; images: Box[]; dense: Box[]; codes: Mark[] }
export function visualMarks(p: VisualPage, page: number) {
  const results = new Map<string, Mark>()
  const profile = isProfile(p.lines)
  const signature = p.lines.some((l) => /signature|हस्ताक्षर/i.test(l.text))
  function add(box: Box, embedded: boolean) {
    const aspect = box.width / box.height
    const long = Math.max(p.width, p.height)
    if (
      Math.min(box.width, box.height) < long * 0.02 ||
      Math.max(box.width, box.height) > long * 0.34 ||
      p.codes.some((c) => overlap(c, box)) ||
      [...results.values()].some((m) => overlap(m, box))
    )
      return
    const photo = profile && aspect >= 0.4 && aspect <= 1.32 && box.height > long * 0.05
    const sign =
      embedded && aspect > 1.5 && aspect < 8 && (signature || profile) && box.width > long * 0.08
    if (!photo && !sign) return
    const hit: Mark = {
      ...bounds(box, p, Math.max(3, box.height * 0.035)),
      page,
      kind: photo ? 'Possible photo' : 'Possible signature',
      value: embedded ? 'Embedded image' : 'Check image boundaries',
    }
    results.set(keyOf(hit), hit)
  }
  p.images.forEach((b) => add(b, true))
  if (profile) p.dense.forEach((b) => add(b, false))
  return [...results.values()]
}
