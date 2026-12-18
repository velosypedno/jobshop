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

export interface PaginatedResponse<T> {
  items: T[]
  total: number
  limit: number
  offset: number
}

export interface ValidateFactoryConfigResponse {
  is_valid: boolean
  validation_error?: FactoryConfigErrorDetails
  parsed_config?: unknown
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

export interface MachineTypeSummaryItem {
  machine_type: number
  machine_name: string
  machines_count: number
  operations_count: number
  total_processing_time_seconds: number
  total_processing_time_display: string
}

export interface JobNameSummaryItem {
  name: string
  jobs_count: number
  operations_per_job: number
  total_operations: number
  total_processing_time_seconds: number
  total_processing_time_display: string
}

export interface ProblemSummary {
  jobs_count: number
  operations_count: number
  machines_count: number
  machine_types_count: number
  total_processing_time_seconds: number
  total_processing_time_display: string
  by_machine_type: MachineTypeSummaryItem[]
  by_job_name: JobNameSummaryItem[]
}

export interface ProblemItem {
  id: string
  factory_config_id: string
  created_at: string
  name: string | null
  order: OrderEntry[]
  problem: ProblemData
  summary?: ProblemSummary
}

export interface SearchResultItem {
  kind: 'config' | 'problem' | 'solver' | 'builder'
  id: string
  title: string
  subtitle: string
  is_valid?: boolean
  family?: string
  subtype?: string
  version?: string
  deprecated?: boolean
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

export const RunStatus = {
  PENDING: 'pending',
  RUNNING: 'running',
  COMPLETED: 'completed',
  FAILED: 'failed',
} as const

export type RunStatus = (typeof RunStatus)[keyof typeof RunStatus]

export const BatchStatus = {
  PENDING: 'pending',
  RUNNING: 'running',
  COMPLETED: 'completed',
  COMPLETED_WITH_ERRORS: 'completed_with_errors',
  FAILED: 'failed',
} as const

export type BatchStatus = (typeof BatchStatus)[keyof typeof BatchStatus]

export interface BatchRunCounts {
  total: number
  pending: number
  running: number
  completed: number
  failed: number
}

export interface BatchItem {
  id: string
  created_at: string
  name: string
  description?: string | null
  runs_per_pair: number
  status: BatchStatus
  counts: BatchRunCounts
}

export interface SolutionObjectives {
  makespan_seconds: number
  makespan_display: string
  utilization: number
}

export interface SolutionOpEntry {
  machine_id: number
  offset_seconds: number
  duration_seconds: number
}

export interface SolutionSchedule {
  operations: Record<string, SolutionOpEntry>
}

export interface SolutionItem {
  id: string
  run_id: string
  created_at: string
  objectives: SolutionObjectives
  schedule: SolutionSchedule
}

export interface RunItem {
  id: string
  batch_id?: string | null
  problem_id: string
  solver_id: string
  status: RunStatus
  created_at: string
  started_at?: string | null
  finished_at?: string | null
  runtime_ms?: number | null
  error_message?: string | null
}

export interface RunDetailItem extends RunItem {
  solutions: SolutionItem[]
}

export interface BatchDetailItem extends BatchItem {
  runs: RunItem[]
}

export type Page = 'home' | 'list' | 'detail' | 'create'
