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
import AccountTreeIcon from '@mui/icons-material/AccountTree'
import AssessmentOutlinedIcon from '@mui/icons-material/AssessmentOutlined'
import LayersIcon from '@mui/icons-material/Layers'
import PlayArrowIcon from '@mui/icons-material/PlayArrow'
import SearchIcon from '@mui/icons-material/Search'
import { ConfirmModal, PageHeader, PageShell, SectionCard } from '../../components/common/CommonComponents'
import { ApiErrorAlert } from '../../components/common/ApiErrorAlert'
import { useToast } from '../../components/common/ToastContext'
import { BatchesTable } from '../../components/run/BatchesTable'
import { RunSetsTable } from '../../components/run/RunSetsTable'
import { RunsTable } from '../../components/run/RunsTable'
import {
  LivePollingIndicator,
  isAggregateActive,
  isBatchActive,
  isRunActive,
} from '../../components/run/StatusChips'
import { deleteBatch, fetchBatchesPage } from '../../api/batches'
import { deleteRunSet, fetchRunSetsPage } from '../../api/runSets'
import { deleteRun, fetchRunsPage } from '../../api/runs'
import { fetchProblems } from '../../api/problems'
import { fetchSolvers } from '../../api/solvers'
import { ApiError, toApiError } from '../../api/errors'
import {
  RunStatus,
  type BatchItem,
  type ProblemItem,
  type RunItem,
  type RunSetItem,
  type SolverItem,
} from '../../types'

type ListTab = 'run-sets' | 'batches' | 'runs'

