export type Tab = 'wardrobe' | 'outfit' | 'search'

const TABS: { id: Tab; label: string; icon: React.ReactNode }[] = [
  {
    id: 'wardrobe',
    label: 'Wardrobe',
    icon: (
      <path d="M12 4a2 2 0 0 1 2 2c0 1-1 1.6-1.6 2L12 8.4V9m0 0 8.5 6.2a1.5 1.5 0 0 1-.9 2.8H4.4a1.5 1.5 0 0 1-.9-2.8Z" />
    ),
  },
  {
    id: 'outfit',
    label: 'Outfit',
    icon: (
      <>
        <rect x="5" y="3" width="14" height="6" rx="1.5" />
        <rect x="5" y="10" width="14" height="6" rx="1.5" />
        <rect x="5" y="17" width="14" height="4" rx="1.5" />
      </>
    ),
  },
  {
    id: 'search',
    label: 'Colours',
    icon: (
      <>
        <circle cx="11" cy="11" r="6.5" />
        <path d="m16 16 4.5 4.5" />
      </>
    ),
  },
]

interface Props {
  tab: Tab
  onChange: (tab: Tab) => void
  count: number
}

export function TabBar({ tab, onChange, count }: Props) {
  return (
    <nav className="tabs" aria-label="Sections">
      {TABS.map((t) => (
        <button
          key={t.id}
          className="tab"
          aria-current={tab === t.id ? 'page' : undefined}
          onClick={() => onChange(t.id)}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            {t.icon}
          </svg>
          <span>
            {t.label}
            {t.id === 'wardrobe' && count > 0 && <span className="count"> {count}</span>}
          </span>
        </button>
      ))}
    </nav>
  )
}
