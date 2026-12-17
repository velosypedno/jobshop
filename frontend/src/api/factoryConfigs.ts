import type {
  CreateFactoryConfigResponse,
  FactoryConfigItem,
  PaginatedResponse,
  ValidateFactoryConfigResponse,
} from '../types'
import { parseApiError } from './errors'

const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080').replace(/\/+$/, '')

export async function pingApi() {
  const res = await fetch(`${apiBaseUrl}/ping`)
  if (!res.ok) throw await parseApiError(res)
  return await res.json()
}

export interface ListFactoryConfigsParams {
  q?: string
  is_valid?: boolean
  limit?: number
  offset?: number
}

export async function fetchFactoryConfigsPage(
  params: ListFactoryConfigsParams = {},
): Promise<PaginatedResponse<FactoryConfigItem>> {
  const qs = new URLSearchParams()
  if (params.q && params.q.trim()) qs.set('q', params.q.trim())
  if (params.is_valid !== undefined) qs.set('is_valid', String(params.is_valid))
  if (params.limit !== undefined) qs.set('limit', String(params.limit))
  if (params.offset !== undefined) qs.set('offset', String(params.offset))

  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  const res = await fetch(`${apiBaseUrl}/api/v1/factory-configs${suffix}`)
  if (!res.ok) throw await parseApiError(res)
  const data = await res.json()
  return {
    items: data.items || [],
    total: data.total ?? (data.items?.length || 0),
    limit: data.limit ?? params.limit ?? 50,
    offset: data.offset ?? params.offset ?? 0,
  }
}

export async function fetchFactoryConfigs(): Promise<FactoryConfigItem[]> {
  const page = await fetchFactoryConfigsPage({ limit: 200, offset: 0 })
  return page.items
}

export async function fetchFactoryConfigById(id: string): Promise<FactoryConfigItem> {
  const res = await fetch(`${apiBaseUrl}/api/v1/factory-configs/${id}`)
  if (!res.ok) throw await parseApiError(res)
  return await res.json()
}

export async function uploadFactoryConfig(
  formData: FormData,
): Promise<CreateFactoryConfigResponse> {
  const res = await fetch(`${apiBaseUrl}/api/v1/factory-configs/upload`, {
    method: 'POST',
    body: formData,
  })
  if (!res.ok) throw await parseApiError(res)
  return await res.json()
}

export interface CreateFactoryConfigPayload {
  name?: string | null
  parent_id?: string | null
  config: unknown
}

export async function createFactoryConfig(
  payload: CreateFactoryConfigPayload,
): Promise<CreateFactoryConfigResponse> {
  const res = await fetch(`${apiBaseUrl}/api/v1/factory-configs`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  })
  if (!res.ok) throw await parseApiError(res)
  return await res.json()
}

export async function validateFactoryConfig(
  rawConfigJson: string,
): Promise<ValidateFactoryConfigResponse> {
  const res = await fetch(`${apiBaseUrl}/api/v1/factory-configs/validate`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: rawConfigJson,
  })
  if (!res.ok) throw await parseApiError(res)
  return await res.json()
}

export async function updateFactoryConfigName(id: string, name: string | null): Promise<void> {
  const res = await fetch(`${apiBaseUrl}/api/v1/factory-configs/${id}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ name }),
  })
  if (!res.ok) throw await parseApiError(res)
}

export async function deleteFactoryConfig(id: string): Promise<void> {
  const res = await fetch(`${apiBaseUrl}/api/v1/factory-configs/${id}`, {
    method: 'DELETE',
  })
  if (!res.ok) throw await parseApiError(res)
}
