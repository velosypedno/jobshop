import { useEffect, useState } from 'react'
import { Box, CircularProgress, Typography } from '@mui/material'
import { ApiErrorAlert } from '../components/common/ApiErrorAlert'
import { WorkspaceSearchBar } from '../components/home/WorkspaceSearchBar'
import { WorkspaceEntitiesCard } from '../components/home/WorkspaceEntitiesCard'
import { AttentionAndReadiness } from '../components/home/AttentionAndReadiness'
import { ActivityFeedCard } from '../components/home/ActivityFeedCard'
import { QuickActionsAndBreakdown } from '../components/home/QuickActionsAndBreakdown'
import { fetchFactoryConfigs } from '../api/factoryConfigs'
import { fetchProblems } from '../api/problems'
import { fetchSolverBuilders, fetchSolvers } from '../api/solvers'
import { fetchRunsPage } from '../api/runs'
import { fetchBatchesPage } from '../api/batches'
import { ApiError, toApiError } from '../api/errors'
import type {
  FactoryConfigItem,
  ProblemItem,
  SolverBuilderInfo,
  SolverItem,
} from '../types'

export function HomePage() {
  const [configs, setConfigs] = useState<FactoryConfigItem[]>([])
  const [problems, setProblems] = useState<ProblemItem[]>([])
  const [solvers, setSolvers] = useState<SolverItem[]>([])
  const [builders, setBuilders] = useState<SolverBuilderInfo[]>([])
  const [runsTotal, setRunsTotal] = useState(0)
  const [batchesTotal, setBatchesTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<ApiError | null>(null)

  useEffect(() => {
    Promise.all([
      fetchFactoryConfigs(),
      fetchProblems(),
      fetchSolvers(),
      fetchSolverBuilders(),
      fetchRunsPage({ limit: 1, offset: 0 }).catch(() => ({ items: [], total: 0, limit: 1, offset: 0 })),
      fetchBatchesPage({ limit: 1, offset: 0 }).catch(() => ({ items: [], total: 0, limit: 1, offset: 0 })),
    ])
      .then(([configItems, problemItems, solverItems, builderItems, runsPage, batchesPage]) => {
        setLoadError(null)
        setConfigs(configItems)
        setProblems(problemItems)
        setSolvers(solverItems)
        setBuilders(builderItems)
        setRunsTotal(runsPage.total)
        setBatchesTotal(batchesPage.total)
      })
      .catch((err) => setLoadError(toApiError(err, 'Failed to load workspace overview')))
      .finally(() => setLoading(false))
  }, [])

  const validConfigs = configs.filter((c) => c.is_valid).length
  const invalidConfigs = configs.length - validConfigs

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: '20px', width: '100%' }}>
      {/* Top Control Header + Quick Jump Search */}
      <Box
        sx={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: { xs: 'stretch', sm: 'center' },
          flexDirection: { xs: 'column', sm: 'row' },
          gap: '14px',
        }}
      >
        <Box>
          <Typography
            variant="h4"
            sx={{
              fontSize: '26px',
              fontWeight: 700,
              color: '#202124',
              letterSpacing: '-0.3px',
              lineHeight: 1.2,
            }}
          >
            JobShop Control Center
          </Typography>
          <Typography sx={{ mt: '4px', fontSize: '13px', color: '#5f6368' }}>
            Manage DAG manufacturing topologies, scheduling problems, and metaheuristic solvers.
          </Typography>
        </Box>

        <WorkspaceSearchBar />
      </Box>

      {loadError && <ApiErrorAlert error={loadError} onClose={() => setLoadError(null)} />}

      {/* Workspace Entities Overview */}
      <WorkspaceEntitiesCard
        loading={loading}
        totalConfigs={configs.length}
        validConfigs={validConfigs}
        invalidConfigs={invalidConfigs}
        problemsCount={problems.length}
        solversCount={solvers.length}
        buildersCount={builders.length}
        runsCount={runsTotal}
        batchesCount={batchesTotal}
      />

      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: '48px' }}>
          <CircularProgress size={30} sx={{ color: '#2e7d32' }} />
        </Box>
      ) : (
        <>
          {/* Contextual Readiness & Attention Banners */}
          <AttentionAndReadiness
            configs={configs}
            problems={problems}
            solvers={solvers}
          />

          {/* Asymmetric Bento Grid: Left Unified Activity Feed, Right Launchpad + Breakdown */}
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 7fr) minmax(0, 5fr)' },
              gap: '20px',
              alignItems: 'start',
            }}
          >
            <ActivityFeedCard
              configs={configs}
              problems={problems}
              solvers={solvers}
            />
            <QuickActionsAndBreakdown
              configs={configs}
              solvers={solvers}
              builders={builders}
            />
          </Box>
        </>
      )}
    </Box>
  )
}
