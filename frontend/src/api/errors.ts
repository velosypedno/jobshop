export const ApiErrorCode = {
  MISSING_FILE: 'MISSING_FILE',
  INVALID_JSON: 'INVALID_JSON',
  INVALID_FACTORY_CONFIG: 'INVALID_FACTORY_CONFIG',
  INVALID_ORDER: 'INVALID_ORDER',
  INVALID_CONSTRAINTS: 'INVALID_CONSTRAINTS',
  INVALID_UUID: 'INVALID_UUID',
  INVALID_REQUEST_BODY: 'INVALID_REQUEST_BODY',
  NOT_FOUND: 'NOT_FOUND',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
  BUILDER_NOT_FOUND: 'BUILDER_NOT_FOUND',
  BUILDER_DEPRECATED: 'BUILDER_DEPRECATED',
  INVALID_SOLVER_PARAMS: 'INVALID_SOLVER_PARAMS',
  RESOURCE_IN_USE: 'RESOURCE_IN_USE',
} as const

export type ApiErrorCode = (typeof ApiErrorCode)[keyof typeof ApiErrorCode]

export interface MachineConfigError {
  index: number
  machine_type: number
  name: string
  count: number
  empty_name?: boolean
  invalid_count?: boolean
}

export interface DuplicateJobTemplateIDError {
  job_template_id: number
  indices: number[]
}

export interface DuplicateMachineTypeError {
  machine_type: number
  indices: number[]
}

export interface OpModeError {
  index: number
  machine_type: number
  processing_time: number // nanoseconds
  invalid_processing_time?: boolean
  missing_machine_type?: boolean
}

export interface OpTemplateError {
  map_key: number
  op_id: number
  name: string
  id_mismatch?: boolean
  empty_name?: boolean
  empty_modes?: boolean
  duplicate_machine_types?: DuplicateMachineTypeError[]
  mode_errors?: OpModeError[]
  // Legacy dag-v1 fields (in case older stored errors are encountered)
  invalid_processing_time?: boolean
  processing_time?: number // nanoseconds
  missing_machine_type?: number
}

export interface UnknownEdgeOpError {
  edge_index: number
  from: number
  to: number
  missing_from?: boolean
  missing_to?: boolean
}

export interface DuplicateEdgeError {
  from: number
  to: number
  edge_indices: number[]
}

export interface JobTemplateError {
  index: number
  job_template_id: number
  name: string
  empty_name?: boolean
  empty_ops?: boolean
  op_errors?: OpTemplateError[]
  unknown_edge_ops?: UnknownEdgeOpError[]
  duplicate_edges?: DuplicateEdgeError[]
  cycles?: number[][]
}

export interface FactoryConfigErrorDetails {
  empty_machine_configs?: boolean
  empty_job_templates?: boolean
  machine_config_errors?: MachineConfigError[]
  duplicate_job_template_ids?: DuplicateJobTemplateIDError[]
  job_template_errors?: JobTemplateError[]
}

export interface DuplicateOrderJobTemplateError {
  job_template_id: number
  indices: number[]
}

export interface OrderEntryError {
  index: number
  job_template_id: number
  amount: number
  unknown_job_template?: boolean
  invalid_amount?: boolean
}

export interface OrderErrorDetails {
  empty_order?: boolean
  duplicate_job_template_ids?: DuplicateOrderJobTemplateError[]
  entry_errors?: OrderEntryError[]
}

export interface DowntimePeriodError {
  machine_id: number
  index: number
  offset: string
  duration: string
  invalid_offset?: boolean
  invalid_duration?: boolean
}

export interface ConstraintsErrorDetails {
  downtime_period_errors?: DowntimePeriodError[]
  unknown_machine_ids?: number[]
}

export interface ParamValidationError {
  field?: string
  code: string
  message: string
}

export interface SolverParamsErrorDetails {
  errors: ParamValidationError[]
}

export interface ApiErrorResponse<TDetails = unknown> {
  error: ApiErrorCode
  message?: string
  details?: TDetails
}

