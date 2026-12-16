import { useState, useEffect } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { Alert, Box, Button, CircularProgress, Typography } from '@mui/material'
import type { CreateFactoryConfigResponse, FactoryConfigItem } from '../../types'
import { ConfirmModal, PageCard, PageHeader } from '../../components/common/CommonComponents'
import { ApiErrorAlert } from '../../components/common/ApiErrorAlert'
import { FactoryConfigErrorPanel } from '../../components/factory-config/FactoryConfigErrorPanel'
import { UploadConfigForm } from '../../components/factory-config/UploadConfigForm'
import { FactoryConfigTable } from '../../components/factory-config/FactoryConfigTable'
import { fetchFactoryConfigs, uploadFactoryConfig, deleteFactoryConfig } from '../../api/factoryConfigs'
import { ApiError, isFactoryConfigError, toApiError } from '../../api/errors'

export function ListPage() {
  const navigate = useNavigate()
  const [configs, setConfigs] = useState<FactoryConfigItem[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<ApiError | null>(null)
  const [uploadError, setUploadError] = useState<ApiError | null>(null)
  const [uploadedInvalid, setUploadedInvalid] = useState<CreateFactoryConfigResponse | null>(null)
  const [actionError, setActionError] = useState<ApiError | null>(null)
  const [uploading, setUploading] = useState(false)
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null)

  const loadConfigs = async () => {
    setLoading(true)
    setLoadError(null)
    try {
      const items = await fetchFactoryConfigs()
      setConfigs(items)
    } catch (err) {
      setLoadError(toApiError(err, 'Failed to load configs'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadConfigs()
  }, [])

  const handleUpload = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget
    const fileInput = form.elements.namedItem('file') as HTMLInputElement
    const nameInput = form.elements.namedItem('name') as HTMLInputElement

    if (!fileInput.files || fileInput.files.length === 0) return

    const formData = new FormData()
    formData.append('file', fileInput.files[0])
    if (nameInput.value) {
      formData.append('name', nameInput.value)
    }

    setUploading(true)
    setUploadError(null)
    setUploadedInvalid(null)
    try {
      const created = await uploadFactoryConfig(formData)
      form.reset()
      if (!created.is_valid && created.validation_error) {
        setUploadedInvalid(created)
      }
      await loadConfigs()
    } catch (err) {
      setUploadError(toApiError(err, 'Upload failed'))
    } finally {
      setUploading(false)
    }
  }

  const handleDelete = async () => {
    if (!deleteTargetId) return
    setActionError(null)
    try {
      await deleteFactoryConfig(deleteTargetId)
      setConfigs(configs.filter((c) => c.id !== deleteTargetId))
    } catch (err) {
      setActionError(toApiError(err, 'Delete failed'))
    } finally {
      setDeleteTargetId(null)
    }
  }

  return (
    <PageCard>
      <PageHeader
        title="Factory Configurations"
        action={
          <Button
            variant="contained"
            onClick={() => navigate('/configs/new')}
            sx={{
              backgroundColor: '#1a73e8',
              '&:hover': { backgroundColor: '#1557b0' },
              textTransform: 'none',
              borderRadius: '6px',
              padding: '9px 18px',
              fontSize: '14px',
              fontWeight: 500,
              boxShadow: 'none',
            }}
          >
            + New in Editor
          </Button>
        }
      />

      <UploadConfigForm uploading={uploading} onSubmit={handleUpload} />

      {uploadedInvalid && uploadedInvalid.validation_error && (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <Alert
            severity="warning"
            onClose={() => setUploadedInvalid(null)}
            action={
              <Button
                component={Link}
                to={`/configs/new?parent=${uploadedInvalid.id}`}
                size="small"
                sx={{ textTransform: 'none', fontWeight: 600, color: '#b06000' }}
              >
                Fix in Editor
              </Button>
            }
            sx={{
              borderRadius: '8px',
              border: '1px solid #fdd663',
              backgroundColor: '#fef7e0',
              color: '#5f4300',
            }}
          >
            Configuration was saved as <strong>Invalid</strong> (ID: {uploadedInvalid.id.slice(0, 8)}…). Review the validation errors below or open it in the editor to create a fixed version.
          </Alert>
          <FactoryConfigErrorPanel
            details={uploadedInvalid.validation_error}
            onClose={() => setUploadedInvalid(null)}
          />
        </Box>
      )}

      {uploadError &&
        (isFactoryConfigError(uploadError) ? (
          <FactoryConfigErrorPanel
            details={uploadError.details}
            onClose={() => setUploadError(null)}
          />
        ) : (
          <ApiErrorAlert error={uploadError} onClose={() => setUploadError(null)} />
        ))}

      {actionError && (
        <ApiErrorAlert error={actionError} onClose={() => setActionError(null)} />
      )}

      <Box sx={{ overflowX: 'auto' }}>
        {loading && (
          <Box sx={{ display: 'flex', justifyContent: 'center', padding: '40px' }}>
            <CircularProgress sx={{ color: '#2e7d32' }} />
          </Box>
        )}

        {loadError && (
          <ApiErrorAlert error={loadError} onClose={() => setLoadError(null)} />
        )}

        {!loading && !loadError && configs.length === 0 && (
          <Typography sx={{ fontSize: '14px', color: '#5f6368', textAlign: 'center', padding: '40px 0' }}>
            No configurations found.
          </Typography>
        )}

        {!loading && configs.length > 0 && (
          <FactoryConfigTable
            configs={configs}
            onSelect={(id) => navigate(`/configs/${id}`)}
            onDerive={(id) => navigate(`/configs/new?parent=${id}`)}
            onDelete={(id) => setDeleteTargetId(id)}
          />
        )}
      </Box>

      {deleteTargetId && (
        <ConfirmModal
          title="Confirm Deletion"
          message="Are you sure you want to delete this configuration? This action cannot be undone."
          onConfirm={handleDelete}
          onCancel={() => setDeleteTargetId(null)}
        />
      )}
    </PageCard>
  )
}
