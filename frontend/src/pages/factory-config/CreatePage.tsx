import { useState, useEffect, useMemo } from 'react'
import { useNavigate, useSearchParams, Link } from 'react-router-dom'
import { Box, Chip, CircularProgress, Divider, Typography } from '@mui/material'
import { PageHeader, PageShell, SectionCard } from '../../components/common/CommonComponents'
import { ApiErrorAlert } from '../../components/common/ApiErrorAlert'
import { useToast } from '../../components/common/ToastContext'
import { FactoryConfigViewer, type FactoryConfigData } from '../../components/factory-config/FactoryConfigViewer'
import { JsonConfigEditor } from '../../components/factory-config/JsonConfigEditor'
import { ValidationResultPanel } from '../../components/factory-config/ValidationResultPanel'
import { useBreadcrumbs } from '../../components/layout/BreadcrumbContext'
import {
  createFactoryConfig,
  fetchFactoryConfigById,
  validateFactoryConfig,
} from '../../api/factoryConfigs'
import { ApiError, ApiErrorCode, toApiError } from '../../api/errors'
import type { FactoryConfigItem, ValidateFactoryConfigResponse } from '../../types'
import { parseConfigForViewer, STARTER_CONFIG_JSON } from '../../utils/configPreviewUtils'

interface ValidatedSnapshot {
  configData: FactoryConfigData
  result: ValidateFactoryConfigResponse
}

