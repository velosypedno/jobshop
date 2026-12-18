import { useCallback, useEffect, useState, useMemo } from 'react'
import { useNavigate, useParams, Link } from 'react-router-dom'
import { Box, Button, Chip, CircularProgress, TextField, Typography } from '@mui/material'
import PlayArrowIcon from '@mui/icons-material/PlayArrow'
import { ConfirmModal, MetaInfoBox, PageHeader, PageShell, SectionCard } from '../../components/common/CommonComponents'
import { ApiErrorAlert } from '../../components/common/ApiErrorAlert'
import { useToast } from '../../components/common/ToastContext'
import { ProblemSummaryViewer } from '../../components/problem/ProblemSummaryViewer'
import type { FactoryConfigData } from '../../components/factory-config/FactoryConfigViewer'
import { useBreadcrumbs } from '../../components/layout/BreadcrumbContext'
import { RunsTable } from '../../components/run/RunsTable'
import { LivePollingIndicator, isRunActive } from '../../components/run/StatusChips'
import { deleteProblem, fetchProblemById, updateProblemName } from '../../api/problems'
import { fetchFactoryConfigById } from '../../api/factoryConfigs'
import { deleteRun, fetchRunsPage } from '../../api/runs'
import { fetchSolvers } from '../../api/solvers'
import { ApiError, toApiError } from '../../api/errors'
import type { FactoryConfigItem, ProblemItem, RunItem, SolverItem } from '../../types'

