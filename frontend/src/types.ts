import type { FactoryConfigErrorDetails } from './api/errors'

export interface FactoryConfigItem {
  id: string
  parent_id: string | null
  created_at: string
  version: string
  name: string | null
  is_valid: boolean
  validation_error: FactoryConfigErrorDetails | null
  config: unknown
}

export interface CreateFactoryConfigResponse {
  id: string
  parent_id: string | null
  is_valid: boolean
  validation_error: FactoryConfigErrorDetails | null
}

export interface ValidateFactoryConfigResponse {
  is_valid: boolean
  validation_error?: FactoryConfigErrorDetails
}

export type Page = 'home' | 'list' | 'detail' | 'create'
