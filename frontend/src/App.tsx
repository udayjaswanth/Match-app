import { useEffect, useState } from 'react'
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
        <div className="notice" role="alert">
          <p>{wardrobe.notice}</p>
          <button className="link" onClick={wardrobe.dismissNotice}>
            OK
          </button>
        </div>
      )}

      {wardrobe.removed && (
        <UndoToast
          key={wardrobe.removed.map((p) => p.id).join()}
          count={wardrobe.removed.length}
          onUndo={wardrobe.undoRemove}
          onDone={wardrobe.forgetRemoved}
        />
      )}

      <main aria-busy={!wardrobe.loaded}>
        {!wardrobe.loaded && <p className="loading">Opening your wardrobe…</p>}
        {wardrobe.loaded && tab === 'wardrobe' && <WardrobeView wardrobe={wardrobe} onTryOutfit={tryOutfit} />}
        {wardrobe.loaded && tab === 'outfit' && (
          <OutfitView
            pieces={wardrobe.pieces.filter(ready)}
            result={wardrobe.result}
            pick={outfit}
            onPick={setOutfit}
            onAddClothes={() => setTab('wardrobe')}
          />
        )}
        {wardrobe.loaded && tab === 'search' && <SearchView pieces={wardrobe.pieces.filter(ready)} />}
      </main>
    </div>
  )
}

/** "Removed" with a way back, shown for a few seconds above the tab bar. */
function UndoToast({ count, onUndo, onDone }: { count: number; onUndo: () => void; onDone: () => void }) {
  useEffect(() => {
    const t = setTimeout(onDone, 6000)
    return () => clearTimeout(t)
  }, [onDone])
  return (
    <div className="toast" role="status">
      <span>{count === 1 ? 'Piece removed' : `${count} pieces removed`}</span>
      <button onClick={onUndo}>Undo</button>
    </div>
  )
}
