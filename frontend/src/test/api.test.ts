import { afterEach, describe, expect, it, vi } from 'vitest'
import { match, searchColor } from '../api'
import type { Piece } from '../types'

afterEach(() => vi.unstubAllGlobals())

describe('api', () => {
  it('shows the server error message to the user', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ detail: 'No colour found.' }), { status: 404 })),
    )
    await expect(searchColor('zzz')).rejects.toThrow('No colour found.')
  })

  it('explains when the server cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    await expect(searchColor('navy')).rejects.toThrow('Can’t reach the colour server')
  })

  it('encodes the search text', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{}'))
    vi.stubGlobal('fetch', fetchMock)
    await searchColor('#7a1f2b & more')
    expect(fetchMock.mock.calls[0][0]).toBe('/api/colors/search?q=%237a1f2b%20%26%20more')
  })

  it('sends only analysed pieces to /api/match, without photos', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ pairs: [], outfits: [], from_photos: {} })))
    vi.stubGlobal('fetch', fetchMock)
    const pieces = [
      { id: 'a', type: 'Top', image: 'data:big', analysis: { rgb: [1, 2, 3] } },
      { id: 'b', type: 'Bottom', image: 'data:big' },
    ] as unknown as Piece[]
    await match(pieces)
    const body = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(body).toEqual({ items: [{ id: 'a', type: 'Top', rgb: [1, 2, 3] }] })
  })
})
