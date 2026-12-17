import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Box, Button, CircularProgress, Tab, Tabs } from '@mui/material'
import AddIcon from '@mui/icons-material/Add'
import TuneIcon from '@mui/icons-material/Tune'
import LibraryBooksIcon from '@mui/icons-material/LibraryBooks'
import { ConfirmModal, PageHeader, PageShell, SectionCard } from '../../components/common/CommonComponents'
import { ApiErrorAlert } from '../../components/common/ApiErrorAlert'
import { useToast } from '../../components/common/ToastContext'
import { SolversTable } from '../../components/solver/SolversTable'
import { BuilderRegistryCatalog } from '../../components/solver/BuilderRegistryCatalog'
import { deleteSolver, fetchSolverBuilders, fetchSolvers } from '../../api/solvers'
import { ApiError, toApiError } from '../../api/errors'
import type { SolverBuilderInfo, SolverItem } from '../../types'

export function ListPage() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { showToast } = useToast()

  const activeTab = searchParams.get('tab') === 'registry' ? 'registry' : 'solvers'

  const [solvers, setSolvers] = useState<SolverItem[]>([])
  const [builders, setBuilders] = useState<SolverBuilderInfo[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<ApiError | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<SolverItem | null>(null)

  const loadData = useCallback(() => {
    setLoading(true)
    Promise.all([fetchSolvers(), fetchSolverBuilders()])
      .then(([solverList, builderList]) => {
        setError(null)
        setSolvers(solverList)
        setBuilders(builderList)
      })
      .catch((err) => setError(toApiError(err, 'Failed to load solvers and registry')))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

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
      setSolvers((prev) => prev.filter((s) => s.id !== target.id))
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
              label={`Saved Solvers (${solvers.length})`}
            />
            <Tab
              value="registry"
              icon={<LibraryBooksIcon sx={{ fontSize: '18px' }} />}
              iconPosition="start"
              label={`Builder Registry (${builders.length})`}
            />
          </Tabs>
        </Box>

        {loading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: '48px' }}>
            <CircularProgress size={32} sx={{ color: '#2e7d32' }} />
          </Box>
        ) : activeTab === 'solvers' ? (
          <SolversTable
            solvers={solvers}
            onClone={handleCloneSolver}
            onDelete={setDeleteTarget}
          />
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
