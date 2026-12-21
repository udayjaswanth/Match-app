import { useEffect, useState } from 'react'
import { getColors, searchColor } from '../api'
import type { Combination, WadaColor } from '../types'
import { Combinations } from './Combinations'
import { Swatch } from './Swatch'

export function ColourSearch() {
  const [names, setNames] = useState<WadaColor[]>([])
  const [query, setQuery] = useState('')
  const [result, setResult] = useState<{ color: WadaColor; combinations: Combination[] } | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    getColors().then(setNames).catch(() => {})
  }, [])

  useEffect(() => {
    const q = query.trim()
    setError('')
    if (!q) {
      setResult(null)
      return
    }
    const timer = setTimeout(() => {
      searchColor(q)
        .then(setResult)
        .catch((e: Error) => {
          setResult(null)
          setError(e.message)
        })
    }, 250)
    return () => clearTimeout(timer)
  }, [query])

  return (
    <div className="search">
      <label htmlFor="q">Or type a colour (like navy, mustard or #7a1f2b)</label>
      <input id="q" type="search" list="colour-names" value={query} onChange={(e) => setQuery(e.target.value)} />
      <datalist id="colour-names">
        {names.map((c) => (
          <option key={c.id} value={c.name} />
        ))}
      </datalist>
      <div aria-live="polite">
        {error && <p>{error}</p>}
        {result && (
          <>
            <p>
              Closest book colour: <Swatch color={result.color.rgb} />
              <b>{result.color.name}</b>. Wear it with:
            </p>
            <Combinations main={result.color} combinations={result.combinations} />
          </>
        )}
      </div>
    </div>
  )
}
