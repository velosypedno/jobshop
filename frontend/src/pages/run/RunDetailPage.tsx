import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Alert, Box, Button, Chip, CircularProgress, Tab, Tabs, Typography } from '@mui/material'
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined'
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
  LivePollingIndicator,
  RunStatusChip,
  formatRuntimeMs,
  isRunActive,
} from '../../components/run/StatusChips'
import { SolutionViewer } from '../../components/run/SolutionViewer'
import { getFamilyStyle } from '../../components/solver/familyMeta'
import { deleteRun, fetchRunById } from '../../api/runs'
import { fetchProblemById } from '../../api/problems'
import { fetchSolverById } from '../../api/solvers'
import { ApiError, toApiError } from '../../api/errors'
import { RunStatus, type ProblemItem, type RunDetailItem, type SolverItem } from '../../types'

export function RunDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { showToast } = useToast()

  const [run, setRun] = useState<RunDetailItem | null>(null)
  const [problem, setProblem] = useState<ProblemItem | null>(null)
  const [solver, setSolver] = useState<SolverItem | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<ApiError | null>(null)
  const [selectedSolIdx, setSelectedSolIdx] = useState(0)
  const [showDeleteModal, setShowDeleteModal] = useState(false)

  const breadcrumbs = useMemo(() => {
    if (!run) return null
    return [
      { label: 'Home', to: '/' },
      { label: 'Runs & Solutions', to: '/runs' },
      { label: `Run ${run.id.slice(0, 8)}…` },
    ]
  }, [run])

  useBreadcrumbs(breadcrumbs)

  const loadRun = useCallback(
    async (silent = false) => {
      if (!id) return
      if (!silent) setLoading(true)
      try {
        const data = await fetchRunById(id)
        setRun(data)
        setError(null)
      } catch (err) {
        if (!silent) setError(toApiError(err, 'Failed to load run'))
      } finally {
        if (!silent) setLoading(false)
      }
    },
    [id],
  )

  useEffect(() => {
    loadRun()
  }, [loadRun])

  useEffect(() => {
    if (!run) return
    fetchProblemById(run.problem_id).then(setProblem).catch(() => setProblem(null))
    fetchSolverById(run.solver_id).then(setSolver).catch(() => setSolver(null))
  }, [run?.problem_id, run?.solver_id])

  const active = Boolean(run && isRunActive(run.status))

  useEffect(() => {
    if (!active) return
    const timer = window.setInterval(() => {
      loadRun(true)
    }, 5000)
    return () => window.clearInterval(timer)
  }, [active, loadRun])

  const handleDelete = async () => {
    if (!run) return
    setShowDeleteModal(false)
    try {
      await deleteRun(run.id)
      showToast('Run deleted', 'success')
      navigate(run.batch_id ? `/batches/${run.batch_id}` : '/runs')
    } catch (err) {
      setError(toApiError(err, 'Failed to delete run'))
    }
  }

  return (
    <PageShell>
      <PageHeader
        title={run ? `Run ${run.id.slice(0, 8)}…` : 'Run Details'}
        onBack={() => navigate(run?.batch_id ? `/batches/${run.batch_id}` : '/runs')}
        backLabel={run?.batch_id ? '← Back to Batch' : '← Back to Runs & Solutions'}
        action={
          run ? (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <LivePollingIndicator active={active} onRefresh={() => loadRun()} />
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
                Delete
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
      ) : run ? (
        <>
          {run.status === RunStatus.FAILED && (
            <Alert severity="error" sx={{ borderRadius: '10px' }}>
              <strong>Execution failed:</strong> {run.error_message || 'Unknown error'}
            </Alert>
          )}

          {active && (
            <Alert severity="info" sx={{ borderRadius: '10px' }}>
              This run is currently <strong>{run.status}</strong>. Status updates automatically every 5 seconds.
            </Alert>
          )}

          <MetaInfoBox
            items={[
              { label: 'Run ID', value: <code>{run.id}</code>, copyValue: run.id },
              { label: 'Status', value: <RunStatusChip status={run.status} /> },
              {
                label: 'Problem',
                value: (
                  <Chip
                    component={Link}
                    to={`/problems/${run.problem_id}`}
                    clickable
                    size="small"
                    label={problem?.name || `Problem ${run.problem_id.slice(0, 8)}…`}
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
                        to={`/solvers/${run.solver_id}`}
                        clickable
                        size="small"
                        label={solver?.name || `Solver ${run.solver_id.slice(0, 8)}…`}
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
              ...(run.batch_id
                ? [
                    {
                      label: 'Batch',
                      value: (
                        <Chip
                          component={Link}
                          to={`/batches/${run.batch_id}`}
                          clickable
                          size="small"
                          label={`Batch ${run.batch_id.slice(0, 8)}…`}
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
              { label: 'Runtime', value: formatRuntimeMs(run.runtime_ms) },
              { label: 'Created At', value: new Date(run.created_at).toLocaleString() },
              ...(run.finished_at
                ? [{ label: 'Finished At', value: new Date(run.finished_at).toLocaleString() }]
                : []),
            ]}
          />

          <SectionCard title={`Solutions (${run.solutions.length})`}>
            {run.solutions.length === 0 ? (
              <Typography sx={{ fontSize: '14px', color: '#5f6368', textAlign: 'center', py: '24px' }}>
                {active
                  ? 'Waiting for solver to produce a schedule…'
                  : 'No solutions stored for this run.'}
              </Typography>
            ) : (
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                {run.solutions.length > 1 && (
                  <Tabs
                    value={Math.min(selectedSolIdx, run.solutions.length - 1)}
                    onChange={(_, idx) => setSelectedSolIdx(idx)}
                  >
                    {run.solutions.map((s, idx) => (
                      <Tab
                        key={s.id}
                        label={`Solution #${idx + 1} (${s.objectives.makespan_display})`}
                        sx={{ textTransform: 'none', fontWeight: 600 }}
                      />
                    ))}
                  </Tabs>
                )}

                <SolutionViewer
                  solution={run.solutions[Math.min(selectedSolIdx, run.solutions.length - 1)]}
                  runtimeMs={run.runtime_ms}
                  problemData={problem?.problem ?? null}
                  chartTitle={
                    problem?.name && solver?.name
                      ? `${problem.name} — ${solver.name}`
                      : `Run ${run.id.slice(0, 8)} — Solution Gantt`
                  }
                  chartFileNameBase={`gantt-${problem?.name || run.id.slice(0, 8)}-${solver?.name || 'solver'}`}
                />
              </Box>
            )}
          </SectionCard>
        </>
      ) : null}

      {showDeleteModal && run && (
        <ConfirmModal
          title="Delete Run"
          message={`Delete run ${run.id.slice(0, 8)}… and its solutions? This cannot be undone.`}
          confirmLabel="Delete"
          onConfirm={handleDelete}
          onCancel={() => setShowDeleteModal(false)}
        />
      )}
    </PageShell>
  )
}
