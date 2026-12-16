import { Alert, AlertTitle, Box, Chip, Typography } from '@mui/material'
import { ApiError, getErrorTitle } from '../../api/errors'

interface ApiErrorAlertProps {
  error: ApiError
  onClose?: () => void
}

export function ApiErrorAlert({ error, onClose }: ApiErrorAlertProps) {
  const title = getErrorTitle(error.code)
  const showDetailMessage = error.serverMessage && error.serverMessage !== title

  return (
    <Alert
      severity="error"
      onClose={onClose}
      sx={{
        borderRadius: '8px',
        border: '1px solid #f5c2c0',
        backgroundColor: '#fce8e6',
        color: '#202124',
        '& .MuiAlert-icon': { color: '#d93025' },
      }}
    >
      <AlertTitle sx={{ mb: showDetailMessage ? '4px' : 0, fontWeight: 600 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <span>{title}</span>
          {error.code && (
            <Chip
              label={error.code}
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
          )}
        </Box>
      </AlertTitle>
      {showDetailMessage && (
        <Typography variant="body2" sx={{ fontSize: '13px', color: '#3c4043', wordBreak: 'break-word' }}>
          {error.serverMessage}
        </Typography>
      )}
    </Alert>
  )
}
