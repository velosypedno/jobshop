import { useState, useEffect, useMemo } from 'react'
import { useNavigate, useSearchParams, Link } from 'react-router-dom'
import {
  Alert,
  AlertTitle,
  Box,
  Button,
  Chip,
  CircularProgress,
  Divider,
  TextField,
  Typography,
} from '@mui/material'
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlined'
import { PageCard, PageHeader } from '../components/CommonComponents'
import { ApiErrorAlert } from '../components/ApiErrorAlert'
import { FactoryConfigErrorPanel } from '../components/FactoryConfigErrorPanel'
import { FactoryConfigViewer, type FactoryConfigData } from '../components/FactoryConfigViewer'
import {
  createFactoryConfig,
  fetchFactoryConfigById,
  validateFactoryConfig,
} from '../api/factoryConfigs'
import { ApiError, ApiErrorCode, toApiError } from '../api/errors'
import type { FactoryConfigItem, ValidateFactoryConfigResponse } from '../types'

const STARTER_CONFIG_JSON = JSON.stringify(
  {
    machines: [{ type_id: 1, type_name: 'CNC', count: 2 }],
    job_templates: [
      {
        id: 1,
        name: 'Example Job',
        operations: [
          { id: 1, name: 'Cut', machine_type: 1, processing_time: '10m' },
          { id: 2, name: 'Finish', machine_type: 1, processing_time: '5m' },
        ],
        edges: [{ from_op_id: 1, to_op_id: 2 }],
      },
    ],
  },
  null,
  2,
)

function tryParsePreviewConfig(raw: string): {
  data: FactoryConfigData | null
  syntaxError: string | null
} {
  if (!raw.trim()) {
    return { data: null, syntaxError: 'JSON editor is empty' }
  }
  try {
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { data: null, syntaxError: 'Root JSON value must be an object' }
    }
    const obj = parsed as Record<string, unknown>
    const machines = Array.isArray(obj.machines) ? obj.machines : []
    const jobTemplates = Array.isArray(obj.job_templates) ? obj.job_templates : []

    const safeTemplates = jobTemplates
      .filter((t): t is Record<string, unknown> => Boolean(t && typeof t === 'object'))
      .map((t) => ({
        id: typeof t.id === 'number' ? t.id : 0,
        name: typeof t.name === 'string' ? t.name : '',
        operations: Array.isArray(t.operations)
          ? t.operations.filter((o): o is FactoryConfigData['job_templates'][number]['operations'][number] =>
              Boolean(o && typeof o === 'object'),
            )
          : [],
        edges: Array.isArray(t.edges)
          ? t.edges.filter((e): e is FactoryConfigData['job_templates'][number]['edges'][number] =>
              Boolean(e && typeof e === 'object'),
            )
          : [],
      }))

    const safeMachines = machines.filter(
      (m): m is FactoryConfigData['machines'][number] => Boolean(m && typeof m === 'object'),
    )

    return {
      data: {
        machines: safeMachines,
        job_templates: safeTemplates,
      },
      syntaxError: null,
    }
  } catch (err) {
    return {
      data: null,
      syntaxError: err instanceof Error ? err.message : 'Invalid JSON syntax',
    }
  }
}

