import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  Box,
  Button,
  Chip,
  CircularProgress,
  LinearProgress,
  MenuItem,
  Select,
  TablePagination,
  TextField,
  Typography,
} from '@mui/material'
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined'
import EmojiEventsOutlinedIcon from '@mui/icons-material/EmojiEventsOutlined'
import SaveIcon from '@mui/icons-material/Save'
import {
  ConfirmModal,
  MetaInfoBox,
  PageHeader,
  PageShell,
  SectionCard,
} from '../../components/common/CommonComponents'
import { ApiErrorAlert } from '../../components/common/ApiErrorAlert'
import { useToast } from '../../components/common/ToastContext'
import { useBreadcrumbs } from '../../components/layout/BreadcrumbContext'
import {
  AggregateStatusChip,
  LivePollingIndicator,
  formatRuntimeMs,
  isAggregateActive,
} from '../../components/run/StatusChips'
import { RunSetAnalyticsPanel } from '../../components/run/charts/RunSetAnalyticsPanel'
import { RunsTable } from '../../components/run/RunsTable'
import { getFamilyStyle } from '../../components/solver/familyMeta'
import { SolverInfoCard } from '../../components/solver/SolverInfoCard'
import { deleteRunSet, fetchRunSetById, fetchRunSetMetrics, updateRunSetMetadata } from '../../api/runSets'
import { deleteRun, fetchRunsPage } from '../../api/runs'
import { fetchProblemById } from '../../api/problems'
import { fetchSolverById } from '../../api/solvers'
import { ApiError, toApiError } from '../../api/errors'
import {
  RunStatus,
  type ProblemItem,
  type RunItem,
  type RunMetricPoint,
  type RunSetItem,
  type SolverItem,
} from '../../types'

function StatCard({
  label,
  value,
  color,
  sublabel,
}: {
  label: string
  value: string
  color: string
  sublabel?: string
}) {
  return (
    <Box
      sx={{
        p: '14px 16px',
        borderRadius: '10px',
        border: `1px solid ${color}30`,
        backgroundColor: `${color}08`,
      }}
    >
      <Typography
        sx={{
          fontSize: '11px',
          fontWeight: 600,
          color: '#5f6368',
          textTransform: 'uppercase',
          letterSpacing: '0.5px',
        }}
      >
        {label}
      </Typography>
      <Typography sx={{ fontSize: '20px', fontWeight: 700, fontFamily: 'monospace', color, mt: '2px' }}>
        {value}
      </Typography>
      {sublabel && (
        <Typography sx={{ fontSize: '11px', color: '#5f6368', mt: '2px' }}>
          {sublabel}
        </Typography>
      )}
    </Box>
  )
}

