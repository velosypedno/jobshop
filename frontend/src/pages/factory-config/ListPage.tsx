import { useState, useEffect, useMemo, useCallback } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  InputAdornment,
  TablePagination,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material'
import SearchIcon from '@mui/icons-material/Search'
import type { CreateFactoryConfigResponse, FactoryConfigItem } from '../../types'
import { ConfirmModal, PageHeader, PageShell, SectionCard } from '../../components/common/CommonComponents'
import { ApiErrorAlert } from '../../components/common/ApiErrorAlert'
import { useToast } from '../../components/common/ToastContext'
import { FactoryConfigErrorPanel } from '../../components/factory-config/FactoryConfigErrorPanel'
import { UploadConfigForm } from '../../components/factory-config/UploadConfigForm'
import { FactoryConfigTable } from '../../components/factory-config/FactoryConfigTable'
import { fetchFactoryConfigsPage, uploadFactoryConfig, deleteFactoryConfig } from '../../api/factoryConfigs'
import { ApiError, isFactoryConfigError, toApiError } from '../../api/errors'

type StatusFilter = 'all' | 'valid' | 'invalid'

export function ListPage() {
  const navigate = useNavigate()
  const { showToast } = useToast()

  const [configs, setConfigs] = useState<FactoryConfigItem[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(0)
  const [rowsPerPage, setRowsPerPage] = useState(20)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<ApiError | null>(null)
  const [uploadError, setUploadError] = useState<ApiError | null>(null)
  const [uploadedInvalid, setUploadedInvalid] = useState<CreateFactoryConfigResponse | null>(null)
  const [actionError, setActionError] = useState<ApiError | null>(null)
  const [uploading, setUploading] = useState(false)
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null)

  const [searchQuery, setSearchQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchQuery)
      setPage(0)
    }, 300)
    return () => window.clearTimeout(timer)
  }, [searchQuery])

  const loadConfigs = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      const res = await fetchFactoryConfigsPage({
        q: debouncedQuery,
        is_valid: statusFilter === 'all' ? undefined : statusFilter === 'valid',
        limit: rowsPerPage,
        offset: page * rowsPerPage,
      })
      setConfigs(res.items)
      setTotal(res.total)
    } catch (err) {
      setLoadError(toApiError(err, 'Failed to load configs'))
    } finally {
      setLoading(false)
    }
  }, [debouncedQuery, statusFilter, rowsPerPage, page])

  useEffect(() => {
    loadConfigs()
  }, [loadConfigs])

  const deleteTarget = useMemo(
    () => configs.find((c) => c.id === deleteTargetId) ?? null,
    [configs, deleteTargetId],
  )

  const handleUpload = async (file: File, name: string): Promise<boolean> => {
    const formData = new FormData()
    formData.append('file', file)
    if (name) {
      formData.append('name', name)
    }

    setUploading(true)
    setUploadError(null)
    setUploadedInvalid(null)
    try {
      const created = await uploadFactoryConfig(formData)
      if (!created.is_valid && created.validation_error) {
        setUploadedInvalid(created)
        showToast('Configuration uploaded as invalid draft', 'warning')
      } else {
        showToast('Configuration uploaded successfully', 'success')
      }
      await loadConfigs()
      return true
    } catch (err) {
      setUploadError(toApiError(err, 'Upload failed'))
      return false
    } finally {
      setUploading(false)
    }
  }

  const handleDelete = async () => {
    if (!deleteTargetId) return
    setActionError(null)
    try {
      await deleteFactoryConfig(deleteTargetId)
      await loadConfigs()
      showToast('Configuration deleted', 'success')
    } catch (err) {
      setActionError(toApiError(err, 'Delete failed'))
    } finally {
      setDeleteTargetId(null)
    }
  }

  return (
    <PageShell>
      <PageHeader
        title="Factory Configurations"
        subtitle="Upload, validate, and manage DAG manufacturing topologies."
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

      <SectionCard>
        <UploadConfigForm uploading={uploading} onUpload={handleUpload} />
      </SectionCard>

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

      <SectionCard>
        {/* Search & Status Filter Toolbar */}
        <Box
          sx={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '12px',
          }}
        >
          <TextField
            size="small"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by name or ID…"
            slotProps={{
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon sx={{ fontSize: '18px', color: '#80868b' }} />
                  </InputAdornment>
                ),
              },
            }}
            sx={{
              minWidth: '260px',
              flex: '1 1 260px',
              maxWidth: '380px',
              backgroundColor: '#fff',
              '& .MuiOutlinedInput-root': {
                borderRadius: '6px',
                '&.Mui-focused fieldset': { borderColor: '#2e7d32' },
              },
            }}
          />

          <ToggleButtonGroup
            value={statusFilter}
            exclusive
            onChange={(_, next: StatusFilter | null) => {
              if (next) {
                setStatusFilter(next)
                setPage(0)
              }
            }}
            size="small"
            sx={{
              backgroundColor: '#f8f9fa',
              '& .MuiToggleButton-root': {
                textTransform: 'none',
                fontSize: '12px',
                fontWeight: 500,
                px: '12px',
                py: '6px',
              },
            }}
          >
            <ToggleButton value="all">All</ToggleButton>
            <ToggleButton value="valid">Valid</ToggleButton>
            <ToggleButton value="invalid">Invalid</ToggleButton>
          </ToggleButtonGroup>
        </Box>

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
              {debouncedQuery || statusFilter !== 'all'
                ? 'No configurations match your current search or filter.'
                : 'No configurations found.'}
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

        {total > 0 && (
          <TablePagination
            component="div"
            count={total}
            page={page}
            onPageChange={(_, nextPage) => setPage(nextPage)}
            rowsPerPage={rowsPerPage}
            onRowsPerPageChange={(e) => {
              setRowsPerPage(parseInt(e.target.value, 10))
              setPage(0)
            }}
            rowsPerPageOptions={[10, 20, 50]}
          />
        )}
      </SectionCard>

      {deleteTarget && (
        <ConfirmModal
          title="Delete Configuration"
          message={`Are you sure you want to delete "${deleteTarget.name || 'Unnamed'}" (${deleteTarget.id.slice(0, 8)}…)? This action cannot be undone.`}
          confirmLabel="Delete"
          onConfirm={handleDelete}
          onCancel={() => setDeleteTargetId(null)}
        />
      )}
    </PageShell>
  )
}
