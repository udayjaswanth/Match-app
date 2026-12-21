import { rgb, textOn, bookColour } from '../color'
import type { Combination, Piece, WadaColor } from '../types'

interface Props {
  main: WadaColor
  combinations: Combination[]
  /** Your pieces, used to show photos the server says fit a combination. */
  pieces?: Piece[]
  /** combination id -> ids of your pieces that fit it, from /api/match. */
  fits?: Record<string, string[]>
}

/** Each combination as a strip of book colours, starting with the colour you have. */
export function Combinations({ main, combinations, pieces = [], fits = {} }: Props) {
  return (
    <ul className="combos">
      {combinations.map((combo) => {
        const ids = fits[String(combo.id)] ?? []
        const own = pieces.filter((p) => ids.includes(p.id))
        return (
          <li key={combo.id} className="combo">
            <div className="combo-strip">
              {[main, ...combo.colors].map((c, i) => (
                <span
                  key={c.id}
                  className={i === 0 ? 'combo-own' : undefined}
                  style={{ background: rgb(c.rgb), color: textOn(c.rgb) }}
                >
                  {i > 0 && c.name}
                </span>
              ))}
            </div>
            <div className="combo-meta">
              <span>Combination {combo.id}</span>
              {own.length > 0 && (
                <span className="combo-own-photos">
                  In your wardrobe:
                  {own.map((p) => (
                    <img key={p.id} src={p.image} alt={`Your ${bookColour(p)?.name ?? ''} piece`} />
                  ))}
                </span>
              )}
            </div>
          </li>
        )
      })}
    </ul>
  )
}
