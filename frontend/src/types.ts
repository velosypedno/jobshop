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

export interface OrderEntry {
  job_template_id: number
  amount: number
}

export interface ProblemOperationData {
  id: number
  name: string
  processing_time: string
  machine_type: number
  predecessors: number[]
  successors: number[]
}

export interface ProblemJobData {
  id: number
  name: string
  ops: Record<string, ProblemOperationData>
}

export interface ProblemMachineData {
  id: number
  type: number
  name: string
}

export interface ProblemData {
  jobs: ProblemJobData[]
  machines: ProblemMachineData[]
}

export interface ProblemItem {
  id: string
  factory_config_id: string
  created_at: string
  name: string | null
  order: OrderEntry[]
  problem: ProblemData
}

export type Page = 'home' | 'list' | 'detail' | 'create'
