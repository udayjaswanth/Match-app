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
  /** The four nearest book colours, nearest first. */
  nearby?: WadaColor[]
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
  /** Address of the photo for showing it on screen (made from `photo`). */
  image: string
  /** The resized JPEG itself, saved in this browser's IndexedDB. */
  photo?: Blob
  /** When it was added, for newest-first order. */
  added?: number
  /** Where the user tapped the fabric; absent means the server picks the main colour. */
  point?: Point
  /** Where the user tapped something white, to fix the lighting. */
  white?: Point
  analysis?: Analysis
  /** The book colour you chose by eye; replaces the photo's reading until the photo is read again. */
  colour?: WadaColor
}

/** "possible": only a close alternative colour of one piece goes with the other. */
export type PairStatus = 'match' | 'possible' | 'no_match'

export interface Pair {
  a: string
  b: string
  status: PairStatus
  /** Both pieces are the same book colour. */
  same_colour: boolean
  /** Book combinations (by number) that contain both pieces. */
  combinations: number[]
  /** The book colours (ids) the verdict is about; for "possible", the alternatives that fit. */
  a_colour?: number
  b_colour?: number
}

export interface MatchResult {
  pairs: Pair[]
  outfits: { top: string; bottom: string; shoes: string | null }[]
  /** piece id -> combination id -> ids of your other pieces that fit it (decided by the server). */
  from_photos: Record<string, Record<string, string[]>>
}
