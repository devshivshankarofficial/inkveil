/** Page coordinates are always pixels of the frozen, correctly oriented raster. */
export type Size = { width: number; height: number }
export type Point = { x: number; y: number }
export type Box = Point & Size
export type Kind =
  | 'Name'
  | 'Registration number'
  | 'School code'
  | 'School'
  | 'Roll number'
  | 'Certificate number'
  | 'Issue date'
  | 'Family member'
  | 'Birth date in words'
  | 'Postal code'
  | 'Marks'
  | 'Category'
  | 'Verification link'
  | 'Verification token'
  | 'Signed by'
  | 'Place'
  | 'Certificate details'
  | 'Possible photo'
  | 'Possible signature'
  | 'Passenger name area'
  | 'PNR'
  | 'Transaction ID'
  | 'Ticket number'
  | 'Reference number'
  | 'Coach / berth'
  | 'Age'
  | 'Gender'
  | 'Page text'
  | 'Booking reference'
  | 'Email address'
  | 'Phone number'
  | 'Payment card'
  | 'Social Security number'
  | 'ID number'
  | 'Account number'
  | 'Address'
  | 'Date of birth'
  | 'QR code'
  | 'Barcode'
  | 'Search result'
  | 'Drawn area'
export type Mark = Box & { page: number; kind: Kind; value: string }

export const clamp = (n: number, max: number) => Math.max(0, Math.min(n, max))

export function between(a: Point, b: Point): Box {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    width: Math.abs(a.x - b.x),
    height: Math.abs(a.y - b.y),
  }
}

// Quarter turns about the origin, in screen coordinates. Intermediate positions
// can be negative. Clip only after mapping the final box back to the raster.
export function rotateBox(box: Box, turns: number): Box {
  let { x, y, width, height } = box
  for (let i = 0; i < ((turns % 4) + 4) % 4; i++) {
    const left = -y - height
    y = x
    x = left
    const w = width
    width = height
    height = w
  }
  return { x, y, width, height }
}

export function enclose(boxes: Box[]): Box {
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity
  for (const b of boxes) {
    left = Math.min(left, b.x)
    top = Math.min(top, b.y)
    right = Math.max(right, b.x + b.width)
    bottom = Math.max(bottom, b.y + b.height)
  }
  return { x: left, y: top, width: right - left, height: bottom - top }
}

// Round the far edge independently. Rounding the width can leave a strip of source pixels.
export function bounds(b: Box, page: Size, dx = 0, dy = dx): Box {
  const x = clamp(Math.floor(b.x - dx), page.width)
  const y = clamp(Math.floor(b.y - dy), page.height)
  const right = clamp(Math.ceil(b.x + b.width + dx), page.width)
  const bottom = clamp(Math.ceil(b.y + b.height + dy), page.height)
  return { x, y, width: right - x, height: bottom - y }
}

export function covers(mark: Mark, hit: Mark) {
  return (
    mark.page === hit.page &&
    mark.x <= hit.x &&
    mark.y <= hit.y &&
    mark.x + mark.width >= hit.x + hit.width &&
    mark.y + mark.height >= hit.y + hit.height
  )
}

export const keyOf = (b: Mark) => [b.page, b.x, b.y, b.width, b.height].join(':')

export function assertBounds(b: Box, page: Size) {
  if (
    ![b.x, b.y, b.width, b.height].every(Number.isSafeInteger) ||
    b.x < 0 ||
    b.y < 0 ||
    b.width <= 0 ||
    b.height <= 0 ||
    b.x + b.width > page.width ||
    b.y + b.height > page.height
  ) {
    throw new Error('A redaction falls outside the page. Redraw it before exporting.')
  }
}
