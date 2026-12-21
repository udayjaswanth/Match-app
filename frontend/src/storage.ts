/**
 * Your wardrobe lives in this browser's IndexedDB: photos are kept as image files (not text),
 * so there is room for thousands of pieces. Nothing is sent anywhere to be stored.
 */
import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { Piece, PieceType, Point } from './types'
import { PIECE_TYPES } from './types'

const DB_NAME = 'match-app'
const STORE = 'pieces'
/** Where wardrobes were kept before IndexedDB; moved over once, then removed. */
const LEGACY_KEY = 'wardrobe-v2'
/** Where the very first (plain HTML) version of the app kept them: `{ img, type }` per piece. */
const FIRST_VERSION_KEY = 'wardrobe'
const MAX_SIDE = 800

interface StoredPiece {
  id: string
  type: PieceType
  photo: Blob
  added: number
  point?: Point
  white?: Point
  analysis?: Piece['analysis']
  colour?: Piece['colour']
}

interface WardrobeDB extends DBSchema {
  pieces: { key: string; value: StoredPiece }
}

let opening: Promise<IDBPDatabase<WardrobeDB>> | null = null
const db = () =>
  (opening ??= openDB<WardrobeDB>(DB_NAME, 1, {
    upgrade(d) {
      d.createObjectStore(STORE, { keyPath: 'id' })
    },
  }))

const toPiece = (s: StoredPiece): Piece => ({
  id: s.id,
  type: s.type,
  added: s.added,
  photo: s.photo,
  image: URL.createObjectURL(s.photo),
  point: s.point,
  white: s.white,
  analysis: s.analysis,
  colour: s.colour,
})

const toStored = (p: Piece): StoredPiece => ({
  id: p.id,
  type: p.type,
  added: p.added ?? Date.now(),
  photo: p.photo!,
  point: p.point,
  white: p.white,
  analysis: p.analysis,
  colour: p.colour,
})

const dataUrlToBlob = async (url: string) => (await fetch(url)).blob()

/** Shrink a photo so it uploads quickly and takes little room. */
export async function resizePhoto(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error('That photo couldn’t be opened. Try a JPG or PNG.')
  })
  const k = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * k)
  canvas.height = Math.round(bitmap.height * k)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('That photo couldn’t be saved.'))), 'image/jpeg', 0.8),
  )
}

/** A piece made from a new photo, ready to show and save. */
export function newPiece(id: string, type: PieceType, photo: Blob): Piece {
  return { id, type, photo, added: Date.now(), image: URL.createObjectURL(photo) }
}

const readJson = <T>(key: string): T[] | null => {
  const raw = localStorage.getItem(key)
  if (!raw) return null
  try {
    const v = JSON.parse(raw)
    return Array.isArray(v) ? (v as T[]) : []
  } catch {
    return []
  }
}

/** Copy wardrobes saved by older versions of the app (in localStorage) into IndexedDB. */
async function moveOldWardrobe() {
  const v2 = readJson<Piece>(LEGACY_KEY)
  const first = readJson<{ img?: unknown; type?: unknown }>(FIRST_VERSION_KEY)
  if (!v2 && !first) return
  const now = Date.now()
  const rows: StoredPiece[] = []
  for (const [i, p] of (v2 ?? []).entries()) {
    rows.push({
      id: p.id,
      type: p.type,
      photo: await dataUrlToBlob(p.image),
      added: now - i, // keeps the old order, newest first
      point: p.point,
      white: p.white,
      analysis: p.analysis,
    })
  }
  // The first version listed pieces oldest first and kept no colour results: they are read again.
  const firstValid = (first ?? []).filter((p) => typeof p.img === 'string' && p.img.startsWith('data:image/'))
  for (const [i, p] of firstValid.entries()) {
    rows.push({
      id: `first-${now}-${i}`,
      type: PIECE_TYPES.includes(p.type as PieceType) ? (p.type as PieceType) : 'Other',
      photo: await dataUrlToBlob(p.img as string),
      added: now - 100_000 - (firstValid.length - i),
    })
  }
  if (rows.length) {
    const tx = (await db()).transaction(STORE, 'readwrite')
    await Promise.all([...rows.map((r) => tx.store.put(r)), tx.done])
  }
  // Only forget the old copies once every piece is safely stored.
  localStorage.removeItem(LEGACY_KEY)
  localStorage.removeItem(FIRST_VERSION_KEY)
}

/** Every saved piece, newest first. */
export async function loadPieces(): Promise<Piece[]> {
  await moveOldWardrobe()
  const rows = await (await db()).getAll(STORE)
  return rows.sort((a, b) => b.added - a.added).map(toPiece)
}

export async function savePiece(p: Piece) {
  await (await db()).put(STORE, toStored(p))
}

export async function deletePiece(id: string) {
  await (await db()).delete(STORE, id)
}

/** Ask the browser not to clear the wardrobe when the device runs low on space. */
export function askToKeepWardrobe() {
  navigator.storage?.persist?.().catch(() => {})
}

// ---------- Backup file ----------

const BACKUP_APP = 'match-app'

async function blobToDataUrl(b: Blob): Promise<string> {
  const bytes = new Uint8Array(await b.arrayBuffer())
  let text = ''
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return `data:${b.type || 'image/jpeg'};base64,${btoa(text)}`
}

/** One file holding every photo, its type and where you tapped, to keep or move to another device. */
export async function makeBackup(pieces: Piece[]): Promise<Blob> {
  const items = await Promise.all(
    pieces.map(async (p) => ({
      id: p.id,
      type: p.type,
      point: p.point,
      white: p.white,
      image: await blobToDataUrl(p.photo!),
    })),
  )
  return new Blob([JSON.stringify({ app: BACKUP_APP, version: 1, pieces: items })], { type: 'application/json' })
}

const isPoint = (v: unknown): v is Point =>
  typeof v === 'object' &&
  v !== null &&
  [(v as Point).x, (v as Point).y].every((n) => typeof n === 'number' && n >= 0 && n <= 1)

/**
 * Read a backup file. Colours are not taken from the file: each photo is checked again,
 * so a hand-edited file can't put wrong results in your wardrobe.
 */
export async function readBackup(file: File): Promise<Piece[]> {
  let data: { app?: string; pieces?: unknown[] }
  try {
    data = JSON.parse(await file.text())
  } catch {
    throw new Error('That file isn’t a wardrobe backup.')
  }
  if (data?.app !== BACKUP_APP || !Array.isArray(data.pieces)) throw new Error('That file isn’t a wardrobe backup.')
  const now = Date.now()
  const pieces: Piece[] = []
  for (const [i, raw] of data.pieces.entries()) {
    const item = raw as Record<string, unknown>
    if (typeof item?.id !== 'string' || item.id.length > 64) continue
    if (typeof item.image !== 'string' || !item.image.startsWith('data:image/')) continue
    const photo = await dataUrlToBlob(item.image)
    pieces.push({
      id: item.id,
      type: PIECE_TYPES.includes(item.type as PieceType) ? (item.type as PieceType) : 'Other',
      photo,
      added: now - i,
      image: URL.createObjectURL(photo),
      point: isPoint(item.point) ? item.point : undefined,
      white: isPoint(item.white) ? item.white : undefined,
    })
  }
  if (!pieces.length) throw new Error('That backup has no photos in it.')
  return pieces
}
