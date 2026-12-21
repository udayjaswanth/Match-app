export type RGB = [number, number, number]

export interface WadaColor {
  id: number
  name: string
  rgb: RGB
  hex: string
  combinations: number[]
}

export interface Combination {
  id: number
  colors: WadaColor[]
}

export interface PaletteEntry {
  rgb: RGB
  share: number
  background: boolean
}

export interface Analysis {
  rgb: RGB
  main: WadaColor
  close: WadaColor[]
  distance: number
  combinations: Combination[]
  palette: PaletteEntry[]
  gain: number[] | null
}

export const PIECE_TYPES = ['Top', 'Bottom', 'Shoes', 'Other'] as const
export type PieceType = (typeof PIECE_TYPES)[number]

export interface Point {
  x: number
  y: number
}

export interface Piece {
  id: string
  type: PieceType
  /** Resized JPEG of the photo, kept on this device. */
  image: string
  /** Where the user tapped the fabric; absent means the server picks the main colour. */
  point?: Point
  /** Where the user tapped something white, to fix the lighting. */
  white?: Point
  analysis?: Analysis
}

export type PairStatus = 'match' | 'no_match'

export interface Pair {
  a: string
  b: string
  status: PairStatus
  /** Both pieces are the same book colour. */
  same_colour: boolean
  /** Book combinations (by number) that contain both pieces. */
  combinations: number[]
}

export interface MatchResult {
  pairs: Pair[]
  outfits: { top: string; bottom: string; shoes: string | null }[]
  /** piece id -> combination id -> ids of your other pieces that fit it (decided by the server). */
  from_photos: Record<string, Record<string, string[]>>
}
