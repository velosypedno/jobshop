import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  TextField,
  Tooltip,
} from '@mui/material'
import ContentCopyIcon from '@mui/icons-material/ContentCopy'
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined'
import PlayArrowIcon from '@mui/icons-material/PlayArrow'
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
import { SolverParamsViewer } from '../../components/solver/SolverParamsViewer'
import { findBuilderByIdentity, getFamilyStyle } from '../../components/solver/familyMeta'
import { RunSetsTable } from '../../components/run/RunSetsTable'
import { LivePollingIndicator, isAggregateActive } from '../../components/run/StatusChips'
import {
  deleteSolver,
  fetchSolverBuilders,
  fetchSolverById,
  updateSolverMetadata,
} from '../../api/solvers'
import { deleteRunSet, fetchRunSetsPage } from '../../api/runSets'
import { fetchProblems } from '../../api/problems'
import { ApiError, toApiError } from '../../api/errors'
import type { ProblemItem, RunSetItem, SolverBuilderInfo, SolverItem } from '../../types'

export function DetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { showToast } = useToast()

  const [solver, setSolver] = useState<SolverItem | null>(null)
  const [builders, setBuilders] = useState<SolverBuilderInfo[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<ApiError | null>(null)

  const [editName, setEditName] = useState('')
  const [editDescription, setEditDescription] = useState('')
  const [savingMeta, setSavingMeta] = useState(false)
  const [showDeleteModal, setShowDeleteModal] = useState(false)
  const [runSets, setRunSets] = useState<RunSetItem[]>([])
  const [problems, setProblems] = useState<ProblemItem[]>([])
  const [deleteRunSetTarget, setDeleteRunSetTarget] = useState<RunSetItem | null>(null)

  const loadRunSets = useCallback(async () => {
    if (!id) return
    try {
      const res = await fetchRunSetsPage({ solver_id: id, limit: 50, offset: 0 })
      setRunSets(res.items)
    } catch {
      // keep existing state
    }
  }, [id])

  useEffect(() => {
    loadRunSets()
    fetchProblems().then(setProblems).catch(() => setProblems([]))
  }, [loadRunSets])

  const hasActiveRunSets = useMemo(
    () => runSets.some((rs) => isAggregateActive(rs.status)),
    [runSets],
  )

  useEffect(() => {
    if (!hasActiveRunSets) return
    const timer = window.setInterval(() => {
      loadRunSets()
    }, 5000)
    return () => window.clearInterval(timer)
  }, [hasActiveRunSets, loadRunSets])

  const problemNameById = useMemo(() => {
    const map: Record<string, string> = {}
    for (const p of problems) {
      if (p.name) map[p.id] = p.name
    }
    return map
  }, [problems])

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

  const breadcrumbs = useMemo(() => {
    if (!solver) return null
    return [
      { label: 'Home', to: '/' },
      { label: 'Solvers', to: '/solvers' },
      { label: solver.name },
    ]
  }, [solver])

  useBreadcrumbs(breadcrumbs)

  useEffect(() => {
    if (!id) return
    let cancelled = false
    setLoading(true)

    Promise.all([
      fetchSolverById(id),
      fetchSolverBuilders().catch(() => [] as SolverBuilderInfo[]),
    ])
      .then(([solverItem, builderList]) => {
        if (cancelled) return
        setError(null)
        setSolver(solverItem)
        setBuilders(builderList)
        setEditName(solverItem.name)
        setEditDescription(solverItem.description || '')
      })
      .catch((err) => {
        if (!cancelled) setError(toApiError(err, 'Failed to load solver'))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [id])

  const builderInfo = useMemo(() => {
    if (!solver) return undefined
    return findBuilderByIdentity(builders, solver)
  }, [builders, solver])

  const hasMetaChanges = useMemo(() => {
    if (!solver) return false
    return (
      editName.trim() !== solver.name ||
      editDescription.trim() !== (solver.description || '')
    )
  }, [solver, editName, editDescription])

  const handleSaveMetadata = async () => {
    if (!solver) return
    const trimmedName = editName.trim()
    if (!trimmedName) {
      setError(new ApiError(400, null, 'Solver name cannot be empty.'))
      return
    }

    setSavingMeta(true)
    setError(null)
    try {
      const updated = await updateSolverMetadata(solver.id, {
        name: trimmedName,
        description: editDescription.trim() || null,
      })
      setSolver(updated)
      setEditName(updated.name)
      setEditDescription(updated.description || '')
      showToast('Solver metadata updated', 'success')
    } catch (err) {
      setError(toApiError(err, 'Failed to update solver metadata'))
    } finally {
      setSavingMeta(false)
    }
  }

  const handleDelete = async () => {
    if (!solver) return
    setShowDeleteModal(false)
    try {
      await deleteSolver(solver.id)
      showToast(`Solver "${solver.name}" deleted`, 'success')
      navigate('/solvers')
    } catch (err) {
      setError(toApiError(err, 'Failed to delete solver'))
    }
  }

  const canClone = Boolean(solver && solver.is_available && !solver.is_deprecated)

  return (
    <PageShell>
      <PageHeader
        title={solver ? solver.name : 'Solver Details'}
        onBack={() => navigate('/solvers')}
        backLabel="← Back to Solvers"
        action={
          solver ? (
            <Box sx={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <Tooltip
                title={
                  canClone
                    ? 'Create a new solver pre-filled with these parameters'
                    : 'Cannot clone: builder is deprecated or unavailable'
                }
              >
                <span>
                  <Button
                    variant="outlined"
                    size="small"
                    disabled={!canClone}
                    startIcon={<ContentCopyIcon fontSize="small" />}
                    onClick={() => navigate(`/solvers/new?clone=${encodeURIComponent(solver.id)}`)}
                    sx={{
                      textTransform: 'none',
                      borderColor: '#1a73e8',
                      color: '#1a73e8',
                      borderRadius: '6px',
                      '&:hover': { borderColor: '#1557b0', backgroundColor: '#e8f0fe' },
                    }}
                  >
                    Clone
                  </Button>
                </span>
              </Tooltip>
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
      ) : solver ? (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {!solver.is_available && (
            <Alert severity="error" sx={{ borderRadius: '8px' }}>
              The builder <code>{solver.family}/{solver.subtype}/{solver.version}</code> is no longer registered on the backend. This solver is kept for historical reference and cannot be executed or cloned.
            </Alert>
          )}
          {solver.is_available && solver.is_deprecated && (
            <Alert severity="warning" sx={{ borderRadius: '8px' }}>
              This solver uses a <strong>deprecated</strong> builder version. Existing runs remain supported, but new solvers cannot be created from this builder.
            </Alert>
          )}

          {/* Read-only Builder & Record Identity */}
          <MetaInfoBox
            items={[
              { label: 'ID', value: <code>{solver.id}</code>, copyValue: solver.id },
              {
                label: 'Builder',
                value: (() => {
                  const famStyle = getFamilyStyle(solver.family)
                  return (
                    <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                      <Chip
                        label={famStyle.label}
                        size="small"
                        sx={{
                          height: '20px',
                          fontSize: '11px',
                          fontWeight: 600,
                          backgroundColor: famStyle.bg,
                          color: famStyle.color,
                          border: `1px solid ${famStyle.border}`,
                          borderRadius: '4px',
                        }}
                      />
                      <code>{solver.subtype}</code>
                      <Chip
                        label={`v${solver.version}`}
                        size="small"
                        sx={{
                          height: '20px',
                          fontSize: '11px',
                          fontFamily: 'monospace',
                          backgroundColor: '#e8f5e9',
                          color: '#2e7d32',
                          borderRadius: '4px',
                        }}
                      />
                    </Box>
                  )
                })(),
              },
              ...(builderInfo
                ? [{ label: 'Algorithm', value: `${builderInfo.display_name} — ${builderInfo.description}` }]
                : []),
              { label: 'Created At', value: new Date(solver.created_at).toLocaleString() },
            ]}
          />

          {/* Editable User Metadata (Name + Description) */}
          <SectionCard
            title="Editable Metadata"
            subtitle="Builder and hyperparameters are immutable; only name and notes can be updated."
          >
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', md: '1fr 1.5fr' },
                gap: '12px',
              }}
            >
              <TextField
                size="small"
                required
                label="Solver Name"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
              />
              <TextField
                size="small"
                label="Description / Notes"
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
                disabled={!hasMetaChanges || savingMeta || editName.trim() === ''}
                startIcon={savingMeta ? <CircularProgress size={14} color="inherit" /> : <SaveIcon />}
                onClick={handleSaveMetadata}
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

          {/* Read-only Hyperparameters Viewer */}
          <SectionCard>
            <SolverParamsViewer
              params={solver.params}
              schema={builderInfo?.param_schema}
            />
          </SectionCard>

          {/* Run Sets History for this Solver */}
          <SectionCard
            title={`Run Sets History (${runSets.length})`}
            subtitle="Problems and batches where this solver preset has been benchmarked."
            action={
              <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <LivePollingIndicator active={hasActiveRunSets} onRefresh={loadRunSets} />
                <Button
                  component={Link}
                  to={`/runs/new?solver=${encodeURIComponent(solver.id)}`}
                  variant="contained"
                  size="small"
                  disabled={!solver.is_available}
                  startIcon={<PlayArrowIcon />}
                  sx={{
                    backgroundColor: '#2e7d32',
                    '&:hover': { backgroundColor: '#1b5e20' },
                    textTransform: 'none',
                    borderRadius: '6px',
                    boxShadow: 'none',
                  }}
                >
                  Launch Run Set
                </Button>
              </Box>
            }
          >
            <RunSetsTable
              runSets={runSets}
              problemNameById={problemNameById}
              hideSolverColumn
              emptyMessage='This solver has not been used in any run sets yet. Click "Launch Run Set" to launch one.'
              onDelete={setDeleteRunSetTarget}
            />
          </SectionCard>
        </Box>
      ) : null}

      {deleteRunSetTarget && (
        <ConfirmModal
          title="Delete Run Set"
          message={`Delete run set "${deleteRunSetTarget.name || `${deleteRunSetTarget.id.slice(0, 8)}…`}" and all ${deleteRunSetTarget.planned_runs} of its runs & solutions?`}
          confirmLabel="Delete"
          onConfirm={handleDeleteRunSet}
          onCancel={() => setDeleteRunSetTarget(null)}
        />
      )}

      {showDeleteModal && solver && (
        <ConfirmModal
          title="Delete Solver"
          message={`Are you sure you want to delete solver "${solver.name}"? This action cannot be undone.`}
          confirmLabel="Delete"
          onConfirm={handleDelete}
          onCancel={() => setShowDeleteModal(false)}
        />
      )}
    </PageShell>
  )
}
