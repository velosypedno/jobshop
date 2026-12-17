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

export const SolverFamily = {
  RANDOM: 'random',
  SIMULATED_ANNEALING: 'simulated_annealing',
  TABU_SEARCH: 'tabu_search',
  GENETIC_ALGORITHM: 'genetic_algorithm',
  GREEDY: 'greedy',
} as const

export type SolverFamily = (typeof SolverFamily)[keyof typeof SolverFamily]

export interface PropertySchema {
  type: 'number' | 'integer' | 'boolean' | 'string' | string
  title?: string
  description?: string
  default?: unknown
  minimum?: number
  maximum?: number
  exclusiveMinimum?: number
  exclusiveMaximum?: number
  enum?: unknown[]
}

export interface JSONSchema {
  $schema: string
  type: string
  title?: string
  description?: string
  properties: Record<string, PropertySchema>
  required?: string[]
  additionalProperties?: boolean
}

export interface SolverBuilderInfo {
  family: SolverFamily | string
  subtype: string
  version: string
  display_name: string
  description: string
  deprecated: boolean
  param_schema: JSONSchema
}

export interface SolverItem {
  id: string
  created_at: string
  name: string
  description?: string | null
  family: SolverFamily | string
  subtype: string
  version: string
  params: Record<string, unknown>
  is_available: boolean
  is_deprecated: boolean
}

export type Page = 'home' | 'list' | 'detail' | 'create'
