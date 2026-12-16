import { Box, Chip, Divider, IconButton, Typography } from '@mui/material'
import CloseIcon from '@mui/icons-material/Close'
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutlined'
import { ApiErrorCode, getErrorTitle, type OrderErrorDetails } from '../../api/errors'

interface OrderErrorPanelProps {
  details: OrderErrorDetails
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

export function OrderErrorPanel({ details, onClose }: OrderErrorPanelProps) {
  const hasDuplicates = Boolean(details.duplicate_job_template_ids?.length)
  const hasEntryErrors = Boolean(details.entry_errors?.length)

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
            {getErrorTitle(ApiErrorCode.INVALID_ORDER)}
          </Typography>
          <Chip
            label={ApiErrorCode.INVALID_ORDER}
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
          <IconButton size="small" onClick={onClose} aria-label="Dismiss order errors">
            <CloseIcon sx={{ fontSize: '18px', color: '#5f6368' }} />
          </IconButton>
        )}
      </Box>

      <Divider sx={{ borderColor: '#f5c2c0' }} />

      {details.empty_order && (
        <Box sx={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <IssueTag label="Order is empty — add at least one job template with amount > 0" />
        </Box>
      )}

      {hasDuplicates && details.duplicate_job_template_ids && (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          <Typography
            sx={{
              fontSize: '12px',
              fontWeight: 600,
              textTransform: 'uppercase',
              letterSpacing: '0.6px',
              color: '#a50e0e',
            }}
          >
            Duplicate Job Template IDs
          </Typography>
          {details.duplicate_job_template_ids.map((dup) => (
            <Typography key={dup.job_template_id} sx={{ fontSize: '13px', color: '#202124' }}>
              <strong>Job Template #{dup.job_template_id}</strong> appears multiple times at
              indices [{dup.indices.join(', ')}]
            </Typography>
          ))}
        </Box>
      )}

      {hasEntryErrors && details.entry_errors && (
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
            Order Entry Errors
          </Typography>
          {details.entry_errors.map((entry) => (
            <Box
              key={`${entry.index}-${entry.job_template_id}`}
              sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}
            >
              <Typography sx={{ fontSize: '13px', fontWeight: 600, color: '#202124' }}>
                Entry #{entry.index} (Template ID {entry.job_template_id}):
              </Typography>
              {entry.unknown_job_template && (
                <IssueTag label={`Unknown job template ID ${entry.job_template_id}`} />
              )}
              {entry.invalid_amount && <IssueTag label={`Invalid amount (${entry.amount})`} />}
            </Box>
          ))}
        </Box>
      )}
    </Box>
  )
}
