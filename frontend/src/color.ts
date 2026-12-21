import type { RGB } from './types'

export const rgb = (c: RGB) => `rgb(${c.join(',')})`
