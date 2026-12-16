import { useState, useEffect, useMemo } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { Box, Typography, Button, CircularProgress, Chip } from '@mui/material'
import type { FactoryConfigItem } from '../../types'
import { ConfirmModal, PageCard, PageHeader, MetaInfoBox } from '../../components/common/CommonComponents'
import { ApiErrorAlert } from '../../components/common/ApiErrorAlert'
import { FactoryConfigErrorPanel } from '../../components/factory-config/FactoryConfigErrorPanel'
import { fetchFactoryConfigById, deleteFactoryConfig } from '../../api/factoryConfigs'
import { ApiError, toApiError } from '../../api/errors'
import { FactoryConfigViewer } from '../../components/factory-config/FactoryConfigViewer'
import type { FactoryConfigData } from '../../components/factory-config/FactoryConfigViewer'
import { useBreadcrumbs } from '../../components/layout/BreadcrumbContext'

export function DetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [config, setConfig] = useState<FactoryConfigItem | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<ApiError | null>(null)
  const [actionError, setActionError] = useState<ApiError | null>(null)
  const [showDeleteModal, setShowDeleteModal] = useState(false)

  useEffect(() => {
    if (!id) return
    fetchFactoryConfigById(id)
      .then((data) => {
        setLoadError(null)
        setConfig(data)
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

  const handleDelete = async () => {
    if (!id) return
    setActionError(null)
    try {
      await deleteFactoryConfig(id)
      navigate('/configs')
    } catch (err) {
      setActionError(toApiError(err, 'Delete failed'))
      setShowDeleteModal(false)
    }
  }

  if (loading) {
    return (
      <PageCard>
        <Box sx={{ display: 'flex', justifyContent: 'center', padding: '40px' }}>
          <CircularProgress sx={{ color: '#2e7d32' }} />
        </Box>
      </PageCard>
    )
  }

  if (loadError || !config) {
    return (
      <PageCard borderColor="#d93025">
        <PageHeader title="Factory Configuration" />
        {loadError ? (
          <ApiErrorAlert error={loadError} />
        ) : (
          <Typography sx={{ fontSize: '14px', color: '#d93025', textAlign: 'center' }}>
            Configuration not found
          </Typography>
        )}
      </PageCard>
    )
  }

  return (
    <PageCard>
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

      {/* Action Error Alert (Delete) */}
      {actionError && (
        <ApiErrorAlert error={actionError} onClose={() => setActionError(null)} />
      )}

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

      {/* Meta Info Box */}
      <MetaInfoBox
        items={[
          { label: 'ID', value: config.id },
          { label: 'Version', value: config.version },
          { label: 'Created At', value: new Date(config.created_at).toLocaleString() },
        ]}
      />

      {/* Persisted Validation Errors (if invalid) */}
      {!config.is_valid && config.validation_error && (
        <FactoryConfigErrorPanel details={config.validation_error} />
      )}

      {/* Visual & Raw JSON Viewer */}
      <FactoryConfigViewer
        configData={config.config as FactoryConfigData}
        validationError={config.validation_error}
      />

      {/* Delete Confirmation Modal */}
      {showDeleteModal && (
        <ConfirmModal
          title="Delete Configuration"
          message="Are you sure you want to delete this configuration?"
          onConfirm={handleDelete}
          onCancel={() => setShowDeleteModal(false)}
        />
      )}
    </PageCard>
  )
}
