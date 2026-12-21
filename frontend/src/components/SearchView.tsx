import { useEffect, useState } from 'react'
import { getColors, searchColor } from '../api'
import { bookColour, rgb } from '../color'
import type { Combination, Piece, WadaColor } from '../types'
import { Combinations } from './Combinations'

type Found = { color: WadaColor; combinations: Combination[] }

/** Look up any colour by name or hex code and see what the book pairs it with. */
export function SearchView({ pieces }: { pieces: Piece[] }) {
  const [names, setNames] = useState<WadaColor[]>([])
  const [query, setQuery] = useState('')
  const [found, setFound] = useState<Found | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    getColors().then(setNames).catch(() => {})
  }, [])

  useEffect(() => {
    const q = query.trim()
    if (!q) return
    const timer = setTimeout(() => {
      searchColor(q)
        .then((r) => {
          setFound(r)
          setError('')
        })
        .catch((e: Error) => {
          setFound(null)
          setError(e.message)
        })
    }, 250)
    return () => clearTimeout(timer)
  }, [query])

  const onChange = (value: string) => {
    setQuery(value)
    if (!value.trim()) {
      setFound(null)
      setError('')
    }
  }

  // Pieces you own in this colour, to connect the search back to your wardrobe.
  const yours = found ? pieces.filter((p) => bookColour(p)?.id === found.color.id) : []

  return (
    <section className="view" aria-labelledby="search-title">
      <h2 id="search-title">Colours</h2>
      <label className="search" htmlFor="q">
        <span>Type a colour name or code, like navy, mustard or #7a1f2b</span>
        <input
          id="q"
          type="search"
          list="colour-names"
          autoComplete="off"
          value={query}
          onChange={(e) => onChange(e.target.value)}
        />
      </label>
      <datalist id="colour-names">
        {names.map((c) => (
          <option key={c.id} value={c.name} />
        ))}
      </datalist>

      <div aria-live="polite">
        {error && <p className="empty">{error}</p>}
        {found && (
          <>
            <div className="found">
              <span className="found-swatch" style={{ background: rgb(found.color.rgb) }} />
              <span>
                <small>Closest in the book</small>
                <strong>{found.color.name}</strong>
                {yours.length > 0 && <small>You own {yours.length === 1 ? 'one piece' : `${yours.length} pieces`} in this colour</small>}
              </span>
            </div>
            <h3>The book pairs it with</h3>
            <Combinations main={found.color} combinations={found.combinations} />
          </>
        )}
        {!found && !error && names.length > 0 && (
          <h3>Or tap a colour from the book</h3>
        )}
        {!found && !error && (
          <div className="palette-browse" aria-label="Some colours from the book">
            {names
              .filter((_, i) => i % 7 === 0)
              .map((c) => (
                <button key={c.id} style={{ background: rgb(c.rgb) }} title={c.name} aria-label={c.name} onClick={() => onChange(c.name)} />
              ))}
          </div>
        )}
      </div>
    </section>
  )
}
