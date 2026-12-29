import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  Box,
  Button,
  Chip,
  CircularProgress,
  LinearProgress,
  Typography,
} from '@mui/material'
import OpenInNewIcon from '@mui/icons-material/OpenInNew'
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
  isAggregateActive,
} from '../../components/run/StatusChips'
import {
  METRIC_LABELS,
  ProblemRankedSolversTable,
  RankControlsBar,
  formatWinnerMetric,
  rankProblemRunSets,
  type BatchRankMetric,
  type BatchTableView,
} from '../../components/run/ProblemRankedSolversTable'
import { ParetoFrontChart } from '../../components/run/charts/ParetoFrontChart'
import type { ParetoMakespanMetric } from '../../components/run/charts/paretoModel'
import { fetchBatchById } from '../../api/batches'
import { fetchProblemById } from '../../api/problems'
import { deleteRunSet, fetchRunSetsPage } from '../../api/runSets'
import { fetchSolvers } from '../../api/solvers'
import { ApiError, toApiError } from '../../api/errors'
import {
  BatchStatus,
  type BatchItem,
  type ProblemItem,
  type RunSetItem,
  type SolverItem,
} from '../../types'

function deriveAggregateStatus(counts: {
  total: number
  pending: number
  running: number
  completed: number
  failed: number
}): BatchStatus {
  if (counts.running > 0) return BatchStatus.RUNNING
  if (counts.pending > 0) return BatchStatus.PENDING
  if (counts.failed > 0 && counts.completed > 0) return BatchStatus.COMPLETED_WITH_ERRORS
  if (counts.failed > 0 && counts.completed === 0) return BatchStatus.FAILED
  return BatchStatus.COMPLETED
}

