import { useCallback, useEffect, useRef, useState } from 'react'
import { analyze, match } from './api'
import { loadPieces, resizePhoto, savePieces } from './storage'
import type { MatchResult, Piece, PieceType, Point } from './types'

// crypto.randomUUID only exists on https/localhost; phones on the local network use plain http.
const newId = () =>
  typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`

/** Your clothes, their colour results from the server, and which of them match. */
export function useWardrobe() {
  const [pieces, setPieces] = useState<Piece[]>(loadPieces)
  const [busy, setBusy] = useState<Set<string>>(new Set())
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [result, setResult] = useState<MatchResult | null>(null)
  const [notice, setNotice] = useState('')
  // Only the latest request for each piece may update it.
  const latest = useRef<Record<string, number>>({})

  const update = (id: string, patch: Partial<Piece>) =>
    setPieces((ps) => ps.map((p) => (p.id === id ? { ...p, ...patch } : p)))

  const setBusyFor = (id: string, on: boolean) =>
    setBusy((b) => {
      const next = new Set(b)
      if (on) next.add(id)
      else next.delete(id)
      return next
    })

  const run = useCallback(async (piece: Piece, point?: Point, white?: Point) => {
    const ticket = (latest.current[piece.id] ?? 0) + 1
    latest.current[piece.id] = ticket
    setBusyFor(piece.id, true)
    setErrors((er) => {
      const next = { ...er }
      delete next[piece.id]
      return next
    })
    try {
      const analysis = await analyze(piece.image, point, white)
      if (latest.current[piece.id] === ticket) update(piece.id, { analysis, point, white })
    } catch (e) {
      if (latest.current[piece.id] === ticket) setErrors((er) => ({ ...er, [piece.id]: (e as Error).message }))
    } finally {
      if (latest.current[piece.id] === ticket) setBusyFor(piece.id, false)
    }
  }, [])

  // Pieces saved before the server was reachable get analysed on load.
  useEffect(() => {
    pieces.filter((p) => !p.analysis).forEach((p) => run(p, p.point, p.white))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const saved = savePieces(pieces)
    setNotice(saved ? '' : 'Your phone’s storage for this app is full, so the latest change wasn’t saved. Remove a few pieces to make room.')
    if (pieces.filter((p) => p.analysis).length < 2) {
      setResult(null)
      return
    }
    let cancelled = false
    match(pieces)
      .then((r) => !cancelled && setResult(r))
      .catch((e: Error) => !cancelled && setNotice(e.message))
    return () => {
      cancelled = true
    }
  }, [pieces])

  const addFiles = async (files: File[], type: PieceType = 'Top') => {
    for (const file of files) {
      try {
        const piece: Piece = { id: newId(), type, image: await resizePhoto(file) }
        setPieces((ps) => [piece, ...ps])
        run(piece)
      } catch (err) {
        setNotice((err as Error).message)
      }
    }
  }

  return {
    pieces,
    busy,
    errors,
    result,
    notice,
    addFiles,
    setType: (piece: Piece, type: PieceType) => update(piece.id, { type }),
    pickColour: (piece: Piece, point: Point) => run(piece, point, piece.white),
    fixLighting: (piece: Piece, white: Point) => run(piece, piece.point, white),
    autoPick: (piece: Piece) => run(piece, undefined, piece.white),
    retry: (piece: Piece) => run(piece, piece.point, piece.white),
    remove: (piece: Piece) => setPieces((ps) => ps.filter((p) => p.id !== piece.id)),
    clear: () => {
      setPieces([])
      setErrors({})
    },
  }
}

export type Wardrobe = ReturnType<typeof useWardrobe>