export function CreatePage() {
  const navigate = useNavigate()
  const { showToast } = useToast()
  const [searchParams] = useSearchParams()
  const parentId = searchParams.get('parent')

  const [parentConfig, setParentConfig] = useState<FactoryConfigItem | null>(null)
  const [loadingParent, setLoadingParent] = useState(Boolean(parentId))
  const [parentLoadError, setParentLoadError] = useState<ApiError | null>(null)

  const [name, setName] = useState('')
  const [jsonText, setJsonText] = useState(parentId ? '' : STARTER_CONFIG_JSON)

  const [validating, setValidating] = useState(false)
  const [validatedSnapshot, setValidatedSnapshot] = useState<ValidatedSnapshot | null>(null)
  const [validationApiError, setValidationApiError] = useState<ApiError | null>(null)
  const [validationStale, setValidationStale] = useState(false)

  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<ApiError | null>(null)

  useEffect(() => {
    if (!parentId) return
    fetchFactoryConfigById(parentId)
      .then((data) => {
        const formatted = JSON.stringify(data.config, null, 2)
        setParentLoadError(null)
        setParentConfig(data)
        setName(data.name ? `${data.name} (copy)` : '')
        setJsonText(formatted)

        // Reuse the persisted backend validation state immediately for the graph preview.
        const viewerData = parseConfigForViewer(formatted)
        if (viewerData) {
          setValidatedSnapshot({
            configData: viewerData,
            result: {
              is_valid: data.is_valid,
              validation_error: data.validation_error ?? undefined,
            },
          })
          setValidationStale(false)
        }
      })
      .catch((err) => {
        setParentLoadError(toApiError(err, 'Failed to load parent configuration'))
      })
      .finally(() => setLoadingParent(false))
  }, [parentId])

  const breadcrumbs = useMemo(() => {
    if (!parentConfig) return null
    return [
      { label: 'Home', to: '/' },
      { label: 'Configurations', to: '/configs' },
      {
        label: parentConfig.name || `${parentConfig.id.slice(0, 8)}…`,
        to: `/configs/${parentConfig.id}`,
      },
      { label: 'Derive' },
    ]
  }, [parentConfig])

  useBreadcrumbs(breadcrumbs)

  const handleJsonChange = (value: string) => {
    setJsonText(value)
    if (validatedSnapshot || validationApiError) {
      setValidationStale(true)
    }
  }

  const handleFormatJson = () => {
    try {
      const parsed = JSON.parse(jsonText)
      setJsonText(JSON.stringify(parsed, null, 2))
      setValidationApiError(null)
    } catch (err) {
      setValidationApiError(
        new ApiError(
          400,
          ApiErrorCode.INVALID_JSON,
          err instanceof Error ? err.message : 'Invalid JSON syntax',
        ),
      )
    }
  }

  const handleValidate = async () => {
    setValidating(true)
    setValidationApiError(null)
    setValidationStale(false)
    try {
      const res = await validateFactoryConfig(jsonText)
      const viewerData = parseConfigForViewer(jsonText)
      if (viewerData) {
        setValidatedSnapshot({ configData: viewerData, result: res })
      } else {
        setValidatedSnapshot(null)
      }
    } catch (err) {
      setValidatedSnapshot(null)
      setValidationApiError(toApiError(err, 'Validation failed'))
    } finally {
      setValidating(false)
    }
  }

  const handleSave = async () => {
    setSaveError(null)

    let parsedConfig: unknown
    try {
      parsedConfig = JSON.parse(jsonText)
    } catch (err) {
      setSaveError(
        new ApiError(
          400,
          ApiErrorCode.INVALID_JSON,
          err instanceof Error ? err.message : 'Invalid JSON syntax',
        ),
      )
      return
    }

    setSaving(true)
    try {
      const created = await createFactoryConfig({
        name: name.trim() || null,
        parent_id: parentId || null,
        config: parsedConfig,
      })
      showToast(
        created.is_valid
          ? 'Configuration saved successfully'
          : 'Configuration saved as invalid draft',
        created.is_valid ? 'success' : 'warning',
      )
      navigate(`/configs/${created.id}`)
    } catch (err) {
      setSaveError(toApiError(err, 'Failed to save configuration'))
    } finally {
      setSaving(false)
    }
  }

  if (loadingParent) {
    return (
      <PageShell>
        <PageHeader title="Create Factory Configuration" />
        <SectionCard>
          <Box sx={{ display: 'flex', justifyContent: 'center', padding: '40px' }}>
            <CircularProgress sx={{ color: '#2e7d32' }} />
          </Box>
        </SectionCard>
      </PageShell>
    )
  }

  if (parentLoadError) {
    return (
      <PageShell>
        <PageHeader title="Create Factory Configuration" />
        <ApiErrorAlert error={parentLoadError} />
      </PageShell>
    )
  }

  return (
    <PageShell>
      <PageHeader
        title={parentId ? 'Create Derived Configuration' : 'Create Factory Configuration'}
        subtitle="Edit factory JSON, validate DAG topology on the backend, and preview graphs before saving."
      />

      <SectionCard>

      {parentConfig && (
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            flexWrap: 'wrap',
            backgroundColor: '#f8f9fa',
            border: '1px solid #e0e0e0',
            borderRadius: '6px',
            padding: '10px 14px',
          }}
        >
          <Typography sx={{ fontSize: '13px', color: '#5f6368', fontWeight: 500 }}>
            Derived from:
          </Typography>
          <Chip
            component={Link}
            to={`/configs/${parentConfig.id}`}
            clickable
            label={
              parentConfig.name
                ? `${parentConfig.name} (${parentConfig.id.slice(0, 8)}…)`
                : parentConfig.id
            }
            size="small"
            sx={{
              backgroundColor: '#e8f0fe',
              color: '#1a73e8',
              fontWeight: 500,
              fontSize: '12px',
              borderRadius: '4px',
            }}
          />
          <Chip
            label={parentConfig.is_valid ? 'Parent: Valid' : 'Parent: Invalid'}
            size="small"
            sx={{
              backgroundColor: parentConfig.is_valid ? '#e8f5e9' : '#fce8e6',
              color: parentConfig.is_valid ? '#2e7d32' : '#c5221f',
              fontWeight: 500,
              fontSize: '12px',
              borderRadius: '4px',
            }}
          />
        </Box>
      )}

      {saveError && <ApiErrorAlert error={saveError} onClose={() => setSaveError(null)} />}

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1.15fr) minmax(0, 0.85fr)' },
          gap: '24px',
          alignItems: 'start',
        }}
      >
        <JsonConfigEditor
          name={name}
          jsonText={jsonText}
          validating={validating}
          saving={saving}
          onNameChange={setName}
          onJsonChange={handleJsonChange}
          onFormat={handleFormatJson}
          onValidate={handleValidate}
          onSave={handleSave}
        />

        <ValidationResultPanel
          validating={validating}
          stale={validationStale}
          result={validatedSnapshot?.result ?? null}
          apiError={validationApiError}
          onDismissApiError={() => setValidationApiError(null)}
        />
      </Box>

      <Divider sx={{ borderColor: '#e0e0e0' }} />

      <Box sx={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <Typography
            sx={{
              fontSize: '13px',
              fontWeight: 600,
              color: '#5f6368',
              textTransform: 'uppercase',
              letterSpacing: '0.6px',
            }}
          >
            Validated Visual &amp; Graph Preview
          </Typography>
          {validationStale && validatedSnapshot && (
            <Typography sx={{ fontSize: '12px', color: '#b06000' }}>
              Showing last validated snapshot — click Validate to refresh
            </Typography>
          )}
        </Box>

        {validatedSnapshot ? (
          <FactoryConfigViewer
            configData={validatedSnapshot.configData}
            validationError={validatedSnapshot.result.validation_error ?? null}
          />
        ) : (
          <Box
            sx={{
              padding: '24px',
              borderRadius: '8px',
              border: '1px dashed #dadce0',
              backgroundColor: '#f8f9fa',
              color: '#5f6368',
              fontSize: '13px',
            }}
          >
            Click <strong>Validate</strong> to render the visual &amp; DAG graph preview using
            server-side validation results.
          </Box>
        )}
      </Box>
      </SectionCard>
    </PageShell>
  )
}
