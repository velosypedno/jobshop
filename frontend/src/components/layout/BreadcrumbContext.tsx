import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react'

export interface BreadcrumbItem {
  label: string
  to?: string
}

function areBreadcrumbsEqual(a: BreadcrumbItem[] | null, b: BreadcrumbItem[] | null): boolean {
  if (a === b) return true
  if (!a || !b || a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) {
    if (a[i].label !== b[i].label || a[i].to !== b[i].to) return false
  }
  return true
}

const BreadcrumbStateContext = createContext<BreadcrumbItem[] | null>(null)
const BreadcrumbSetterContext = createContext<((items: BreadcrumbItem[] | null) => void) | null>(
  null,
)

export function BreadcrumbProvider({ children }: { children: ReactNode }) {
  const [customItems, setCustomItemsState] = useState<BreadcrumbItem[] | null>(null)

  const setCustomItems = useCallback((next: BreadcrumbItem[] | null) => {
    setCustomItemsState((prev) => (areBreadcrumbsEqual(prev, next) ? prev : next))
  }, [])

  return (
    <BreadcrumbSetterContext.Provider value={setCustomItems}>
      <BreadcrumbStateContext.Provider value={customItems}>
        {children}
      </BreadcrumbStateContext.Provider>
    </BreadcrumbSetterContext.Provider>
  )
}

export function useBreadcrumbState(): BreadcrumbItem[] | null {
  return useContext(BreadcrumbStateContext)
}

/**
 * Sets a dynamic breadcrumb trail for the current page and resets it on unmount.
 */
export function useBreadcrumbs(items: BreadcrumbItem[] | null) {
  const setCustomItems = useContext(BreadcrumbSetterContext)
  const key = items ? items.map((i) => `${i.label}\0${i.to ?? ''}`).join('\x01') : ''

  useEffect(() => {
    if (!setCustomItems) return
    setCustomItems(items)
    return () => setCustomItems(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setCustomItems, key])
}
