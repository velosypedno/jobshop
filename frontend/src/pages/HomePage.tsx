import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Box, Button, Chip, CircularProgress, Divider, Typography } from '@mui/material'
import ArrowForwardIcon from '@mui/icons-material/ArrowForward'
import AddIcon from '@mui/icons-material/Add'
import { PageCard } from '../components/common/CommonComponents'
import { ApiErrorAlert } from '../components/common/ApiErrorAlert'
import { fetchFactoryConfigs } from '../api/factoryConfigs'
import { ApiError, toApiError } from '../api/errors'
import type { FactoryConfigItem } from '../types'

interface PipelineStep {
  title: string
  subtitle: string
  status: 'active' | 'soon'
  to?: string
}

const PIPELINE_STEPS: PipelineStep[] = [
  { title: 'Configurations', subtitle: 'DAG & Machines', status: 'active', to: '/configs' },
  { title: 'Problems', subtitle: 'Orders & Constraints', status: 'active', to: '/problems' },
  { title: 'Strategies', subtitle: 'Metaheuristics', status: 'soon' },
  { title: 'Solutions', subtitle: 'Schedules & Flows', status: 'soon' },
  { title: 'Dashboards', subtitle: 'KPIs & Analytics', status: 'soon' },
]

function StatCard({
  label,
  value,
  accentColor,
  bgColor,
}: {
  label: string
  value: number
  accentColor: string
  bgColor: string
}) {
  return (
    <Box
      sx={{
        backgroundColor: bgColor,
        border: `1px solid ${accentColor}30`,
        borderRadius: '8px',
        padding: '18px 20px',
        display: 'flex',
        flexDirection: 'column',
        gap: '4px',
      }}
    >
      <Typography sx={{ fontSize: '12px', fontWeight: 600, color: '#5f6368', textTransform: 'uppercase', letterSpacing: '0.6px' }}>
        {label}
      </Typography>
      <Typography sx={{ fontSize: '28px', fontWeight: 700, color: accentColor, lineHeight: 1.2 }}>
        {value}
      </Typography>
    </Box>
  )
}

