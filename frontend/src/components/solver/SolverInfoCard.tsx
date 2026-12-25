import { Link } from 'react-router-dom'
import { Box, Button, Chip, Typography } from '@mui/material'
import OpenInNewIcon from '@mui/icons-material/OpenInNew'
import { SectionCard } from '../common/CommonComponents'
import { getFamilyStyle } from './familyMeta'
import type { SolverItem } from '../../types'

interface SolverInfoCardProps {
  solver: SolverItem | null
  solverId: string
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

export function SolverInfoCard({ solver, solverId }: SolverInfoCardProps) {
  const famStyle = solver ? getFamilyStyle(solver.family) : null
  const paramEntries = solver?.params
    ? Object.entries(solver.params).sort(([a], [b]) => a.localeCompare(b))
    : []

  return (
    <SectionCard
      title="Solver Configuration"
      subtitle="Algorithm identity, notes, and exact hyperparameters used for execution."
      action={
        <Button
          component={Link}
          to={`/solvers/${solverId}`}
          variant="outlined"
          size="small"
          endIcon={<OpenInNewIcon sx={{ fontSize: '14px !important' }} />}
          sx={{
            textTransform: 'none',
            fontSize: '12px',
            borderColor: '#dadce0',
            color: '#3c4043',
            borderRadius: '6px',
            '&:hover': { borderColor: '#2e7d32', color: '#2e7d32', backgroundColor: '#f1f8f2' },
          }}
        >
          Open Solver
        </Button>
      }
    >
      {!solver ? (
        <Typography sx={{ fontSize: '13px', color: '#5f6368', fontFamily: 'monospace' }}>
          Loading solver {solverId}…
        </Typography>
      ) : (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {/* Identity row */}
          <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <Typography
              component={Link}
              to={`/solvers/${solver.id}`}
              sx={{
                fontSize: '15px',
                fontWeight: 700,
                color: '#202124',
                textDecoration: 'none',
                '&:hover': { color: '#2e7d32', textDecoration: 'underline' },
              }}
            >
              {solver.name}
            </Typography>
            {famStyle && (
              <Chip
                size="small"
                label={famStyle.label}
                sx={{
                  height: '22px',
                  fontSize: '11px',
                  fontWeight: 600,
                  backgroundColor: famStyle.bg,
                  color: famStyle.color,
                  borderRadius: '5px',
                }}
              />
            )}
            <Chip
              size="small"
              label={`subtype: ${solver.subtype}`}
              sx={{
                height: '22px',
                fontSize: '11px',
                fontFamily: 'monospace',
                backgroundColor: '#f1f3f4',
                color: '#3c4043',
                borderRadius: '5px',
              }}
            />
            <Chip
              size="small"
              label={`v${solver.version}`}
              sx={{
                height: '22px',
                fontSize: '11px',
                fontFamily: 'monospace',
                backgroundColor: '#f8f9fa',
                color: '#5f6368',
                border: '1px solid #e0e3e7',
                borderRadius: '5px',
              }}
            />
            {solver.is_deprecated && (
              <Chip
                size="small"
                label="Deprecated"
                sx={{
                  height: '22px',
                  fontSize: '11px',
                  fontWeight: 600,
                  backgroundColor: '#fef7e0',
                  color: '#b06000',
                  borderRadius: '5px',
                }}
              />
            )}
            {!solver.is_available && (
              <Chip
                size="small"
                label="Builder Unavailable"
                sx={{
                  height: '22px',
                  fontSize: '11px',
                  fontWeight: 600,
                  backgroundColor: '#fce8e6',
                  color: '#c5221f',
                  borderRadius: '5px',
                }}
              />
            )}
          </Box>

          {/* Description */}
          {solver.description && (
            <Box
              sx={{
                px: '12px',
                py: '8px',
                borderRadius: '6px',
                backgroundColor: '#f8f9fa',
                border: '1px solid #e8eaed',
              }}
            >
              <Typography sx={{ fontSize: '13px', color: '#3c4043', whiteSpace: 'pre-wrap' }}>
                {solver.description}
              </Typography>
            </Box>
          )}

          {/* Hyperparameters */}
          <Box>
            <Typography
              sx={{
                fontSize: '11px',
                fontWeight: 700,
                color: '#5f6368',
                textTransform: 'uppercase',
                letterSpacing: '0.5px',
                mb: '8px',
              }}
            >
              Hyperparameters ({paramEntries.length})
            </Typography>
            {paramEntries.length === 0 ? (
              <Typography sx={{ fontSize: '12.5px', color: '#80868b', fontStyle: 'italic' }}>
                No hyperparameters (parameterless solver).
              </Typography>
            ) : (
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(185px, 1fr))',
                  gap: '8px',
                }}
              >
                {paramEntries.map(([key, value]) => (
                  <Box
                    key={key}
                    sx={{
                      px: '12px',
                      py: '8px',
                      borderRadius: '6px',
                      backgroundColor: '#f8f9fa',
                      border: '1px solid #e0e3e7',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '2px',
                    }}
                  >
                    <Typography
                      sx={{
                        fontSize: '11px',
                        fontFamily: 'monospace',
                        color: '#5f6368',
                        wordBreak: 'break-word',
                      }}
                    >
                      {key}
                    </Typography>
                    <Typography
                      sx={{
                        fontSize: '14px',
                        fontWeight: 700,
                        fontFamily: 'monospace',
                        color: '#202124',
                        wordBreak: 'break-word',
                      }}
                    >
                      {formatParamValue(value)}
                    </Typography>
                  </Box>
                ))}
              </Box>
            )}
          </Box>
        </Box>
      )}
    </SectionCard>
  )
}
