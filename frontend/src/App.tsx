import { useState } from 'react'
import { OutfitView } from './components/OutfitView'
import { SearchView } from './components/SearchView'
import { TabBar, type Tab } from './components/TabBar'
import { WardrobeView } from './components/WardrobeView'
import type { Piece } from './types'
import { useWardrobe } from './useWardrobe'

export interface OutfitPick {
  top?: string
  bottom?: string
  shoes?: string
}

export default function App() {
  const wardrobe = useWardrobe()
  const [tab, setTab] = useState<Tab>('wardrobe')
  const [outfit, setOutfit] = useState<OutfitPick>({})

  const tryOutfit = (pick: OutfitPick) => {
    setOutfit(pick)
    setTab('outfit')
  }

  const ready = (p: Piece) => Boolean(p.analysis)

  return (
    <div className="app">
      <header className="top">
        <h1>Does it match?</h1>
        <TabBar tab={tab} onChange={setTab} count={wardrobe.pieces.length} />
      </header>

      {wardrobe.notice && (
        <p className="notice" role="alert">
          {wardrobe.notice}
        </p>
      )}

      <main>
        {tab === 'wardrobe' && <WardrobeView wardrobe={wardrobe} onTryOutfit={tryOutfit} />}
        {tab === 'outfit' && (
          <OutfitView
            pieces={wardrobe.pieces.filter(ready)}
            result={wardrobe.result}
            pick={outfit}
            onPick={setOutfit}
            onAddClothes={() => setTab('wardrobe')}
          />
        )}
        {tab === 'search' && <SearchView pieces={wardrobe.pieces.filter(ready)} />}
      </main>
    </div>
  )
}