export function HomePage() {
  const navigate = useNavigate()
  const [configs, setConfigs] = useState<FactoryConfigItem[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<ApiError | null>(null)

  useEffect(() => {
    fetchFactoryConfigs()
      .then((items) => {
        setLoadError(null)
        setConfigs(items)
      })
      .catch((err) => setLoadError(toApiError(err, 'Failed to load workspace overview')))
      .finally(() => setLoading(false))
  }, [])

  const totalCount = configs.length
  const validCount = configs.filter((c) => c.is_valid).length
  const invalidCount = totalCount - validCount
  const recentConfigs = configs.slice(0, 5)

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
            Workspace Overview
          </Typography>
          <Typography variant="body2" sx={{ mt: '4px', color: '#5f6368', fontSize: '14px' }}>
            Manage DAG factory configurations, inspect validation topologies, and prepare scheduling runs.
          </Typography>
        </Box>

        <Box sx={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
          <Button
            component={Link}
            to="/configs"
            variant="outlined"
            sx={{
              borderColor: '#dadce0',
              color: '#3c4043',
              textTransform: 'none',
              borderRadius: '6px',
              padding: '8px 16px',
              fontSize: '14px',
              fontWeight: 500,
              '&:hover': { borderColor: '#2e7d32', backgroundColor: '#f8f9fa' },
            }}
          >
            Open Configurations
          </Button>
          <Button
            component={Link}
            to="/configs/new"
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
            New in Editor
          </Button>
        </Box>
      </Box>

      <Divider sx={{ borderColor: '#e0e0e0' }} />

      {loadError && <ApiErrorAlert error={loadError} onClose={() => setLoadError(null)} />}

      {/* Live KPI Stats */}
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' }, gap: '16px' }}>
        <StatCard label="Total Configurations" value={totalCount} accentColor="#1a73e8" bgColor="#f8faff" />
        <StatCard label="Valid Configurations" value={validCount} accentColor="#2e7d32" bgColor="#f4fbf5" />
        <StatCard label="Invalid Drafts" value={invalidCount} accentColor="#c5221f" bgColor="#fef7f6" />
      </Box>

      {/* Recent Configurations */}
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Typography
            sx={{
              fontSize: '13px',
              fontWeight: 600,
              color: '#5f6368',
              textTransform: 'uppercase',
              letterSpacing: '0.7px',
            }}
          >
            Recent Configurations
          </Typography>
          <Button
            component={Link}
            to="/configs"
            size="small"
            endIcon={<ArrowForwardIcon sx={{ fontSize: '16px' }} />}
            sx={{ textTransform: 'none', fontSize: '13px', color: '#1a73e8', fontWeight: 500 }}
          >
            View all
          </Button>
        </Box>

        {loading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: '28px' }}>
            <CircularProgress size={28} sx={{ color: '#2e7d32' }} />
          </Box>
        ) : recentConfigs.length === 0 ? (
          <Box
            sx={{
              padding: '28px',
              borderRadius: '8px',
              border: '1px dashed #dadce0',
              backgroundColor: '#f8f9fa',
              textAlign: 'center',
              color: '#5f6368',
              fontSize: '14px',
            }}
          >
            No configurations yet. Upload a JSON file or create one in the editor to get started.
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
                  flexWrap: 'wrap',
                  gap: '12px',
                  px: '18px',
                  py: '14px',
                  cursor: 'pointer',
                  borderBottom: idx < recentConfigs.length - 1 ? '1px solid #f1f3f4' : 'none',
                  transition: 'background-color 150ms ease',
                  '&:hover': { backgroundColor: '#f8f9fa' },
                }}
              >
                <Box sx={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                  <Typography sx={{ fontSize: '14px', fontWeight: 600, color: '#202124' }}>
                    {cfg.name || 'Unnamed'}
                  </Typography>
                  <Chip
                    label={cfg.is_valid ? 'Valid' : 'Invalid'}
                    size="small"
                    sx={{
                      height: '22px',
                      fontSize: '11px',
                      fontWeight: 600,
                      backgroundColor: cfg.is_valid ? '#e8f5e9' : '#fce8e6',
                      color: cfg.is_valid ? '#2e7d32' : '#c5221f',
                      borderRadius: '4px',
                    }}
                  />
                  <Chip
                    label={cfg.version}
                    size="small"
                    sx={{
                      height: '22px',
                      fontSize: '11px',
                      backgroundColor: '#f1f3f4',
                      color: '#5f6368',
                      borderRadius: '4px',
                    }}
                  />
                </Box>

                <Box sx={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <Typography sx={{ fontSize: '12px', color: '#5f6368' }}>
                    {new Date(cfg.created_at).toLocaleString()}
                  </Typography>
                  <Button
                    size="small"
                    variant="contained"
                    onClick={(e) => {
                      e.stopPropagation()
                      navigate(`/configs/new?parent=${cfg.id}`)
                    }}
                    sx={{
                      backgroundColor: '#e8f0fe',
                      color: '#1a73e8',
                      textTransform: 'none',
                      fontSize: '12px',
                      fontWeight: 500,
                      borderRadius: '4px',
                      boxShadow: 'none',
                      px: '10px',
                      py: '4px',
                      minWidth: 'auto',
                      '&:hover': { backgroundColor: '#d2e3fc', boxShadow: 'none' },
                    }}
                  >
                    Derive
                  </Button>
                </Box>
              </Box>
            ))}
          </Box>
        )}
      </Box>

      {/* Optimization Pipeline Strip */}
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <Typography
          sx={{
            fontSize: '13px',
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
          {PIPELINE_STEPS.map((step, idx) => {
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
                  gap: '6px',
                  transition: 'border-color 150ms ease, background-color 150ms ease',
                  '&:hover': isActive ? { backgroundColor: '#e8f5e9' } : {},
                }}
              >
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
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
                <Typography sx={{ fontSize: '14px', fontWeight: 600, color: isActive ? '#202124' : '#5f6368' }}>
                  {step.title}
                </Typography>
                <Typography sx={{ fontSize: '12px', color: '#80868b' }}>
                  {step.subtitle}
                </Typography>
              </Box>
            )
          })}
        </Box>
      </Box>
    </PageCard>
  )
}
