import { useState, useEffect } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import {
  Alert,
  Box,
  Typography,
  Button,
  TextField,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Chip,
  CircularProgress,
} from '@mui/material'
import type { CreateFactoryConfigResponse, FactoryConfigItem } from '../types'
import { ConfirmModal, PageCard, PageHeader } from '../components/CommonComponents'
import { ApiErrorAlert } from '../components/ApiErrorAlert'
import { FactoryConfigErrorPanel } from '../components/FactoryConfigErrorPanel'
import { fetchFactoryConfigs, uploadFactoryConfig, deleteFactoryConfig } from '../api/factoryConfigs'
import { ApiError, isFactoryConfigError, toApiError } from '../api/errors'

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
      {/* Page Header */}
      <PageHeader
        title="Factory Configurations"
        onBack={() => navigate('/')}
        backLabel="← Back to Home"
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

      {/* Upload Form */}
      <Box
        component="form"
        onSubmit={handleUpload}
        sx={{
          background: '#f8f9fa',
          padding: '24px',
          borderRadius: '8px',
          border: '1px solid #e0e0e0',
          display: 'flex',
          gap: '20px',
          alignItems: 'flex-end',
          flexWrap: 'wrap',
        }}
      >
        <Box sx={{ flex: 1, minWidth: '250px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <Typography component="label" sx={{ fontSize: '13px', fontWeight: 500, color: '#5f6368' }}>
            Name (optional):
          </Typography>
          <TextField
            name="name"
            placeholder="Enter name..."
            size="small"
            variant="outlined"
            sx={{
              background: '#fff',
              '& .MuiOutlinedInput-root': {
                borderRadius: '6px',
                '& fieldset': { borderColor: '#dadce0' },
                '&:hover fieldset': { borderColor: '#dadce0' },
                '&.Mui-focused fieldset': { borderColor: '#2e7d32' },
              },
            }}
          />
        </Box>

        <Box sx={{ flex: 1, minWidth: '250px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <Typography component="label" sx={{ fontSize: '13px', fontWeight: 500, color: '#5f6368' }}>
            JSON Config File:
          </Typography>
          <Button
            component="label"
            variant="outlined"
            sx={{
              justifyContent: 'flex-start',
              borderColor: '#dadce0',
              color: '#3c4043',
              background: '#fff',
              borderRadius: '6px',
              padding: '8px 12px',
              textTransform: 'none',
              fontSize: '14px',
              '&:hover': {
                borderColor: '#2e7d32',
                background: '#fff',
              },
            }}
          >
            Choose File...
            <input type="file" name="file" accept=".json" required hidden />
          </Button>
        </Box>

        <Button
          type="submit"
          variant="contained"
          disabled={uploading}
          sx={{
            backgroundColor: '#2e7d32',
            '&:hover': { backgroundColor: '#1b5e20' },
            textTransform: 'none',
            borderRadius: '6px',
            padding: '10px 20px',
            fontSize: '14px',
            fontWeight: 500,
            boxShadow: 'none',
            height: '40px',
          }}
        >
          {uploading ? 'Uploading...' : 'Upload Config'}
        </Button>
      </Box>

      {/* Saved-as-Invalid Notice + Validation Panel */}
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

      {/* Upload Error Panel / Alert */}
      {uploadError &&
        (isFactoryConfigError(uploadError) ? (
          <FactoryConfigErrorPanel
            details={uploadError.details}
            onClose={() => setUploadError(null)}
          />
        ) : (
          <ApiErrorAlert error={uploadError} onClose={() => setUploadError(null)} />
        ))}

      {/* Action Error Alert (e.g. Delete) */}
      {actionError && (
        <ApiErrorAlert error={actionError} onClose={() => setActionError(null)} />
      )}

      {/* List / Table Container */}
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
          <TableContainer>
            <Table sx={{ width: '100%', borderCollapse: 'collapse' }}>
              <TableHead>
                <TableRow>
                  <TableCell sx={{ color: '#5f6368', fontWeight: 600, background: '#f8f9fa', borderBottom: '1px solid #e0e0e0', padding: '16px 20px' }}>
                    Name
                  </TableCell>
                  <TableCell sx={{ color: '#5f6368', fontWeight: 600, background: '#f8f9fa', borderBottom: '1px solid #e0e0e0', padding: '16px 20px' }}>
                    Status
                  </TableCell>
                  <TableCell sx={{ color: '#5f6368', fontWeight: 600, background: '#f8f9fa', borderBottom: '1px solid #e0e0e0', padding: '16px 20px' }}>
                    Version
                  </TableCell>
                  <TableCell sx={{ color: '#5f6368', fontWeight: 600, background: '#f8f9fa', borderBottom: '1px solid #e0e0e0', padding: '16px 20px' }}>
                    Created At
                  </TableCell>
                  <TableCell sx={{ color: '#5f6368', fontWeight: 600, background: '#f8f9fa', borderBottom: '1px solid #e0e0e0', padding: '16px 20px' }}>
                    Actions
                  </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {configs.map((cfg) => (
                  <TableRow
                    key={cfg.id}
                    onClick={() => navigate(`/configs/${cfg.id}`)}
                    sx={{
                      cursor: 'pointer',
                      transition: 'background 0.15s',
                      '&:hover': { backgroundColor: '#f1f3f4' },
                    }}
                  >
                    <TableCell sx={{ padding: '16px 20px', borderBottom: '1px solid #e0e0e0', fontSize: '14px', color: '#202124' }}>
                      {cfg.name || 'Unnamed'}
                    </TableCell>
                    <TableCell sx={{ padding: '16px 20px', borderBottom: '1px solid #e0e0e0' }}>
                      <Chip
                        label={cfg.is_valid ? 'Valid' : 'Invalid'}
                        size="small"
                        sx={{
                          background: cfg.is_valid ? '#e8f5e9' : '#fce8e6',
                          color: cfg.is_valid ? '#2e7d32' : '#c5221f',
                          borderRadius: '4px',
                          fontSize: '12px',
                          fontWeight: 600,
                        }}
                      />
                    </TableCell>
                    <TableCell sx={{ padding: '16px 20px', borderBottom: '1px solid #e0e0e0' }}>
                      <Chip
                        label={cfg.version}
                        size="small"
                        sx={{
                          background: '#f1f3f4',
                          color: '#3c4043',
                          borderRadius: '4px',
                          fontSize: '12px',
                          fontWeight: 500,
                        }}
                      />
                    </TableCell>
                    <TableCell sx={{ padding: '16px 20px', borderBottom: '1px solid #e0e0e0', fontSize: '14px', color: '#5f6368' }}>
                      {new Date(cfg.created_at).toLocaleString()}
                    </TableCell>
                    <TableCell sx={{ padding: '16px 20px', borderBottom: '1px solid #e0e0e0' }}>
                      <Box sx={{ display: 'flex', gap: '8px' }}>
                        <Button
                          variant="contained"
                          size="small"
                          onClick={(e) => {
                            e.stopPropagation()
                            navigate(`/configs/new?parent=${cfg.id}`)
                          }}
                          sx={{
                            backgroundColor: '#e8f0fe',
                            color: '#1a73e8',
                            padding: '6px 12px',
                            fontSize: '13px',
                            borderRadius: '4px',
                            boxShadow: 'none',
                            textTransform: 'none',
                            fontWeight: 500,
                            '&:hover': {
                              backgroundColor: '#d2e3fc',
                              boxShadow: 'none',
                            },
                          }}
                        >
                          Derive
                        </Button>
                        <Button
                          variant="contained"
                          size="small"
                          onClick={(e) => {
                            e.stopPropagation()
                            setDeleteTargetId(cfg.id)
                          }}
                          sx={{
                            backgroundColor: '#fce8e6',
                            color: '#c5221f',
                            padding: '6px 12px',
                            fontSize: '13px',
                            borderRadius: '4px',
                            boxShadow: 'none',
                            textTransform: 'none',
                            fontWeight: 500,
                            '&:hover': {
                              backgroundColor: '#fad2cf',
                              boxShadow: 'none',
                            },
                          }}
                        >
                          Delete
                        </Button>
                      </Box>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Box>

      {/* Delete Confirmation Modal */}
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
