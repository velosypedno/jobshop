import type { PaginatedResponse, RunMetricPoint, RunSetItem } from '../types'
import { parseApiError } from './errors'

const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080').replace(/\/+$/, '')

export interface ListRunSetsParams {
  batch_id?: string
  problem_id?: string
  solver_id?: string
  standalone?: boolean
  q?: string
  limit?: number
  offset?: number
}

export async function fetchRunSetsPage(
  params: ListRunSetsParams = {},
): Promise<PaginatedResponse<RunSetItem>> {
  const qs = new URLSearchParams()
  if (params.batch_id) qs.set('batch_id', params.batch_id)
  if (params.problem_id) qs.set('problem_id', params.problem_id)
  if (params.solver_id) qs.set('solver_id', params.solver_id)
  if (params.standalone !== undefined) qs.set('standalone', String(params.standalone))
  if (params.q && params.q.trim()) qs.set('q', params.q.trim())
  if (params.limit !== undefined) qs.set('limit', String(params.limit))
  if (params.offset !== undefined) qs.set('offset', String(params.offset))

  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  const res = await fetch(`${apiBaseUrl}/api/v1/run-sets${suffix}`)
  if (!res.ok) throw await parseApiError(res)
  const data = await res.json()
  return {
    items: data.items || [],
    total: data.total ?? (data.items?.length || 0),
    limit: data.limit ?? params.limit ?? 50,
    offset: data.offset ?? params.offset ?? 0,
  }
}

export async function fetchRunSetById(id: string): Promise<RunSetItem> {
  const res = await fetch(`${apiBaseUrl}/api/v1/run-sets/${id}`)
  if (!res.ok) throw await parseApiError(res)
  return await res.json()
}

export async function fetchRunSetMetrics(id: string): Promise<RunMetricPoint[]> {
  const res = await fetch(`${apiBaseUrl}/api/v1/run-sets/${id}/metrics`)
  if (!res.ok) throw await parseApiError(res)
  const data = await res.json()
  return data.items || []
}

export interface CreateRunSetPayload {
  problem_id: string
  solver_id: string
  runs_count: number
  name?: string | null
  description?: string | null
}

export async function createRunSet(
  payload: CreateRunSetPayload,
): Promise<{ id: string; runs_count: number; status: string }> {
  const res = await fetch(`${apiBaseUrl}/api/v1/run-sets`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  if (!res.ok) throw await parseApiError(res)
  return await res.json()
}

export interface UpdateRunSetMetadataPayload {
  name?: string | null
  description?: string | null
}

export async function updateRunSetMetadata(
  id: string,
  payload: UpdateRunSetMetadataPayload,
): Promise<RunSetItem> {
  const res = await fetch(`${apiBaseUrl}/api/v1/run-sets/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  if (!res.ok) throw await parseApiError(res)
  return await res.json()
}

export async function deleteRunSet(id: string): Promise<void> {
  const res = await fetch(`${apiBaseUrl}/api/v1/run-sets/${id}`, {
    method: 'DELETE',
  })
  if (!res.ok) throw await parseApiError(res)
}
