import { Link } from 'react-router-dom'
import { Box, Button, Chip, Typography } from '@mui/material'
import CheckCircleOutlinedIcon from '@mui/icons-material/CheckCircleOutlined'
import RadioButtonUncheckedIcon from '@mui/icons-material/RadioButtonUnchecked'
import WarningAmberIcon from '@mui/icons-material/WarningAmber'
import ArrowForwardIcon from '@mui/icons-material/ArrowForward'
import type { FactoryConfigItem, ProblemItem, SolverItem } from '../../types'

interface AttentionAndReadinessProps {
  configs: FactoryConfigItem[]
  problems: ProblemItem[]
  solvers: SolverItem[]
}

export function AttentionAndReadiness({
  configs,
  problems,
  solvers,
}: AttentionAndReadinessProps) {
  const invalidConfigs = configs.filter((c) => !c.is_valid)
  const problematicSolvers = solvers.filter((s) => !s.is_available || s.is_deprecated)

  const hasValidConfig = configs.some((c) => c.is_valid)
  const hasProblem = problems.length > 0
  const hasActiveSolver = solvers.some((s) => s.is_available && !s.is_deprecated)
  const isWorkspaceReady = hasValidConfig && hasProblem && hasActiveSolver

  const hasAttentionItems = invalidConfigs.length > 0 || problematicSolvers.length > 0

  if (!hasAttentionItems && isWorkspaceReady) {
    return null
  }

  const readinessSteps = [
    {
      done: hasValidConfig,
      label: 'Create a valid Factory Config',
      to: '/configs/new',
      cta: 'New Config',
    },
    {
      done: hasProblem,
      label: 'Generate a Scheduling Problem',
      to: '/problems/new',
      cta: 'New Problem',
    },
    {
      done: hasActiveSolver,
      label: 'Configure an active Solver',
      to: '/solvers/new',
      cta: 'New Solver',
    },
  ]

  const completedCount = readinessSteps.filter((s) => s.done).length

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      {/* Contextual Workspace Readiness Checklist (only while incomplete) */}
      {!isWorkspaceReady && (
        <Box
          sx={{
            backgroundColor: '#ffffff',
            border: '1px solid #d7eed9',
            borderLeft: '4px solid #2e7d32',
            borderRadius: '12px',
            p: '16px 20px',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
          }}
        >
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
            <Typography sx={{ fontSize: '14px', fontWeight: 600, color: '#202124' }}>
              Workspace Readiness
            </Typography>
            <Chip
              label={`${completedCount} / 3 complete`}
              size="small"
              sx={{
                height: '20px',
                fontSize: '11px',
                fontWeight: 600,
                backgroundColor: '#e8f5e9',
                color: '#2e7d32',
                borderRadius: '6px',
              }}
            />
          </Box>

          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' },
              gap: '10px',
            }}
          >
            {readinessSteps.map((step) => (
              <Box
                key={step.label}
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '8px',
                  p: '10px 12px',
                  borderRadius: '8px',
                  backgroundColor: step.done ? '#f4fbf5' : '#f8f9fa',
                  border: step.done ? '1px solid #c8e6c9' : '1px solid #e0e0e0',
                }}
              >
                <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                  {step.done ? (
                    <CheckCircleOutlinedIcon sx={{ fontSize: '18px', color: '#2e7d32', flexShrink: 0 }} />
                  ) : (
                    <RadioButtonUncheckedIcon sx={{ fontSize: '18px', color: '#9aa0a6', flexShrink: 0 }} />
                  )}
                  <Typography
                    sx={{
                      fontSize: '13px',
                      fontWeight: step.done ? 500 : 600,
                      color: step.done ? '#5f6368' : '#202124',
                      textDecoration: step.done ? 'line-through' : 'none',
                    }}
                  >
                    {step.label}
                  </Typography>
                </Box>
                {!step.done && (
                  <Button
                    component={Link}
                    to={step.to}
                    size="small"
                    endIcon={<ArrowForwardIcon sx={{ fontSize: '14px' }} />}
                    sx={{
                      textTransform: 'none',
                      fontSize: '12px',
                      fontWeight: 600,
                      color: '#2e7d32',
                      whiteSpace: 'nowrap',
                      flexShrink: 0,
                    }}
                  >
                    {step.cta}
                  </Button>
                )}
              </Box>
            ))}
          </Box>
        </Box>
      )}

      {/* Needs Attention Alerts (only when real issues exist) */}
      {hasAttentionItems && (
        <Box
          sx={{
            backgroundColor: '#fffbf0',
            border: '1px solid #fde293',
            borderLeft: '4px solid #f29900',
            borderRadius: '12px',
            p: '14px 18px',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <WarningAmberIcon sx={{ fontSize: '20px', color: '#b06000' }} />
            <Typography sx={{ fontSize: '13px', fontWeight: 600, color: '#202124' }}>
              Needs Attention:
            </Typography>

            {invalidConfigs.length > 0 && (
              <Chip
                component={Link}
                to={invalidConfigs.length === 1 ? `/configs/${invalidConfigs[0].id}` : '/configs'}
                clickable
                label={`${invalidConfigs.length} invalid factory ${invalidConfigs.length === 1 ? 'config' : 'configs'}`}
                size="small"
                sx={{
                  height: '24px',
                  fontSize: '12px',
                  fontWeight: 600,
                  backgroundColor: '#fce8e6',
                  color: '#c5221f',
                  borderRadius: '6px',
                  textDecoration: 'none',
                }}
              />
            )}

            {problematicSolvers.length > 0 && (
              <Chip
                component={Link}
                to={problematicSolvers.length === 1 ? `/solvers/${problematicSolvers[0].id}` : '/solvers'}
                clickable
                label={`${problematicSolvers.length} deprecated/unavailable ${problematicSolvers.length === 1 ? 'solver' : 'solvers'}`}
                size="small"
                sx={{
                  height: '24px',
                  fontSize: '12px',
                  fontWeight: 600,
                  backgroundColor: '#fef7e0',
                  color: '#b06000',
                  border: '1px solid #fde293',
                  borderRadius: '6px',
                  textDecoration: 'none',
                }}
              />
            )}
          </Box>
        </Box>
      )}
    </Box>
  )
}
