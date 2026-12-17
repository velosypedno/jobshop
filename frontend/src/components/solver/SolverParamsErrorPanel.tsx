import { Box, Chip, Typography } from '@mui/material'
import ErrorOutlinedIcon from '@mui/icons-material/ErrorOutlined'
import type { SolverParamsErrorDetails } from '../../api/errors'

interface SolverParamsErrorPanelProps {
  details: SolverParamsErrorDetails
}

export function SolverParamsErrorPanel({ details }: SolverParamsErrorPanelProps) {
  if (!details.errors || details.errors.length === 0) {
    return null
  }

  return (
    <Box
      sx={{
        borderRadius: '8px',
        border: '1px solid #f5c2c0',
        backgroundColor: '#fce8e6',
        p: '14px 16px',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <ErrorOutlinedIcon sx={{ fontSize: '18px', color: '#d93025' }} />
        <Typography sx={{ fontSize: '14px', fontWeight: 600, color: '#a50e0e' }}>
          Hyperparameter Validation Errors ({details.errors.length})
        </Typography>
      </Box>

      <Box sx={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
        {details.errors.map((err, idx) => (
          <Box
            key={`${err.field ?? 'root'}-${err.code}-${idx}`}
            sx={{
              display: 'flex',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '8px',
              backgroundColor: '#ffffff',
              border: '1px solid #f6aea9',
              borderRadius: '6px',
              px: '10px',
              py: '7px',
            }}
          >
            {err.field && (
              <Chip
                label={err.field}
                size="small"
                sx={{
                  height: '20px',
                  fontSize: '11px',
                  fontFamily: 'monospace',
                  fontWeight: 600,
                  backgroundColor: '#fce8e6',
                  color: '#a50e0e',
                  borderRadius: '4px',
                }}
              />
            )}
            <Chip
              label={err.code}
              size="small"
              sx={{
                height: '20px',
                fontSize: '10px',
                fontFamily: 'monospace',
                fontWeight: 600,
                backgroundColor: '#f1f3f4',
                color: '#5f6368',
                borderRadius: '4px',
              }}
            />
            <Typography sx={{ fontSize: '13px', color: '#202124' }}>
              {err.message}
            </Typography>
          </Box>
        ))}
      </Box>
    </Box>
  )
}
