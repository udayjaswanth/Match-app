import { useCallback, useEffect, useRef, useState } from 'react'
import { analyze, match } from './api'
import {
  askToKeepWardrobe,
  deletePiece,
  loadPieces,
  makeBackup,
  newPiece,
  readBackup,
  resizePhoto,
  savePiece,
} from './storage'
import type { MatchResult, Piece, PieceType, Point, WadaColor } from './types'

// crypto.randomUUID only exists on https/localhost; phones on the local network use plain http.
const newId = () =>
  typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`

const SAVE_FAILED =
  'This change couldn’t be saved on your device. Your browser may be out of space, or in private mode.'

/** Your clothes, their colour results from the server, and which of them match. */
export function useWardrobe() {
  const [pieces, setPieces] = useState<Piece[]>([])
  const [loaded, setLoaded] = useState(false)
  const [busy, setBusy] = useState<Set<string>>(new Set())
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [result, setResult] = useState<MatchResult | null>(null)
  const [notice, setNotice] = useState('')
  const [removed, setRemoved] = useState<{ pieces: Piece[]; at: number[] } | null>(null)
  // Only the latest request for each piece may update it.
  const latest = useRef<Record<string, number>>({})
  // What is already in IndexedDB, to save only the pieces that changed.
  const saved = useRef(new Map<string, Piece>())

  const forgetRemoved = useCallback(() => setRemoved(null), [])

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
      // A new reading replaces any colour chosen by eye for the old one.
      if (latest.current[piece.id] === ticket) update(piece.id, { analysis, point, white, colour: undefined })
    } catch (e) {
      if (latest.current[piece.id] === ticket) setErrors((er) => ({ ...er, [piece.id]: (e as Error).message }))
    } finally {
      if (latest.current[piece.id] === ticket) setBusyFor(piece.id, false)
    }
  }, [])

  // Open the wardrobe saved on this device; pieces saved before the server was reachable get analysed.
  useEffect(() => {
    let cancelled = false
    loadPieces()
      .then((ps) => {
        if (cancelled) return
        saved.current = new Map(ps.map((p) => [p.id, p]))
        setPieces(ps)
        // Also re-read pieces saved before the app showed nearby colours to choose from.
        ps.filter((p) => !p.analysis?.nearby).forEach((p) => run(p, p.point, p.white))
      })
      .catch(() => !cancelled && setNotice('Your saved wardrobe couldn’t be opened in this browser.'))
      .finally(() => !cancelled && setLoaded(true))
    return () => {
      cancelled = true
    }
  }, [run])

  // Save what changed, one piece at a time.
  useEffect(() => {
    if (!loaded) return
    const before = saved.current
    const now = new Map(pieces.map((p) => [p.id, p]))
    saved.current = now
    const writes = [
      ...pieces.filter((p) => before.get(p.id) !== p).map(savePiece),
      ...[...before.keys()].filter((id) => !now.has(id)).map(deletePiece),
    ]
    if (writes.length) Promise.all(writes).catch(() => setNotice(SAVE_FAILED))
  }, [pieces, loaded])

  useEffect(() => {
    if (pieces.filter((p) => p.analysis).length < 2) {
      setResult(null)
      return
    }
    let cancelled = false
    match(pieces)
      .then((r) => {
        if (cancelled) return
        setResult(r)
        setNotice((n) => (n === 'Can’t reach the colour server. Is it running?' ? '' : n))
      })
      .catch((e: Error) => !cancelled && setNotice(e.message))
    return () => {
      cancelled = true
    }
  }, [pieces])

  const addFiles = async (files: File[], type: PieceType = 'Top') => {
    for (const file of files) {
      try {
        const piece = newPiece(newId(), type, await resizePhoto(file))
        setPieces((ps) => [piece, ...ps])
        run(piece)
      } catch (err) {
        setNotice((err as Error).message)
      }
    }
    askToKeepWardrobe()
  }

  /** Take pieces out, remembering where they were so they can be put back. */
  const takeOut = (gone: Piece[]) => {
    if (!gone.length) return
    const ids = new Set(gone.map((p) => p.id))
    setRemoved({ pieces: gone, at: gone.map((g) => pieces.indexOf(g)) })
    setPieces((ps) => ps.filter((p) => !ids.has(p.id)))
  }

  return {
    pieces,
    loaded,
    busy,
    errors,
    result,
    notice,
    removed: removed?.pieces ?? null,
    dismissNotice: () => setNotice(''),
    addFiles,
    setType: (piece: Piece, type: PieceType) => update(piece.id, { type }),
    chooseColour: (piece: Piece, colour: WadaColor) => update(piece.id, { colour }),
    pickColour: (piece: Piece, point: Point) => run(piece, point, piece.white),
    fixLighting: (piece: Piece, white: Point) => run(piece, piece.point, white),
    autoPick: (piece: Piece) => run(piece, undefined, piece.white),
    retry: (piece: Piece) => run(piece, piece.point, piece.white),
    remove: (piece: Piece) => takeOut([piece]),
    clear: () => {
      takeOut(pieces)
      setErrors({})
    },
    undoRemove: () => {
      if (!removed) return
      setPieces((ps) => {
        const next = [...ps]
        removed.pieces.forEach((p, i) => next.splice(Math.max(0, removed.at[i]), 0, p))
        return next
      })
      setRemoved(null)
    },
    forgetRemoved,
    backup: () => makeBackup(pieces),
    restore: async (file: File) => {
      try {
        const have = new Set(pieces.map((p) => p.id))
        const incoming = (await readBackup(file)).filter((p) => !have.has(p.id))
        setPieces((ps) => [...incoming, ...ps])
        incoming.forEach((p) => run(p, p.point, p.white))
        setNotice('')
        askToKeepWardrobe()
        return incoming.length
      } catch (err) {
        setNotice((err as Error).message)
        return 0
      }
    },
  }
}

export type Wardrobe = ReturnType<typeof useWardrobe>
