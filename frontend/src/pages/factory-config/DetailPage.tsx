import { useState, useEffect, useMemo } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { Box, Typography, Button, CircularProgress, Chip, Collapse, TextField, Tooltip } from '@mui/material'
import type { FactoryConfigItem, ProblemItem } from '../../types'
import { ConfirmModal, PageHeader, PageShell, SectionCard, MetaInfoBox } from '../../components/common/CommonComponents'
import { ApiErrorAlert } from '../../components/common/ApiErrorAlert'
import { useToast } from '../../components/common/ToastContext'
import { FactoryConfigErrorPanel } from '../../components/factory-config/FactoryConfigErrorPanel'
import { ProblemsTable } from '../../components/problem/ProblemsTable'
import { CreateProblemForm } from '../../components/problem/CreateProblemForm'
import { fetchFactoryConfigById, deleteFactoryConfig, updateFactoryConfigName } from '../../api/factoryConfigs'
import { deleteProblem, fetchProblemsByFactoryConfig } from '../../api/problems'
import { ApiError, toApiError } from '../../api/errors'
import { FactoryConfigViewer } from '../../components/factory-config/FactoryConfigViewer'
import type { FactoryConfigData } from '../../components/factory-config/FactoryConfigViewer'
import { useBreadcrumbs } from '../../components/layout/BreadcrumbContext'

