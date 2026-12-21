import type { Piece, RGB, WadaColor } from './types'

export const rgb = (c: RGB) => `rgb(${c.join(',')})`

/** Ink or white, whichever reads better on top of a colour (WCAG relative luminance). */
export function textOn(c: RGB): string {
  const [r, g, b] = c.map((v) => {
    const s = v / 255
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
  return lum > 0.32 ? '#1f2733' : '#ffffff'
}

/** The book colour a piece is treated as: the one you chose, otherwise the closest to the photo. */
export const bookColour = (p: Piece): WadaColor | undefined => p.colour ?? p.analysis?.main
