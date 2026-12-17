import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  Box,
  Button,
  CircularProgress,
  InputAdornment,
  MenuItem,
  Select,
  Tab,
  TablePagination,
  Tabs,
  TextField,
} from '@mui/material'
import AddIcon from '@mui/icons-material/Add'
import SearchIcon from '@mui/icons-material/Search'
import TuneIcon from '@mui/icons-material/Tune'
import LibraryBooksIcon from '@mui/icons-material/LibraryBooks'
import { ConfirmModal, PageHeader, PageShell, SectionCard } from '../../components/common/CommonComponents'
import { ApiErrorAlert } from '../../components/common/ApiErrorAlert'
import { useToast } from '../../components/common/ToastContext'
import { SolversTable } from '../../components/solver/SolversTable'
import { BuilderRegistryCatalog } from '../../components/solver/BuilderRegistryCatalog'
import { getFamilyStyle } from '../../components/solver/familyMeta'
import { deleteSolver, fetchSolverBuilders, fetchSolversPage } from '../../api/solvers'
import { ApiError, toApiError } from '../../api/errors'
import type { SolverBuilderInfo, SolverItem } from '../../types'

export function ListPage() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { showToast } = useToast()

  const activeTab = searchParams.get('tab') === 'registry' ? 'registry' : 'solvers'

  const [solvers, setSolvers] = useState<SolverItem[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(0)
  const [rowsPerPage, setRowsPerPage] = useState(20)
  const [searchQuery, setSearchQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [familyFilter, setFamilyFilter] = useState<string>('all')

  const [builders, setBuilders] = useState<SolverBuilderInfo[]>([])
  const [loadingSolvers, setLoadingSolvers] = useState(true)
  const [loadingBuilders, setLoadingBuilders] = useState(true)
  const [error, setError] = useState<ApiError | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<SolverItem | null>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchQuery)
      setPage(0)
    }, 300)
    return () => window.clearTimeout(timer)
  }, [searchQuery])

  useEffect(() => {
    setLoadingBuilders(true)
    fetchSolverBuilders()
      .then((builderList) => setBuilders(builderList))
      .catch((err) => setError(toApiError(err, 'Failed to load builder registry')))
      .finally(() => setLoadingBuilders(false))
  }, [])

  const loadSolvers = useCallback(async () => {
    setLoadingSolvers(true)
    try {
      const res = await fetchSolversPage({
        q: debouncedQuery,
        family: familyFilter,
        limit: rowsPerPage,
        offset: page * rowsPerPage,
      })
      setError(null)
      setSolvers(res.items)
      setTotal(res.total)
    } catch (err) {
      setError(toApiError(err, 'Failed to load solvers'))
    } finally {
      setLoadingSolvers(false)
    }
  }, [debouncedQuery, familyFilter, rowsPerPage, page])

  useEffect(() => {
    loadSolvers()
  }, [loadSolvers])

  const familyOptions = useMemo(() => {
    const set = new Set<string>(builders.map((b) => b.family))
    for (const s of solvers) set.add(s.family)
    return Array.from(set).sort()
  }, [builders, solvers])

  const handleTabChange = (_: React.SyntheticEvent, next: 'solvers' | 'registry') => {
    if (next === 'registry') {
      setSearchParams({ tab: 'registry' }, { replace: true })
    } else {
      setSearchParams({}, { replace: true })
    }
  }

  const handleCreateFromBuilder = (builder: SolverBuilderInfo) => {
    const params = new URLSearchParams({
      family: builder.family,
      subtype: builder.subtype,
      version: builder.version,
    })
    navigate(`/solvers/new?${params.toString()}`)
  }

  const handleCloneSolver = (solver: SolverItem) => {
    navigate(`/solvers/new?clone=${encodeURIComponent(solver.id)}`)
  }

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    const target = deleteTarget
    setDeleteTarget(null)
    try {
      await deleteSolver(target.id)
      await loadSolvers()
      showToast(`Solver "${target.name}" deleted`, 'success')
    } catch (err) {
      setError(toApiError(err, 'Failed to delete solver'))
    }
  }

  return (
    <PageShell>
      <PageHeader
        title="Solvers"
        subtitle="Manage configured solver presets and inspect the in-code builder registry."
        action={
          <Button
            component={Link}
            to="/solvers/new"
            variant="contained"
            startIcon={<AddIcon />}
            sx={{
              backgroundColor: '#2e7d32',
              '&:hover': { backgroundColor: '#1b5e20' },
              textTransform: 'none',
              borderRadius: '6px',
              padding: '8px 18px',
              fontSize: '14px',
              fontWeight: 500,
              boxShadow: 'none',
            }}
          >
            New Solver
          </Button>
        }
      />

      {error && <ApiErrorAlert error={error} onClose={() => setError(null)} />}

      <SectionCard>
        <Box sx={{ borderBottom: '1px solid #e0e0e0' }}>
          <Tabs
            value={activeTab}
            onChange={handleTabChange}
            sx={{
              '& .MuiTabs-indicator': { backgroundColor: '#2e7d32' },
              '& .MuiTab-root': {
                textTransform: 'none',
                fontWeight: 600,
                fontSize: '14px',
                color: '#5f6368',
                minHeight: '44px',
                '&.Mui-selected': { color: '#2e7d32' },
              },
            }}
          >
            <Tab
              value="solvers"
              icon={<TuneIcon sx={{ fontSize: '18px' }} />}
              iconPosition="start"
              label={`Saved Solvers (${total})`}
            />
            <Tab
              value="registry"
              icon={<LibraryBooksIcon sx={{ fontSize: '18px' }} />}
              iconPosition="start"
              label={`Builder Registry (${builders.length})`}
            />
          </Tabs>
        </Box>

        {activeTab === 'solvers' ? (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <Box sx={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
              <TextField
                size="small"
                placeholder="Search solvers by name, description, family, subtype..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                sx={{ flex: 1, minWidth: '240px', backgroundColor: '#ffffff' }}
                slotProps={{
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <SearchIcon sx={{ fontSize: '18px', color: '#80868b' }} />
                      </InputAdornment>
                    ),
                  },
                }}
              />
              <Select
                size="small"
                value={familyFilter}
                onChange={(e) => {
                  setFamilyFilter(e.target.value)
                  setPage(0)
                }}
                sx={{ minWidth: '190px', backgroundColor: '#ffffff', fontSize: '14px' }}
              >
                <MenuItem value="all">All Families</MenuItem>
                {familyOptions.map((fam) => (
                  <MenuItem key={fam} value={fam}>
                    {getFamilyStyle(fam).label}
                  </MenuItem>
                ))}
              </Select>
            </Box>

            {loadingSolvers ? (
              <Box sx={{ display: 'flex', justifyContent: 'center', py: '48px' }}>
                <CircularProgress size={32} sx={{ color: '#2e7d32' }} />
              </Box>
            ) : (
              <SolversTable
                solvers={solvers}
                emptyMessage={
                  debouncedQuery || familyFilter !== 'all'
                    ? 'No solvers match your search criteria.'
                    : 'No solvers configured yet. Create one from the Builder Registry or click "New Solver".'
                }
                onClone={handleCloneSolver}
                onDelete={setDeleteTarget}
              />
            )}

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
          </Box>
        ) : loadingBuilders ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: '48px' }}>
            <CircularProgress size={32} sx={{ color: '#2e7d32' }} />
          </Box>
        ) : (
          <BuilderRegistryCatalog
            builders={builders}
            onCreateFromBuilder={handleCreateFromBuilder}
          />
        )}
      </SectionCard>

      {deleteTarget && (
        <ConfirmModal
          title="Delete Solver"
          message={`Are you sure you want to delete solver "${deleteTarget.name}"? This action cannot be undone.`}
          confirmLabel="Delete"
          onConfirm={handleConfirmDelete}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </PageShell>
  )
}
