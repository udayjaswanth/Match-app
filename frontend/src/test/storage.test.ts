// @vitest-environment node
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { deletePiece, loadPieces, makeBackup, newPiece, readBackup, savePiece } from '../storage'

// A 1×1 JPEG-ish payload is enough: storage never decodes the photo.
const PHOTO = 'data:image/jpeg;base64,/9j/4AAQSkZJRg=='

const memory = new Map<string, string>()
globalThis.localStorage = {
  getItem: (k: string) => memory.get(k) ?? null,
  setItem: (k: string, v: string) => void memory.set(k, v),
  removeItem: (k: string) => void memory.delete(k),
} as Storage

const clearDb = async () => {
  for (const p of await loadPieces()) await deletePiece(p.id)
}

describe('wardrobe storage', () => {
  beforeEach(async () => {
    memory.clear()
    await clearDb()
  })

  it('saves photos as files and loads them newest first', async () => {
    const photo = new Blob(['a'], { type: 'image/jpeg' })
    const older = { ...newPiece('old', 'Top', photo), added: 1 }
    const newer = { ...newPiece('new', 'Bottom', photo), added: 2 }
    await savePiece(older)
    await savePiece(newer)

    const loaded = await loadPieces()
    expect(loaded.map((p) => p.id)).toEqual(['new', 'old'])
    expect(loaded[0].photo).toBeInstanceOf(Blob)
    expect(loaded[0].image).toMatch(/^blob:/)
  })

  it('moves a wardrobe from the old version into IndexedDB, then forgets the old copy', async () => {
    const old = [
      { id: 'a', type: 'Top', image: PHOTO, point: { x: 0.5, y: 0.5 } },
      { id: 'b', type: 'Shoes', image: PHOTO },
    ]
    localStorage.setItem('wardrobe-v2', JSON.stringify(old))

    const loaded = await loadPieces()
    expect(loaded.map((p) => [p.id, p.type])).toEqual([
      ['a', 'Top'],
      ['b', 'Shoes'],
    ])
    expect(loaded[0].point).toEqual({ x: 0.5, y: 0.5 })
    expect(localStorage.getItem('wardrobe-v2')).toBeNull()
    expect(await loadPieces()).toHaveLength(2)
  })

  it('moves clothes saved by the very first version of the app, oldest last', async () => {
    localStorage.setItem(
      'wardrobe',
      JSON.stringify([
        { img: PHOTO, raw: [1, 2, 3], gain: null, type: 'Bottom' },
        { img: PHOTO, raw: [4, 5, 6], gain: null, type: 'Hat' },
        { img: 'not a photo', type: 'Top' },
      ]),
    )
    const loaded = await loadPieces()
    expect(loaded.map((p) => p.type)).toEqual(['Other', 'Bottom'])
    expect(loaded.every((p) => p.analysis === undefined)).toBe(true) // read again by the app
    expect(localStorage.getItem('wardrobe')).toBeNull()
  })

  it('round-trips a backup file, checking colours again instead of trusting the file', async () => {
    const piece = { ...newPiece('x', 'Bottom', new Blob(['jeans'], { type: 'image/jpeg' })), point: { x: 0.2, y: 0.8 } }
    const file = new File([await makeBackup([piece])], 'wardrobe.json')

    const [back] = await readBackup(file)
    expect(back).toMatchObject({ id: 'x', type: 'Bottom', point: { x: 0.2, y: 0.8 } })
    expect(back.analysis).toBeUndefined()
    expect(await back.photo!.text()).toBe('jeans')
  })

  it('refuses files that are not a backup, and skips bad entries', async () => {
    await expect(readBackup(new File(['nope'], 'x.json'))).rejects.toThrow('isn’t a wardrobe backup')
    const bad = JSON.stringify({
      app: 'match-app',
      pieces: [{ id: 'evil', type: 'Top', image: 'javascript:alert(1)' }],
    })
    await expect(readBackup(new File([bad], 'x.json'))).rejects.toThrow('no photos')
  })
})
