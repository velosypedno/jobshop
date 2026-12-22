import type { BatchItem, PaginatedResponse } from '../types'
import { parseApiError } from './errors'

const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080').replace(/\/+$/, '')

export interface ListBatchesParams {
  q?: string
  limit?: number
  offset?: number
}

export async function fetchBatchesPage(
  params: ListBatchesParams = {},
): Promise<PaginatedResponse<BatchItem>> {
  const qs = new URLSearchParams()
  if (params.q && params.q.trim()) qs.set('q', params.q.trim())
  if (params.limit !== undefined) qs.set('limit', String(params.limit))
  if (params.offset !== undefined) qs.set('offset', String(params.offset))

  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  const res = await fetch(`${apiBaseUrl}/api/v1/batches${suffix}`)
  if (!res.ok) throw await parseApiError(res)
  const data = await res.json()
  return {
    items: data.items || [],
    total: data.total ?? (data.items?.length || 0),
    limit: data.limit ?? params.limit ?? 50,
    offset: data.offset ?? params.offset ?? 0,
  }
}

export async function fetchBatchById(id: string): Promise<BatchItem> {
  const res = await fetch(`${apiBaseUrl}/api/v1/batches/${id}`)
  if (!res.ok) throw await parseApiError(res)
  return await res.json()
}

export interface CreateBatchPayload {
  name: string
  description?: string | null
  problem_ids: string[]
  solver_ids: string[]
  runs_per_pair: number
}

export async function createBatch(
  payload: CreateBatchPayload,
): Promise<{ id: string; run_sets_count: number; runs_count: number; status: string }> {
  const res = await fetch(`${apiBaseUrl}/api/v1/batches`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  if (!res.ok) throw await parseApiError(res)
  return await res.json()
}

export interface ExpandBatchPayload {
  problem_ids: string[]
  solver_ids: string[]
  runs_per_pair?: number
}

export interface ExpandBatchResponse {
  id: string
  added_run_sets_count: number
  added_runs_count: number
  runs_per_pair: number
  status: string
}

export async function expandBatch(
  id: string,
  payload: ExpandBatchPayload,
): Promise<ExpandBatchResponse> {
  const res = await fetch(`${apiBaseUrl}/api/v1/batches/${id}/expand`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  if (!res.ok) throw await parseApiError(res)
  return await res.json()
}

export interface UpdateBatchMetadataPayload {
  name: string
  description?: string | null
}

export async function updateBatchMetadata(
  id: string,
  payload: UpdateBatchMetadataPayload,
): Promise<BatchItem> {
  const res = await fetch(`${apiBaseUrl}/api/v1/batches/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  if (!res.ok) throw await parseApiError(res)
  return await res.json()
}

export async function deleteBatch(id: string): Promise<void> {
  const res = await fetch(`${apiBaseUrl}/api/v1/batches/${id}`, {
    method: 'DELETE',
  })
  if (!res.ok) throw await parseApiError(res)
}
