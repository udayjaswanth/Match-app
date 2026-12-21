import type { OutfitPick } from '../App'
import { bookColour, rgb, textOn } from '../color'
import type { MatchResult, Pair, Piece, WadaColor } from '../types'

interface Props {
  pieces: Piece[]
  result: MatchResult | null
  pick: OutfitPick
  onPick: (pick: OutfitPick) => void
  onAddClothes: () => void
}

const SLOTS = [
  { key: 'top', type: 'Top', label: 'Top' },
  { key: 'bottom', type: 'Bottom', label: 'Bottom' },
  { key: 'shoes', type: 'Shoes', label: 'Shoes (optional)' },
] as const

const findPair = (pairs: Pair[], a?: string, b?: string) =>
  a && b ? pairs.find((p) => (p.a === a && p.b === b) || (p.a === b && p.b === a)) : undefined

const name = (p: Piece) => bookColour(p)?.name ?? ''

/** A book colour by id, from the colours the piece's photo could be. */
const colourOf = (p: Piece, id?: number): WadaColor | undefined =>
  [p.colour, ...(p.analysis?.nearby ?? []), ...(p.analysis?.close ?? [])].find((c) => c?.id === id)

const together = (pair: Pair) => {
  if (pair.same_colour) return 'the same colour in the book'
  const n = pair.combinations
  return n.length === 1
    ? `together in combination ${n[0]}`
    : `together in combinations ${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}`
}

function reason(pair: Pair | undefined, a?: Piece, b?: Piece) {
  if (!pair || !a?.analysis || !b?.analysis) return ''
  if (pair.status === 'no_match') return `The book never puts ${name(a)} with ${name(b)}.`
  if (pair.status === 'possible') {
    // Say which piece's colour is uncertain, and what it would need to be.
    // The server's pair may list the two pieces in either order.
    const [pa, pb] = pair.a === a.id ? [a, b] : [b, a]
    const [unsure, colour] =
      pair.a_colour !== bookColour(pa)?.id ? [pa, colourOf(pa, pair.a_colour)] : [pb, colourOf(pb, pair.b_colour)]
    return `Only if your ${unsure.type.toLowerCase()} is really ${colour?.name ?? 'a nearby colour'}: then they are ${together(pair)}. Open it in your wardrobe to check its colour.`
  }
  const t = together(pair)
  return pair.same_colour ? 'Both are the same colour in the book.' : `${t[0].toUpperCase()}${t.slice(1)}.`
}

/** Pick a top, bottom and shoes; the server's result is shown as a stacked colour plate. */
export function OutfitView({ pieces, result, pick, onPick, onAddClothes }: Props) {
  const byId = (id?: string) => pieces.find((p) => p.id === id)
  const top = byId(pick.top)
  const bottom = byId(pick.bottom)
  const shoes = byId(pick.shoes)
  const pairs = result?.pairs ?? []

  const main = findPair(pairs, top?.id, bottom?.id)
  const shoePairs = [findPair(pairs, shoes?.id, top?.id), findPair(pairs, shoes?.id, bottom?.id)]
  const shoesMatch = shoePairs.some((p) => p?.status === 'match')
  const shoesMaybe = !shoesMatch && shoePairs.some((p) => p?.status === 'possible')
  const verdict = !top || !bottom ? null : main ? main.status : 'pending'

  const suggest = () => {
    const options = result?.outfits ?? []
    if (!options.length) return
    const o = options[Math.floor(Math.random() * options.length)]
    onPick({ top: o.top, bottom: o.bottom, shoes: o.shoes ?? undefined })
  }

  const matches = pairs.filter((p) => {
    const a = byId(p.a)
    const b = byId(p.b)
    return p.status === 'match' && a && b && a.type !== b.type
  })

  const hasTops = pieces.some((p) => p.type === 'Top')
  const hasBottoms = pieces.some((p) => p.type === 'Bottom')

  if (!hasTops || !hasBottoms) {
    return (
      <section className="view" aria-labelledby="outfit-title">
        <h2 id="outfit-title">Outfit</h2>
        <div className="empty-panel">
          <p>
            Add at least one top and one bottom to your wardrobe, then come back to check how they go together.
          </p>
          <button className="primary" onClick={onAddClothes}>
            Go to wardrobe
          </button>
        </div>
      </section>
    )
  }

  const plate = [top, bottom, shoes].filter((p): p is Piece => Boolean(p?.analysis))

  return (
    <section className="view" aria-labelledby="outfit-title">
      <div className="view-head">
        <h2 id="outfit-title">Outfit</h2>
        <button className="link" onClick={suggest} disabled={!result?.outfits.length}>
          Suggest one
        </button>
      </div>

      <div className={`verdict${verdict ? ` is-${verdict}` : ''}`} aria-live="polite">
        <div className="plate" aria-hidden="true">
          {plate.length ? (
            plate.map((p) => (
              <span
                key={p.id}
                className={`plate-band plate-${p.type.toLowerCase()}`}
                style={{ background: rgb(bookColour(p)!.rgb), color: textOn(bookColour(p)!.rgb) }}
              >
                {name(p)}
              </span>
            ))
          ) : (
            <span className="plate-band plate-empty" />
          )}
        </div>
        <div className="verdict-text">
          <p className="verdict-word">
            {verdict === 'match'
              ? 'Match'
              : verdict === 'possible'
                ? 'Possible match'
                : verdict === 'no_match'
                  ? 'No match'
                  : verdict === 'pending'
                    ? 'Checking…'
                    : 'Pick two pieces'}
          </p>
          <p className="verdict-why">
            {verdict ? reason(main, top, bottom) : 'Choose a top and a bottom below. Shoes are optional.'}
          </p>
          {(verdict === 'match' || verdict === 'possible') && shoes && (
            <p className="verdict-why">
              {shoesMatch
                ? 'The shoes fit too.'
                : shoesMaybe
                  ? 'The shoes might fit, depending on their exact colour.'
                  : 'The book doesn’t pair these shoes with either piece.'}
            </p>
          )}
        </div>
      </div>

      {SLOTS.map((slot) => {
        const options = pieces.filter((p) => p.type === slot.type)
        if (!options.length) return null
        const chosen = pick[slot.key]
        return (
          <fieldset key={slot.key} className="slot">
            <legend>{slot.label}</legend>
            <div className="slot-row">
              {options.map((p) => (
                <button
                  key={p.id}
                  className="slot-item"
                  aria-pressed={chosen === p.id}
                  aria-label={`${slot.type}: ${name(p)}`}
                  onClick={() => onPick({ ...pick, [slot.key]: chosen === p.id ? undefined : p.id })}
                >
                  <img src={p.image} alt="" />
                  <span style={{ background: rgb(bookColour(p)!.rgb) }} />
                </button>
              ))}
            </div>
          </fieldset>
        )
      })}

      {matches.length > 0 && (
        <>
          <h3>Pairs in your wardrobe that match</h3>
          <ul className="pairs">
            {matches.map((m) => {
              const a = byId(m.a)!
              const b = byId(m.b)!
              const pickFor = (p: Piece) =>
                p.type === 'Top' ? { top: p.id } : p.type === 'Bottom' ? { bottom: p.id } : p.type === 'Shoes' ? { shoes: p.id } : {}
              return (
                <li key={m.a + m.b}>
                  <button className="pair" onClick={() => onPick({ ...pickFor(a), ...pickFor(b) })}>
                    <img src={a.image} alt="" />
                    <img src={b.image} alt="" />
                    <span>
                      {name(a)} + {name(b)}
                      <small>{reason(m, a, b)}</small>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </>
      )}
    </section>
  )
}
