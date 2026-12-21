import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react'
import { analyze, match } from './api'
import { ColourSearch } from './components/ColourSearch'
import { OutfitSuggestion, type Outfit } from './components/OutfitSuggestion'
import { PieceCard } from './components/PieceCard'
import { Verdict } from './components/Verdict'
import { loadPieces, resizePhoto, savePieces } from './storage'
import type { MatchResult, Piece, Point } from './types'

// crypto.randomUUID only exists on https/localhost; phones on the local network use plain http.
const newId = () =>
  typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`

export default function App() {
  const [pieces, setPieces] = useState<Piece[]>(loadPieces)
  const [busy, setBusy] = useState<Set<string>>(new Set())
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [result, setResult] = useState<MatchResult | null>(null)
  const [outfit, setOutfit] = useState<Outfit | 'none' | null>(null)
  const [notice, setNotice] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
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

  const runAnalysis = useCallback(async (piece: Piece, point?: Point, white?: Point) => {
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
    pieces.filter((p) => !p.analysis).forEach((p) => runAnalysis(p, p.point, p.white))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const saved = savePieces(pieces)
    setNotice(saved ? '' : 'Storage is full or blocked, so your latest changes weren’t saved.')
    setOutfit(null)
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

  const addFiles = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = [...(e.target.files ?? [])]
    e.target.value = ''
    for (const file of files) {
      try {
        const piece: Piece = { id: newId(), type: 'Top', image: await resizePhoto(file) }
        setPieces((ps) => [...ps, piece])
        runAnalysis(piece)
      } catch (err) {
        setNotice((err as Error).message)
      }
    }
  }

  const suggest = () => {
    const options = result?.outfits ?? []
    setOutfit(options.length ? options[Math.floor(Math.random() * options.length)] : 'none')
  }

  const deleteAll = () => {
    if (!confirmDelete) {
      setConfirmDelete(true)
      setTimeout(() => setConfirmDelete(false), 4000)
      return
    }
    setConfirmDelete(false)
    setPieces([])
    setErrors({})
  }

  return (
    <main>
      <h1>Does it match?</h1>
      <p>
        Add a photo of each piece of clothing. The main colour is found for you, ignoring the background. Tap the
        fabric in a photo if the wrong colour was picked.
      </p>

      <label className="add">
        Add clothing photos
        <input type="file" accept="image/*" multiple onChange={addFiles} />
      </label>

      <ColourSearch />

      <p className="actions">
        <button onClick={suggest}>Suggest an outfit</button>
        <button onClick={deleteAll}>{confirmDelete ? 'Tap again to delete' : 'Delete all clothes'}</button>
      </p>

      <OutfitSuggestion outfit={outfit} pieces={pieces} />
      {notice && <p className="error">{notice}</p>}
      <Verdict pieces={pieces} result={result} />

      <div className="pieces">
        {pieces.map((piece, i) => (
          <PieceCard
            key={piece.id}
            piece={piece}
            index={i}
            pieces={pieces}
            fits={result?.from_photos[piece.id]}
            busy={busy.has(piece.id)}
            error={errors[piece.id]}
            onType={(type) => update(piece.id, { type })}
            onPick={(point) => runAnalysis(piece, point, piece.white)}
            onWhite={(white) => runAnalysis(piece, piece.point, white)}
            onAuto={() => runAnalysis(piece, undefined, piece.white)}
            onRemove={() => setPieces((ps) => ps.filter((p) => p.id !== piece.id))}
          />
        ))}
      </div>
    </main>
  )
}