export function DetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { showToast } = useToast()

  const [problem, setProblem] = useState<ProblemItem | null>(null)
  const [nameInput, setNameInput] = useState('')
  const [savingName, setSavingName] = useState(false)
  const [factoryConfig, setFactoryConfig] = useState<FactoryConfigItem | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<ApiError | null>(null)
  const [actionError, setActionError] = useState<ApiError | null>(null)
  const [showDeleteModal, setShowDeleteModal] = useState(false)
  const [runs, setRuns] = useState<RunItem[]>([])
  const [solvers, setSolvers] = useState<SolverItem[]>([])
  const [deleteRunTarget, setDeleteRunTarget] = useState<RunItem | null>(null)

  const loadRuns = useCallback(async () => {
    if (!id) return
    try {
      const res = await fetchRunsPage({ problem_id: id, limit: 50, offset: 0 })
      setRuns(res.items)
    } catch {
      // keep existing state
    }
  }, [id])

  useEffect(() => {
    loadRuns()
    fetchSolvers().then(setSolvers).catch(() => setSolvers([]))
  }, [loadRuns])

  const hasActiveRuns = useMemo(() => runs.some((r) => isRunActive(r.status)), [runs])

  useEffect(() => {
    if (!hasActiveRuns) return
    const timer = window.setInterval(() => {
      loadRuns()
    }, 5000)
    return () => window.clearInterval(timer)
  }, [hasActiveRuns, loadRuns])

  const solverById = useMemo(() => {
    const map: Record<string, SolverItem> = {}
    for (const s of solvers) map[s.id] = s
    return map
  }, [solvers])

  const handleDeleteRun = async () => {
    if (!deleteRunTarget) return
    const target = deleteRunTarget
    setDeleteRunTarget(null)
    try {
      await deleteRun(target.id)
      await loadRuns()
      showToast('Run deleted', 'success')
    } catch (err) {
      setActionError(toApiError(err, 'Failed to delete run'))
    }
  }

  useEffect(() => {
    if (!id) return
    fetchProblemById(id)
      .then((data) => {
        setLoadError(null)
        setProblem(data)
        setNameInput(data.name || '')
        return fetchFactoryConfigById(data.factory_config_id)
          .then((cfg) => setFactoryConfig(cfg))
          .catch(() => setFactoryConfig(null))
      })
      .catch((err) => setLoadError(toApiError(err, 'Failed to load problem')))
      .finally(() => setLoading(false))
  }, [id])

  const breadcrumbs = useMemo(() => {
    if (!problem) return null
    return [
      { label: 'Home', to: '/' },
      { label: 'Problems', to: '/problems' },
      { label: problem.name || `Problem ${problem.id.slice(0, 8)}…` },
    ]
  }, [problem])

  useBreadcrumbs(breadcrumbs)

  const handleSaveName = async () => {
    if (!id || !problem) return
    setSavingName(true)
    setActionError(null)
    const nextName = nameInput.trim() || null
    try {
      await updateProblemName(id, nextName)
      setProblem({ ...problem, name: nextName })
      setNameInput(nextName || '')
      showToast('Problem name updated', 'success')
    } catch (err) {
      setActionError(toApiError(err, 'Failed to update problem name'))
    } finally {
      setSavingName(false)
    }
  }

  const handleDelete = async () => {
    if (!id) return
    setActionError(null)
    try {
      await deleteProblem(id)
      showToast('Problem deleted', 'success')
      navigate('/problems')
    } catch (err) {
      setActionError(toApiError(err, 'Failed to delete problem'))
      setShowDeleteModal(false)
    }
  }

  if (loading) {
    return (
      <PageShell>
        <PageHeader title="Problem Details" />
        <SectionCard>
          <Box sx={{ display: 'flex', justifyContent: 'center', padding: '40px' }}>
            <CircularProgress sx={{ color: '#2e7d32' }} />
          </Box>
        </SectionCard>
      </PageShell>
    )
  }

  if (loadError || !problem) {
    return (
      <PageShell>
        <PageHeader title="Problem Details" />
        {loadError ? (
          <ApiErrorAlert error={loadError} />
        ) : (
          <SectionCard>
            <Typography sx={{ fontSize: '14px', color: '#d93025', textAlign: 'center' }}>
              Problem not found
            </Typography>
          </SectionCard>
        )}
      </PageShell>
    )
  }

  const isNameChanged = nameInput.trim() !== (problem.name || '')

  return (
    <PageShell>
      <PageHeader
        title={problem.name || `Problem ${problem.id.slice(0, 8)}…`}
        action={
          <Button
            variant="contained"
            onClick={() => setShowDeleteModal(true)}
            sx={{
              backgroundColor: '#d93025',
              color: '#fff',
              borderRadius: '6px',
              padding: '10px 20px',
              fontSize: '14px',
              fontWeight: 500,
              textTransform: 'none',
              boxShadow: 'none',
              '&:hover': { backgroundColor: '#c5221f' },
            }}
          >
            Delete Problem
          </Button>
        }
      />

      {actionError && <ApiErrorAlert error={actionError} onClose={() => setActionError(null)} />}

      {/* Editable Problem Name + Linked Factory Config */}
      <SectionCard>
        <Box sx={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: '16px', flexWrap: 'wrap' }}>
          <Box sx={{ display: 'flex', alignItems: 'flex-end', gap: '12px', flexWrap: 'wrap', flex: 1, minWidth: '260px' }}>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: '6px', flex: 1, maxWidth: '420px' }}>
              <Typography component="label" sx={{ fontSize: '13px', fontWeight: 500, color: '#5f6368' }}>
                Problem Name:
              </Typography>
              <TextField
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="Enter problem name..."
                size="small"
                variant="outlined"
                sx={{
                  backgroundColor: '#fff',
                  '& .MuiOutlinedInput-root': {
                    borderRadius: '6px',
                    '&.Mui-focused fieldset': { borderColor: '#2e7d32' },
                  },
                }}
              />
            </Box>
            {isNameChanged && (
              <Button
                variant="contained"
                onClick={handleSaveName}
                disabled={savingName}
                sx={{
                  backgroundColor: '#2e7d32',
                  '&:hover': { backgroundColor: '#1b5e20' },
                  textTransform: 'none',
                  borderRadius: '6px',
                  padding: '8px 18px',
                  fontSize: '14px',
                  fontWeight: 500,
                  boxShadow: 'none',
                  height: '40px',
                }}
              >
                {savingName ? 'Saving...' : 'Save Name'}
              </Button>
            )}
          </Box>

          <Box sx={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <Typography sx={{ fontSize: '13px', color: '#5f6368', fontWeight: 500 }}>
              Factory Configuration:
            </Typography>
            <Chip
              component={Link}
              to={`/configs/${problem.factory_config_id}`}
              clickable
              label={
                factoryConfig?.name
                  ? `${factoryConfig.name} (${problem.factory_config_id.slice(0, 8)}…)`
                  : problem.factory_config_id
              }
              size="small"
              sx={{
                backgroundColor: '#e8f0fe',
                color: '#1a73e8',
                fontWeight: 500,
                fontSize: '12px',
                borderRadius: '4px',
              }}
            />
          </Box>
        </Box>
      </SectionCard>

      <MetaInfoBox
        items={[
          { label: 'Problem ID', value: problem.id, copyValue: problem.id },
          {
            label: 'Factory Config ID',
            value: problem.factory_config_id,
            copyValue: problem.factory_config_id,
          },
          { label: 'Created At', value: new Date(problem.created_at).toLocaleString() },
        ]}
      />

      <SectionCard>
        <ProblemSummaryViewer
          order={problem.order}
          problem={problem.problem}
          summary={problem.summary}
          factoryConfigData={(factoryConfig?.config as FactoryConfigData) ?? null}
        />
      </SectionCard>

      <SectionCard
        title={`Runs & Solutions (${runs.length})`}
        subtitle="Execution history and generated schedules for this problem."
        action={
          <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <LivePollingIndicator active={hasActiveRuns} onRefresh={loadRuns} />
            <Button
              component={Link}
              to={`/runs/new?problem=${encodeURIComponent(problem.id)}`}
              variant="contained"
              size="small"
              startIcon={<PlayArrowIcon />}
              sx={{
                backgroundColor: '#2e7d32',
                '&:hover': { backgroundColor: '#1b5e20' },
                textTransform: 'none',
                borderRadius: '6px',
                boxShadow: 'none',
              }}
            >
              Run Solver
            </Button>
          </Box>
        }
      >
        <RunsTable
          runs={runs}
          solverById={solverById}
          hideProblemColumn
          emptyMessage='No runs executed on this problem yet. Click "Run Solver" to start one.'
          onDelete={setDeleteRunTarget}
        />
      </SectionCard>

      {deleteRunTarget && (
        <ConfirmModal
          title="Delete Run"
          message={`Delete run ${deleteRunTarget.id.slice(0, 8)}… and its solutions?`}
          confirmLabel="Delete"
          onConfirm={handleDeleteRun}
          onCancel={() => setDeleteRunTarget(null)}
        />
      )}

      {showDeleteModal && (
        <ConfirmModal
          title="Delete Problem"
          message={`Are you sure you want to delete "${problem.name || `Problem ${problem.id.slice(0, 8)}…`}"? This action cannot be undone.`}
          confirmLabel="Delete"
          onConfirm={handleDelete}
          onCancel={() => setShowDeleteModal(false)}
        />
      )}
    </PageShell>
  )
}