export function CreateConfigPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const parentId = searchParams.get('parent')

  const [parentConfig, setParentConfig] = useState<FactoryConfigItem | null>(null)
  const [loadingParent, setLoadingParent] = useState(Boolean(parentId))
  const [parentLoadError, setParentLoadError] = useState<ApiError | null>(null)

  const [name, setName] = useState('')
  const [jsonText, setJsonText] = useState(parentId ? '' : STARTER_CONFIG_JSON)

  const [validating, setValidating] = useState(false)
  const [validationResult, setValidationResult] = useState<ValidateFactoryConfigResponse | null>(null)
  const [validationApiError, setValidationApiError] = useState<ApiError | null>(null)
  const [validationStale, setValidationStale] = useState(false)

  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<ApiError | null>(null)

  useEffect(() => {
    if (!parentId) return
    fetchFactoryConfigById(parentId)
      .then((data) => {
        setParentLoadError(null)
        setParentConfig(data)
        setName(data.name ? `${data.name} (copy)` : '')
        setJsonText(JSON.stringify(data.config, null, 2))
      })
      .catch((err) => {
        setParentLoadError(toApiError(err, 'Failed to load parent configuration'))
      })
      .finally(() => setLoadingParent(false))
  }, [parentId])

  const preview = useMemo(() => tryParsePreviewConfig(jsonText), [jsonText])

  const handleJsonChange = (value: string) => {
    setJsonText(value)
    if (validationResult || validationApiError) {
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
    setValidationResult(null)
    setValidationStale(false)
    try {
      const res = await validateFactoryConfig(jsonText)
      setValidationResult(res)
    } catch (err) {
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
      navigate(`/configs/${created.id}`)
    } catch (err) {
      setSaveError(toApiError(err, 'Failed to save configuration'))
    } finally {
      setSaving(false)
    }
  }

  if (loadingParent) {
    return (
      <PageCard>
        <Box sx={{ display: 'flex', justifyContent: 'center', padding: '40px' }}>
          <CircularProgress sx={{ color: '#2e7d32' }} />
        </Box>
      </PageCard>
    )
  }

  if (parentLoadError) {
    return (
      <PageCard borderColor="#d93025">
        <PageHeader
          title="Create Factory Configuration"
          onBack={() => navigate('/configs')}
          backLabel="← Back to List"
        />
        <ApiErrorAlert error={parentLoadError} />
      </PageCard>
    )
  }

  return (
    <PageCard>
      <PageHeader
        title={parentId ? 'Create Derived Configuration' : 'Create Factory Configuration'}
        onBack={() => navigate(parentId ? `/configs/${parentId}` : '/configs')}
        backLabel={parentId ? '← Back to Parent' : '← Back to List'}
      />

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
            label={parentConfig.name ? `${parentConfig.name} (${parentConfig.id.slice(0, 8)}…)` : parentConfig.id}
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

      {/* Top 2-column layout: Left = Editor, Right = Validation */}
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1.15fr) minmax(0, 0.85fr)' },
          gap: '24px',
          alignItems: 'start',
        }}
      >
        {/* Left Column: Name + JSON Editor + Actions */}
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <Typography component="label" sx={{ fontSize: '13px', fontWeight: 500, color: '#5f6368' }}>
              Name (optional):
            </Typography>
            <TextField
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Enter configuration name..."
              size="small"
              variant="outlined"
              sx={{
                background: '#fff',
                '& .MuiOutlinedInput-root': {
                  borderRadius: '6px',
                  '& fieldset': { borderColor: '#dadce0' },
                  '&.Mui-focused fieldset': { borderColor: '#2e7d32' },
                },
              }}
            />
          </Box>

          <Box sx={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <Typography component="label" sx={{ fontSize: '13px', fontWeight: 500, color: '#5f6368' }}>
                Factory Config JSON:
              </Typography>
              <Button
                size="small"
                variant="text"
                onClick={handleFormatJson}
                sx={{
                  textTransform: 'none',
                  fontSize: '12px',
                  color: '#1a73e8',
                  minWidth: 'auto',
                  padding: '2px 8px',
                }}
              >
                Format JSON
              </Button>
            </Box>

            <Box
              component="textarea"
              value={jsonText}
              onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => handleJsonChange(e.target.value)}
              spellCheck={false}
              sx={{
                width: '100%',
                minHeight: '420px',
                fontFamily: 'monospace',
                fontSize: '13px',
                lineHeight: 1.5,
                padding: '16px',
                borderRadius: '8px',
                border: '1px solid #333',
                backgroundColor: '#1e1e1e',
                color: '#d4d4d4',
                resize: 'vertical',
                boxSizing: 'border-box',
                outline: 'none',
                '&:focus': {
                  borderColor: '#2e7d32',
                },
              }}
            />
          </Box>

          <Box sx={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
            <Button
              variant="outlined"
              onClick={handleValidate}
              disabled={validating || saving}
              sx={{
                borderColor: '#1a73e8',
                color: '#1a73e8',
                textTransform: 'none',
                borderRadius: '6px',
                padding: '8px 20px',
                fontSize: '14px',
                fontWeight: 500,
                '&:hover': {
                  borderColor: '#1557b0',
                  backgroundColor: '#e8f0fe',
                },
              }}
            >
              {validating ? 'Validating...' : 'Validate'}
            </Button>

            <Button
              variant="contained"
              onClick={handleSave}
              disabled={saving || validating}
              sx={{
                backgroundColor: '#2e7d32',
                '&:hover': { backgroundColor: '#1b5e20' },
                textTransform: 'none',
                borderRadius: '6px',
                padding: '8px 22px',
                fontSize: '14px',
                fontWeight: 500,
                boxShadow: 'none',
              }}
            >
              {saving ? 'Saving...' : 'Save Config'}
            </Button>

            <Typography sx={{ fontSize: '12px', color: '#5f6368' }}>
              Invalid configs can also be saved as drafts.
            </Typography>
          </Box>
        </Box>

        {/* Right Column: Validation Output */}
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <Typography sx={{ fontSize: '13px', fontWeight: 600, color: '#5f6368', textTransform: 'uppercase', letterSpacing: '0.6px' }}>
              Validation Result
            </Typography>
            {validationStale && (
              <Chip
                label="Edited — re-validate"
                size="small"
                sx={{
                  height: '20px',
                  fontSize: '11px',
                  backgroundColor: '#fef7e0',
                  color: '#b06000',
                  borderRadius: '4px',
                  fontWeight: 500,
                }}
              />
            )}
          </Box>

          {validating && (
            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
                padding: '20px',
                borderRadius: '8px',
                border: '1px solid #e0e0e0',
                backgroundColor: '#f8f9fa',
              }}
            >
              <CircularProgress size={20} sx={{ color: '#1a73e8' }} />
              <Typography sx={{ fontSize: '13px', color: '#5f6368' }}>
                Running full topology &amp; domain validation…
              </Typography>
            </Box>
          )}

          {!validating && validationApiError && (
            <ApiErrorAlert
              error={validationApiError}
              onClose={() => setValidationApiError(null)}
            />
          )}

          {!validating && validationResult && validationResult.is_valid && (
            <Alert
              severity="success"
              icon={<CheckCircleOutlineIcon />}
              sx={{
                borderRadius: '8px',
                border: '1px solid #a8dab5',
                backgroundColor: '#e8f5e9',
                color: '#1e4620',
              }}
            >
              <AlertTitle sx={{ fontWeight: 600 }}>Configuration is valid</AlertTitle>
              All machines, operations, edges, and DAG topologies passed validation.
            </Alert>
          )}

          {!validating &&
            validationResult &&
            !validationResult.is_valid &&
            validationResult.validation_error && (
              <FactoryConfigErrorPanel details={validationResult.validation_error} />
            )}

          {!validating && !validationApiError && !validationResult && (
            <Box
              sx={{
                padding: '24px',
                borderRadius: '8px',
                border: '1px dashed #dadce0',
                backgroundColor: '#f8f9fa',
                color: '#5f6368',
                fontSize: '13px',
                lineHeight: 1.5,
              }}
            >
              Click <strong>Validate</strong> to run full server-side parsing (machines, operations,
              edges, and Tarjan SCC cycle detection) without saving to the database.
            </Box>
          )}
        </Box>
      </Box>

      <Divider sx={{ borderColor: '#e0e0e0' }} />

      {/* Bottom Full-Width Section: Live Visual & Graph Preview */}
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <Typography
          sx={{
            fontSize: '13px',
            fontWeight: 600,
            color: '#5f6368',
            textTransform: 'uppercase',
            letterSpacing: '0.6px',
          }}
        >
          Live Visual &amp; Graph Preview
        </Typography>

        {preview.data ? (
          <FactoryConfigViewer configData={preview.data} />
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
            Graph preview is unavailable while JSON syntax is invalid:{' '}
            <strong>{preview.syntaxError}</strong>
          </Box>
        )}
      </Box>
    </PageCard>
  )
}
