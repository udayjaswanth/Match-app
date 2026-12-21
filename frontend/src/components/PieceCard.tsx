import { useState, type MouseEvent } from 'react'
import { PIECE_TYPES, type Piece, type PieceType, type Point } from '../types'
import { Combinations } from './Combinations'
import { Swatch } from './Swatch'

interface Props {
  piece: Piece
  index: number
  pieces: Piece[]
  fits?: Record<string, string[]>
  busy: boolean
  error?: string
  onType: (type: PieceType) => void
  onPick: (point: Point) => void
  onWhite: (point: Point) => void
  onAuto: () => void
  onRemove: () => void
}

export function PieceCard({ piece, index, pieces, fits, busy, error, onType, onPick, onWhite, onAuto, onRemove }: Props) {
  const [pickingWhite, setPickingWhite] = useState(false)
  const a = piece.analysis

  const handleClick = (e: MouseEvent<HTMLImageElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const point = { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }
    if (pickingWhite) {
      setPickingWhite(false)
      onWhite(point)
    } else {
      onPick(point)
    }
  }

  return (
    <article className="piece" aria-busy={busy}>
      <div className="piece-tools">
        <select aria-label="Type of clothing" value={piece.type} onChange={(e) => onType(e.target.value as PieceType)}>
          {PIECE_TYPES.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <button onClick={() => setPickingWhite((v) => !v)} aria-pressed={pickingWhite}>
          {pickingWhite ? 'Now tap something white' : piece.white ? 'Lighting fixed · redo' : 'Fix lighting'}
        </button>
        {piece.point && <button onClick={onAuto}>Auto-pick colour</button>}
        <button onClick={onRemove}>Remove</button>
      </div>

      <div className="photo">
        <img src={piece.image} alt={`Piece ${index + 1}`} onClick={handleClick} />
        {piece.point && (
          <span className="marker" style={{ left: `${piece.point.x * 100}%`, top: `${piece.point.y * 100}%` }} />
        )}
        {busy && <span className="spinner">Checking colour…</span>}
      </div>

      {error && <p className="error">{error}</p>}

      {a && (
        <>
          <p>
            Piece {index + 1}: <Swatch color={a.rgb} />
            your colour is closest to <Swatch color={a.main.rgb} />
            <b>{a.main.name}</b>
            {a.neutral && ' (a neutral)'}
          </p>
          {!piece.point && a.palette.length > 1 && (
            <p className="palette">
              <small>Colours found: </small>
              {a.palette.map((p, i) => (
                <span key={i} title={p.background ? 'Background' : `${Math.round(p.share * 100)}%`}>
                  <Swatch color={p.rgb} />
                  {p.background && <s>bg</s>}
                </span>
              ))}
            </p>
          )}
          <p>Wear it with:</p>
          <Combinations main={a.main} combinations={a.combinations} pieces={pieces} fits={fits} />
        </>
      )}
    </article>
  )
}
