import { useEffect, useRef, useState, type MouseEvent } from 'react'
import type { OutfitPick } from '../App'
import { rgb } from '../color'
import { PIECE_TYPES, type Piece } from '../types'
import type { Wardrobe } from '../useWardrobe'
import { Combinations } from './Combinations'

interface Props {
  piece: Piece
  pieces: Piece[]
  fits?: Record<string, string[]>
  busy: boolean
  error?: string
  wardrobe: Wardrobe
  onTryOutfit: (pick: OutfitPick) => void
  onClose: () => void
}

const SLOT = { Top: 'top', Bottom: 'bottom', Shoes: 'shoes' } as const

/** Everything about one piece: its photo, its book colour, and what the book pairs it with. */
export function PieceSheet({ piece, pieces, fits, busy, error, wardrobe, onTryOutfit, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const [pickingWhite, setPickingWhite] = useState(false)
  const a = piece.analysis

  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal?.()
  }, [])

  const tap = (e: MouseEvent<HTMLImageElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const point = { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }
    if (pickingWhite) {
      setPickingWhite(false)
      wardrobe.fixLighting(piece, point)
    } else {
      wardrobe.pickColour(piece, point)
    }
  }

  const slot = piece.type !== 'Other' ? SLOT[piece.type] : null

  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-labelledby="sheet-title"
      onClose={onClose}
      onClick={(e) => e.target === ref.current && ref.current?.close()}
    >
      <div className="sheet-body">
        <div className="sheet-grip" aria-hidden="true" />
        <div className="sheet-head">
          <h2 id="sheet-title">{a ? a.main.name : 'Your piece'}</h2>
          <button className="icon-button" onClick={() => ref.current?.close()} aria-label="Close">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>

        <div className="segmented" role="group" aria-label="Type of clothing">
          {PIECE_TYPES.map((t) => (
            <button key={t} aria-pressed={piece.type === t} onClick={() => wardrobe.setType(piece, t)}>
              {t}
            </button>
          ))}
        </div>

        <figure className="sheet-photo">
          <img src={piece.image} alt="Your photo. Tap the fabric to pick its colour." onClick={tap} />
          {piece.point && (
            <span className="marker" style={{ left: `${piece.point.x * 100}%`, top: `${piece.point.y * 100}%` }} />
          )}
          {busy && <span className="photo-status">Finding colour…</span>}
          <figcaption>
            {pickingWhite ? 'Now tap something white in the photo.' : 'Wrong colour? Tap the fabric in the photo.'}
          </figcaption>
        </figure>

        {error && (
          <p className="error" role="alert">
            {error} <button className="link" onClick={() => wardrobe.retry(piece)}>Try again</button>
          </p>
        )}

        {a && (
          <div className="reading">
            <div className="reading-pair">
              <span className="reading-swatch" style={{ background: rgb(a.rgb) }} />
              <span>
                <small>In your photo</small>
                {piece.point ? 'Picked where you tapped' : 'Found automatically'}
              </span>
            </div>
            <div className="reading-pair">
              <span className="reading-swatch" style={{ background: rgb(a.main.rgb) }} />
              <span>
                <small>Closest in the book</small>
                {a.main.name}
              </span>
            </div>
          </div>
        )}

        <div className="sheet-actions">
          <button onClick={() => setPickingWhite((v) => !v)} aria-pressed={pickingWhite}>
            {pickingWhite ? 'Cancel' : piece.white ? 'Fix lighting again' : 'Fix lighting'}
          </button>
          {piece.point && <button onClick={() => wardrobe.autoPick(piece)}>Find colour automatically</button>}
          {slot && a && (
            <button
              className="primary"
              onClick={() => {
                ref.current?.close()
                onTryOutfit({ [slot]: piece.id })
              }}
            >
              Build an outfit with this
            </button>
          )}
        </div>

        {a && (
          <>
            <h3>The book pairs {a.main.name} with</h3>
            <Combinations main={a.main} combinations={a.combinations} pieces={pieces} fits={fits} />
          </>
        )}

        <button
          className="link danger remove"
          onClick={() => {
            ref.current?.close()
            wardrobe.remove(piece)
          }}
        >
          Remove from wardrobe
        </button>
      </div>
    </dialog>
  )
}
