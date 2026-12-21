import type { PaginatedResponse, RunDetailItem, RunItem, SolutionItem } from '../types'
import { parseApiError } from './errors'

const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080').replace(/\/+$/, '')

export interface ListRunsParams {
  run_set_id?: string
  batch_id?: string
  problem_id?: string
  solver_id?: string
  status?: string
  limit?: number
  offset?: number
}

export async function fetchRunsPage(
  params: ListRunsParams = {},
): Promise<PaginatedResponse<RunItem>> {
  const qs = new URLSearchParams()
  if (params.run_set_id) qs.set('run_set_id', params.run_set_id)
  if (params.batch_id) qs.set('batch_id', params.batch_id)
  if (params.problem_id) qs.set('problem_id', params.problem_id)
  if (params.solver_id) qs.set('solver_id', params.solver_id)
  if (params.status && params.status !== 'all') qs.set('status', params.status)
  if (params.limit !== undefined) qs.set('limit', String(params.limit))
  if (params.offset !== undefined) qs.set('offset', String(params.offset))

  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  const res = await fetch(`${apiBaseUrl}/api/v1/runs${suffix}`)
  if (!res.ok) throw await parseApiError(res)
  const data = await res.json()
  return {
    items: data.items || [],
    total: data.total ?? (data.items?.length || 0),
    limit: data.limit ?? params.limit ?? 50,
    offset: data.offset ?? params.offset ?? 0,
  }
}

export async function fetchRunById(id: string): Promise<RunDetailItem> {
  const res = await fetch(`${apiBaseUrl}/api/v1/runs/${id}`)
  if (!res.ok) throw await parseApiError(res)
  return await res.json()
}

export async function deleteRun(id: string): Promise<void> {
  const res = await fetch(`${apiBaseUrl}/api/v1/runs/${id}`, {
    method: 'DELETE',
  })
  if (!res.ok) throw await parseApiError(res)
}

export async function fetchSolutionById(id: string): Promise<SolutionItem> {
  const res = await fetch(`${apiBaseUrl}/api/v1/solutions/${id}`)
  if (!res.ok) throw await parseApiError(res)
  return await res.json()
}
