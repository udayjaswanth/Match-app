import type { Piece } from './types'

const KEY = 'wardrobe-v2'
const MAX_SIDE = 800

/** Shrink a photo so it uploads quickly and fits in local storage. */
export async function resizePhoto(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error('That photo couldn’t be opened. Try a JPG or PNG.')
  })
  const k = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * k)
  canvas.height = Math.round(bitmap.height * k)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return canvas.toDataURL('image/jpeg', 0.8)
}

export function loadPieces(): Piece[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]') as Piece[]
  } catch {
    return []
  }
}

/** Returns false when the browser refused to save (usually storage is full). */
export function savePieces(pieces: Piece[]): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(pieces))
    return true
  } catch {
    return false
  }
}
