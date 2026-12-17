import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { Box, Typography } from '@mui/material'
import PrecisionManufacturingIcon from '@mui/icons-material/PrecisionManufacturing'
import AssignmentIcon from '@mui/icons-material/Assignment'
import TuneIcon from '@mui/icons-material/Tune'
import LibraryBooksIcon from '@mui/icons-material/LibraryBooks'
import type { FactoryConfigItem, SolverBuilderInfo, SolverItem } from '../../types'
import { getFamilyStyle } from '../solver/familyMeta'

interface QuickActionsAndBreakdownProps {
  configs: FactoryConfigItem[]
  solvers: SolverItem[]
  builders: SolverBuilderInfo[]
}

export function QuickActionsAndBreakdown({
  configs,
  solvers,
  builders,
}: QuickActionsAndBreakdownProps) {
  const validConfigs = configs.filter((c) => c.is_valid).length
  const validRatio = configs.length > 0 ? Math.round((validConfigs / configs.length) * 100) : 0

  const solverFamilyCounts = useMemo(() => {
    const counts: Record<string, number> = {}
    for (const s of solvers) {
      counts[s.family] = (counts[s.family] || 0) + 1
    }
    return Object.entries(counts).sort((a, b) => b[1] - a[1])
  }, [solvers])

  const activeBuildersCount = builders.filter((b) => !b.deprecated).length

  const quickActions = [
    {
      title: 'New Config',
      subtitle: 'Upload or edit DAG JSON',
      to: '/configs/new',
      color: '#2e7d32',
      bg: '#e8f5e9',
      icon: <PrecisionManufacturingIcon sx={{ fontSize: '20px' }} />,
    },
    {
      title: 'New Problem',
      subtitle: 'Build order from config',
      to: '/problems/new',
      color: '#1a73e8',
      bg: '#e8f0fe',
      icon: <AssignmentIcon sx={{ fontSize: '20px' }} />,
    },
    {
      title: 'New Solver',
      subtitle: 'Tune hyperparameters',
      to: '/solvers/new',
      color: '#7627bb',
      bg: '#f3e8fd',
      icon: <TuneIcon sx={{ fontSize: '20px' }} />,
    },
    {
      title: 'Builder Registry',
      subtitle: `${activeBuildersCount} active algorithms`,
      to: '/solvers?tab=registry',
      color: '#3c4043',
      bg: '#f1f3f4',
      icon: <LibraryBooksIcon sx={{ fontSize: '20px' }} />,
    },
  ]

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {/* Quick Actions 2x2 Launchpad */}
      <Box
        sx={{
          backgroundColor: '#ffffff',
          border: '1px solid #e0e0e0',
          borderRadius: '14px',
          p: '20px',
          boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
        }}
      >
        <Typography
          sx={{
            fontSize: '12px',
            fontWeight: 700,
            color: '#3c4043',
            textTransform: 'uppercase',
            letterSpacing: '0.7px',
          }}
        >
          Quick Actions
        </Typography>

        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '10px' }}>
          {quickActions.map((act) => (
            <Box
              key={act.title}
              component={Link}
              to={act.to}
              sx={{
                textDecoration: 'none',
                p: '14px',
                borderRadius: '10px',
                border: '1px solid #e8eaed',
                backgroundColor: '#fafafa',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
                transition: 'border-color 150ms ease, background-color 150ms ease, transform 150ms ease',
                '&:hover': {
                  borderColor: act.color,
                  backgroundColor: '#ffffff',
                  transform: 'translateY(-1px)',
                  boxShadow: '0 3px 10px rgba(0,0,0,0.05)',
                },
              }}
            >
              <Box
                sx={{
                  width: '34px',
                  height: '34px',
                  borderRadius: '8px',
                  backgroundColor: act.bg,
                  color: act.color,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {act.icon}
              </Box>
              <Box>
                <Typography sx={{ fontSize: '13px', fontWeight: 600, color: '#202124' }}>
                  {act.title}
                </Typography>
                <Typography sx={{ fontSize: '11px', color: '#5f6368', lineHeight: 1.3 }}>
                  {act.subtitle}
                </Typography>
              </Box>
            </Box>
          ))}
        </Box>
      </Box>

      {/* Workspace Breakdown Card */}
      <Box
        sx={{
          backgroundColor: '#ffffff',
          border: '1px solid #e0e0e0',
          borderRadius: '14px',
          p: '20px',
          boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
          display: 'flex',
          flexDirection: 'column',
          gap: '16px',
        }}
      >
        <Typography
          sx={{
            fontSize: '12px',
            fontWeight: 700,
            color: '#3c4043',
            textTransform: 'uppercase',
            letterSpacing: '0.7px',
          }}
        >
          Workspace Breakdown
        </Typography>

        {/* Factory Config Validity Bar */}
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Typography sx={{ fontSize: '13px', fontWeight: 600, color: '#202124' }}>
              Configuration Health
            </Typography>
            <Typography sx={{ fontSize: '12px', color: '#5f6368', fontFamily: 'monospace' }}>
              {configs.length === 0 ? '0 configs' : `${validConfigs}/${configs.length} valid (${validRatio}%)`}
            </Typography>
          </Box>
          <Box
            sx={{
              height: '8px',
              borderRadius: '999px',
              backgroundColor: configs.length === 0 ? '#f1f3f4' : '#fce8e6',
              overflow: 'hidden',
            }}
          >
            <Box
              sx={{
                width: `${validRatio}%`,
                height: '100%',
                backgroundColor: '#2e7d32',
                borderRadius: '999px',
                transition: 'width 300ms ease',
              }}
            />
          </Box>
        </Box>

        {/* Solvers by Family Distribution */}
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Typography sx={{ fontSize: '13px', fontWeight: 600, color: '#202124' }}>
              Solvers by Family
            </Typography>
            <Typography sx={{ fontSize: '12px', color: '#5f6368', fontFamily: 'monospace' }}>
              {solvers.length} total
            </Typography>
          </Box>

          {solverFamilyCounts.length === 0 ? (
            <Typography sx={{ fontSize: '12px', color: '#80868b' }}>
              No solvers configured yet.
            </Typography>
          ) : (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {solverFamilyCounts.map(([family, count]) => {
                const famStyle = getFamilyStyle(family)
                const pct = Math.round((count / solvers.length) * 100)
                return (
                  <Box key={family} sx={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Typography sx={{ fontSize: '12px', fontWeight: 500, color: '#3c4043' }}>
                        {famStyle.label}
                      </Typography>
                      <Typography sx={{ fontSize: '11px', fontFamily: 'monospace', color: '#5f6368' }}>
                        {count} ({pct}%)
                      </Typography>
                    </Box>
                    <Box
                      sx={{
                        height: '6px',
                        borderRadius: '999px',
                        backgroundColor: famStyle.bg,
                        overflow: 'hidden',
                      }}
                    >
                      <Box
                        sx={{
                          width: `${pct}%`,
                          height: '100%',
                          backgroundColor: famStyle.color,
                          borderRadius: '999px',
                        }}
                      />
                    </Box>
                  </Box>
                )
              })}
            </Box>
          )}
        </Box>
      </Box>
    </Box>
  )
}
