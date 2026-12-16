import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'

export interface BreadcrumbItem {
  label: string
  to?: string
}

interface BreadcrumbContextValue {
  customItems: BreadcrumbItem[] | null
  setCustomItems: (items: BreadcrumbItem[] | null) => void
}

const BreadcrumbContext = createContext<BreadcrumbContextValue | null>(null)

export function BreadcrumbProvider({ children }: { children: ReactNode }) {
  const [customItems, setCustomItems] = useState<BreadcrumbItem[] | null>(null)

  const value = useMemo(
    () => ({ customItems, setCustomItems }),
    [customItems],
  )

  return (
    <BreadcrumbContext.Provider value={value}>
      {children}
    </BreadcrumbContext.Provider>
  )
}

export function useBreadcrumbState(): BreadcrumbItem[] | null {
  const ctx = useContext(BreadcrumbContext)
  return ctx ? ctx.customItems : null
}

/**
 * Sets a dynamic breadcrumb trail for the current page and resets it on unmount.
 * Pass a memoized array (or null to fall back to route-based defaults).
 */
export function useBreadcrumbs(items: BreadcrumbItem[] | null) {
  const ctx = useContext(BreadcrumbContext)
  const setCustomItems = ctx?.setCustomItems

  useEffect(() => {
    if (!setCustomItems) return
    setCustomItems(items)
    return () => setCustomItems(null)
  }, [setCustomItems, items])
}
