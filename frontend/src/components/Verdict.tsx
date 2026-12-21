import type { MatchResult, Piece } from '../types'

const LABEL = {
  match: 'Match',
  neutral: 'No match in the book, but a neutral usually works',
  no_match: 'No match',
} as const

export function Verdict({ pieces, result }: { pieces: Piece[]; result: MatchResult | null }) {
  const ready = pieces.filter((p) => p.analysis)
  const name = (id: string, lower = false) => {
    const i = pieces.findIndex((p) => p.id === id)
    const t = pieces[i]?.type ?? ''
    return `${lower ? t.toLowerCase() : t} ${i + 1}`
  }

  let body: React.ReactNode = null
  if (result && result.pairs.length) {
    body = result.pairs.map((p) => (
      <div key={p.a + p.b}>
        {name(p.a)} and {name(p.b, true)}: <b>{LABEL[p.status]}</b>
      </div>
    ))
  } else if (ready.length > 1) {
    body = 'No matches between different types yet.'
  } else if (ready.length === 1) {
    body = 'Add a second piece to check for a match.'
  }

  return (
    <div className="verdict" role="status">
      {body}
    </div>
  )
}