const ERROR_CODE_TITLES: Record<ApiErrorCode, string> = {
  [ApiErrorCode.MISSING_FILE]: 'Missing Configuration File',
  [ApiErrorCode.INVALID_JSON]: 'Invalid JSON Format',
  [ApiErrorCode.INVALID_FACTORY_CONFIG]: 'Invalid Factory Configuration',
  [ApiErrorCode.INVALID_ORDER]: 'Invalid Order',
  [ApiErrorCode.INVALID_CONSTRAINTS]: 'Invalid Problem Constraints',
  [ApiErrorCode.INVALID_UUID]: 'Invalid Identifier',
  [ApiErrorCode.INVALID_REQUEST_BODY]: 'Invalid Request Body',
  [ApiErrorCode.NOT_FOUND]: 'Resource Not Found',
  [ApiErrorCode.INTERNAL_ERROR]: 'Internal Server Error',
  [ApiErrorCode.BUILDER_NOT_FOUND]: 'Solver Builder Not Found',
  [ApiErrorCode.BUILDER_DEPRECATED]: 'Solver Builder Deprecated',
  [ApiErrorCode.INVALID_SOLVER_PARAMS]: 'Invalid Solver Parameters',
  [ApiErrorCode.RESOURCE_IN_USE]: 'Resource In Use',
}

export function getErrorTitle(code: ApiErrorCode | null): string {
  if (!code) return 'Request Failed'
  return ERROR_CODE_TITLES[code] ?? 'Request Failed'
}

export class ApiError extends Error {
  readonly status: number
  readonly code: ApiErrorCode | null
  readonly serverMessage?: string
  readonly details?: unknown

  constructor(
    status: number,
    code: ApiErrorCode | null,
    serverMessage?: string,
    details?: unknown,
  ) {
    super(serverMessage || getErrorTitle(code) || `HTTP ${status}`)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.serverMessage = serverMessage
    this.details = details
  }
}

function isKnownErrorCode(value: unknown): value is ApiErrorCode {
  return (
    typeof value === 'string' &&
    Object.values(ApiErrorCode).includes(value as ApiErrorCode)
  )
}

export function isFactoryConfigError(
  err: unknown,
): err is ApiError & { details: FactoryConfigErrorDetails } {
  return (
    err instanceof ApiError &&
    err.code === ApiErrorCode.INVALID_FACTORY_CONFIG &&
    typeof err.details === 'object' &&
    err.details !== null
  )
}

export function isOrderError(
  err: unknown,
): err is ApiError & { details: OrderErrorDetails } {
  return (
    err instanceof ApiError &&
    err.code === ApiErrorCode.INVALID_ORDER &&
    typeof err.details === 'object' &&
    err.details !== null
  )
}

export function isConstraintsError(
  err: unknown,
): err is ApiError & { details: ConstraintsErrorDetails } {
  return (
    err instanceof ApiError &&
    err.code === ApiErrorCode.INVALID_CONSTRAINTS &&
    typeof err.details === 'object' &&
    err.details !== null
  )
}

export function isSolverParamsError(
  err: unknown,
): err is ApiError & { details: SolverParamsErrorDetails } {
  return (
    err instanceof ApiError &&
    err.code === ApiErrorCode.INVALID_SOLVER_PARAMS &&
    typeof err.details === 'object' &&
    err.details !== null &&
    Array.isArray((err.details as SolverParamsErrorDetails).errors)
  )
}

export function toApiError(err: unknown, fallbackMessage: string): ApiError {
  if (err instanceof ApiError) return err
  if (err instanceof Error) return new ApiError(0, null, err.message)
  return new ApiError(0, null, fallbackMessage)
}

export async function parseApiError(res: Response): Promise<ApiError> {
  try {
    const body = (await res.json()) as Partial<ApiErrorResponse>
    if (body && isKnownErrorCode(body.error)) {
      return new ApiError(res.status, body.error, body.message, body.details)
    }
    if (body && typeof body.message === 'string') {
      return new ApiError(res.status, null, body.message, body.details)
    }
  } catch {
  }
  return new ApiError(res.status, null, `HTTP ${res.status} ${res.statusText}`.trim())
}
