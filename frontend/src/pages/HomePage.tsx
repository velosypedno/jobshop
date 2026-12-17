import { useEffect, useState, useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Box, Button, Chip, CircularProgress, Divider, Typography } from '@mui/material'
import ArrowForwardIcon from '@mui/icons-material/ArrowForward'
import AddIcon from '@mui/icons-material/Add'
import { PageCard } from '../components/common/CommonComponents'
import { ApiErrorAlert } from '../components/common/ApiErrorAlert'
import { fetchFactoryConfigs } from '../api/factoryConfigs'
import { fetchProblems } from '../api/problems'
import { fetchSolverBuilders, fetchSolvers } from '../api/solvers'
import { ApiError, toApiError } from '../api/errors'
import { getFamilyStyle } from '../components/solver/familyMeta'
import type { FactoryConfigItem, ProblemItem, SolverBuilderInfo, SolverItem } from '../types'

interface PipelineStep {
  title: string
  subtitle: string
  metric?: string
  status: 'active' | 'soon'
  to?: string
}

export function HomePage() {
  const navigate = useNavigate()
  const [configs, setConfigs] = useState<FactoryConfigItem[]>([])
  const [problems, setProblems] = useState<ProblemItem[]>([])
  const [solvers, setSolvers] = useState<SolverItem[]>([])
  const [builders, setBuilders] = useState<SolverBuilderInfo[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<ApiError | null>(null)

  useEffect(() => {
    Promise.all([
      fetchFactoryConfigs(),
      fetchProblems(),
      fetchSolvers(),
      fetchSolverBuilders(),
    ])
      .then(([configItems, problemItems, solverItems, builderItems]) => {
        setLoadError(null)
        setConfigs(configItems)
        setProblems(problemItems)
        setSolvers(solverItems)
        setBuilders(builderItems)
      })
      .catch((err) => setLoadError(toApiError(err, 'Failed to load workspace overview')))
      .finally(() => setLoading(false))
  }, [])

  const configNameById = useMemo(() => {
    const map: Record<string, string> = {}
    for (const c of configs) {
      if (c.name) map[c.id] = c.name
    }
    return map
  }, [configs])

  const validConfigsCount = configs.filter((c) => c.is_valid).length
  const invalidConfigsCount = configs.length - validConfigsCount

  const pipelineSteps: PipelineStep[] = [
    {
      title: 'Configurations',
      subtitle: 'DAG & Machines',
      metric: loading
        ? '…'
        : `${configs.length} total · ${validConfigsCount} valid${invalidConfigsCount > 0 ? ` · ${invalidConfigsCount} invalid` : ''}`,
      status: 'active',
      to: '/configs',
    },
    {
      title: 'Problems',
      subtitle: 'Orders & Jobs',
      metric: loading ? '…' : `${problems.length} created`,
      status: 'active',
      to: '/problems',
    },
    {
      title: 'Solvers',
      subtitle: 'Metaheuristics & Registry',
      metric: loading ? '…' : `${solvers.length} configured · ${builders.length} builders`,
      status: 'active',
      to: '/solvers',
    },
    { title: 'Solutions', subtitle: 'Schedules & Flows', status: 'soon' },
    { title: 'Dashboards', subtitle: 'KPIs & Analytics', status: 'soon' },
  ]

  const recentConfigs = configs.slice(0, 5)
  const recentProblems = problems.slice(0, 5)
  const recentSolvers = solvers.slice(0, 5)

  return (
    <PageCard>
      {/* Hero Header + Quick Actions */}
      <Box
        sx={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '16px',
        }}
      >
        <Box>
          <Typography variant="h4" sx={{ fontSize: '28px', fontWeight: 600, color: '#202124', margin: 0 }}>
            JobShop Control Center
          </Typography>
          <Typography variant="body2" sx={{ mt: '4px', color: '#5f6368', fontSize: '14px' }}>
            Configure DAG manufacturing topologies, generate scheduling problems, and monitor optimization pipelines.
          </Typography>
        </Box>

        <Box sx={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
          <Button
            component={Link}
            to="/configs/new"
            variant="outlined"
            startIcon={<AddIcon />}
            sx={{
              borderColor: '#1a73e8',
              color: '#1a73e8',
              textTransform: 'none',
              borderRadius: '6px',
              padding: '8px 16px',
              fontSize: '14px',
              fontWeight: 500,
              '&:hover': { borderColor: '#1557b0', backgroundColor: '#e8f0fe' },
            }}
          >
            New Config
          </Button>
          <Button
            component={Link}
            to="/solvers/new"
            variant="outlined"
            startIcon={<AddIcon />}
            sx={{
              borderColor: '#7627bb',
              color: '#7627bb',
              textTransform: 'none',
              borderRadius: '6px',
              padding: '8px 16px',
              fontSize: '14px',
              fontWeight: 500,
              '&:hover': { borderColor: '#5b1c94', backgroundColor: '#f3e8fd' },
            }}
          >
            New Solver
          </Button>
          <Button
            component={Link}
            to="/problems/new"
            variant="contained"
            startIcon={<AddIcon />}
            sx={{
              backgroundColor: '#2e7d32',
              '&:hover': { backgroundColor: '#1b5e20' },
              textTransform: 'none',
              borderRadius: '6px',
              padding: '8px 18px',
              fontSize: '14px',
              fontWeight: 500,
              boxShadow: 'none',
            }}
          >
            New Problem
          </Button>
        </Box>
      </Box>

      <Divider sx={{ borderColor: '#e0e0e0' }} />

      {loadError && <ApiErrorAlert error={loadError} onClose={() => setLoadError(null)} />}

      {/* Interactive Optimization Pipeline */}
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <Typography
          sx={{
            fontSize: '12px',
            fontWeight: 600,
            color: '#5f6368',
            textTransform: 'uppercase',
            letterSpacing: '0.7px',
          }}
        >
          Optimization Pipeline
        </Typography>

        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(5, 1fr)' },
            gap: '12px',
          }}
        >
          {pipelineSteps.map((step, idx) => {
            const isActive = step.status === 'active'
            return (
              <Box
                key={step.title}
                component={step.to ? Link : 'div'}
                to={step.to}
                sx={{
                  textDecoration: 'none',
                  padding: '14px 16px',
                  borderRadius: '8px',
                  border: isActive ? '1px solid #2e7d32' : '1px solid #e0e0e0',
                  backgroundColor: isActive ? '#f4fbf5' : '#fafafa',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: '6px',
                  transition: 'border-color 150ms ease, background-color 150ms ease, transform 150ms ease',
                  '&:hover': isActive
                    ? { backgroundColor: '#e8f5e9', transform: 'translateY(-1px)' }
                    : {},
                }}
              >
                <Box>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: '4px' }}>
                    <Typography sx={{ fontSize: '11px', fontWeight: 700, color: isActive ? '#2e7d32' : '#80868b' }}>
                      0{idx + 1}
                    </Typography>
                    <Chip
                      label={isActive ? 'Active' : 'Soon'}
                      size="small"
                      sx={{
                        height: '18px',
                        fontSize: '10px',
                        fontWeight: 600,
                        borderRadius: '4px',
                        backgroundColor: isActive ? '#e8f5e9' : '#f1f3f4',
                        color: isActive ? '#2e7d32' : '#80868b',
                        '& .MuiChip-label': { px: '6px' },
                      }}
                    />
                  </Box>
                  <Typography sx={{ fontSize: '15px', fontWeight: 600, color: isActive ? '#202124' : '#5f6368' }}>
                    {step.title}
                  </Typography>
                  <Typography sx={{ fontSize: '12px', color: '#80868b' }}>
                    {step.subtitle}
                  </Typography>
                </Box>

                {step.metric && (
                  <Typography
                    sx={{
                      fontSize: '12px',
                      fontWeight: 600,
                      color: '#2e7d32',
                      pt: '6px',
                      borderTop: '1px solid #d7eed9',
                    }}
                  >
                    {step.metric}
                  </Typography>
                )}
              </Box>
            )
          })}
        </Box>
      </Box>

      {/* 3-Column Recent Activity */}
      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: '32px' }}>
          <CircularProgress size={28} sx={{ color: '#2e7d32' }} />
        </Box>
      ) : (
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', lg: 'repeat(3, 1fr)' },
            gap: '20px',
            alignItems: 'start',
          }}
        >
          {/* Left: Recent Configurations */}
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <Typography
                sx={{
                  fontSize: '12px',
                  fontWeight: 600,
                  color: '#5f6368',
                  textTransform: 'uppercase',
                  letterSpacing: '0.7px',
                }}
              >
                Recent Factory Configurations
              </Typography>
              <Button
                component={Link}
                to="/configs"
                size="small"
                endIcon={<ArrowForwardIcon sx={{ fontSize: '15px' }} />}
                sx={{ textTransform: 'none', fontSize: '12px', color: '#1a73e8', fontWeight: 500 }}
              >
                View all
              </Button>
            </Box>

            {recentConfigs.length === 0 ? (
              <Box
                sx={{
                  p: '24px',
                  borderRadius: '8px',
                  border: '1px dashed #dadce0',
                  backgroundColor: '#f8f9fa',
                  textAlign: 'center',
                  color: '#5f6368',
                  fontSize: '13px',
                }}
              >
                No factory configurations yet.
              </Box>
            ) : (
              <Box
                sx={{
                  border: '1px solid #e0e0e0',
                  borderRadius: '8px',
                  overflow: 'hidden',
                  backgroundColor: '#ffffff',
                }}
              >
                {recentConfigs.map((cfg, idx) => (
                  <Box
                    key={cfg.id}
                    onClick={() => navigate(`/configs/${cfg.id}`)}
                    sx={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '10px',
                      px: '16px',
                      py: '12px',
                      cursor: 'pointer',
                      borderBottom: idx < recentConfigs.length - 1 ? '1px solid #f1f3f4' : 'none',
                      '&:hover': { backgroundColor: '#f8f9fa' },
                    }}
                  >
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                      <Typography
                        sx={{
                          fontSize: '13px',
                          fontWeight: 600,
                          color: '#202124',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {cfg.name || 'Unnamed'}
                      </Typography>
                      <Chip
                        label={cfg.is_valid ? 'Valid' : 'Invalid'}
                        size="small"
                        sx={{
                          height: '20px',
                          fontSize: '10px',
                          fontWeight: 600,
                          backgroundColor: cfg.is_valid ? '#e8f5e9' : '#fce8e6',
                          color: cfg.is_valid ? '#2e7d32' : '#c5221f',
                          borderRadius: '4px',
                        }}
                      />
                    </Box>
                    <Typography sx={{ fontSize: '11px', color: '#80868b', whiteSpace: 'nowrap' }}>
                      {new Date(cfg.created_at).toLocaleDateString()}
                    </Typography>
                  </Box>
                ))}
              </Box>
            )}
          </Box>

          {/* Right: Recent Problems */}
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <Typography
                sx={{
                  fontSize: '12px',
                  fontWeight: 600,
                  color: '#5f6368',
                  textTransform: 'uppercase',
                  letterSpacing: '0.7px',
                }}
              >
                Recent Problems
              </Typography>
              <Button
                component={Link}
                to="/problems"
                size="small"
                endIcon={<ArrowForwardIcon sx={{ fontSize: '15px' }} />}
                sx={{ textTransform: 'none', fontSize: '12px', color: '#1a73e8', fontWeight: 500 }}
              >
                View all
              </Button>
            </Box>

            {recentProblems.length === 0 ? (
              <Box
                sx={{
                  p: '24px',
                  borderRadius: '8px',
                  border: '1px dashed #dadce0',
                  backgroundColor: '#f8f9fa',
                  textAlign: 'center',
                  color: '#5f6368',
                  fontSize: '13px',
                }}
              >
                No problems created yet.
              </Box>
            ) : (
              <Box
                sx={{
                  border: '1px solid #e0e0e0',
                  borderRadius: '8px',
                  overflow: 'hidden',
                  backgroundColor: '#ffffff',
                }}
              >
                {recentProblems.map((prob, idx) => {
                  const jobsCount = prob.problem?.jobs?.length ?? 0
                  const configLabel =
                    configNameById[prob.factory_config_id] ||
                    `${prob.factory_config_id.slice(0, 8)}…`

                  return (
                    <Box
                      key={prob.id}
                      onClick={() => navigate(`/problems/${prob.id}`)}
                      sx={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '10px',
                        px: '16px',
                        py: '12px',
                        cursor: 'pointer',
                        borderBottom: idx < recentProblems.length - 1 ? '1px solid #f1f3f4' : 'none',
                        '&:hover': { backgroundColor: '#f8f9fa' },
                      }}
                    >
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                        <Typography
                          sx={{
                            fontSize: '13px',
                            fontWeight: 600,
                            color: '#202124',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {prob.name || `Problem ${prob.id.slice(0, 8)}…`}
                        </Typography>
                        <Chip
                          label={configLabel}
                          size="small"
                          sx={{
                            height: '20px',
                            fontSize: '10px',
                            fontWeight: 500,
                            backgroundColor: '#e8f0fe',
                            color: '#1a73e8',
                            borderRadius: '4px',
                          }}
                        />
                      </Box>
                      <Typography sx={{ fontSize: '11px', color: '#5f6368', whiteSpace: 'nowrap', fontWeight: 500 }}>
                        {jobsCount} jobs
                      </Typography>
                    </Box>
                  )
                })}
              </Box>
            )}
          </Box>

          {/* Column 3: Recent Solvers */}
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <Typography
                sx={{
                  fontSize: '12px',
                  fontWeight: 600,
                  color: '#5f6368',
                  textTransform: 'uppercase',
                  letterSpacing: '0.7px',
                }}
              >
                Recent Solvers
              </Typography>
              <Button
                component={Link}
                to="/solvers"
                size="small"
                endIcon={<ArrowForwardIcon sx={{ fontSize: '15px' }} />}
                sx={{ textTransform: 'none', fontSize: '12px', color: '#1a73e8', fontWeight: 500 }}
              >
                View all
              </Button>
            </Box>

            {recentSolvers.length === 0 ? (
              <Box
                sx={{
                  p: '24px',
                  borderRadius: '8px',
                  border: '1px dashed #dadce0',
                  backgroundColor: '#f8f9fa',
                  textAlign: 'center',
                  color: '#5f6368',
                  fontSize: '13px',
                }}
              >
                No solvers configured yet.
              </Box>
            ) : (
              <Box
                sx={{
                  border: '1px solid #e0e0e0',
                  borderRadius: '8px',
                  overflow: 'hidden',
                  backgroundColor: '#ffffff',
                }}
              >
                {recentSolvers.map((s, idx) => {
                  const famStyle = getFamilyStyle(s.family)
                  return (
                    <Box
                      key={s.id}
                      onClick={() => navigate(`/solvers/${s.id}`)}
                      sx={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '10px',
                        px: '16px',
                        py: '12px',
                        cursor: 'pointer',
                        borderBottom: idx < recentSolvers.length - 1 ? '1px solid #f1f3f4' : 'none',
                        '&:hover': { backgroundColor: '#f8f9fa' },
                      }}
                    >
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                        <Typography
                          sx={{
                            fontSize: '13px',
                            fontWeight: 600,
                            color: '#202124',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {s.name}
                        </Typography>
                        <Chip
                          label={famStyle.label}
                          size="small"
                          sx={{
                            height: '20px',
                            fontSize: '10px',
                            fontWeight: 600,
                            backgroundColor: famStyle.bg,
                            color: famStyle.color,
                            borderRadius: '4px',
                          }}
                        />
                      </Box>
                      <Typography sx={{ fontSize: '11px', fontFamily: 'monospace', color: '#80868b', whiteSpace: 'nowrap' }}>
                        v{s.version}
                      </Typography>
                    </Box>
                  )
                })}
              </Box>
            )}
          </Box>
        </Box>
      )}
    </PageCard>
  )
}