export function BatchProblemDetailPage() {
  const { id: batchId, problemId } = useParams<{ id: string; problemId: string }>()
  const navigate = useNavigate()
  const { showToast } = useToast()

  const [batch, setBatch] = useState<BatchItem | null>(null)
  const [problem, setProblem] = useState<ProblemItem | null>(null)
  const [runSets, setRunSets] = useState<RunSetItem[]>([])
  const [solvers, setSolvers] = useState<SolverItem[]>([])
  const [loading, setLoading] = useState(true)
  const [loadingRunSets, setLoadingRunSets] = useState(true)
  const [error, setError] = useState<ApiError | null>(null)

  const [metric, setMetric] = useState<BatchRankMetric>('mean')
  const [paretoMetric, setParetoMetric] = useState<ParetoMakespanMetric>('mean')
  const [viewMode, setViewMode] = useState<BatchTableView>('detailed')
  const [deleteRunSetTarget, setDeleteRunSetTarget] = useState<RunSetItem | null>(null)

  const handleTableMetricChange = useCallback((next: BatchRankMetric) => {
    setMetric(next)
    if (next !== 'runtime') {
      setParetoMetric(next)
    }
  }, [])

  const handleParetoMetricChange = useCallback((next: ParetoMakespanMetric) => {
    setParetoMetric(next)
    setMetric(next)
  }, [])

  const problemLabel = useMemo(() => {
    if (problem?.name) return problem.name
    if (problemId) return `Problem ${problemId.slice(0, 8)}…`
    return 'Problem'
  }, [problem, problemId])

  const breadcrumbs = useMemo(() => {
    if (!batchId || !problemId) return null
    return [
      { label: 'Home', to: '/' },
      { label: 'Runs & Solutions', to: '/runs?tab=batches' },
      { label: batch?.name || `Batch ${batchId.slice(0, 8)}…`, to: `/batches/${batchId}` },
      { label: problemLabel },
    ]
  }, [batchId, problemId, batch, problemLabel])

  useBreadcrumbs(breadcrumbs)

  const loadContext = useCallback(
    async (silent = false) => {
      if (!batchId || !problemId) return
      if (!silent) setLoading(true)
      try {
        const [batchData, problemData] = await Promise.all([
          fetchBatchById(batchId),
          fetchProblemById(problemId),
        ])
        setBatch(batchData)
        setProblem(problemData)
        setError(null)
      } catch (err) {
        if (!silent) setError(toApiError(err, 'Failed to load batch problem context'))
      } finally {
        if (!silent) setLoading(false)
      }
    },
    [batchId, problemId],
  )

  const loadRunSets = useCallback(
    async (silent = false) => {
      if (!batchId || !problemId) return
      if (!silent) setLoadingRunSets(true)
      try {
        const allItems: RunSetItem[] = []
        let offset = 0
        const pageSize = 100
        while (true) {
          const res = await fetchRunSetsPage({
            batch_id: batchId,
            problem_id: problemId,
            limit: pageSize,
            offset,
          })
          allItems.push(...res.items)
          if (allItems.length >= res.total || res.items.length < pageSize) {
            break
          }
          offset += pageSize
        }
        setRunSets(allItems)
      } catch (err) {
        if (!silent) setError(toApiError(err, 'Failed to load run sets for this problem'))
      } finally {
        if (!silent) setLoadingRunSets(false)
      }
    },
    [batchId, problemId],
  )

  useEffect(() => {
    loadContext()
  }, [loadContext])

  useEffect(() => {
    loadRunSets()
  }, [loadRunSets])

  useEffect(() => {
    fetchSolvers()
      .then(setSolvers)
      .catch(() => setSolvers([]))
  }, [])

  const active = useMemo(
    () => runSets.some((rs) => isAggregateActive(rs.status)),
    [runSets],
  )

  useEffect(() => {
    if (!active) return
    const timer = window.setInterval(() => {
      loadRunSets(true)
    }, 5000)
    return () => window.clearInterval(timer)
  }, [active, loadRunSets])

  const solverById = useMemo(() => {
    const map: Record<string, SolverItem> = {}
    for (const s of solvers) map[s.id] = s
    return map
  }, [solvers])

  const rankedRows = useMemo(
    () => rankProblemRunSets(runSets, metric),
    [runSets, metric],
  )

  const winner = rankedRows[0]?.rank === 1 ? rankedRows[0] : null
  const winnerSolver = winner ? solverById[winner.runSet.solver_id] : null
  const winnerName = winner
    ? winnerSolver?.name || `Solver ${winner.runSet.solver_id.slice(0, 8)}…`
    : null

  const counts = useMemo(() => {
    return runSets.reduce(
      (acc, rs) => {
        acc.total += rs.counts.total
        acc.pending += rs.counts.pending
        acc.running += rs.counts.running
        acc.completed += rs.counts.completed
        acc.failed += rs.counts.failed
        return acc
      },
      { total: 0, pending: 0, running: 0, completed: 0, failed: 0 },
    )
  }, [runSets])

  const aggregateStatus = useMemo(() => deriveAggregateStatus(counts), [counts])
  const doneCount = counts.completed + counts.failed
  const progressPct = counts.total > 0 ? Math.round((doneCount / counts.total) * 100) : 100

  const handleDeleteRunSet = async () => {
    if (!deleteRunSetTarget) return
    const target = deleteRunSetTarget
    setDeleteRunSetTarget(null)
    try {
      await deleteRunSet(target.id)
      await loadRunSets(true)
      showToast('Run set deleted', 'success')
    } catch (err) {
      setError(toApiError(err, 'Failed to delete run set'))
    }
  }

  return (
    <PageShell>
      <PageHeader
        title={problemLabel}
        onBack={() => navigate(batchId ? `/batches/${batchId}` : '/runs?tab=batches')}
        backLabel="← Back to Batch"
        action={
          batchId && problemId ? (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <LivePollingIndicator
                active={active}
                onRefresh={() => {
                  loadContext(true)
                  loadRunSets()
                }}
              />
              <Button
                component={Link}
                to={`/problems/${problemId}`}
                variant="outlined"
                size="small"
                endIcon={<OpenInNewIcon sx={{ fontSize: '15px !important' }} />}
                sx={{
                  textTransform: 'none',
                  borderColor: '#dadce0',
                  color: '#3c4043',
                  borderRadius: '6px',
                  '&:hover': { borderColor: '#1a73e8', color: '#1a73e8', backgroundColor: '#e8f0fe' },
                }}
              >
                View Problem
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
      ) : batch ? (
        <>
          {/* Progress Card scoped to this problem in this batch */}
          <SectionCard>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <AggregateStatusChip status={aggregateStatus} />
                <Chip
                  label={`Run Sets: ${runSets.length}`}
                  size="small"
                  sx={{ fontFamily: 'monospace', fontSize: '12px' }}
                />
                <Chip
                  label={`Total Runs: ${counts.total}`}
                  size="small"
                  sx={{ fontFamily: 'monospace', fontSize: '12px' }}
                />
                <Chip
                  label={`Completed: ${counts.completed}`}
                  size="small"
                  sx={{ backgroundColor: '#e8f5e9', color: '#2e7d32', fontFamily: 'monospace', fontSize: '12px' }}
                />
                {counts.running > 0 && (
                  <Chip
                    label={`Running: ${counts.running}`}
                    size="small"
                    sx={{ backgroundColor: '#e8f0fe', color: '#1967d2', fontFamily: 'monospace', fontSize: '12px' }}
                  />
                )}
                {counts.pending > 0 && (
                  <Chip
                    label={`Pending: ${counts.pending}`}
                    size="small"
                    sx={{ backgroundColor: '#f1f3f4', color: '#5f6368', fontFamily: 'monospace', fontSize: '12px' }}
                  />
                )}
                {counts.failed > 0 && (
                  <Chip
                    label={`Failed: ${counts.failed}`}
                    size="small"
                    sx={{ backgroundColor: '#fce8e6', color: '#c5221f', fontFamily: 'monospace', fontSize: '12px' }}
                  />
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
                height: '10px',
                borderRadius: '999px',
                backgroundColor: '#e8eaed',
                '& .MuiLinearProgress-bar': {
                  backgroundColor: counts.failed > 0 ? '#f29900' : '#2e7d32',
                  borderRadius: '999px',
                },
              }}
            />
          </SectionCard>

          <MetaInfoBox
            items={[
              {
                label: 'Batch',
                value: (
                  <Link
                    to={`/batches/${batch.id}`}
                    style={{ color: '#1a73e8', textDecoration: 'none', fontWeight: 600 }}
                  >
                    {batch.name}
                  </Link>
                ),
              },
              {
                label: 'Problem',
                value: (
                  <Link
                    to={`/problems/${problemId}`}
                    style={{ color: '#1a73e8', textDecoration: 'none', fontWeight: 600 }}
                  >
                    {problemLabel}
                  </Link>
                ),
              },
              { label: 'Solvers', value: String(runSets.length) },
              {
                label: `Leader (${METRIC_LABELS[metric]})`,
                value:
                  winner && winnerName
                    ? `${winnerName} · ${formatWinnerMetric(winner.runSet, metric)}`
                    : '—',
              },
            ]}
          />

          <SectionCard
            title="Pareto Front — Makespan vs Runtime"
            subtitle="Trade-off between schedule quality (makespan) and compute time (runtime). Lower-left solvers dominate upper-right ones."
          >
            {loadingRunSets ? (
              <Box sx={{ display: 'flex', justifyContent: 'center', py: '48px' }}>
                <CircularProgress size={28} sx={{ color: '#2e7d32' }} />
              </Box>
            ) : (
              <ParetoFrontChart
                title={`${problemLabel} — Pareto Front`}
                subtitle={`Batch: ${batch.name}`}
                runSets={runSets}
                solverById={solverById}
                metric={paretoMetric}
                onMetricChange={handleParetoMetricChange}
              />
            )}
          </SectionCard>

          <SectionCard
            title={`Ranked Solvers (${runSets.length} ${runSets.length === 1 ? 'solver' : 'solvers'})`}
            subtitle={`Solvers evaluated on "${problemLabel}" within batch "${batch.name}", ranked from best (top) to worst (bottom).`}
          >
            {loadingRunSets ? (
              <Box sx={{ display: 'flex', justifyContent: 'center', py: '36px' }}>
                <CircularProgress size={28} sx={{ color: '#2e7d32' }} />
              </Box>
            ) : runSets.length === 0 ? (
              <Box
                sx={{
                  p: '32px 24px',
                  borderRadius: '8px',
                  border: '1px dashed #dadce0',
                  backgroundColor: '#f8f9fa',
                  textAlign: 'center',
                  color: '#5f6368',
                  fontSize: '14px',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: '12px',
                }}
              >
                <span>No run sets found for this problem in this batch.</span>
                <Button
                  component={Link}
                  to={`/batches/${batch.id}`}
                  variant="outlined"
                  size="small"
                  sx={{ textTransform: 'none', borderRadius: '6px' }}
                >
                  Back to Batch
                </Button>
              </Box>
            ) : (
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <RankControlsBar
                  metric={metric}
                  onMetricChange={handleTableMetricChange}
                  viewMode={viewMode}
                  onViewModeChange={setViewMode}
                />
                <Box
                  sx={{
                    border: '1px solid #dadce0',
                    borderRadius: '10px',
                    backgroundColor: '#ffffff',
                    overflow: 'hidden',
                  }}
                >
                  <ProblemRankedSolversTable
                    rows={rankedRows}
                    metric={metric}
                    viewMode={viewMode}
                    solverById={solverById}
                    onDelete={setDeleteRunSetTarget}
                  />
                </Box>
              </Box>
            )}
          </SectionCard>
        </>
      ) : null}

      {deleteRunSetTarget && (
        <ConfirmModal
          title="Delete Run Set"
          message={`Delete run set ${deleteRunSetTarget.name || deleteRunSetTarget.id.slice(0, 8)} along with its ${deleteRunSetTarget.counts.total} runs?`}
          confirmLabel="Delete"
          onConfirm={handleDeleteRunSet}
          onCancel={() => setDeleteRunSetTarget(null)}
        />
      )}
    </PageShell>
  )
}
