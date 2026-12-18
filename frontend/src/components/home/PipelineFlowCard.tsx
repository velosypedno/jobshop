import { Fragment } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Box, Chip, IconButton, Tooltip, Typography } from '@mui/material'
import AddIcon from '@mui/icons-material/Add'
import ArrowForwardIcon from '@mui/icons-material/ArrowForward'
import PrecisionManufacturingIcon from '@mui/icons-material/PrecisionManufacturing'
import AssignmentIcon from '@mui/icons-material/Assignment'
import TuneIcon from '@mui/icons-material/Tune'
import AccountTreeIcon from '@mui/icons-material/AccountTree'
import InsightsIcon from '@mui/icons-material/Insights'

interface PipelineFlowCardProps {
  loading: boolean
  totalConfigs: number
  validConfigs: number
  invalidConfigs: number
  problemsCount: number
  solversCount: number
  buildersCount: number
  runsCount: number
  batchesCount: number
}

interface StageItem {
  num: string
  title: string
  subtitle: string
  metric?: string
  status: 'active' | 'soon'
  to?: string
  createTo?: string
  createLabel?: string
  accent: string
  icon: React.ReactNode
}

export function PipelineFlowCard({
  loading,
  totalConfigs,
  validConfigs,
  invalidConfigs,
  problemsCount,
  solversCount,
  buildersCount,
  runsCount,
  batchesCount,
}: PipelineFlowCardProps) {
  const navigate = useNavigate()

  const stages: StageItem[] = [
    {
      num: '01',
      title: 'Configurations',
      subtitle: 'DAGs & Machines',
      metric: loading
        ? '…'
        : `${validConfigs}/${totalConfigs} valid${invalidConfigs > 0 ? ` · ${invalidConfigs} err` : ''}`,
      status: 'active',
      to: '/configs',
      createTo: '/configs/new',
      createLabel: 'New Configuration',
      accent: '#2e7d32',
      icon: <PrecisionManufacturingIcon sx={{ fontSize: '18px' }} />,
    },
    {
      num: '02',
      title: 'Problems',
      subtitle: 'Orders & Job Sets',
      metric: loading ? '…' : `${problemsCount} created`,
      status: 'active',
      to: '/problems',
      createTo: '/problems/new',
      createLabel: 'New Problem',
      accent: '#1a73e8',
      icon: <AssignmentIcon sx={{ fontSize: '18px' }} />,
    },
    {
      num: '03',
      title: 'Solvers',
      subtitle: 'Presets & Registry',
      metric: loading ? '…' : `${solversCount} saved · ${buildersCount} builders`,
      status: 'active',
      to: '/solvers',
      createTo: '/solvers/new',
      createLabel: 'New Solver',
      accent: '#7627bb',
      icon: <TuneIcon sx={{ fontSize: '18px' }} />,
    },
    {
      num: '04',
      title: 'Runs & Solutions',
      subtitle: 'Batches & Schedules',
      metric: loading ? '…' : `${runsCount} runs · ${batchesCount} batches`,
      status: 'active',
      to: '/runs',
      createTo: '/runs/new',
      createLabel: 'Launch Run / Batch',
      accent: '#00796b',
      icon: <AccountTreeIcon sx={{ fontSize: '18px' }} />,
    },
    {
      num: '05',
      title: 'Analytics',
      subtitle: 'Benchmarks & KPIs',
      status: 'soon',
      accent: '#80868b',
      icon: <InsightsIcon sx={{ fontSize: '18px' }} />,
    },
  ]

  return (
    <Box
      sx={{
        backgroundColor: '#ffffff',
        border: '1px solid #e0e0e0',
        borderRadius: '14px',
        p: { xs: '18px', md: '20px 24px' },
        boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
        display: 'flex',
        flexDirection: 'column',
        gap: '14px',
      }}
    >
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Typography
            sx={{
              fontSize: '12px',
              fontWeight: 700,
              color: '#3c4043',
              textTransform: 'uppercase',
              letterSpacing: '0.7px',
            }}
          >
            Optimization Pipeline
          </Typography>
          <Chip
            label="4 of 5 stages live"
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
        <Typography sx={{ fontSize: '12px', color: '#80868b' }}>
          Click any active stage to open or use + to create directly
        </Typography>
      </Box>

      <Box
        sx={{
          display: 'flex',
          flexDirection: { xs: 'column', lg: 'row' },
          alignItems: { xs: 'stretch', lg: 'stretch' },
          gap: '8px',
        }}
      >
        {stages.map((stage, idx) => {
          const isActive = stage.status === 'active'
          return (
            <Fragment key={stage.num}>
              <Box
                component={stage.to ? Link : 'div'}
                to={stage.to}
                sx={{
                  flex: 1,
                  minWidth: 0,
                  textDecoration: 'none',
                  p: '14px 16px',
                  borderRadius: '10px',
                  border: isActive ? '1px solid #e0e0e0' : '1px dashed #dadce0',
                  borderTop: isActive ? `3px solid ${stage.accent}` : '1px dashed #dadce0',
                  backgroundColor: isActive ? '#ffffff' : '#fafafa',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: '10px',
                  transition: 'transform 150ms ease, box-shadow 150ms ease, border-color 150ms ease',
                  '&:hover': isActive
                    ? {
                        transform: 'translateY(-2px)',
                        boxShadow: '0 4px 12px rgba(0,0,0,0.06)',
                        borderColor: stage.accent,
                      }
                    : {},
                }}
              >
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Box
                      sx={{
                        width: '28px',
                        height: '28px',
                        borderRadius: '7px',
                        backgroundColor: isActive ? `${stage.accent}14` : '#f1f3f4',
                        color: stage.accent,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {stage.icon}
                    </Box>
                    <Typography sx={{ fontSize: '11px', fontWeight: 700, color: '#80868b', fontFamily: 'monospace' }}>
                      {stage.num}
                    </Typography>
                  </Box>

                  {isActive && stage.createTo ? (
                    <Tooltip title={stage.createLabel}>
                      <IconButton
                        size="small"
                        onClick={(e) => {
                          e.preventDefault()
                          e.stopPropagation()
                          navigate(stage.createTo!)
                        }}
                        sx={{
                          width: '26px',
                          height: '26px',
                          borderRadius: '6px',
                          backgroundColor: '#f1f3f4',
                          color: '#3c4043',
                          '&:hover': { backgroundColor: stage.accent, color: '#ffffff' },
                        }}
                      >
                        <AddIcon sx={{ fontSize: '16px' }} />
                      </IconButton>
                    </Tooltip>
                  ) : (
                    <Chip
                      label="Soon"
                      size="small"
                      sx={{
                        height: '18px',
                        fontSize: '10px',
                        fontWeight: 600,
                        backgroundColor: '#f1f3f4',
                        color: '#80868b',
                        borderRadius: '4px',
                        '& .MuiChip-label': { px: '6px' },
                      }}
                    />
                  )}
                </Box>

                <Box>
                  <Typography sx={{ fontSize: '15px', fontWeight: 600, color: isActive ? '#202124' : '#80868b' }}>
                    {stage.title}
                  </Typography>
                  <Typography sx={{ fontSize: '12px', color: '#80868b' }}>
                    {stage.subtitle}
                  </Typography>
                </Box>

                {stage.metric && (
                  <Typography
                    sx={{
                      fontSize: '12px',
                      fontWeight: 600,
                      color: stage.accent,
                      pt: '8px',
                      borderTop: '1px solid #f1f3f4',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {stage.metric}
                  </Typography>
                )}
              </Box>

              {idx < stages.length - 1 && (
                <Box
                  sx={{
                    display: { xs: 'none', lg: 'flex' },
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: idx < 3 ? '#9aa0a6' : '#dadce0',
                    flexShrink: 0,
                  }}
                >
                  <ArrowForwardIcon sx={{ fontSize: '16px' }} />
                </Box>
              )}
            </Fragment>
          )
        })}
      </Box>
    </Box>
  )
}
