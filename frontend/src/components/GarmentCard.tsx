import { bookColour, rgb, textOn } from '../color'
import type { Piece } from '../types'

interface Props {
  piece: Piece
  busy: boolean
  error?: string
  onOpen: () => void
}

/** A photo with its book colour underneath, like a swatch card. */
export function GarmentCard({ piece, busy, error, onOpen }: Props) {
  const main = bookColour(piece)
  const band = main ? { background: rgb(main.rgb), color: textOn(main.rgb) } : undefined
  const label = main ? `${piece.type}, ${main.name}` : `${piece.type}, ${busy ? 'finding colour' : 'no colour yet'}`

  return (
    <button className="garment" onClick={onOpen} aria-label={label} aria-busy={busy}>
      <span className="garment-photo">
        <img src={piece.image} alt="" loading="lazy" />
        <span className="garment-type">{piece.type}</span>
      </span>
      <span className={`garment-band${main ? '' : ' is-empty'}`} style={band}>
        {busy ? 'Finding colour…' : error ? 'Couldn’t read colour' : (main?.name ?? '—')}
      </span>
    </button>
  )
}
