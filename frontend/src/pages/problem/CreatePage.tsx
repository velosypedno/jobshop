import { useEffect, useState, useMemo } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Box, CircularProgress } from '@mui/material'
import { PageHeader, PageShell, SectionCard } from '../../components/common/CommonComponents'
import { ApiErrorAlert } from '../../components/common/ApiErrorAlert'
import { useToast } from '../../components/common/ToastContext'
import { CreateProblemForm } from '../../components/problem/CreateProblemForm'
import { useBreadcrumbs } from '../../components/layout/BreadcrumbContext'
import { fetchFactoryConfigById, fetchFactoryConfigs } from '../../api/factoryConfigs'
import { fetchProblemById } from '../../api/problems'
import { ApiError, toApiError } from '../../api/errors'
import type { FactoryConfigItem, ProblemItem } from '../../types'

export function CreatePage() {
  const navigate = useNavigate()
  const { showToast } = useToast()
  const [searchParams] = useSearchParams()
  const cloneProblemId = searchParams.get('clone') ?? ''
  const configParam = searchParams.get('config') ?? ''

  const [configs, setConfigs] = useState<FactoryConfigItem[]>([])
  const [clonedProblem, setClonedProblem] = useState<ProblemItem | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<ApiError | null>(null)

  useEffect(() => {
    let cancelled = false

    async function load() {
      try {
        const [rawConfigs, sourceProblem] = await Promise.all([
          fetchFactoryConfigs(),
          cloneProblemId ? fetchProblemById(cloneProblemId) : Promise.resolve(null),
        ])

        let validConfigs = rawConfigs.filter((c) => c.is_valid)

        if (
          sourceProblem &&
          !validConfigs.some((c) => c.id === sourceProblem.factory_config_id)
        ) {
          try {
            const extraCfg = await fetchFactoryConfigById(sourceProblem.factory_config_id)
            if (extraCfg.is_valid) {
              validConfigs = [extraCfg, ...validConfigs]
            }
          } catch {
            // If config is missing/invalid, form falls back gracefully
          }
        }

        if (cancelled) return
        setLoadError(null)
        setConfigs(validConfigs)
        setClonedProblem(sourceProblem)
      } catch (err) {
        if (cancelled) return
        setLoadError(
          toApiError(
            err,
            cloneProblemId
              ? 'Failed to load problem to clone'
              : 'Failed to load factory configurations',
          ),
        )
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    load()
    return () => {
      cancelled = true
    }
  }, [cloneProblemId])

  const initialConfigId = clonedProblem?.factory_config_id || configParam

  const initialConfig = useMemo(
    () => configs.find((c) => c.id === initialConfigId) ?? null,
    [configs, initialConfigId],
  )

  const breadcrumbs = useMemo(() => {
    if (clonedProblem) {
      return [
        { label: 'Home', to: '/' },
        { label: 'Problems', to: '/problems' },
        {
          label: clonedProblem.name || `Problem ${clonedProblem.id.slice(0, 8)}…`,
          to: `/problems/${clonedProblem.id}`,
        },
        { label: 'Clone Problem' },
      ]
    }
    if (configParam && initialConfig) {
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
  }, [clonedProblem, configParam, initialConfig])

  useBreadcrumbs(breadcrumbs)

  if (loading) {
    return (
      <PageShell>
        <PageHeader title={cloneProblemId ? 'Clone Problem' : 'Create Problem'} />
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
        title={clonedProblem ? 'Clone Problem' : 'Create Problem'}
        subtitle={
          clonedProblem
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
            key={clonedProblem?.id ?? (configParam || 'new')}
            configs={configs}
            initialConfigId={initialConfigId}
            initialName={
              clonedProblem ? (clonedProblem.name ? `${clonedProblem.name} (copy)` : '') : undefined
            }
            initialOrder={clonedProblem?.order}
            initialConstraints={clonedProblem?.problem?.constraints}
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
