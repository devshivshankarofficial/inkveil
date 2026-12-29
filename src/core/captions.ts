import { bounds, type Box, type Size } from './geometry.ts'

// Page OCR often treats an outlined caption as an illustration. Find enclosed
// white backgrounds in a small thumbnail and crop just the ink inside them.
// This is a bounded fallback for scans with few words, not a general layout model.
export function captionAreas(image: Pick<ImageData, 'data' | 'width' | 'height'>, page: Size) {
  const { width: w, height: h, data } = image
  const labels = new Int32Array(w * h)
  const queue = new Int32Array(w * h)
  for (let i = 0; i < labels.length; i++) if (data[4 * i + 1] > 232) labels[i] = -1
  const areas: Box[] = []
  const neighbors = [-w, w, -1, 1]
  for (let origin = 0; origin < labels.length; origin++) {
    if (labels[origin] !== -1) continue
    const id = origin + 1
    labels[origin] = id
    queue[0] = origin
    let count = 1,
      left = w,
      right = 0,
      top = h,
      bottom = 0
    for (let i = 0; i < count; i++) {
      const n = queue[i],
        x = n % w,
        y = Math.floor(n / w)
      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.min(top, y)
      bottom = Math.max(bottom, y)
      for (const offset of neighbors) {
        if ((offset === -1 && x === 0) || (offset === 1 && x === w - 1)) continue
        const next = n + offset
        if (labels[next] === -1) {
          labels[next] = id
          queue[count++] = next
        }
      }
    }
    const area = (right - left + 1) * (bottom - top + 1)
    if (
      !left ||
      !top ||
      right === w - 1 ||
      bottom === h - 1 ||
      right - left < 32 ||
      bottom - top < 18 ||
      area < w * h * 0.002 ||
      area > w * h * 0.32 ||
      count < area * 0.45
    )
      continue
    // Ignore the outline by looking strictly between the first and last white
    // pixels of this connected region on each scan line.
    let x0 = w,
      x1 = 0,
      y0 = h,
      y1 = 0,
      ink = 0
    for (let y = top; y <= bottom; y++) {
      let first = left,
        last = right
      while (first < last && labels[y * w + first] !== id) first++
      while (last > first && labels[y * w + last] !== id) last--
      for (let x = first + 1; x < last; x++)
        if (data[4 * (y * w + x) + 1] < 135) {
          x0 = Math.min(x0, x)
          x1 = Math.max(x1, x)
          y0 = Math.min(y0, y)
          y1 = Math.max(y1, y)
          ink++
        }
    }
    if (ink < area * 0.012 || ink > area * 0.3 || x1 - x0 < 13 || y1 - y0 < 5) continue
    const sx = page.width / w,
      sy = page.height / h
    areas.push(
      bounds(
        { x: x0 * sx, y: y0 * sy, width: (x1 - x0 + 1) * sx, height: (y1 - y0 + 1) * sy },
        page,
        3 * sx,
        3 * sy,
      ),
    )
  }
  return areas.sort((a, b) => b.width * b.height - a.width * a.height).slice(0, 6)
}
