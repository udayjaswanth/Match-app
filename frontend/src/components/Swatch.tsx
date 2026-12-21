import { rgb } from '../color'
import type { RGB } from '../types'

export function Swatch({ color }: { color: RGB }) {
  return <span className="swatch" style={{ background: rgb(color) }} aria-hidden="true" />
}
