import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Box,
  Button,
  CircularProgress,
  InputAdornment,
  MenuItem,
  Select,
  Tab,
  TablePagination,
  Tabs,
  TextField,
} from '@mui/material'
import PlayArrowIcon from '@mui/icons-material/PlayArrow'
import SearchIcon from '@mui/icons-material/Search'
import LayersIcon from '@mui/icons-material/Layers'
import AccountTreeIcon from '@mui/icons-material/AccountTree'
import { ConfirmModal, PageHeader, PageShell, SectionCard } from '../../components/common/CommonComponents'
import { ApiErrorAlert } from '../../components/common/ApiErrorAlert'
import { useToast } from '../../components/common/ToastContext'
import { RunsTable } from '../../components/run/RunsTable'
import { BatchesTable } from '../../components/run/BatchesTable'
import {
  LivePollingIndicator,
  isBatchActive,
  isRunActive,
} from '../../components/run/StatusChips'
import { deleteRun, fetchRunsPage } from '../../api/runs'
import { deleteBatch, fetchBatchesPage } from '../../api/batches'
import { fetchProblems } from '../../api/problems'
import { fetchSolvers } from '../../api/solvers'
import { ApiError, toApiError } from '../../api/errors'
import {
  RunStatus,
  type BatchItem,
  type ProblemItem,
  type RunItem,
  type SolverItem,
} from '../../types'

