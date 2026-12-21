import { useState, type ChangeEvent } from 'react'
import type { OutfitPick } from '../App'
import { PIECE_TYPES, type PieceType } from '../types'
import type { Wardrobe } from '../useWardrobe'
import { GarmentCard } from './GarmentCard'
import { PieceSheet } from './PieceSheet'

type Filter = 'All' | PieceType
const FILTERS: Filter[] = ['All', ...PIECE_TYPES]
const PLURAL: Record<Filter, string> = { All: 'All', Top: 'Tops', Bottom: 'Bottoms', Shoes: 'Shoes', Other: 'Other' }

interface Props {
  wardrobe: Wardrobe
  onTryOutfit: (pick: OutfitPick) => void
}

export function WardrobeView({ wardrobe, onTryOutfit }: Props) {
  const { pieces, busy, errors } = wardrobe
  const [filter, setFilter] = useState<Filter>('All')
  const [openId, setOpenId] = useState<string | null>(null)
  const [confirmClear, setConfirmClear] = useState(false)

  const shown = filter === 'All' ? pieces : pieces.filter((p) => p.type === filter)
  const open = pieces.find((p) => p.id === openId)

  const onFiles = (e: ChangeEvent<HTMLInputElement>) => {
    const files = [...(e.target.files ?? [])]
    e.target.value = ''
    wardrobe.addFiles(files, filter === 'All' ? 'Top' : filter)
  }

  const [restored, setRestored] = useState<number | null>(null)

  const saveBackup = async () => {
    const url = URL.createObjectURL(await wardrobe.backup())
    const a = document.createElement('a')
    a.href = url
    a.download = `wardrobe-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  const onRestore = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (file) setRestored(await wardrobe.restore(file))
  }

  const clearAll = () => {
    if (!confirmClear) {
      setConfirmClear(true)
      setTimeout(() => setConfirmClear(false), 4000)
      return
    }
    setConfirmClear(false)
    wardrobe.clear()
  }

  return (
    <section className="view" aria-labelledby="wardrobe-title">
      <div className="view-head">
        <h2 id="wardrobe-title">Wardrobe</h2>
      </div>

      {pieces.length > 0 && (
        <div className="chips" role="group" aria-label="Show">
          {FILTERS.map((f) => {
            const n = f === 'All' ? pieces.length : pieces.filter((p) => p.type === f).length
            return (
              <button key={f} className="chip" aria-pressed={filter === f} onClick={() => setFilter(f)}>
                {PLURAL[f]} <span className="chip-count">{n}</span>
              </button>
            )
          })}
        </div>
      )}

      <div className="grid">
        <label className={`add-tile${pieces.length ? '' : ' is-first'}`}>
          <input type="file" accept="image/*" multiple onChange={onFiles} />
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 5v14M5 12h14" />
          </svg>
          <span className="add-title">{pieces.length ? 'Add clothes' : 'Add your first piece'}</span>
          {!pieces.length && (
            <span className="add-help">
              Take a photo or pick one from your gallery. The main colour is found for you and matched to Sanzo Wada’s
              colour book. For the truest colour, use daylight, no flash, and fill the photo with the fabric.
            </span>
          )}
        </label>
        {shown.map((p) => (
          <GarmentCard key={p.id} piece={p} busy={busy.has(p.id)} error={errors[p.id]} onOpen={() => setOpenId(p.id)} />
        ))}
      </div>

      {pieces.length > 0 && shown.length === 0 && (
        <p className="empty">No {PLURAL[filter].toLowerCase()} yet. Add one with the tile above.</p>
      )}

      <footer className="wardrobe-tools">
        <p>Your photos are kept only on this device.</p>
        <div>
          {pieces.length > 0 && (
            <button className="link" onClick={saveBackup}>
              Save a backup
            </button>
          )}
          <label className="link">
            <input type="file" accept="application/json,.json" onChange={onRestore} />
            Restore a backup
          </label>
          {pieces.length > 0 && (
            <button className="link danger" onClick={clearAll}>
              {confirmClear ? 'Tap again to delete everything' : 'Delete all'}
            </button>
          )}
        </div>
        {restored !== null && (
          <p role="status">
            {restored === 0
              ? 'Nothing new to add.'
              : restored === 1
                ? 'Added 1 piece. Its colour is being found again.'
                : `Added ${restored} pieces. Their colours are being found again.`}
          </p>
        )}
      </footer>

      {open && (
        <PieceSheet
          piece={open}
          pieces={pieces}
          fits={wardrobe.result?.from_photos[open.id]}
          busy={busy.has(open.id)}
          error={errors[open.id]}
          wardrobe={wardrobe}
          onTryOutfit={onTryOutfit}
          onClose={() => setOpenId(null)}
        />
      )}
    </section>
  )
}
