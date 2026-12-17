import type { SolverBuilderInfo, SolverItem } from '../types'
import { parseApiError } from './errors'

const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080').replace(/\/+$/, '')

export async function fetchSolverBuilders(): Promise<SolverBuilderInfo[]> {
  const res = await fetch(`${apiBaseUrl}/api/v1/solver-builders`)
  if (!res.ok) throw await parseApiError(res)
  const data = await res.json()
  return data.builders || []
}

export async function fetchSolverBuilder(
  family: string,
  subtype: string,
  version: string,
): Promise<SolverBuilderInfo> {
  const res = await fetch(
    `${apiBaseUrl}/api/v1/solver-builders/${encodeURIComponent(family)}/${encodeURIComponent(subtype)}/${encodeURIComponent(version)}`,
  )
  if (!res.ok) throw await parseApiError(res)
  return await res.json()
}

export async function fetchSolvers(): Promise<SolverItem[]> {
  const res = await fetch(`${apiBaseUrl}/api/v1/solvers`)
  if (!res.ok) throw await parseApiError(res)
  const data = await res.json()
  return Array.isArray(data) ? data : []
}

export async function fetchSolverById(id: string): Promise<SolverItem> {
  const res = await fetch(`${apiBaseUrl}/api/v1/solvers/${id}`)
  if (!res.ok) throw await parseApiError(res)
  return await res.json()
}

export interface ValidateSolverPayload {
  family: string
  subtype: string
  version: string
  params: Record<string, unknown>
}

export async function validateSolver(payload: ValidateSolverPayload): Promise<{ valid: boolean }> {
  const res = await fetch(`${apiBaseUrl}/api/v1/solvers/validate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  if (!res.ok) throw await parseApiError(res)
  return await res.json()
}

export interface CreateSolverPayload {
  name: string
  description?: string | null
  family: string
  subtype: string
  version: string
  params: Record<string, unknown>
}

export async function createSolver(payload: CreateSolverPayload): Promise<{ id: string }> {
  const res = await fetch(`${apiBaseUrl}/api/v1/solvers`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  if (!res.ok) throw await parseApiError(res)
  return await res.json()
}

export interface UpdateSolverMetadataPayload {
  name: string
  description?: string | null
}

export async function updateSolverMetadata(
  id: string,
  payload: UpdateSolverMetadataPayload,
): Promise<SolverItem> {
  const res = await fetch(`${apiBaseUrl}/api/v1/solvers/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  if (!res.ok) throw await parseApiError(res)
  return await res.json()
}

export async function deleteSolver(id: string): Promise<void> {
  const res = await fetch(`${apiBaseUrl}/api/v1/solvers/${id}`, {
    method: 'DELETE',
  })
  if (!res.ok) throw await parseApiError(res)
}