export function ListPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const { showToast } = useToast()

  const rawTab = searchParams.get('tab')
  const activeTab: ListTab =
    rawTab === 'batches' ? 'batches' : rawTab === 'runs' ? 'runs' : 'run-sets'

  // Run Sets state
  const [runSets, setRunSets] = useState<RunSetItem[]>([])
  const [runSetsTotal, setRunSetsTotal] = useState<number | null>(null)
  const [runSetsPage, setRunSetsPage] = useState(0)
  const [runSetsPerPage, setRunSetsPerPage] = useState(20)
  const [runSetQuery, setRunSetQuery] = useState('')
  const [debouncedRunSetQuery, setDebouncedRunSetQuery] = useState('')
  const [runSetScope, setRunSetScope] = useState<'all' | 'standalone' | 'batched'>('all')
  const [loadingRunSets, setLoadingRunSets] = useState(false)

  // Batches state
  const [batches, setBatches] = useState<BatchItem[]>([])
  const [batchesTotal, setBatchesTotal] = useState<number | null>(null)
  const [batchesPage, setBatchesPage] = useState(0)
  const [batchesPerPage, setBatchesPerPage] = useState(20)
  const [batchQuery, setBatchQuery] = useState('')
  const [debouncedBatchQuery, setDebouncedBatchQuery] = useState('')
  const [loadingBatches, setLoadingBatches] = useState(false)

  // All Runs state
  const [runs, setRuns] = useState<RunItem[]>([])
  const [runsTotal, setRunsTotal] = useState<number | null>(null)
  const [runsPage, setRunsPage] = useState(0)
  const [runsPerPage, setRunsPerPage] = useState(20)
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [loadingRuns, setLoadingRuns] = useState(false)

  // Lookup maps
  const [problems, setProblems] = useState<ProblemItem[]>([])
  const [solvers, setSolvers] = useState<SolverItem[]>([])

  const [error, setError] = useState<ApiError | null>(null)
  const [deleteRunSetTarget, setDeleteRunSetTarget] = useState<RunSetItem | null>(null)
  const [deleteBatchTarget, setDeleteBatchTarget] = useState<BatchItem | null>(null)
  const [deleteRunTarget, setDeleteRunTarget] = useState<RunItem | null>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedRunSetQuery(runSetQuery)
      setRunSetsPage(0)
    }, 300)
    return () => window.clearTimeout(timer)
  }, [runSetQuery])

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

  const loadRunSets = useCallback(
    async (silent = false) => {
      if (!silent) setLoadingRunSets(true)
      try {
        const res = await fetchRunSetsPage({
          q: debouncedRunSetQuery,
          standalone:
            runSetScope === 'standalone'
              ? true
              : runSetScope === 'batched'
                ? false
                : undefined,
          limit: runSetsPerPage,
          offset: runSetsPage * runSetsPerPage,
        })
        setRunSets(res.items)
        setRunSetsTotal(res.total)
        setError(null)
      } catch (err) {
        if (!silent) setError(toApiError(err, 'Failed to load run sets'))
      } finally {
        if (!silent) setLoadingRunSets(false)
      }
    },
    [debouncedRunSetQuery, runSetScope, runSetsPerPage, runSetsPage],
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

  useEffect(() => {
    if (activeTab === 'run-sets') {
      loadRunSets()
    }
  }, [activeTab, loadRunSets])

  useEffect(() => {
    if (activeTab === 'batches') {
      loadBatches()
    }
  }, [activeTab, loadBatches])

  useEffect(() => {
    if (activeTab === 'runs') {
      loadRuns()
    }
  }, [activeTab, loadRuns])

  const hasActiveItems = useMemo(() => {
    if (activeTab === 'run-sets') return runSets.some((rs) => isAggregateActive(rs.status))
    if (activeTab === 'batches') return batches.some((b) => isBatchActive(b.status))
    return runs.some((r) => isRunActive(r.status))
  }, [activeTab, runSets, batches, runs])

  useEffect(() => {
    if (!hasActiveItems) return
    const timer = window.setInterval(() => {
      if (activeTab === 'run-sets') loadRunSets(true)
      else if (activeTab === 'batches') loadBatches(true)
      else loadRuns(true)
    }, 5000)
    return () => window.clearInterval(timer)
  }, [hasActiveItems, activeTab, loadRunSets, loadBatches, loadRuns])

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

  const handleTabChange = (_: React.SyntheticEvent, next: ListTab) => {
    if (next === 'run-sets') {
      setSearchParams({}, { replace: true })
    } else {
      setSearchParams({ tab: next }, { replace: true })
    }
  }

  const handleDeleteRunSet = async () => {
    if (!deleteRunSetTarget) return
    const target = deleteRunSetTarget
    setDeleteRunSetTarget(null)
    try {
      await deleteRunSet(target.id)
      await loadRunSets()
      showToast('Run set deleted', 'success')
    } catch (err) {
      setError(toApiError(err, 'Failed to delete run set'))
    }
  }

  const handleDeleteBatch = async () => {
    if (!deleteBatchTarget) return
    const target = deleteBatchTarget
    setDeleteBatchTarget(null)
    try {
      await deleteBatch(target.id)
      await loadBatches()
      showToast(`Batch "${target.name}" deleted`, 'success')
    } catch (err) {
      setError(toApiError(err, 'Failed to delete batch'))
    }
  }

  const handleDeleteRun = async () => {
    if (!deleteRunTarget) return
    const target = deleteRunTarget
    setDeleteRunTarget(null)
    try {
      await deleteRun(target.id)
      await loadRuns()
      showToast('Run deleted', 'success')
    } catch (err) {
      setError(toApiError(err, 'Failed to delete run'))
    }
  }

  return (
    <PageShell>
      <PageHeader
        title="Runs & Solutions"
        subtitle="Launch single/repeated Run Sets or N×M experiment Batches and inspect statistical results."
        action={
          <Box sx={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <LivePollingIndicator
              active={hasActiveItems}
              onRefresh={() => {
                if (activeTab === 'run-sets') loadRunSets()
                else if (activeTab === 'batches') loadBatches()
                else loadRuns()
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
              Launch Run Set / Batch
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
              value="run-sets"
              icon={<AssessmentOutlinedIcon sx={{ fontSize: '18px' }} />}
              iconPosition="start"
              label={runSetsTotal !== null ? `Run Sets (${runSetsTotal})` : 'Run Sets'}
            />
            <Tab
              value="batches"
              icon={<LayersIcon sx={{ fontSize: '18px' }} />}
              iconPosition="start"
              label={batchesTotal !== null ? `Batches (${batchesTotal})` : 'Batches'}
            />
            <Tab
              value="runs"
              icon={<AccountTreeIcon sx={{ fontSize: '18px' }} />}
              iconPosition="start"
              label={runsTotal !== null ? `All Runs (${runsTotal})` : 'All Runs'}
            />
          </Tabs>
        </Box>

        {activeTab === 'run-sets' ? (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
              <TextField
                size="small"
                placeholder="Search run sets by name, description, or ID..."
                value={runSetQuery}
                onChange={(e) => setRunSetQuery(e.target.value)}
                sx={{ flex: 1, minWidth: '240px', maxWidth: '420px', backgroundColor: '#ffffff' }}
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
              <Select
                size="small"
                value={runSetScope}
                onChange={(e) => {
                  setRunSetScope(e.target.value as 'all' | 'standalone' | 'batched')
                  setRunSetsPage(0)
                }}
                sx={{ minWidth: '180px', backgroundColor: '#ffffff', fontSize: '13px' }}
              >
                <MenuItem value="all">All Run Sets</MenuItem>
                <MenuItem value="standalone">Standalone Only</MenuItem>
                <MenuItem value="batched">Inside Batches</MenuItem>
              </Select>
            </Box>

            {loadingRunSets ? (
              <Box sx={{ display: 'flex', justifyContent: 'center', py: '48px' }}>
                <CircularProgress size={32} sx={{ color: '#2e7d32' }} />
              </Box>
            ) : (
              <RunSetsTable
                runSets={runSets}
                problemNameById={problemNameById}
                solverById={solverById}
                batchNameById={batchNameById}
                emptyMessage={
                  debouncedRunSetQuery || runSetScope !== 'all'
                    ? 'No run sets match your filters.'
                    : 'No run sets launched yet. Click "Launch Run Set / Batch" to start solving.'
                }
                onDelete={setDeleteRunSetTarget}
              />
            )}

            {(runSetsTotal ?? 0) > 0 && (
              <TablePagination
                component="div"
                count={runSetsTotal ?? 0}
                page={runSetsPage}
                onPageChange={(_, next) => setRunSetsPage(next)}
                rowsPerPage={runSetsPerPage}
                onRowsPerPageChange={(e) => {
                  setRunSetsPerPage(parseInt(e.target.value, 10))
                  setRunSetsPage(0)
                }}
                rowsPerPageOptions={[10, 20, 50]}
              />
            )}
          </Box>
        ) : activeTab === 'batches' ? (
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

            {(batchesTotal ?? 0) > 0 && (
              <TablePagination
                component="div"
                count={batchesTotal ?? 0}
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
        ) : (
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
                    : 'No runs executed yet.'
                }
                onDelete={setDeleteRunTarget}
              />
            )}

            {(runsTotal ?? 0) > 0 && (
              <TablePagination
                component="div"
                count={runsTotal ?? 0}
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
        )}
      </SectionCard>

      {deleteRunSetTarget && (
        <ConfirmModal
          title="Delete Run Set"
          message={`Delete run set "${deleteRunSetTarget.name || deleteRunSetTarget.id.slice(0, 8)}" along with all ${deleteRunSetTarget.counts.total} runs and solutions? This cannot be undone.`}
          confirmLabel="Delete"
          onConfirm={handleDeleteRunSet}
          onCancel={() => setDeleteRunSetTarget(null)}
        />
      )}

      {deleteBatchTarget && (
        <ConfirmModal
          title="Delete Batch"
          message={`Delete batch "${deleteBatchTarget.name}" along with all ${deleteBatchTarget.run_sets_count} run sets (${deleteBatchTarget.counts.total} runs) and solutions? This cannot be undone.`}
          confirmLabel="Delete"
          onConfirm={handleDeleteBatch}
          onCancel={() => setDeleteBatchTarget(null)}
        />
      )}

      {deleteRunTarget && (
        <ConfirmModal
          title="Delete Run"
          message={`Delete run #${deleteRunTarget.run_index} (${deleteRunTarget.id.slice(0, 8)}…) and its solution? This cannot be undone.`}
          confirmLabel="Delete"
          onConfirm={handleDeleteRun}
          onCancel={() => setDeleteRunTarget(null)}
        />
      )}
    </PageShell>
  )
}
