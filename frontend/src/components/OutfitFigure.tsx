import type { RGB } from '../types'
import { rgb } from '../color'

/** A simple top / trousers / shoes figure filled with up to three colours. */
export function OutfitFigure({ colors }: { colors: RGB[] }) {
  const fill = (i: number) => rgb(colors[Math.min(i, colors.length - 1)])
  return (
    <svg
      className="figure"
      viewBox="0 0 100 190"
      width="80"
      role="img"
      aria-label="Outfit preview"
      stroke="#8888"
      strokeLinejoin="round"
    >
      <path fill={fill(0)} d="M35 8Q50 20 65 8L95 25L85 48L74 42V90H26V42L15 48L5 25Z" />
      <path fill={fill(1)} d="M27 92H73L78 172H56L50 115L44 172H22Z" />
      <path fill={fill(2)} d="M22 175H44V186H12Q12 177 22 175ZM56 175H78Q88 177 88 186H56Z" />
    </svg>
  )
}
