import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Combinations } from '../components/Combinations'
import { Verdict } from '../components/Verdict'
import type { Analysis, Piece, WadaColor } from '../types'

const colour = (id: number, name: string, rgb: [number, number, number]): WadaColor => ({
  id,
  name,
  rgb,
  hex: '#000000',
  combinations: [1],
})

const navy = colour(1, 'Deep Indigo', [5, 18, 48])
const cream = colour(2, 'Sulpher Yellow', [245, 236, 194])

const analysis = (main: WadaColor): Analysis => ({
  rgb: main.rgb,
  main,
  close: [main],
  distance: 0,
  combinations: [],
  palette: [],
  gain: null,
})

const piece = (id: string, type: Piece['type'], main: WadaColor): Piece => ({
  id,
  type,
  image: 'data:image/jpeg;base64,',
  analysis: analysis(main),
})

describe('Verdict', () => {
  const pieces = [piece('a', 'Top', navy), piece('b', 'Bottom', cream)]

  it('shows the server result for each pair', () => {
    render(<Verdict pieces={pieces} result={{ pairs: [{ a: 'a', b: 'b', status: 'match' }], outfits: [], from_photos: {} }} />)
    expect(screen.getByRole('status')).toHaveTextContent('Top 1 and bottom 2: Match')
  })

  it('says "No match in the book" and never offers a neutral fallback', () => {
    render(<Verdict pieces={pieces} result={{ pairs: [{ a: 'a', b: 'b', status: 'no_match' }], outfits: [], from_photos: {} }} />)
    const status = screen.getByRole('status')
    expect(status).toHaveTextContent('No match in the book')
    expect(status).not.toHaveTextContent(/neutral/i)
  })

  it('asks for a second piece when there is only one', () => {
    render(<Verdict pieces={[pieces[0]]} result={null} />)
    expect(screen.getByRole('status')).toHaveTextContent('Add a second piece')
  })
})

describe('Combinations', () => {
  const combos = [{ id: 7, colors: [cream] }]
  const mine = [piece('p1', 'Top', navy), piece('p2', 'Bottom', cream)]

  it('lists the book colours of each combination', () => {
    render(<Combinations main={navy} combinations={combos} />)
    expect(screen.getByText('Combination 7')).toBeInTheDocument()
    expect(screen.getByText('Sulpher Yellow')).toBeInTheDocument()
  })

  it('shows your photos only where the server says they fit', () => {
    const { rerender } = render(<Combinations main={navy} combinations={combos} pieces={mine} fits={{}} />)
    expect(screen.queryByText('From your photos:')).not.toBeInTheDocument()

    rerender(<Combinations main={navy} combinations={combos} pieces={mine} fits={{ '7': ['p2'] }} />)
    expect(screen.getByText('From your photos:')).toBeInTheDocument()
    expect(screen.getByAltText('Your Sulpher Yellow piece')).toBeInTheDocument()
  })
})