export function RunSetDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { showToast } = useToast()

  const [runSet, setRunSet] = useState<RunSetItem | null>(null)
  const [metrics, setMetrics] = useState<RunMetricPoint[]>([])
  const [loadingMetrics, setLoadingMetrics] = useState(false)
  const [metricsError, setMetricsError] = useState<string | null>(null)
  const [runs, setRuns] = useState<RunItem[]>([])
  const [runsTotal, setRunsTotal] = useState(0)
  const [runsPage, setRunsPage] = useState(0)
  const [runsPerPage, setRunsPerPage] = useState(20)
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [loadingRuns, setLoadingRuns] = useState(true)
  const [problem, setProblem] = useState<ProblemItem | null>(null)
  const [solver, setSolver] = useState<SolverItem | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<ApiError | null>(null)

  const [editName, setEditName] = useState('')
  const [editDescription, setEditDescription] = useState('')
  const [savingMeta, setSavingMeta] = useState(false)
  const [showDeleteModal, setShowDeleteModal] = useState(false)
  const [deleteRunTarget, setDeleteRunTarget] = useState<RunItem | null>(null)

  const breadcrumbs = useMemo(() => {
    if (!runSet) return null
    const base = [
      { label: 'Home', to: '/' },
      { label: 'Runs & Solutions', to: '/runs' },
    ]
    if (runSet.batch_id) {
      base.push({ label: `Batch ${runSet.batch_id.slice(0, 8)}…`, to: `/batches/${runSet.batch_id}` })
      base.push({
        label: problem?.name || `Problem ${runSet.problem_id.slice(0, 8)}…`,
        to: `/batches/${runSet.batch_id}/problems/${runSet.problem_id}`,
      })
    }
    return [...base, { label: runSet.name || `Run Set ${runSet.id.slice(0, 8)}…` }]
  }, [runSet, problem])

  useBreadcrumbs(breadcrumbs)

  const loadRunSet = useCallback(
    async (silent = false) => {
      if (!id) return
      if (!silent) setLoading(true)
      try {
        const data = await fetchRunSetById(id)
        setRunSet(data)
        if (!silent) {
          setEditName(data.name || '')
          setEditDescription(data.description || '')
        }
        setError(null)
      } catch (err) {
        if (!silent) setError(toApiError(err, 'Failed to load run set'))
      } finally {
        if (!silent) setLoading(false)
      }
    },
    [id],
  )

  const loadRuns = useCallback(
    async (silent = false) => {
      if (!id) return
      if (!silent) setLoadingRuns(true)
      try {
        const res = await fetchRunsPage({
          run_set_id: id,
          status: statusFilter,
          limit: runsPerPage,
          offset: runsPage * runsPerPage,
        })
        setRuns(res.items)
        setRunsTotal(res.total)
      } catch (err) {
        if (!silent) setError(toApiError(err, 'Failed to load runs'))
      } finally {
        if (!silent) setLoadingRuns(false)
      }
    },
    [id, statusFilter, runsPerPage, runsPage],
  )

  const loadMetrics = useCallback(
    async (silent = false) => {
      if (!id) return
      if (!silent) setLoadingMetrics(true)
      try {
        const pts = await fetchRunSetMetrics(id)
        setMetrics(pts)
        setMetricsError(null)
      } catch (err) {
        if (!silent) {
          const apiErr = toApiError(err, 'Failed to load run set metrics')
          setMetricsError(apiErr.message)
        }
      } finally {
        if (!silent) setLoadingMetrics(false)
      }
    },
    [id],
  )

  useEffect(() => {
    loadRunSet()
    loadMetrics()
  }, [loadRunSet, loadMetrics])

  useEffect(() => {
    loadRuns()
  }, [loadRuns])

  const runSetProblemId = runSet?.problem_id
  const runSetSolverId = runSet?.solver_id

  useEffect(() => {
    if (!runSetProblemId || !runSetSolverId) return
    fetchProblemById(runSetProblemId).then(setProblem).catch(() => setProblem(null))
    fetchSolverById(runSetSolverId).then(setSolver).catch(() => setSolver(null))
  }, [runSetProblemId, runSetSolverId])

  const active = Boolean(runSet && isAggregateActive(runSet.status))

  useEffect(() => {
    if (!active) return
    const timer = window.setInterval(() => {
      loadRunSet(true)
      loadMetrics(true)
      loadRuns(true)
    }, 5000)
    return () => window.clearInterval(timer)
  }, [active, loadRunSet, loadMetrics, loadRuns])

  const hasMetaChanges = Boolean(
    runSet &&
      (editName.trim() !== (runSet.name || '') || editDescription.trim() !== (runSet.description || '')),
  )

  const handleSaveMeta = async () => {
    if (!runSet) return
    setSavingMeta(true)
    setError(null)
    try {
      const updated = await updateRunSetMetadata(runSet.id, {
        name: editName.trim() || null,
        description: editDescription.trim() || null,
      })
      setRunSet((prev) => (prev ? { ...prev, ...updated } : null))
      setEditName(updated.name || '')
      setEditDescription(updated.description || '')
      showToast('Run set metadata updated', 'success')
    } catch (err) {
      setError(toApiError(err, 'Failed to update run set'))
    } finally {
      setSavingMeta(false)
    }
  }

  const handleDeleteRunSet = async () => {
    if (!runSet) return
    setShowDeleteModal(false)
    try {
      await deleteRunSet(runSet.id)
      showToast('Run set deleted', 'success')
      navigate(runSet.batch_id ? `/batches/${runSet.batch_id}` : '/runs')
    } catch (err) {
      setError(toApiError(err, 'Failed to delete run set'))
    }
  }

  const handleDeleteRun = async () => {
    if (!deleteRunTarget) return
    const target = deleteRunTarget
    setDeleteRunTarget(null)
    try {
      await deleteRun(target.id)
      await Promise.all([loadRunSet(true), loadMetrics(true), loadRuns(true)])
      showToast(`Run #${target.run_index} deleted`, 'success')
    } catch (err) {
      setError(toApiError(err, 'Failed to delete run'))
    }
  }

  const doneCount = runSet ? runSet.counts.completed + runSet.counts.failed : 0
  const denom = runSet ? Math.max(runSet.counts.total, runSet.planned_runs, 1) : 1
  const progressPct = runSet ? Math.min(100, Math.round((doneCount / denom) * 100)) : 0

  return (
    <PageShell>
      <PageHeader
        title={runSet ? runSet.name || `Run Set ${runSet.id.slice(0, 8)}…` : 'Run Set Details'}
        onBack={() => navigate(runSet?.batch_id ? `/batches/${runSet.batch_id}` : '/runs')}
        backLabel={runSet?.batch_id ? '← Back to Batch' : '← Back to Run Sets'}
        action={
          runSet ? (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <LivePollingIndicator
                active={active}
                onRefresh={() => {
                  loadRunSet()
                  loadMetrics()
                  loadRuns()
                }}
              />
              {runSet.stats?.best_run_id && (
                <Button
                  component={Link}
                  to={`/runs/${runSet.stats.best_run_id}`}
                  variant="contained"
                  size="small"
                  startIcon={<EmojiEventsOutlinedIcon fontSize="small" />}
                  sx={{
                    textTransform: 'none',
                    backgroundColor: '#2e7d32',
                    '&:hover': { backgroundColor: '#1b5e20' },
                    borderRadius: '6px',
                    boxShadow: 'none',
                  }}
                >
                  Open Best Run
                </Button>
              )}
              <Button
                variant="outlined"
                size="small"
                startIcon={<DeleteOutlineIcon fontSize="small" />}
                onClick={() => setShowDeleteModal(true)}
                sx={{
                  textTransform: 'none',
                  borderColor: '#f5c2c0',
                  color: '#d93025',
                  borderRadius: '6px',
                  '&:hover': { borderColor: '#d93025', backgroundColor: '#fce8e6' },
                }}
              >
                Delete Run Set
              </Button>
            </Box>
          ) : null
        }
      />

      {error && <ApiErrorAlert error={error} onClose={() => setError(null)} />}

      {loading ? (
        <SectionCard>
          <Box sx={{ display: 'flex', justifyContent: 'center', py: '48px' }}>
            <CircularProgress size={32} sx={{ color: '#2e7d32' }} />
          </Box>
        </SectionCard>
      ) : runSet ? (
        <>
          {/* Progress Card */}
          <SectionCard>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <AggregateStatusChip status={runSet.status} />
                <Chip label={`Planned: ×${runSet.planned_runs}`} size="small" sx={{ fontFamily: 'monospace', fontSize: '12px' }} />
                <Chip label={`Completed: ${runSet.counts.completed}`} size="small" sx={{ backgroundColor: '#e8f5e9', color: '#2e7d32', fontFamily: 'monospace', fontSize: '12px' }} />
                {runSet.counts.running > 0 && (
                  <Chip label={`Running: ${runSet.counts.running}`} size="small" sx={{ backgroundColor: '#e8f0fe', color: '#1967d2', fontFamily: 'monospace', fontSize: '12px' }} />
                )}
                {runSet.counts.pending > 0 && (
                  <Chip label={`Pending: ${runSet.counts.pending}`} size="small" sx={{ backgroundColor: '#f1f3f4', color: '#5f6368', fontFamily: 'monospace', fontSize: '12px' }} />
                )}
                {runSet.counts.failed > 0 && (
                  <Chip label={`Failed: ${runSet.counts.failed}`} size="small" sx={{ backgroundColor: '#fce8e6', color: '#c5221f', fontFamily: 'monospace', fontSize: '12px' }} />
                )}
              </Box>
              <Typography sx={{ fontSize: '13px', fontWeight: 700, fontFamily: 'monospace', color: '#202124' }}>
                {progressPct}%
              </Typography>
            </Box>

            <LinearProgress
              variant="determinate"
              value={progressPct}
              sx={{
                height: '8px',
                borderRadius: '999px',
                backgroundColor: '#e8eaed',
                '& .MuiLinearProgress-bar': {
                  backgroundColor: runSet.counts.failed > 0 ? '#f29900' : '#2e7d32',
                  borderRadius: '999px',
                },
              }}
            />
          </SectionCard>

          {/* MetaInfo */}
          <MetaInfoBox
            items={[
              { label: 'Run Set ID', value: <code>{runSet.id}</code>, copyValue: runSet.id },
              {
                label: 'Problem',
                value: (
                  <Chip
                    component={Link}
                    to={`/problems/${runSet.problem_id}`}
                    clickable
                    size="small"
                    label={problem?.name || `Problem ${runSet.problem_id.slice(0, 8)}…`}
                    sx={{
                      height: '22px',
                      fontSize: '12px',
                      fontWeight: 500,
                      backgroundColor: '#e8f0fe',
                      color: '#1a73e8',
                      borderRadius: '4px',
                      textDecoration: 'none',
                    }}
                  />
                ),
              },
              {
                label: 'Solver',
                value: (() => {
                  const fam = solver ? getFamilyStyle(solver.family) : null
                  return (
                    <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                      <Chip
                        component={Link}
                        to={`/solvers/${runSet.solver_id}`}
                        clickable
                        size="small"
                        label={solver?.name || `Solver ${runSet.solver_id.slice(0, 8)}…`}
                        sx={{
                          height: '22px',
                          fontSize: '12px',
                          fontWeight: 500,
                          backgroundColor: '#f3e8fd',
                          color: '#7627bb',
                          borderRadius: '4px',
                          textDecoration: 'none',
                        }}
                      />
                      {fam && (
                        <Chip
                          size="small"
                          label={fam.label}
                          sx={{
                            height: '20px',
                            fontSize: '10px',
                            fontWeight: 600,
                            backgroundColor: fam.bg,
                            color: fam.color,
                            borderRadius: '4px',
                          }}
                        />
                      )}
                    </Box>
                  )
                })(),
              },
              ...(runSet.batch_id
                ? [
                    {
                      label: 'Batch',
                      value: (
                        <Chip
                          component={Link}
                          to={`/batches/${runSet.batch_id}`}
                          clickable
                          size="small"
                          label={`Batch ${runSet.batch_id.slice(0, 8)}…`}
                          sx={{
                            height: '22px',
                            fontSize: '12px',
                            backgroundColor: '#f1f3f4',
                            color: '#3c4043',
                            borderRadius: '4px',
                            textDecoration: 'none',
                          }}
                        />
                      ),
                    },
                  ]
                : []),
              { label: 'Created At', value: new Date(runSet.created_at).toLocaleString() },
            ]}
          />

          <SolverInfoCard solver={solver} solverId={runSet.solver_id} />

          {/* Statistical Summary & Distribution */}
          {runSet.stats && (
            <SectionCard
              title="Statistical Summary"
              subtitle={`Aggregated across ${runSet.counts.completed} completed ${runSet.counts.completed === 1 ? 'run' : 'runs'}.`}
            >
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: { xs: '1fr 1fr', sm: 'repeat(3, 1fr)', lg: 'repeat(6, 1fr)' },
                  gap: '12px',
                }}
              >
                <StatCard label="Best Makespan" value={runSet.stats.best_makespan_display} color="#2e7d32" />
                <StatCard label="Median Makespan" value={runSet.stats.median_makespan_display} color="#1a73e8" />
                <StatCard label="Mean Makespan" value={runSet.stats.mean_makespan_display} color="#b06000" />
                <StatCard label="Worst Makespan" value={runSet.stats.worst_makespan_display} color="#c5221f" />
                <StatCard
                  label="Mean Utilization"
                  value={`${(runSet.stats.mean_utilization * 100).toFixed(1)}%`}
                  color="#7627bb"
                />
                <StatCard
                  label="Mean Runtime"
                  value={formatRuntimeMs(Math.round(runSet.stats.mean_runtime_ms))}
                  color="#3c4043"
                />
              </Box>

              <RunSetAnalyticsPanel
                title={runSet.name || `Run Set ${runSet.id.slice(0, 8)}`}
                subtitle={`${problem?.name || `Problem ${runSet.problem_id.slice(0, 8)}`} · ${solver?.name || `Solver ${runSet.solver_id.slice(0, 8)}`}`}
                stats={runSet.stats}
                points={metrics}
                loading={loadingMetrics}
                error={metricsError}
                onRetry={() => loadMetrics()}
              />
            </SectionCard>
          )}

          {/* Editable Metadata */}
          <SectionCard title="Editable Metadata" subtitle="Optional label and notes for this run set.">
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', md: '1fr 1.5fr' },
                gap: '12px',
              }}
            >
              <TextField
                size="small"
                label="Run Set Name (optional)"
                placeholder="e.g. SA 30-run baseline"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
              />
              <TextField
                size="small"
                label="Description (optional)"
                multiline
                minRows={1}
                maxRows={4}
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
              />
            </Box>
            <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
              <Button
                variant="contained"
                size="small"
                disabled={!hasMetaChanges || savingMeta}
                startIcon={savingMeta ? <CircularProgress size={14} color="inherit" /> : <SaveIcon />}
                onClick={handleSaveMeta}
                sx={{
                  textTransform: 'none',
                  backgroundColor: '#2e7d32',
                  '&:hover': { backgroundColor: '#1b5e20' },
                  borderRadius: '6px',
                  boxShadow: 'none',
                }}
              >
                Save Metadata
              </Button>
            </Box>
          </SectionCard>

          {/* Individual Runs */}
          <SectionCard
            title={`Runs (${runsTotal})`}
            action={
              <Select
                size="small"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value)
                  setRunsPage(0)
                }}
                sx={{ minWidth: '160px', backgroundColor: '#ffffff', fontSize: '13px' }}
              >
                <MenuItem value="all">All Statuses</MenuItem>
                <MenuItem value={RunStatus.PENDING}>Pending</MenuItem>
                <MenuItem value={RunStatus.RUNNING}>Running</MenuItem>
                <MenuItem value={RunStatus.COMPLETED}>Completed</MenuItem>
                <MenuItem value={RunStatus.FAILED}>Failed</MenuItem>
              </Select>
            }
          >
            {loadingRuns ? (
              <Box sx={{ display: 'flex', justifyContent: 'center', py: '36px' }}>
                <CircularProgress size={28} sx={{ color: '#2e7d32' }} />
              </Box>
            ) : (
              <RunsTable
                runs={runs}
                bestRunId={runSet.stats?.best_run_id}
                hideRunSetColumn
                hideProblemColumn
                hideSolverColumn
                hideBatchColumn
                emptyMessage={
                  statusFilter !== 'all'
                    ? `No runs with status "${statusFilter}".`
                    : 'No runs in this run set yet.'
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
          </SectionCard>
        </>
      ) : null}

      {showDeleteModal && runSet && (
        <ConfirmModal
          title="Delete Run Set"
          message={`Delete this run set along with all ${runSet.counts.total} runs and solutions? This cannot be undone.`}
          confirmLabel="Delete"
          onConfirm={handleDeleteRunSet}
          onCancel={() => setShowDeleteModal(false)}
        />
      )}

      {deleteRunTarget && (
        <ConfirmModal
          title="Delete Run"
          message={`Delete run #${deleteRunTarget.run_index} (${deleteRunTarget.id.slice(0, 8)}…) and its solution?`}
          confirmLabel="Delete"
          onConfirm={handleDeleteRun}
          onCancel={() => setDeleteRunTarget(null)}
        />
      )}
    </PageShell>
  )
}