export function ListPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const { showToast } = useToast()

  const activeTab = searchParams.get('tab') === 'batches' ? 'batches' : 'runs'

  // Runs state
  const [runs, setRuns] = useState<RunItem[]>([])
  const [runsTotal, setRunsTotal] = useState(0)
  const [runsPage, setRunsPage] = useState(0)
  const [runsPerPage, setRunsPerPage] = useState(20)
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [loadingRuns, setLoadingRuns] = useState(true)

  // Batches state
  const [batches, setBatches] = useState<BatchItem[]>([])
  const [batchesTotal, setBatchesTotal] = useState(0)
  const [batchesPage, setBatchesPage] = useState(0)
  const [batchesPerPage, setBatchesPerPage] = useState(20)
  const [batchQuery, setBatchQuery] = useState('')
  const [debouncedBatchQuery, setDebouncedBatchQuery] = useState('')
  const [loadingBatches, setLoadingBatches] = useState(true)

  // Lookup maps for human-readable names
  const [problems, setProblems] = useState<ProblemItem[]>([])
  const [solvers, setSolvers] = useState<SolverItem[]>([])

  const [error, setError] = useState<ApiError | null>(null)
  const [deleteRunTarget, setDeleteRunTarget] = useState<RunItem | null>(null)
  const [deleteBatchTarget, setDeleteBatchTarget] = useState<BatchItem | null>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedBatchQuery(batchQuery)
      setBatchesPage(0)
    }, 300)
    return () => window.clearTimeout(timer)
  }, [batchQuery])

  useEffect(() => {
    Promise.all([
      fetchProblems().catch(() => [] as ProblemItem[]),
      fetchSolvers().catch(() => [] as SolverItem[]),
    ]).then(([probs, sols]) => {
      setProblems(probs)
      setSolvers(sols)
    })
  }, [])

  const loadRuns = useCallback(
    async (silent = false) => {
      if (!silent) setLoadingRuns(true)
      try {
        const res = await fetchRunsPage({
          status: statusFilter,
          limit: runsPerPage,
          offset: runsPage * runsPerPage,
        })
        setRuns(res.items)
        setRunsTotal(res.total)
        setError(null)
      } catch (err) {
        if (!silent) setError(toApiError(err, 'Failed to load runs'))
      } finally {
        if (!silent) setLoadingRuns(false)
      }
    },
    [statusFilter, runsPerPage, runsPage],
  )

  const loadBatches = useCallback(
    async (silent = false) => {
      if (!silent) setLoadingBatches(true)
      try {
        const res = await fetchBatchesPage({
          q: debouncedBatchQuery,
          limit: batchesPerPage,
          offset: batchesPage * batchesPerPage,
        })
        setBatches(res.items)
        setBatchesTotal(res.total)
        setError(null)
      } catch (err) {
        if (!silent) setError(toApiError(err, 'Failed to load batches'))
      } finally {
        if (!silent) setLoadingBatches(false)
      }
    },
    [debouncedBatchQuery, batchesPerPage, batchesPage],
  )

  useEffect(() => {
    loadRuns()
  }, [loadRuns])

  useEffect(() => {
    loadBatches()
  }, [loadBatches])

  const hasActiveItems = useMemo(() => {
    if (activeTab === 'runs') {
      return runs.some((r) => isRunActive(r.status))
    }
    return batches.some((b) => isBatchActive(b.status))
  }, [activeTab, runs, batches])

  // Smart 5-second polling while any item is pending or running
  useEffect(() => {
    if (!hasActiveItems) return
    const timer = window.setInterval(() => {
      if (activeTab === 'runs') {
        loadRuns(true)
      } else {
        loadBatches(true)
      }
    }, 5000)
    return () => window.clearInterval(timer)
  }, [hasActiveItems, activeTab, loadRuns, loadBatches])

  const problemNameById = useMemo(() => {
    const map: Record<string, string> = {}
    for (const p of problems) {
      if (p.name) map[p.id] = p.name
    }
    return map
  }, [problems])

  const solverById = useMemo(() => {
    const map: Record<string, SolverItem> = {}
    for (const s of solvers) map[s.id] = s
    return map
  }, [solvers])

  const batchNameById = useMemo(() => {
    const map: Record<string, string> = {}
    for (const b of batches) map[b.id] = b.name
    return map
  }, [batches])

  const handleTabChange = (_: React.SyntheticEvent, next: 'runs' | 'batches') => {
    if (next === 'batches') {
      setSearchParams({ tab: 'batches' }, { replace: true })
    } else {
      setSearchParams({}, { replace: true })
    }
  }

  const handleDeleteRun = async () => {
    if (!deleteRunTarget) return
    const target = deleteRunTarget
    setDeleteRunTarget(null)
    try {
      await deleteRun(target.id)
      await loadRuns()
      await loadBatches(true)
      showToast('Run deleted', 'success')
    } catch (err) {
      setError(toApiError(err, 'Failed to delete run'))
    }
  }

  const handleDeleteBatch = async () => {
    if (!deleteBatchTarget) return
    const target = deleteBatchTarget
    setDeleteBatchTarget(null)
    try {
      await deleteBatch(target.id)
      await loadBatches()
      await loadRuns(true)
      showToast(`Batch "${target.name}" deleted`, 'success')
    } catch (err) {
      setError(toApiError(err, 'Failed to delete batch'))
    }
  }

  return (
    <PageShell>
      <PageHeader
        title="Runs & Solutions"
        subtitle="Launch single runs or N×M experiment batches and inspect generated schedules."
        action={
          <Box sx={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <LivePollingIndicator
              active={hasActiveItems}
              onRefresh={() => {
                loadRuns()
                loadBatches()
              }}
            />
            <Button
              component={Link}
              to={activeTab === 'batches' ? '/runs/new?mode=batch' : '/runs/new'}
              variant="contained"
              startIcon={<PlayArrowIcon />}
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
              Launch Run / Batch
            </Button>
          </Box>
        }
      />

      {error && <ApiErrorAlert error={error} onClose={() => setError(null)} />}

      <SectionCard>
        <Box sx={{ borderBottom: '1px solid #e0e0e0' }}>
          <Tabs
            value={activeTab}
            onChange={handleTabChange}
            sx={{
              '& .MuiTabs-indicator': { backgroundColor: '#2e7d32' },
              '& .MuiTab-root': {
                textTransform: 'none',
                fontWeight: 600,
                fontSize: '14px',
                color: '#5f6368',
                minHeight: '44px',
                '&.Mui-selected': { color: '#2e7d32' },
              },
            }}
          >
            <Tab
              value="runs"
              icon={<AccountTreeIcon sx={{ fontSize: '18px' }} />}
              iconPosition="start"
              label={`Runs (${runsTotal})`}
            />
            <Tab
              value="batches"
              icon={<LayersIcon sx={{ fontSize: '18px' }} />}
              iconPosition="start"
              label={`Batches (${batchesTotal})`}
            />
          </Tabs>
        </Box>

        {activeTab === 'runs' ? (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
              <Select
                size="small"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value)
                  setRunsPage(0)
                }}
                sx={{ minWidth: '180px', backgroundColor: '#ffffff', fontSize: '13px' }}
              >
                <MenuItem value="all">All Statuses</MenuItem>
                <MenuItem value={RunStatus.PENDING}>Pending</MenuItem>
                <MenuItem value={RunStatus.RUNNING}>Running</MenuItem>
                <MenuItem value={RunStatus.COMPLETED}>Completed</MenuItem>
                <MenuItem value={RunStatus.FAILED}>Failed</MenuItem>
              </Select>
            </Box>

            {loadingRuns ? (
              <Box sx={{ display: 'flex', justifyContent: 'center', py: '48px' }}>
                <CircularProgress size={32} sx={{ color: '#2e7d32' }} />
              </Box>
            ) : (
              <RunsTable
                runs={runs}
                problemNameById={problemNameById}
                solverById={solverById}
                batchNameById={batchNameById}
                emptyMessage={
                  statusFilter !== 'all'
                    ? `No runs with status "${statusFilter}".`
                    : 'No runs executed yet. Click "Launch Run / Batch" to start solving a problem.'
                }
                onDelete={setDeleteRunTarget}
              />
            )}

            {runsTotal > 0 && (
              <TablePagination
                component="div"
                count={runsTotal}
                page={runsPage}
                onPageChange={(_, next) => setRunsPage(next)}
                rowsPerPage={runsPerPage}
                onRowsPerPageChange={(e) => {
                  setRunsPerPage(parseInt(e.target.value, 10))
                  setRunsPage(0)
                }}
                rowsPerPageOptions={[10, 20, 50]}
              />
            )}
          </Box>
        ) : (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <TextField
              size="small"
              placeholder="Search batches by name, description, or ID..."
              value={batchQuery}
              onChange={(e) => setBatchQuery(e.target.value)}
              sx={{ maxWidth: '420px', backgroundColor: '#ffffff' }}
              slotProps={{
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchIcon sx={{ fontSize: '18px', color: '#80868b' }} />
                    </InputAdornment>
                  ),
                },
              }}
            />

            {loadingBatches ? (
              <Box sx={{ display: 'flex', justifyContent: 'center', py: '48px' }}>
                <CircularProgress size={32} sx={{ color: '#2e7d32' }} />
              </Box>
            ) : (
              <BatchesTable
                batches={batches}
                emptyMessage={
                  debouncedBatchQuery
                    ? 'No batches match your search query.'
                    : 'No batches created yet. Launch a matrix batch to compare multiple solvers across problems.'
                }
                onDelete={setDeleteBatchTarget}
              />
            )}

            {batchesTotal > 0 && (
              <TablePagination
                component="div"
                count={batchesTotal}
                page={batchesPage}
                onPageChange={(_, next) => setBatchesPage(next)}
                rowsPerPage={batchesPerPage}
                onRowsPerPageChange={(e) => {
                  setBatchesPerPage(parseInt(e.target.value, 10))
                  setBatchesPage(0)
                }}
                rowsPerPageOptions={[10, 20, 50]}
              />
            )}
          </Box>
        )}
      </SectionCard>

      {deleteRunTarget && (
        <ConfirmModal
          title="Delete Run"
          message={`Delete run ${deleteRunTarget.id.slice(0, 8)}… and its solutions? This cannot be undone.`}
          confirmLabel="Delete"
          onConfirm={handleDeleteRun}
          onCancel={() => setDeleteRunTarget(null)}
        />
      )}

      {deleteBatchTarget && (
        <ConfirmModal
          title="Delete Batch"
          message={`Delete batch "${deleteBatchTarget.name}" along with all ${deleteBatchTarget.counts.total} runs and solutions? This cannot be undone.`}
          confirmLabel="Delete"
          onConfirm={handleDeleteBatch}
          onCancel={() => setDeleteBatchTarget(null)}
        />
      )}
    </PageShell>
  )
}
