import type { Analysis, Combination, MatchResult, Piece, Point, WadaColor } from './types'

const BASE = import.meta.env.VITE_API_URL ?? ''

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response
  try {
    res = await fetch(BASE + path, init)
  } catch {
    throw new Error('Can’t reach the colour server. Is it running?')
  }
  if (!res.ok) {
    const body = await res.json().catch(() => null)
    const detail = typeof body?.detail === 'string' ? body.detail : `Request failed (${res.status})`
    throw new Error(detail)
  }
  return res.json() as Promise<T>
}

export const getColors = () => request<WadaColor[]>('/api/colors')

export const searchColor = (q: string) =>
  request<{ color: WadaColor; combinations: Combination[] }>(
    `/api/colors/search?q=${encodeURIComponent(q)}`,
  )

async function dataUrlToBlob(url: string): Promise<Blob> {
  return (await fetch(url)).blob()
}

export async function analyze(image: string, point?: Point, white?: Point): Promise<Analysis> {
  const form = new FormData()
  form.append('file', await dataUrlToBlob(image), 'photo.jpg')
  if (point) {
    form.append('x', String(point.x))
    form.append('y', String(point.y))
  }
  if (white) {
    form.append('white_x', String(white.x))
    form.append('white_y', String(white.y))
  }
  return request<Analysis>('/api/analyze', { method: 'POST', body: form })
}

export function match(pieces: Piece[]): Promise<MatchResult> {
  const items = pieces
    .filter((p) => p.analysis)
    .map((p) => ({ id: p.id, type: p.type, rgb: p.analysis!.rgb, colour_id: p.colour?.id }))
  return request<MatchResult>('/api/match', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items }),
  })
}
