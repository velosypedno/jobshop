import { Box } from '@mui/material'

interface SolverParamsChipsProps {
  params?: Record<string, unknown> | null
}

function formatParamValue(value: unknown): string {
  if (value === null) return 'null'
  if (value === undefined) return '—'
  if (typeof value === 'boolean') return value ? 'true' : 'false'
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return String(value)
    return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(6)))
  }
  if (typeof value === 'string') return value
  try {
    return JSON.stringify(value)
  } catch {
    return String(value)
  }
}

export function SolverParamsChips({ params }: SolverParamsChipsProps) {
  if (!params) return null
  const entries = Object.entries(params).sort(([a], [b]) => a.localeCompare(b))
  if (entries.length === 0) return null

  return (
    <Box
      sx={{
        display: 'flex',
        flexWrap: 'wrap',
        gap: '4px',
        mt: '4px',
      }}
    >
      {entries.map(([key, value]) => (
        <Box
          key={key}
          component="span"
          sx={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '2px',
            px: '6px',
            py: '1px',
            borderRadius: '4px',
            backgroundColor: '#f1f3f4',
            border: '1px solid #e0e3e7',
            fontFamily: 'monospace',
            fontSize: '10.5px',
            lineHeight: 1.45,
            color: '#5f6368',
            whiteSpace: 'nowrap',
          }}
        >
          <span>{key}=</span>
          <Box component="span" sx={{ color: '#202124', fontWeight: 600 }}>
            {formatParamValue(value)}
          </Box>
        </Box>
      ))}
    </Box>
  )
}
