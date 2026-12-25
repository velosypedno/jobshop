import { Box, Chip, Divider, IconButton, Typography } from '@mui/material'
import CloseIcon from '@mui/icons-material/Close'
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutlined'
import { ApiErrorCode, getErrorTitle, type ConstraintsErrorDetails } from '../../api/errors'

interface ConstraintsErrorPanelProps {
  details: ConstraintsErrorDetails
  onClose?: () => void
}

function IssueTag({ label }: { label: string }) {
  return (
    <Chip
      label={label}
      size="small"
      sx={{
        height: '22px',
        fontSize: '12px',
        backgroundColor: '#fce8e6',
        color: '#c5221f',
        border: '1px solid #f5c2c0',
        borderRadius: '4px',
        fontWeight: 500,
      }}
    />
  )
}

export function ConstraintsErrorPanel({ details, onClose }: ConstraintsErrorPanelProps) {
  const hasUnknownMachines = Boolean(details.unknown_machine_ids?.length)
  const hasPeriodErrors = Boolean(details.downtime_period_errors?.length)

  return (
    <Box
      role="alert"
      sx={{
        backgroundColor: '#fef7f6',
        border: '1px solid #f28b82',
        borderRadius: '8px',
        padding: '16px 20px',
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
      }}
    >
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <ErrorOutlineIcon sx={{ color: '#d93025', fontSize: '20px' }} />
          <Typography sx={{ fontSize: '15px', fontWeight: 600, color: '#a50e0e' }}>
            {getErrorTitle(ApiErrorCode.INVALID_CONSTRAINTS)}
          </Typography>
          <Chip
            label={ApiErrorCode.INVALID_CONSTRAINTS}
            size="small"
            sx={{
              height: '20px',
              fontSize: '11px',
              fontFamily: 'monospace',
              backgroundColor: '#fad2cf',
              color: '#a50e0e',
              fontWeight: 600,
              borderRadius: '4px',
            }}
          />
        </Box>
        {onClose && (
          <IconButton size="small" onClick={onClose} aria-label="Dismiss constraints errors">
            <CloseIcon sx={{ fontSize: '18px', color: '#5f6368' }} />
          </IconButton>
        )}
      </Box>

      <Divider sx={{ borderColor: '#f5c2c0' }} />

      {hasUnknownMachines && details.unknown_machine_ids && (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <Typography
            sx={{
              fontSize: '12px',
              fontWeight: 600,
              textTransform: 'uppercase',
              letterSpacing: '0.6px',
              color: '#a50e0e',
            }}
          >
            Unknown Machine IDs
          </Typography>
          <Box sx={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {details.unknown_machine_ids.map((id) => (
              <IssueTag key={id} label={`Machine #${id} does not exist in this factory config`} />
            ))}
          </Box>
        </Box>
      )}

      {hasPeriodErrors && details.downtime_period_errors && (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <Typography
            sx={{
              fontSize: '12px',
              fontWeight: 600,
              textTransform: 'uppercase',
              letterSpacing: '0.6px',
              color: '#a50e0e',
            }}
          >
            Invalid Downtime Windows
          </Typography>
          {details.downtime_period_errors.map((pe) => (
            <Box
              key={`${pe.machine_id}-${pe.index}`}
              sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}
            >
              <Typography sx={{ fontSize: '13px', fontWeight: 600, color: '#202124' }}>
                Machine #{pe.machine_id} (Window #{pe.index + 1}):
              </Typography>
              {pe.invalid_offset && (
                <IssueTag label={`Offset must be ≥ 0 (got ${pe.offset})`} />
              )}
              {pe.invalid_duration && (
                <IssueTag label={`Duration must be > 0 (got ${pe.duration})`} />
              )}
            </Box>
          ))}
        </Box>
      )}
    </Box>
  )
}
