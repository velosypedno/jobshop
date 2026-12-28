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

export interface ProcessingOptionData {
  machine_type: number
  processing_time: string
}

export interface ProblemOperationData {
  id: number
  name: string
  processing_options: ProcessingOptionData[]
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

export interface DowntimePeriod {
  offset: string
  duration: string
  offset_seconds?: number
  duration_seconds?: number
}

export interface HardConstraintsData {
  machine_downtime?: Record<string, DowntimePeriod[]>
}

export interface ProblemConstraints {
  hard?: HardConstraintsData
}

export interface ProblemData {
  jobs: ProblemJobData[]
  machines: ProblemMachineData[]
  constraints?: ProblemConstraints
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
  max_processing_time_seconds?: number
  total_processing_time_display: string
}

export interface ProblemSummary {
  jobs_count: number
  operations_count: number
  machines_count: number
  machine_types_count: number
  total_processing_time_seconds: number
  max_processing_time_seconds?: number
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

export const AggregateStatus = {
  PENDING: 'pending',
  RUNNING: 'running',
  COMPLETED: 'completed',
  COMPLETED_WITH_ERRORS: 'completed_with_errors',
  FAILED: 'failed',
} as const

export type AggregateStatus = (typeof AggregateStatus)[keyof typeof AggregateStatus]

// Backward-compatible alias used in batch UI components
export const BatchStatus = AggregateStatus
export type BatchStatus = AggregateStatus

export interface RunCounts {
  total: number
  pending: number
  running: number
  completed: number
  failed: number
}

export type BatchRunCounts = RunCounts

export interface BatchItem {
  id: string
  created_at: string
  name: string
  description?: string | null
  run_sets_count: number
  status: AggregateStatus
  counts: RunCounts
}

export interface RunSetStats {
  best_makespan_seconds: number
  best_makespan_display: string
  median_makespan_seconds: number
  median_makespan_display: string
  mean_makespan_seconds: number
  mean_makespan_display: string
  worst_makespan_seconds: number
  worst_makespan_display: string
  mean_utilization: number
  mean_runtime_ms: number
  best_run_id?: string | null
}

export interface RunSetItem {
  id: string
  batch_id?: string | null
  problem_id: string
  solver_id: string
  created_at: string
  name?: string | null
  description?: string | null
  planned_runs: number
  status: AggregateStatus
  counts: RunCounts
  stats?: RunSetStats | null
}

export interface RunMetricPoint {
  run_id: string
  run_index: number
  makespan_seconds: number
  utilization: number
  runtime_ms: number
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

export interface AnnealingStepTelemetry {
  step: number
  temperature: number
  current_makespan_seconds: number
  best_makespan_seconds: number
  acceptance_rate: number
}

export interface AnnealingTelemetry {
  total_steps: number
  total_evaluations: number
  accepted_moves: number
  improving_moves: number
  worsening_accepted_moves: number
  rejected_moves: number
  downsampled: boolean
  steps: AnnealingStepTelemetry[]
}

export interface GaGenerationTelemetry {
  generation: number
  best_makespan_seconds: number
  mean_makespan_seconds: number
  worst_makespan_seconds: number
  global_best_makespan_seconds: number
}

export interface GaTelemetry {
  total_generations: number
  total_evaluations: number
  downsampled: boolean
  generations: GaGenerationTelemetry[]
}

export interface TabuIterationTelemetry {
  iteration: number
  current_makespan_seconds: number
  best_makespan_seconds: number
  active_tabu_count: number
  aspiration_used: boolean
}

export interface TabuTelemetry {
  total_iterations: number
  total_evaluations: number
  aspiration_overrides: number
  tabu_blocked_moves: number
  downsampled: boolean
  iterations: TabuIterationTelemetry[]
}

export interface SolutionItem {
  id: string
  run_id: string
  created_at: string
  objectives: SolutionObjectives
  schedule: SolutionSchedule
  telemetry?: Record<string, unknown> | null
}

export interface RunSolutionSummary {
  solution_id: string
  makespan_seconds: number
  makespan_display: string
  utilization: number
}

export interface RunItem {
  id: string
  run_set_id: string
  run_index: number
  batch_id?: string | null
  problem_id: string
  solver_id: string
  status: RunStatus
  created_at: string
  started_at?: string | null
  finished_at?: string | null
  runtime_ms?: number | null
  error_message?: string | null
  solution_summary?: RunSolutionSummary | null
}

export interface RunDetailItem extends RunItem {
  solution: SolutionItem | null
}

export type Page = 'home' | 'list' | 'detail' | 'create'
