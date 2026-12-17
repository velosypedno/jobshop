import type { SearchResultItem } from '../types'
import { parseApiError } from './errors'

const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080').replace(/\/+$/, '')

export async function searchWorkspace(
  query: string,
  limit = 8,
  signal?: AbortSignal,
): Promise<SearchResultItem[]> {
  const trimmed = query.trim()
  if (!trimmed) return []

  const qs = new URLSearchParams({ q: trimmed, limit: String(limit) })
  const res = await fetch(`${apiBaseUrl}/api/v1/search?${qs.toString()}`, { signal })
  if (!res.ok) throw await parseApiError(res)
  const data = await res.json()
  return data.items || []
}
