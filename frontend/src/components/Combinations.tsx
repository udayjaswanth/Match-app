import type { Combination, Piece, WadaColor } from '../types'
import { OutfitFigure } from './OutfitFigure'
import { rgb } from '../color'

interface Props {
  main: WadaColor
  combinations: Combination[]
  /** Your pieces, used to show photos the server says fit a combination. */
  pieces?: Piece[]
  /** combination id -> ids of your pieces that fit it, from /api/match. */
  fits?: Record<string, string[]>
}

export function Combinations({ main, combinations, pieces = [], fits = {} }: Props) {
  return (
    <div className="combinations">
      {combinations.map((combo) => {
        const ids = fits[String(combo.id)] ?? []
        const own = pieces.filter((p) => ids.includes(p.id))
        return (
          <section key={combo.id} className="combo">
            <small>Combination {combo.id}</small>
            <div className="combo-body">
              <div className="combo-row">
                {combo.colors.map((c) => (
                  <div key={c.id}>
                    <i style={{ background: rgb(c.rgb) }} />
                    {c.name}
                  </div>
                ))}
              </div>
              <OutfitFigure colors={[main.rgb, ...combo.colors.map((c) => c.rgb)]} />
            </div>
            {own.length > 0 && (
              <div className="own">
                <small>From your photos:</small>
                <div>
                  {own.map((p) => (
                    <img key={p.id} src={p.image} alt={`Your ${p.analysis?.main.name ?? ''} piece`} />
                  ))}
                </div>
              </div>
            )}
          </section>
        )
      })}
    </div>
  )
}
