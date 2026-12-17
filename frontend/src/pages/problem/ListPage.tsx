import { useEffect, useState, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { Box, Button, CircularProgress, InputAdornment, TextField, Typography } from '@mui/material'
import SearchIcon from '@mui/icons-material/Search'
import { ConfirmModal, PageHeader, PageShell, SectionCard } from '../../components/common/CommonComponents'
import { ApiErrorAlert } from '../../components/common/ApiErrorAlert'
import { useToast } from '../../components/common/ToastContext'
import { ProblemsTable } from '../../components/problem/ProblemsTable'
import { deleteProblem, fetchProblems } from '../../api/problems'
import { fetchFactoryConfigs } from '../../api/factoryConfigs'
import { ApiError, toApiError } from '../../api/errors'
import type { FactoryConfigData } from '../../components/factory-config/FactoryConfigViewer'
import type { FactoryConfigItem, ProblemItem } from '../../types'

export function ListPage() {
  const navigate = useNavigate()
  const { showToast } = useToast()

  const [problems, setProblems] = useState<ProblemItem[]>([])
  const [configs, setConfigs] = useState<FactoryConfigItem[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<ApiError | null>(null)
  const [actionError, setActionError] = useState<ApiError | null>(null)
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')

  useEffect(() => {
    Promise.all([fetchProblems(), fetchFactoryConfigs().catch(() => [] as FactoryConfigItem[])])
      .then(([problemItems, configItems]) => {
        setLoadError(null)
        setProblems(problemItems)
        setConfigs(configItems)
      })
      .catch((err) => setLoadError(toApiError(err, 'Failed to load problems')))
      .finally(() => setLoading(false))
  }, [])

  const { configNameById, templateNamesByConfigId } = useMemo(() => {
    const names: Record<string, string> = {}
    const tmplNames: Record<string, Record<number, string>> = {}
    for (const c of configs) {
      if (c.name) names[c.id] = c.name
      const data = c.config as FactoryConfigData | null
      if (data?.job_templates) {
        const byId: Record<number, string> = {}
        for (const t of data.job_templates) {
          if (t.name) byId[t.id] = t.name
        }
        tmplNames[c.id] = byId
      }
    }
    return { configNameById: names, templateNamesByConfigId: tmplNames }
  }, [configs])

  const filteredProblems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return problems
    return problems.filter((p) => {
      const nameMatch = (p.name || '').toLowerCase().includes(q)
      const idMatch = p.id.toLowerCase().includes(q)
      const cfgName = (configNameById[p.factory_config_id] || '').toLowerCase()
      const cfgMatch = cfgName.includes(q) || p.factory_config_id.toLowerCase().includes(q)
      return nameMatch || idMatch || cfgMatch
    })
  }, [problems, searchQuery, configNameById])

  const deleteTarget = useMemo(
    () => problems.find((p) => p.id === deleteTargetId) ?? null,
    [problems, deleteTargetId],
  )

  const handleDelete = async () => {
    if (!deleteTargetId) return
    setActionError(null)
    try {
      await deleteProblem(deleteTargetId)
      setProblems((prev) => prev.filter((p) => p.id !== deleteTargetId))
      showToast('Problem deleted', 'success')
    } catch (err) {
      setActionError(toApiError(err, 'Failed to delete problem'))
    } finally {
      setDeleteTargetId(null)
    }
  }

  return (
    <PageShell>
      <PageHeader
        title="Problems"
        subtitle="Scheduling problem instances generated from validated factory configurations."
        action={
          <Button
            variant="contained"
            onClick={() => navigate('/problems/new')}
            sx={{
              backgroundColor: '#2e7d32',
              '&:hover': { backgroundColor: '#1b5e20' },
              textTransform: 'none',
              borderRadius: '6px',
              padding: '9px 18px',
              fontSize: '14px',
              fontWeight: 500,
              boxShadow: 'none',
            }}
          >
            + New Problem
          </Button>
        }
      />

      {actionError && <ApiErrorAlert error={actionError} onClose={() => setActionError(null)} />}

      <SectionCard>
        {/* Search Bar */}
        {!loading && problems.length > 0 && (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <TextField
              size="small"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by problem name, ID, or factory config…"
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
                minWidth: '280px',
                maxWidth: '420px',
                flex: 1,
                backgroundColor: '#fff',
                '& .MuiOutlinedInput-root': {
                  borderRadius: '6px',
                  '&.Mui-focused fieldset': { borderColor: '#2e7d32' },
                },
              }}
            />
          </Box>
        )}

        <Box sx={{ overflowX: 'auto' }}>
          {loading && (
            <Box sx={{ display: 'flex', justifyContent: 'center', padding: '40px' }}>
              <CircularProgress sx={{ color: '#2e7d32' }} />
            </Box>
          )}

          {loadError && <ApiErrorAlert error={loadError} onClose={() => setLoadError(null)} />}

          {!loading && !loadError && problems.length === 0 && (
            <Typography sx={{ fontSize: '14px', color: '#5f6368', textAlign: 'center', padding: '40px 0' }}>
              No problems created yet. Click <strong>+ New Problem</strong> to generate one from a valid factory configuration.
            </Typography>
          )}

          {!loading && problems.length > 0 && filteredProblems.length === 0 && (
            <Typography sx={{ fontSize: '14px', color: '#5f6368', textAlign: 'center', padding: '32px 0' }}>
              No problems match your search query.
            </Typography>
          )}

          {!loading && filteredProblems.length > 0 && (
            <ProblemsTable
              problems={filteredProblems}
              configNameById={configNameById}
              templateNamesByConfigId={templateNamesByConfigId}
              onSelect={(id) => navigate(`/problems/${id}`)}
              onDelete={(id) => setDeleteTargetId(id)}
            />
          )}
        </Box>
      </SectionCard>

      {deleteTarget && (
        <ConfirmModal
          title="Delete Problem"
          message={`Are you sure you want to delete "${deleteTarget.name || `Problem ${deleteTarget.id.slice(0, 8)}…`}"? This action cannot be undone.`}
          confirmLabel="Delete"
          onConfirm={handleDelete}
          onCancel={() => setDeleteTargetId(null)}
        />
      )}
    </PageShell>
  )
}
