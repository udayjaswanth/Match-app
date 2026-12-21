import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { Combinations } from '../components/Combinations'
import { GarmentCard } from '../components/GarmentCard'
import { OutfitView } from '../components/OutfitView'
import type { Analysis, MatchResult, Piece, WadaColor } from '../types'

const colour = (id: number, name: string, rgb: [number, number, number]): WadaColor => ({
  id,
  name,
  rgb,
  hex: '#000000',
  combinations: [1],
})

const navy = colour(1, 'Deep Indigo', [5, 18, 48])
const cream = colour(2, 'Sulpher Yellow', [245, 236, 194])
const red = colour(3, 'Carmine Red', [166, 44, 55])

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

const top = piece('t', 'Top', navy)
const bottom = piece('b', 'Bottom', cream)
const shoes = piece('s', 'Shoes', red)

const result = (status: 'match' | 'no_match', combinations: number[] = []): MatchResult => ({
  pairs: [
    { a: 't', b: 'b', status, same_colour: false, combinations },
    { a: 't', b: 's', status: 'no_match', same_colour: false, combinations: [] },
    { a: 'b', b: 's', status: 'no_match', same_colour: false, combinations: [] },
  ],
  outfits: status === 'match' ? [{ top: 't', bottom: 'b', shoes: null }] : [],
  from_photos: {},
})

describe('OutfitView', () => {
  const view = (r: MatchResult, pick = { top: 't', bottom: 'b' }) =>
    render(
      <OutfitView pieces={[top, bottom, shoes]} result={r} pick={pick} onPick={vi.fn()} onAddClothes={vi.fn()} />,
    )

  it('shows Match with the book combination as the reason', () => {
    const { container } = view(result('match', [135]))
    const verdict = within(container.querySelector('.verdict') as HTMLElement)
    expect(verdict.getByText('Match')).toBeInTheDocument()
    expect(verdict.getByText('Together in combination 135.')).toBeInTheDocument()
  })

  it('shows No match and names both book colours', () => {
    view(result('no_match'))
    expect(screen.getByText('No match')).toBeInTheDocument()
    expect(screen.getByText('The book never puts Deep Indigo with Sulpher Yellow.')).toBeInTheDocument()
  })

  it('says when the chosen shoes are not paired by the book', () => {
    view(result('match', [135]), { top: 't', bottom: 'b', shoes: 's' } as never)
    expect(screen.getByText('The book doesn’t pair these shoes with either piece.')).toBeInTheDocument()
  })

  it('asks for a top and a bottom before giving a verdict', () => {
    view(result('match', [135]), {} as never)
    expect(screen.getByText('Pick two pieces')).toBeInTheDocument()
  })

  it('points to the wardrobe when there is no top or bottom yet', () => {
    const onAdd = vi.fn()
    render(<OutfitView pieces={[top]} result={null} pick={{}} onPick={vi.fn()} onAddClothes={onAdd} />)
    fireEvent.click(screen.getByText('Go to wardrobe'))
    expect(onAdd).toHaveBeenCalled()
  })

  it('suggests an outfit from the server’s list', () => {
    const onPick = vi.fn()
    render(
      <OutfitView pieces={[top, bottom]} result={result('match', [1])} pick={{}} onPick={onPick} onAddClothes={vi.fn()} />,
    )
    fireEvent.click(screen.getByText('Suggest one'))
    expect(onPick).toHaveBeenCalledWith({ top: 't', bottom: 'b', shoes: undefined })
  })
})

describe('GarmentCard', () => {
  it('shows the book colour name on the swatch band', () => {
    render(<GarmentCard piece={top} busy={false} onOpen={vi.fn()} />)
    expect(screen.getByRole('button', { name: 'Top, Deep Indigo' })).toHaveTextContent('Deep Indigo')
  })

  it('says when the colour is still being found', () => {
    render(<GarmentCard piece={{ ...top, analysis: undefined }} busy onOpen={vi.fn()} />)
    expect(screen.getByText('Finding colour…')).toBeInTheDocument()
  })
})

describe('Combinations', () => {
  const combos = [{ id: 7, colors: [cream] }]
  const mine = [top, bottom]

  it('lists the book colours of each combination', () => {
    render(<Combinations main={navy} combinations={combos} />)
    expect(screen.getByText('Combination 7')).toBeInTheDocument()
    expect(screen.getByText('Sulpher Yellow')).toBeInTheDocument()
  })

  it('shows your photos only where the server says they fit', () => {
    const { rerender } = render(<Combinations main={navy} combinations={combos} pieces={mine} fits={{}} />)
    expect(screen.queryByText('In your wardrobe:')).not.toBeInTheDocument()

    rerender(<Combinations main={navy} combinations={combos} pieces={mine} fits={{ '7': ['b'] }} />)
    expect(screen.getByText('In your wardrobe:')).toBeInTheDocument()
    expect(screen.getByAltText('Your Sulpher Yellow piece')).toBeInTheDocument()
  })
})

describe('Possible match', () => {
  const peach = colour(4, 'Ochraceous Salmon', [216, 163, 123])
  const cinnamon = colour(5, 'Vinaceous Cinnamon', [238, 167, 140])
  const shirt: Piece = {
    ...piece('t', 'Top', peach),
    analysis: { ...analysis(peach), close: [peach, cinnamon], nearby: [peach, cinnamon] },
  }
  const possible: MatchResult = {
    pairs: [{ a: 't', b: 'b', status: 'possible', same_colour: false, combinations: [279], a_colour: 5, b_colour: 2 }],
    outfits: [],
    from_photos: {},
  }

  it('names the right piece when the server lists the bottom first', () => {
    const flipped: MatchResult = {
      ...possible,
      pairs: [{ a: 'b', b: 't', status: 'possible', same_colour: false, combinations: [279], a_colour: 2, b_colour: 5 }],
    }
    const { container } = render(
      <OutfitView pieces={[shirt, bottom]} result={flipped} pick={{ top: 't', bottom: 'b' }} onPick={vi.fn()} onAddClothes={vi.fn()} />,
    )
    expect(within(container.querySelector('.verdict') as HTMLElement).getByText(/Only if your top is really Vinaceous Cinnamon/)).toBeInTheDocument()
  })

  it('says which piece’s colour decides it', () => {
    const { container } = render(
      <OutfitView pieces={[shirt, bottom]} result={possible} pick={{ top: 't', bottom: 'b' }} onPick={vi.fn()} onAddClothes={vi.fn()} />,
    )
    const verdict = within(container.querySelector('.verdict') as HTMLElement)
    expect(verdict.getByText('Possible match')).toBeInTheDocument()
    expect(verdict.getByText(/Only if your top is really Vinaceous Cinnamon: then they are together in combination 279/)).toBeInTheDocument()
  })

  it('shows the colour you chose instead of the photo’s reading', () => {
    render(<GarmentCard piece={{ ...shirt, colour: cinnamon }} busy={false} onOpen={vi.fn()} />)
    expect(screen.getByRole('button', { name: 'Top, Vinaceous Cinnamon' })).toBeInTheDocument()
  })
})
