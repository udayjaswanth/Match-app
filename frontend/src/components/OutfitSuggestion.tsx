import type { MatchResult, Piece } from '../types'

export type Outfit = MatchResult['outfits'][number]

export function OutfitSuggestion({ outfit, pieces }: { outfit: Outfit | 'none' | null; pieces: Piece[] }) {
  if (!outfit) return null
  if (outfit === 'none') return <p>Add at least one top and one bottom that go together.</p>
  const shown = [outfit.top, outfit.bottom, outfit.shoes]
    .map((id) => pieces.find((p) => p.id === id))
    .filter((p): p is Piece => Boolean(p))
  return (
    <div className="suggestion">
      {shown.map((p) => (
        <img key={p.id} src={p.image} alt={p.type} />
      ))}
    </div>
  )
}