export function DetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { showToast } = useToast()
  const [config, setConfig] = useState<FactoryConfigItem | null>(null)
  const [nameInput, setNameInput] = useState('')
  const [savingName, setSavingName] = useState(false)
  const [problems, setProblems] = useState<ProblemItem[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<ApiError | null>(null)
  const [actionError, setActionError] = useState<ApiError | null>(null)
  const [showDeleteModal, setShowDeleteModal] = useState(false)
  const [showCreateProblem, setShowCreateProblem] = useState(false)
  const [deleteProblemTargetId, setDeleteProblemTargetId] = useState<string | null>(null)

  useEffect(() => {
    if (!id) return
    Promise.all([
      fetchFactoryConfigById(id),
      fetchProblemsByFactoryConfig(id).catch(() => [] as ProblemItem[]),
    ])
      .then(([data, problemItems]) => {
        setLoadError(null)
        setConfig(data)
        setNameInput(data.name || '')
        setProblems(problemItems)
      })
      .catch((err) => setLoadError(toApiError(err, 'Failed to fetch config details')))
      .finally(() => setLoading(false))
  }, [id])

  const breadcrumbs = useMemo(() => {
    if (!config) return null
    return [
      { label: 'Home', to: '/' },
      { label: 'Configurations', to: '/configs' },
      { label: config.name || 'Unnamed Configuration' },
    ]
  }, [config])

  useBreadcrumbs(breadcrumbs)

  const handleSaveName = async () => {
    if (!id || !config) return
    setSavingName(true)
    setActionError(null)
    const nextName = nameInput.trim() || null
    try {
      await updateFactoryConfigName(id, nextName)
      setConfig({ ...config, name: nextName })
      setNameInput(nextName || '')
      showToast('Configuration name updated', 'success')
    } catch (err) {
      setActionError(toApiError(err, 'Failed to update configuration name'))
    } finally {
      setSavingName(false)
    }
  }

  const handleDelete = async () => {
    if (!id) return
    setActionError(null)
    try {
      await deleteFactoryConfig(id)
      showToast('Configuration deleted', 'success')
      navigate('/configs')
    } catch (err) {
      setActionError(toApiError(err, 'Delete failed'))
      setShowDeleteModal(false)
    }
  }

  const templateNameById = useMemo(() => {
    const map: Record<number, string> = {}
    const data = config?.config as FactoryConfigData | undefined
    for (const t of data?.job_templates ?? []) {
      if (t.name) map[t.id] = t.name
    }
    return map
  }, [config])

  const handleProblemCreated = async () => {
    setShowCreateProblem(false)
    showToast('Problem created', 'success')
    if (!id) return
    try {
      const updated = await fetchProblemsByFactoryConfig(id)
      setProblems(updated)
    } catch (err) {
      setActionError(toApiError(err, 'Failed to refresh problems list'))
    }
  }

  const handleDeleteProblem = async () => {
    if (!deleteProblemTargetId) return
    setActionError(null)
    try {
      await deleteProblem(deleteProblemTargetId)
      setProblems((prev) => prev.filter((p) => p.id !== deleteProblemTargetId))
      showToast('Problem deleted', 'success')
    } catch (err) {
      setActionError(toApiError(err, 'Failed to delete problem'))
    } finally {
      setDeleteProblemTargetId(null)
    }
  }

  if (loading) {
    return (
      <PageShell>
        <PageHeader title="Factory Configuration" />
        <SectionCard>
          <Box sx={{ display: 'flex', justifyContent: 'center', padding: '40px' }}>
            <CircularProgress sx={{ color: '#2e7d32' }} />
          </Box>
        </SectionCard>
      </PageShell>
    )
  }

  if (loadError || !config) {
    return (
      <PageShell>
        <PageHeader title="Factory Configuration" />
        {loadError ? (
          <ApiErrorAlert error={loadError} />
        ) : (
          <SectionCard>
            <Typography sx={{ fontSize: '14px', color: '#d93025', textAlign: 'center' }}>
              Configuration not found
            </Typography>
          </SectionCard>
        )}
      </PageShell>
    )
  }

  return (
    <PageShell>
      {/* Header Actions */}
      <PageHeader
        title={config.name || 'Unnamed Configuration'}
        action={
          <Box sx={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
            <Button
              variant="contained"
              onClick={() => navigate(`/configs/new?parent=${config.id}`)}
              sx={{
                backgroundColor: '#1a73e8',
                color: '#fff',
                borderRadius: '6px',
                padding: '10px 20px',
                fontSize: '14px',
                fontWeight: 500,
                textTransform: 'none',
                boxShadow: 'none',
                '&:hover': {
                  backgroundColor: '#1557b0',
                },
              }}
            >
              Create from this Config
            </Button>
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
                '&:hover': {
                  backgroundColor: '#c5221f',
                },
              }}
            >
              Delete Config
            </Button>
          </Box>
        }
      />

      {/* Action Error Alert (Rename / Delete) */}
      {actionError && (
        <ApiErrorAlert error={actionError} onClose={() => setActionError(null)} />
      )}

      {/* Editable Configuration Name + Status Badges */}
      <SectionCard>
        <Box sx={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: '16px', flexWrap: 'wrap' }}>
          <Box sx={{ display: 'flex', alignItems: 'flex-end', gap: '12px', flexWrap: 'wrap', flex: 1, minWidth: '260px' }}>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: '6px', flex: 1, maxWidth: '420px' }}>
              <Typography component="label" sx={{ fontSize: '13px', fontWeight: 500, color: '#5f6368' }}>
                Configuration Name:
              </Typography>
              <TextField
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="Enter configuration name..."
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
            {nameInput.trim() !== (config.name || '') && (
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

          {/* Status + Parent Lineage Badges */}
          <Box sx={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <Chip
              label={config.is_valid ? 'Valid Configuration' : 'Invalid Configuration'}
              size="small"
              sx={{
                backgroundColor: config.is_valid ? '#e8f5e9' : '#fce8e6',
                color: config.is_valid ? '#2e7d32' : '#c5221f',
                fontWeight: 600,
                fontSize: '12px',
                borderRadius: '4px',
              }}
            />
            {config.parent_id && (
              <Chip
                component={Link}
                to={`/configs/${config.parent_id}`}
                clickable
                label={`Parent: ${config.parent_id}`}
                size="small"
                sx={{
                  backgroundColor: '#e8f0fe',
                  color: '#1a73e8',
                  fontWeight: 500,
                  fontSize: '12px',
                  borderRadius: '4px',
                  fontFamily: 'monospace',
                }}
              />
            )}
          </Box>
        </Box>
      </SectionCard>

      {/* Meta Info Box */}
      <MetaInfoBox
        items={[
          { label: 'ID', value: config.id, copyValue: config.id },
          ...(config.parent_id
            ? [{ label: 'Parent ID', value: config.parent_id, copyValue: config.parent_id }]
            : []),
          { label: 'Version', value: config.version },
          { label: 'Created At', value: new Date(config.created_at).toLocaleString() },
        ]}
      />

      {/* Persisted Validation Errors (if invalid) */}
      {!config.is_valid && config.validation_error && (
        <FactoryConfigErrorPanel details={config.validation_error} />
      )}

      {/* Visual & Raw JSON Viewer */}
      <SectionCard>
        <FactoryConfigViewer
          configData={config.config as FactoryConfigData}
          validationError={config.validation_error}
        />
      </SectionCard>

      {/* Problems for this Factory Configuration */}
      <SectionCard>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <Typography variant="h6" sx={{ fontSize: '18px', color: '#202124', fontWeight: 600 }}>
            Problems ({problems.length})
          </Typography>
          <Tooltip
            title={
              config.is_valid
                ? 'Create a new scheduling problem from this configuration'
                : 'Cannot create a problem from an invalid configuration'
            }
          >
            <span>
              <Button
                variant="contained"
                size="small"
                disabled={!config.is_valid}
                onClick={() => setShowCreateProblem((prev) => !prev)}
                sx={{
                  backgroundColor: showCreateProblem ? '#5f6368' : '#2e7d32',
                  '&:hover': { backgroundColor: showCreateProblem ? '#3c4043' : '#1b5e20' },
                  textTransform: 'none',
                  borderRadius: '6px',
                  padding: '8px 16px',
                  fontSize: '13px',
                  fontWeight: 500,
                  boxShadow: 'none',
                }}
              >
                {showCreateProblem ? 'Close Form' : '+ Create Problem'}
              </Button>
            </span>
          </Tooltip>
        </Box>

        <Collapse in={showCreateProblem && config.is_valid} timeout="auto" unmountOnExit>
          <Box
            sx={{
              p: '20px',
              borderRadius: '8px',
              border: '1px solid #dadce0',
              backgroundColor: '#fafafa',
            }}
          >
            <CreateProblemForm
              fixedConfig={config}
              onCreated={handleProblemCreated}
              onCancel={() => setShowCreateProblem(false)}
            />
          </Box>
        </Collapse>

        {problems.length === 0 ? (
          <Box
            sx={{
              p: '24px',
              borderRadius: '8px',
              border: '1px dashed #dadce0',
              backgroundColor: '#f8f9fa',
              color: '#5f6368',
              fontSize: '13px',
              textAlign: 'center',
            }}
          >
            {config.is_valid
              ? 'No problems created for this configuration yet.'
              : 'Fix validation errors in a derived configuration before creating problems.'}
          </Box>
        ) : (
          <ProblemsTable
            problems={problems}
            showFactoryConfigColumn={false}
            templateNameById={templateNameById}
            onSelect={(problemId) => navigate(`/problems/${problemId}`)}
            onDelete={(problemId) => setDeleteProblemTargetId(problemId)}
          />
        )}
      </Box>
      </SectionCard>

      {/* Delete Problem Confirmation Modal */}
      {deleteProblemTargetId && (() => {
        const targetProb = problems.find((p) => p.id === deleteProblemTargetId)
        const targetLabel = targetProb?.name || `Problem ${deleteProblemTargetId.slice(0, 8)}…`
        return (
          <ConfirmModal
            title="Delete Problem"
            message={`Are you sure you want to delete "${targetLabel}"? This action cannot be undone.`}
            confirmLabel="Delete"
            onConfirm={handleDeleteProblem}
            onCancel={() => setDeleteProblemTargetId(null)}
          />
        )
      })()}

      {/* Delete Confirmation Modal */}
      {showDeleteModal && (
        <ConfirmModal
          title="Delete Configuration"
          message={`Are you sure you want to delete "${config.name || 'Unnamed Configuration'}"? This action cannot be undone.`}
          confirmLabel="Delete"
          onConfirm={handleDelete}
          onCancel={() => setShowDeleteModal(false)}
        />
      )}
    </PageShell>
  )
}
