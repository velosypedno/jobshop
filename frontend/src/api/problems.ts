import type { OrderEntry, PaginatedResponse, ProblemConstraints, ProblemItem } from '../types'
import { parseApiError } from './errors'

const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080').replace(/\/+$/, '')

export interface ListProblemsParams {
  q?: string
  limit?: number
  offset?: number
}

export async function fetchProblemsPage(
  params: ListProblemsParams = {},
): Promise<PaginatedResponse<ProblemItem>> {
  const qs = new URLSearchParams()
  if (params.q && params.q.trim()) qs.set('q', params.q.trim())
  if (params.limit !== undefined) qs.set('limit', String(params.limit))
  if (params.offset !== undefined) qs.set('offset', String(params.offset))

  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  const res = await fetch(`${apiBaseUrl}/api/v1/problems${suffix}`)
  if (!res.ok) throw await parseApiError(res)
  const data = await res.json()
  return {
    items: data.items || [],
    total: data.total ?? (data.items?.length || 0),
    limit: data.limit ?? params.limit ?? 50,
    offset: data.offset ?? params.offset ?? 0,
  }
}

export async function fetchProblems(): Promise<ProblemItem[]> {
  const page = await fetchProblemsPage({ limit: 200, offset: 0 })
  return page.items
}

export async function fetchProblemsByFactoryConfig(factoryConfigId: string): Promise<ProblemItem[]> {
  const res = await fetch(`${apiBaseUrl}/api/v1/factory-configs/${factoryConfigId}/problems`)
  if (!res.ok) throw await parseApiError(res)
  const data = await res.json()
  return data.items || []
}

export async function fetchProblemById(id: string): Promise<ProblemItem> {
  const res = await fetch(`${apiBaseUrl}/api/v1/problems/${id}`)
  if (!res.ok) throw await parseApiError(res)
  return await res.json()
}

export interface CreateProblemPayload {
  factory_config_id: string
  name?: string | null
  order: OrderEntry[]
  constraints?: ProblemConstraints
}

export async function createProblem(payload: CreateProblemPayload): Promise<{ id: string }> {
  const res = await fetch(`${apiBaseUrl}/api/v1/problems`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  })
  if (!res.ok) throw await parseApiError(res)
  return await res.json()
}

export async function uploadProblem(formData: FormData): Promise<{ id: string }> {
  const res = await fetch(`${apiBaseUrl}/api/v1/problems/upload`, {
    method: 'POST',
    body: formData,
  })
  if (!res.ok) throw await parseApiError(res)
  return await res.json()
}

export async function updateProblemName(id: string, name: string | null): Promise<void> {
  const res = await fetch(`${apiBaseUrl}/api/v1/problems/${id}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ name }),
  })
  if (!res.ok) throw await parseApiError(res)
}

export async function deleteProblem(id: string): Promise<void> {
  const res = await fetch(`${apiBaseUrl}/api/v1/problems/${id}`, {
    method: 'DELETE',
  })
  if (!res.ok) throw await parseApiError(res)
}
