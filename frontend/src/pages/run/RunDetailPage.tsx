import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Alert, Box, Button, Chip, CircularProgress, Typography } from '@mui/material'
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
import { SolutionTelemetryPanel } from '../../components/run/telemetry/SolutionTelemetryPanel'
import { getFamilyStyle } from '../../components/solver/familyMeta'
import { SolverInfoCard } from '../../components/solver/SolverInfoCard'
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
  const [showDeleteModal, setShowDeleteModal] = useState(false)

  const breadcrumbs = useMemo(() => {
    if (!run) return null
    const items = [
      { label: 'Home', to: '/' },
      { label: 'Runs & Solutions', to: '/runs' },
    ]
    if (run.batch_id) {
      items.push({ label: `Batch ${run.batch_id.slice(0, 8)}…`, to: `/batches/${run.batch_id}` })
    }
    items.push({ label: `Run Set ${run.run_set_id.slice(0, 8)}…`, to: `/run-sets/${run.run_set_id}` })
    return [...items, { label: `Run #${run.run_index}` }]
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

  const runProblemId = run?.problem_id
  const runSolverId = run?.solver_id

  useEffect(() => {
    if (!runProblemId || !runSolverId) return
    fetchProblemById(runProblemId).then(setProblem).catch(() => setProblem(null))
    fetchSolverById(runSolverId).then(setSolver).catch(() => setSolver(null))
  }, [runProblemId, runSolverId])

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
      navigate(`/run-sets/${run.run_set_id}`)
    } catch (err) {
      setError(toApiError(err, 'Failed to delete run'))
    }
  }

  return (
    <PageShell>
      <PageHeader
        title={run ? `Run #${run.run_index} (${run.id.slice(0, 8)}…)` : 'Run Details'}
        onBack={() => navigate(run ? `/run-sets/${run.run_set_id}` : '/runs')}
        backLabel={run ? '← Back to Run Set' : '← Back to Runs & Solutions'}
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
                label: 'Run Set',
                value: (
                  <Chip
                    component={Link}
                    to={`/run-sets/${run.run_set_id}`}
                    clickable
                    size="small"
                    label={`Run Set ${run.run_set_id.slice(0, 8)}… (#${run.run_index})`}
                    sx={{
                      height: '22px',
                      fontSize: '12px',
                      fontWeight: 500,
                      backgroundColor: '#e8f0fe',
                      color: '#1967d2',
                      borderRadius: '4px',
                      textDecoration: 'none',
                    }}
                  />
                ),
              },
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

          <SolverInfoCard solver={solver} solverId={run.solver_id} />

          <SectionCard title="Solution">
            {!run.solution ? (
              <Typography sx={{ fontSize: '14px', color: '#5f6368', textAlign: 'center', py: '24px' }}>
                {active
                  ? 'Waiting for solver to produce a schedule…'
                  : 'No solution stored for this run.'}
              </Typography>
            ) : (
              <SolutionViewer
                solution={run.solution}
                runtimeMs={run.runtime_ms}
                problemData={problem?.problem ?? null}
                chartTitle={
                  problem?.name && solver?.name
                    ? `${problem.name} — ${solver.name} (Run #${run.run_index})`
                    : `Run #${run.run_index} — Solution Gantt`
                }
                chartFileNameBase={`gantt-${problem?.name || run.id.slice(0, 8)}-${solver?.name || 'solver'}-run-${run.run_index}`}
              />
            )}
          </SectionCard>
          {run.solution?.telemetry && (
            <Box sx={{ contentVisibility: 'auto', containIntrinsicSize: 'auto 420px' }}>
              <SectionCard
                title="Solver Telemetry"
                subtitle="Per-iteration convergence diagnostics recorded by the solver for this run."
              >
                <SolutionTelemetryPanel
                  telemetry={run.solution.telemetry}
                  solver={solver}
                  title={
                    problem?.name && solver?.name
                      ? `${problem.name} — ${solver.name} (Run #${run.run_index})`
                      : `Run #${run.run_index} — Solver Telemetry`
                  }
                  subtitle={
                    solver
                      ? `${solver.family}/${solver.subtype}/${solver.version} · Makespan: ${run.solution.objectives.makespan_display}`
                      : `Makespan: ${run.solution.objectives.makespan_display}`
                  }
                  fileNameBase={`telemetry-${problem?.name || run.id.slice(0, 8)}-${solver?.name || 'solver'}-run-${run.run_index}`}
                />
              </SectionCard>
            </Box>
          )}
        </>
      ) : null}

      {showDeleteModal && run && (
        <ConfirmModal
          title="Delete Run"
          message={`Delete run #${run.run_index} (${run.id.slice(0, 8)}…) and its solution? This cannot be undone.`}
          confirmLabel="Delete"
          onConfirm={handleDelete}
          onCancel={() => setShowDeleteModal(false)}
        />
      )}
    </PageShell>
  )
}
