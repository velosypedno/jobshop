import { useEffect, useState, useMemo } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Box, CircularProgress } from '@mui/material'
import { PageHeader, PageShell, SectionCard } from '../../components/common/CommonComponents'
import { ApiErrorAlert } from '../../components/common/ApiErrorAlert'
import { useToast } from '../../components/common/ToastContext'
import { CreateProblemForm } from '../../components/problem/CreateProblemForm'
import { useBreadcrumbs } from '../../components/layout/BreadcrumbContext'
import { fetchFactoryConfigs } from '../../api/factoryConfigs'
import { ApiError, toApiError } from '../../api/errors'
import type { FactoryConfigItem, OrderEntry, ProblemConstraints } from '../../types'

export interface CloneProblemLocationState {
  factoryConfigId?: string
  name?: string
  order?: OrderEntry[]
  constraints?: ProblemConstraints
}

export function CreatePage() {
  const navigate = useNavigate()
  const location = useLocation()
  const { showToast } = useToast()
  const [searchParams] = useSearchParams()
  const cloneState = (location.state as CloneProblemLocationState | null) ?? null
  const initialConfigId = cloneState?.factoryConfigId || searchParams.get('config') || ''

  const [configs, setConfigs] = useState<FactoryConfigItem[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<ApiError | null>(null)

  useEffect(() => {
    fetchFactoryConfigs()
      .then((items) => {
        setLoadError(null)
        setConfigs(items.filter((c) => c.is_valid))
      })
      .catch((err) => setLoadError(toApiError(err, 'Failed to load factory configurations')))
      .finally(() => setLoading(false))
  }, [])

  const initialConfig = useMemo(
    () => configs.find((c) => c.id === initialConfigId) ?? null,
    [configs, initialConfigId],
  )

  const breadcrumbs = useMemo(() => {
    if (initialConfigId && initialConfig) {
      return [
        { label: 'Home', to: '/' },
        { label: 'Configurations', to: '/configs' },
        {
          label: initialConfig.name || `${initialConfig.id.slice(0, 8)}…`,
          to: `/configs/${initialConfig.id}`,
        },
        { label: 'New Problem' },
      ]
    }
    return [
      { label: 'Home', to: '/' },
      { label: 'Problems', to: '/problems' },
      { label: 'New Problem' },
    ]
  }, [initialConfigId, initialConfig])

  useBreadcrumbs(breadcrumbs)

  if (loading) {
    return (
      <PageShell>
        <PageHeader title="Create Problem" />
        <SectionCard>
          <Box sx={{ display: 'flex', justifyContent: 'center', padding: '40px' }}>
            <CircularProgress sx={{ color: '#2e7d32' }} />
          </Box>
        </SectionCard>
      </PageShell>
    )
  }

  return (
    <PageShell>
      <PageHeader
        title={cloneState ? 'Clone Problem' : 'Create Problem'}
        subtitle={
          cloneState
            ? 'Adjust order quantities or machine downtime constraints to create a new immutable problem instance.'
            : 'Select a valid factory configuration, define job order quantities, and optionally configure machine downtime.'
        }
      />

      {loadError && <ApiErrorAlert error={loadError} />}

      <SectionCard>
        {!loadError && configs.length === 0 ? (
          <Box
            sx={{
              p: '28px',
              borderRadius: '8px',
              border: '1px dashed #dadce0',
              backgroundColor: '#f8f9fa',
              textAlign: 'center',
              color: '#5f6368',
              fontSize: '14px',
            }}
          >
            No valid factory configurations available. Create or validate a factory configuration first.
          </Box>
        ) : (
          <CreateProblemForm
            configs={configs}
            initialConfigId={initialConfigId}
            initialName={cloneState?.name}
            initialOrder={cloneState?.order}
            initialConstraints={cloneState?.constraints}
            onCreated={(createdId) => {
              showToast('Problem created successfully', 'success')
              navigate(`/problems/${createdId}`)
            }}
          />
        )}
      </SectionCard>
    </PageShell>
  )
}
