import { useEffect, useState, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { Box, Button, CircularProgress, Typography } from '@mui/material'
import { ConfirmModal, PageCard, PageHeader } from '../../components/common/CommonComponents'
import { ApiErrorAlert } from '../../components/common/ApiErrorAlert'
import { ProblemsTable } from '../../components/problem/ProblemsTable'
import { deleteProblem, fetchProblems } from '../../api/problems'
import { fetchFactoryConfigs } from '../../api/factoryConfigs'
import { ApiError, toApiError } from '../../api/errors'
import type { FactoryConfigData } from '../../components/factory-config/FactoryConfigViewer'
import type { FactoryConfigItem, ProblemItem } from '../../types'

export function ListPage() {
  const navigate = useNavigate()
  const [problems, setProblems] = useState<ProblemItem[]>([])
  const [configs, setConfigs] = useState<FactoryConfigItem[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<ApiError | null>(null)
  const [actionError, setActionError] = useState<ApiError | null>(null)
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null)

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

  const handleDelete = async () => {
    if (!deleteTargetId) return
    setActionError(null)
    try {
      await deleteProblem(deleteTargetId)
      setProblems((prev) => prev.filter((p) => p.id !== deleteTargetId))
    } catch (err) {
      setActionError(toApiError(err, 'Failed to delete problem'))
    } finally {
      setDeleteTargetId(null)
    }
  }

  return (
    <PageCard>
      <PageHeader
        title="Problems"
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

        {!loading && problems.length > 0 && (
          <ProblemsTable
            problems={problems}
            configNameById={configNameById}
            templateNamesByConfigId={templateNamesByConfigId}
            onSelect={(id) => navigate(`/problems/${id}`)}
            onDelete={(id) => setDeleteTargetId(id)}
          />
        )}
      </Box>

      {deleteTargetId && (
        <ConfirmModal
          title="Delete Problem"
          message="Are you sure you want to delete this problem? This action cannot be undone."
          onConfirm={handleDelete}
          onCancel={() => setDeleteTargetId(null)}
        />
      )}
    </PageCard>
  )
}
