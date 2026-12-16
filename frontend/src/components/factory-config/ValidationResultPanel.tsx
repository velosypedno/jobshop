import { Alert, AlertTitle, Box, Chip, CircularProgress, Typography } from '@mui/material'
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlined'
import { ApiError } from '../../api/errors'
import type { ValidateFactoryConfigResponse } from '../../types'
import { ApiErrorAlert } from '../common/ApiErrorAlert'
import { FactoryConfigErrorPanel } from './FactoryConfigErrorPanel'

interface ValidationResultPanelProps {
  validating: boolean
  stale: boolean
  result: ValidateFactoryConfigResponse | null
  apiError: ApiError | null
  onDismissApiError: () => void
}

export function ValidationResultPanel({
  validating,
  stale,
  result,
  apiError,
  onDismissApiError,
}: ValidationResultPanelProps) {
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <Typography
          sx={{
            fontSize: '13px',
            fontWeight: 600,
            color: '#5f6368',
            textTransform: 'uppercase',
            letterSpacing: '0.6px',
          }}
        >
          Validation Result
        </Typography>
        {stale && (
          <Chip
            label="Edited — re-validate"
            size="small"
            sx={{
              height: '20px',
              fontSize: '11px',
              backgroundColor: '#fef7e0',
              color: '#b06000',
              borderRadius: '4px',
              fontWeight: 500,
            }}
          />
        )}
      </Box>

      {validating && (
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            padding: '20px',
            borderRadius: '8px',
            border: '1px solid #e0e0e0',
            backgroundColor: '#f8f9fa',
          }}
        >
          <CircularProgress size={20} sx={{ color: '#1a73e8' }} />
          <Typography sx={{ fontSize: '13px', color: '#5f6368' }}>
            Running full topology &amp; domain validation…
          </Typography>
        </Box>
      )}

      {!validating && apiError && (
        <ApiErrorAlert error={apiError} onClose={onDismissApiError} />
      )}

      {!validating && result && result.is_valid && (
        <Alert
          severity="success"
          icon={<CheckCircleOutlineIcon />}
          sx={{
            borderRadius: '8px',
            border: '1px solid #a8dab5',
            backgroundColor: '#e8f5e9',
            color: '#1e4620',
          }}
        >
          <AlertTitle sx={{ fontWeight: 600 }}>Configuration is valid</AlertTitle>
          All machines, operations, edges, and DAG topologies passed validation.
        </Alert>
      )}

      {!validating && result && !result.is_valid && result.validation_error && (
        <FactoryConfigErrorPanel details={result.validation_error} />
      )}

      {!validating && !apiError && !result && (
        <Box
          sx={{
            padding: '24px',
            borderRadius: '8px',
            border: '1px dashed #dadce0',
            backgroundColor: '#f8f9fa',
            color: '#5f6368',
            fontSize: '13px',
            lineHeight: 1.5,
          }}
        >
          Click <strong>Validate</strong> to run full server-side parsing (machines, operations,
          edges, and Tarjan SCC cycle detection) and render the annotated graph preview.
        </Box>
      )}
    </Box>
  )
}
