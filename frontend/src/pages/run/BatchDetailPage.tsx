import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  Box,
  Button,
  Chip,
  CircularProgress,
  LinearProgress,
  TextField,
  Typography,
} from '@mui/material'
import AddIcon from '@mui/icons-material/Add'
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined'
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
  BatchStatusChip,
  LivePollingIndicator,
  isBatchActive,
} from '../../components/run/StatusChips'
import { BatchProblemGroups } from '../../components/run/BatchProblemGroups'
import { ExpandBatchModal } from '../../components/run/ExpandBatchModal'
import {
  deleteBatch,
  fetchBatchById,
  updateBatchMetadata,
  type ExpandBatchResponse,
} from '../../api/batches'
import { deleteRunSet, fetchRunSetsPage } from '../../api/runSets'
import { fetchProblems } from '../../api/problems'
import { fetchSolvers } from '../../api/solvers'
import { ApiError, toApiError } from '../../api/errors'
import type { BatchItem, ProblemItem, RunSetItem, SolverItem } from '../../types'

export function BatchDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { showToast } = useToast()

  const [batch, setBatch] = useState<BatchItem | null>(null)
  const [runSets, setRunSets] = useState<RunSetItem[]>([])
  const [loadingRunSets, setLoadingRunSets] = useState(true)
  const [problems, setProblems] = useState<ProblemItem[]>([])
  const [solvers, setSolvers] = useState<SolverItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<ApiError | null>(null)

  const [editName, setEditName] = useState('')
  const [editDescription, setEditDescription] = useState('')
  const [savingMeta, setSavingMeta] = useState(false)
  const [showDeleteModal, setShowDeleteModal] = useState(false)
  const [showExpandModal, setShowExpandModal] = useState(false)
  const [deleteRunSetTarget, setDeleteRunSetTarget] = useState<RunSetItem | null>(null)

  const breadcrumbs = useMemo(() => {
    if (!batch) return null
    return [
      { label: 'Home', to: '/' },
      { label: 'Runs & Solutions', to: '/runs?tab=batches' },
      { label: batch.name },
    ]
  }, [batch])

  useBreadcrumbs(breadcrumbs)

  const loadBatch = useCallback(
    async (silent = false) => {
      if (!id) return
      if (!silent) setLoading(true)
      try {
        const data = await fetchBatchById(id)
        setBatch(data)
        if (!silent) {
          setEditName(data.name)
          setEditDescription(data.description || '')
        }
        setError(null)
      } catch (err) {
        if (!silent) setError(toApiError(err, 'Failed to load batch'))
      } finally {
        if (!silent) setLoading(false)
      }
    },
    [id],
  )

  const loadRunSets = useCallback(
    async (silent = false) => {
      if (!id) return
      if (!silent) setLoadingRunSets(true)
      try {
        const allItems: RunSetItem[] = []
        let offset = 0
        const pageSize = 100
        while (true) {
          const res = await fetchRunSetsPage({
            batch_id: id,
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
        if (!silent) setError(toApiError(err, 'Failed to load batch run sets'))
      } finally {
        if (!silent) setLoadingRunSets(false)
      }
    },
    [id],
  )

  useEffect(() => {
    loadBatch()
  }, [loadBatch])

  useEffect(() => {
    loadRunSets()
  }, [loadRunSets])

  useEffect(() => {
    Promise.all([
      fetchProblems().catch(() => [] as ProblemItem[]),
      fetchSolvers().catch(() => [] as SolverItem[]),
    ]).then(([probs, sols]) => {
      setProblems(probs)
      setSolvers(sols)
    })
  }, [])

  const active = Boolean(batch && isBatchActive(batch.status))

  useEffect(() => {
    if (!active) return
    const timer = window.setInterval(() => {
      loadBatch(true)
      loadRunSets(true)
    }, 5000)
    return () => window.clearInterval(timer)
  }, [active, loadBatch, loadRunSets])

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

  const hasMetaChanges = Boolean(
    batch &&
      (editName.trim() !== batch.name || editDescription.trim() !== (batch.description || '')),
  )

  const handleSaveMeta = async () => {
    if (!batch || !editName.trim()) return
    setSavingMeta(true)
    setError(null)
    try {
      const updated = await updateBatchMetadata(batch.id, {
        name: editName.trim(),
        description: editDescription.trim() || null,
      })
      setBatch((prev) => (prev ? { ...prev, ...updated } : null))
      setEditName(updated.name)
      setEditDescription(updated.description || '')
      showToast('Batch metadata updated', 'success')
    } catch (err) {
      setError(toApiError(err, 'Failed to update batch'))
    } finally {
      setSavingMeta(false)
    }
  }

  const handleDeleteBatch = async () => {
    if (!batch) return
    setShowDeleteModal(false)
    try {
      await deleteBatch(batch.id)
      showToast(`Batch "${batch.name}" deleted`, 'success')
      navigate('/runs?tab=batches')
    } catch (err) {
      setError(toApiError(err, 'Failed to delete batch'))
    }
  }

  const handleExpanded = async (res: ExpandBatchResponse) => {
    setShowExpandModal(false)
    showToast(
      `Added ${res.added_run_sets_count} run ${res.added_run_sets_count === 1 ? 'set' : 'sets'} (${res.added_runs_count} runs)`,
      'success',
    )
    await Promise.all([loadBatch(true), loadRunSets(true)])
  }

  const handleDeleteRunSet = async () => {
    if (!deleteRunSetTarget) return
    const target = deleteRunSetTarget
    setDeleteRunSetTarget(null)
    try {
      await deleteRunSet(target.id)
      await Promise.all([loadBatch(true), loadRunSets(true)])
      showToast('Run set deleted', 'success')
    } catch (err) {
      setError(toApiError(err, 'Failed to delete run set'))
    }
  }

  const doneCount = batch ? batch.counts.completed + batch.counts.failed : 0
  const progressPct =
    batch && batch.counts.total > 0 ? Math.round((doneCount / batch.counts.total) * 100) : 100

  return (
    <PageShell>
      <PageHeader
        title={batch ? batch.name : 'Batch Details'}
        onBack={() => navigate('/runs?tab=batches')}
        backLabel="← Back to Batches"
        action={
          batch ? (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <LivePollingIndicator
                active={active}
                onRefresh={() => {
                  loadBatch()
                  loadRunSets()
                }}
              />
              <Button
                variant="contained"
                size="small"
                startIcon={<AddIcon fontSize="small" />}
                onClick={() => setShowExpandModal(true)}
                sx={{
                  textTransform: 'none',
                  backgroundColor: '#2e7d32',
                  '&:hover': { backgroundColor: '#1b5e20' },
                  borderRadius: '6px',
                  boxShadow: 'none',
                }}
              >
                Expand Batch
              </Button>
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
                Delete Batch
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
          {/* Progress Card */}
          <SectionCard>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <BatchStatusChip status={batch.status} />
                <Chip label={`Run Sets: ${batch.run_sets_count}`} size="small" sx={{ fontFamily: 'monospace', fontSize: '12px' }} />
                <Chip label={`Total Runs: ${batch.counts.total}`} size="small" sx={{ fontFamily: 'monospace', fontSize: '12px' }} />
                <Chip label={`Completed: ${batch.counts.completed}`} size="small" sx={{ backgroundColor: '#e8f5e9', color: '#2e7d32', fontFamily: 'monospace', fontSize: '12px' }} />
                {batch.counts.running > 0 && (
                  <Chip label={`Running: ${batch.counts.running}`} size="small" sx={{ backgroundColor: '#e8f0fe', color: '#1967d2', fontFamily: 'monospace', fontSize: '12px' }} />
                )}
                {batch.counts.pending > 0 && (
                  <Chip label={`Pending: ${batch.counts.pending}`} size="small" sx={{ backgroundColor: '#f1f3f4', color: '#5f6368', fontFamily: 'monospace', fontSize: '12px' }} />
                )}
                {batch.counts.failed > 0 && (
                  <Chip label={`Failed: ${batch.counts.failed}`} size="small" sx={{ backgroundColor: '#fce8e6', color: '#c5221f', fontFamily: 'monospace', fontSize: '12px' }} />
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
                  backgroundColor: batch.counts.failed > 0 ? '#f29900' : '#2e7d32',
                  borderRadius: '999px',
                },
              }}
            />
          </SectionCard>

          <MetaInfoBox
            items={[
              { label: 'Batch ID', value: <code>{batch.id}</code>, copyValue: batch.id },
              { label: 'Run Sets', value: String(batch.run_sets_count) },
              { label: 'Total Runs', value: String(batch.counts.total) },
              { label: 'Created At', value: new Date(batch.created_at).toLocaleString() },
            ]}
          />

          <SectionCard title="Editable Metadata" subtitle="Update batch name and experiment notes.">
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
                label="Batch Name"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
              />
              <TextField
                size="small"
                label="Description"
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
                disabled={!hasMetaChanges || savingMeta || !editName.trim()}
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

          <SectionCard
            title={`Results by Problem (${runSets.length} ${runSets.length === 1 ? 'run set' : 'run sets'})`}
            subtitle="Run sets are grouped by Problem and ranked from best solver (top) to worst (bottom)."
          >
            {loadingRunSets ? (
              <Box sx={{ display: 'flex', justifyContent: 'center', py: '36px' }}>
                <CircularProgress size={28} sx={{ color: '#2e7d32' }} />
              </Box>
            ) : (
              <BatchProblemGroups
                batchId={batch.id}
                runSets={runSets}
                problemNameById={problemNameById}
                solverById={solverById}
                onDelete={setDeleteRunSetTarget}
              />
            )}
          </SectionCard>
        </>
      ) : null}

      {batch && (
        <ExpandBatchModal
          open={showExpandModal}
          batchId={batch.id}
          batchName={batch.name}
          runSets={runSets}
          problems={problems}
          solvers={solvers}
          onClose={() => setShowExpandModal(false)}
          onExpanded={handleExpanded}
        />
      )}

      {showDeleteModal && batch && (
        <ConfirmModal
          title="Delete Batch"
          message={`Delete batch "${batch.name}" along with all ${batch.run_sets_count} run sets (${batch.counts.total} runs) and solutions? This cannot be undone.`}
          confirmLabel="Delete"
          onConfirm={handleDeleteBatch}
          onCancel={() => setShowDeleteModal(false)}
        />
      )}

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
