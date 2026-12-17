import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Divider,
  MenuItem,
  Select,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material'
import CheckCircleOutlinedIcon from '@mui/icons-material/CheckCircleOutlined'
import CodeIcon from '@mui/icons-material/Code'
import DynamicFormIcon from '@mui/icons-material/DynamicForm'
import FormatAlignLeftIcon from '@mui/icons-material/FormatAlignLeft'
import SaveIcon from '@mui/icons-material/Save'
import VerifiedOutlinedIcon from '@mui/icons-material/VerifiedOutlined'
import { PageHeader, PageShell, SectionCard } from '../../components/common/CommonComponents'
import { ApiErrorAlert } from '../../components/common/ApiErrorAlert'
import { useToast } from '../../components/common/ToastContext'
import { DynamicParamsForm } from '../../components/solver/DynamicParamsForm'
import { SolverParamsErrorPanel } from '../../components/solver/SolverParamsErrorPanel'
import {
  buildDefaultParamsFromSchema,
  findBuilderByIdentity,
  getBuilderKey,
  getFamilyStyle,
} from '../../components/solver/familyMeta'
import {
  createSolver,
  fetchSolverBuilders,
  fetchSolverById,
  validateSolver,
} from '../../api/solvers'
import {
  ApiError,
  isSolverParamsError,
  toApiError,
  type SolverParamsErrorDetails,
} from '../../api/errors'
import type { SolverBuilderInfo } from '../../types'

export function CreatePage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { showToast } = useToast()

  const cloneId = searchParams.get('clone')
  const preselectedFamily = searchParams.get('family')
  const preselectedSubtype = searchParams.get('subtype')
  const preselectedVersion = searchParams.get('version')

  const [builders, setBuilders] = useState<SolverBuilderInfo[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<ApiError | null>(null)

  const [selectedBuilderKey, setSelectedBuilderKey] = useState<string>('')
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')

  const [editorMode, setEditorMode] = useState<'form' | 'json'>('form')
  const [paramsObj, setParamsObj] = useState<Record<string, unknown>>({})
  const [jsonText, setJsonText] = useState('{}')
  const [jsonSyntaxError, setJsonSyntaxError] = useState<string | null>(null)

  const [validating, setValidating] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [validatedSuccess, setValidatedSuccess] = useState(false)
  const [submitError, setSubmitError] = useState<ApiError | null>(null)
  const [paramErrors, setParamErrors] = useState<SolverParamsErrorDetails | null>(null)

  const activeBuilders = useMemo(
    () => builders.filter((b) => !b.deprecated),
    [builders],
  )

  const selectedBuilder = useMemo(
    () => builders.find((b) => getBuilderKey(b) === selectedBuilderKey) ?? null,
    [builders, selectedBuilderKey],
  )

  useEffect(() => {
    let cancelled = false

    async function init() {
      setLoading(true)
      try {
        const fetchedBuilders = await fetchSolverBuilders()
        if (cancelled) return
        setBuilders(fetchedBuilders)

        if (cloneId) {
          const source = await fetchSolverById(cloneId)
          if (cancelled) return
          const matched = findBuilderByIdentity(fetchedBuilders, source)
          if (matched && !matched.deprecated) {
            setSelectedBuilderKey(getBuilderKey(matched))
            const clonedParams = source.params || {}
            setParamsObj(clonedParams)
            setJsonText(JSON.stringify(clonedParams, null, 2))
            setName(`${source.name} (Copy)`)
            setDescription(source.description || '')
            return
          }
        }

        let initialBuilder: SolverBuilderInfo | undefined
        if (preselectedFamily && preselectedSubtype && preselectedVersion) {
          initialBuilder = findBuilderByIdentity(fetchedBuilders, {
            family: preselectedFamily,
            subtype: preselectedSubtype,
            version: preselectedVersion,
          })
          if (initialBuilder?.deprecated) {
            initialBuilder = undefined
          }
        }
        if (!initialBuilder) {
          initialBuilder = fetchedBuilders.find((b) => !b.deprecated)
        }

        if (initialBuilder) {
          setSelectedBuilderKey(getBuilderKey(initialBuilder))
          const defaults = buildDefaultParamsFromSchema(initialBuilder.param_schema)
          setParamsObj(defaults)
          setJsonText(JSON.stringify(defaults, null, 2))
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(toApiError(err, 'Failed to load solver builders'))
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    init()
    return () => {
      cancelled = true
    }
  }, [cloneId, preselectedFamily, preselectedSubtype, preselectedVersion])

  const handleSelectBuilder = (key: string) => {
    setSelectedBuilderKey(key)
    setValidatedSuccess(false)
    setSubmitError(null)
    setParamErrors(null)
    setJsonSyntaxError(null)

    const nextBuilder = builders.find((b) => getBuilderKey(b) === key)
    if (nextBuilder) {
      const defaults = buildDefaultParamsFromSchema(nextBuilder.param_schema)
      setParamsObj(defaults)
      setJsonText(JSON.stringify(defaults, null, 2))
    }
  }

  const handleFormParamsChange = (next: Record<string, unknown>) => {
    setParamsObj(next)
    setJsonText(JSON.stringify(next, null, 2))
    setJsonSyntaxError(null)
    setValidatedSuccess(false)
    setParamErrors(null)
  }

  const handleJsonChange = (text: string) => {
    setJsonText(text)
    setValidatedSuccess(false)
    setParamErrors(null)
    try {
      const parsed = JSON.parse(text)
      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
        setJsonSyntaxError('Parameters must be a JSON object')
      } else {
        setJsonSyntaxError(null)
        setParamsObj(parsed as Record<string, unknown>)
      }
    } catch (e) {
      setJsonSyntaxError(e instanceof Error ? e.message : 'Invalid JSON syntax')
    }
  }

  const handleModeSwitch = (_: React.MouseEvent<HTMLElement>, next: 'form' | 'json' | null) => {
    if (!next || next === editorMode) return
    if (next === 'json') {
      setJsonText(JSON.stringify(paramsObj, null, 2))
      setJsonSyntaxError(null)
    } else if (jsonSyntaxError) {
      showToast('Fix JSON syntax errors before switching to Form mode', 'error')
      return
    }
    setEditorMode(next)
  }

  const handleFormatJson = () => {
    try {
      const parsed = JSON.parse(jsonText)
      setJsonText(JSON.stringify(parsed, null, 2))
      setJsonSyntaxError(null)
    } catch {
      showToast('Cannot format invalid JSON', 'error')
    }
  }

  const resolveCurrentParams = (): Record<string, unknown> | null => {
    if (editorMode === 'json') {
      try {
        const parsed = JSON.parse(jsonText)
        if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
          setJsonSyntaxError('Parameters must be a JSON object')
          return null
        }
        return parsed as Record<string, unknown>
      } catch (e) {
        setJsonSyntaxError(e instanceof Error ? e.message : 'Invalid JSON syntax')
        return null
      }
    }
    return paramsObj
  }

  const handleValidate = async () => {
    if (!selectedBuilder) return
    const currentParams = resolveCurrentParams()
    if (!currentParams) return

    setValidating(true)
    setSubmitError(null)
    setParamErrors(null)
    setValidatedSuccess(false)

    try {
      await validateSolver({
        family: selectedBuilder.family,
        subtype: selectedBuilder.subtype,
        version: selectedBuilder.version,
        params: currentParams,
      })
      setValidatedSuccess(true)
      showToast('Hyperparameters are valid', 'success')
    } catch (err) {
      const apiErr = toApiError(err, 'Validation failed')
      if (isSolverParamsError(apiErr)) {
        setParamErrors(apiErr.details)
      } else {
        setSubmitError(apiErr)
      }
    } finally {
      setValidating(false)
    }
  }

  const handleCreate = async () => {
    if (!selectedBuilder) return
    const trimmedName = name.trim()
    if (!trimmedName) {
      setSubmitError(new ApiError(400, null, 'Solver name is required.'))
      return
    }

    const currentParams = resolveCurrentParams()
    if (!currentParams) return

    setSubmitting(true)
    setSubmitError(null)
    setParamErrors(null)

    try {
      const res = await createSolver({
        name: trimmedName,
        description: description.trim() || null,
        family: selectedBuilder.family,
        subtype: selectedBuilder.subtype,
        version: selectedBuilder.version,
        params: currentParams,
      })
      showToast(`Solver "${trimmedName}" created`, 'success')
      navigate(`/solvers/${res.id}`)
    } catch (err) {
      const apiErr = toApiError(err, 'Failed to create solver')
      if (isSolverParamsError(apiErr)) {
        setParamErrors(apiErr.details)
      } else {
        setSubmitError(apiErr)
      }
    } finally {
      setSubmitting(false)
    }
  }

  const handleJsonKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault()
      handleValidate()
    }
  }

  return (
    <PageShell>
      <PageHeader
        title={cloneId ? 'Clone Solver' : 'New Solver'}
        subtitle="Select a registered algorithm builder, tune hyperparameters, and validate before saving."
        onBack={() => navigate('/solvers')}
        backLabel="← Back to Solvers"
      />

      {loadError && <ApiErrorAlert error={loadError} onClose={() => setLoadError(null)} />}

      {loading ? (
        <SectionCard>
          <Box sx={{ display: 'flex', justifyContent: 'center', py: '48px' }}>
            <CircularProgress size={32} sx={{ color: '#2e7d32' }} />
          </Box>
        </SectionCard>
      ) : activeBuilders.length === 0 ? (
        <Alert severity="warning" sx={{ borderRadius: '8px' }}>
          No active solver builders are registered on the backend.
        </Alert>
      ) : (
        <SectionCard>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          {/* Step 1: Builder Selection */}
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <Typography sx={{ fontSize: '15px', fontWeight: 600, color: '#202124' }}>
              1. Select Solver Builder
            </Typography>
            <Select
              size="small"
              fullWidth
              value={selectedBuilderKey}
              onChange={(e) => handleSelectBuilder(e.target.value)}
              sx={{ backgroundColor: '#ffffff' }}
            >
              {builders.map((b) => {
                const key = getBuilderKey(b)
                const famStyle = getFamilyStyle(b.family)
                return (
                  <MenuItem key={key} value={key} disabled={b.deprecated}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <Typography sx={{ fontSize: '14px', fontWeight: 600, color: '#202124' }}>
                        {b.display_name}
                      </Typography>
                      <Chip
                        label={famStyle.label}
                        size="small"
                        sx={{
                          height: '20px',
                          fontSize: '11px',
                          fontWeight: 600,
                          backgroundColor: famStyle.bg,
                          color: famStyle.color,
                          borderRadius: '4px',
                        }}
                      />
                      <Typography sx={{ fontSize: '12px', fontFamily: 'monospace', color: '#5f6368' }}>
                        {b.subtype} · v{b.version}
                      </Typography>
                      {b.deprecated && (
                        <Chip
                          label="Deprecated"
                          size="small"
                          sx={{
                            height: '18px',
                            fontSize: '10px',
                            backgroundColor: '#fce8e6',
                            color: '#c5221f',
                          }}
                        />
                      )}
                    </Box>
                  </MenuItem>
                )
              })}
            </Select>

            {selectedBuilder && (
              <Box
                sx={{
                  p: '12px 16px',
                  borderRadius: '8px',
                  backgroundColor: '#f8f9fa',
                  border: '1px solid #e0e0e0',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                }}
              >
                <Typography sx={{ fontSize: '13px', color: '#3c4043', lineHeight: 1.5 }}>
                  {selectedBuilder.description}
                </Typography>
                <Typography sx={{ fontSize: '12px', fontFamily: 'monospace', color: '#80868b' }}>
                  Key: {selectedBuilder.family} / {selectedBuilder.subtype} / {selectedBuilder.version}
                </Typography>
              </Box>
            )}
          </Box>

          <Divider sx={{ borderColor: '#e0e0e0' }} />

          {/* Step 2: Name & Description */}
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <Typography sx={{ fontSize: '15px', fontWeight: 600, color: '#202124' }}>
              2. Solver Metadata
            </Typography>
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', md: '1fr 1.5fr' },
                gap: '14px',
                alignItems: 'start',
              }}
            >
              <TextField
                size="small"
                required
                label="Solver Name"
                placeholder="e.g. Fast SA (High Cooling)"
                value={name}
                onChange={(e) => {
                  setName(e.target.value)
                  if (submitError) setSubmitError(null)
                }}
                sx={{ backgroundColor: '#ffffff' }}
              />
              <TextField
                size="small"
                label="Description / Notes (optional)"
                placeholder="Notes about when to use this hyperparameter preset..."
                multiline
                minRows={1}
                maxRows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                sx={{ backgroundColor: '#ffffff' }}
              />
            </Box>
          </Box>

          <Divider sx={{ borderColor: '#e0e0e0' }} />

          {/* Step 3: Hyperparameters */}
          {selectedBuilder && (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <Box
                sx={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '10px',
                }}
              >
                <Typography sx={{ fontSize: '15px', fontWeight: 600, color: '#202124' }}>
                  3. Hyperparameters
                </Typography>

                <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  {editorMode === 'json' && (
                    <Button
                      size="small"
                      variant="outlined"
                      startIcon={<FormatAlignLeftIcon sx={{ fontSize: '15px' }} />}
                      onClick={handleFormatJson}
                      sx={{
                        textTransform: 'none',
                        borderColor: '#dadce0',
                        color: '#3c4043',
                        fontSize: '12px',
                        borderRadius: '6px',
                      }}
                    >
                      Format JSON
                    </Button>
                  )}

                  <ToggleButtonGroup
                    size="small"
                    exclusive
                    value={editorMode}
                    onChange={handleModeSwitch}
                  >
                    <ToggleButton value="form" sx={{ textTransform: 'none', px: '12px', py: '4px', fontSize: '12px', gap: '6px' }}>
                      <DynamicFormIcon sx={{ fontSize: '16px' }} />
                      Form Builder
                    </ToggleButton>
                    <ToggleButton value="json" sx={{ textTransform: 'none', px: '12px', py: '4px', fontSize: '12px', gap: '6px' }}>
                      <CodeIcon sx={{ fontSize: '16px' }} />
                      JSON Editor
                    </ToggleButton>
                  </ToggleButtonGroup>
                </Box>
              </Box>

              {editorMode === 'form' ? (
                <DynamicParamsForm
                  schema={selectedBuilder.param_schema}
                  values={paramsObj}
                  onChange={handleFormParamsChange}
                  fieldErrors={paramErrors?.errors}
                />
              ) : (
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <TextField
                    multiline
                    minRows={10}
                    maxRows={20}
                    fullWidth
                    value={jsonText}
                    onChange={(e) => handleJsonChange(e.target.value)}
                    onKeyDown={handleJsonKeyDown}
                    error={Boolean(jsonSyntaxError)}
                    helperText={
                      jsonSyntaxError
                        ? `Syntax error: ${jsonSyntaxError}`
                        : 'Valid JSON object · Press Ctrl+Enter to validate'
                    }
                    slotProps={{
                      input: {
                        sx: {
                          fontFamily: 'monospace',
                          fontSize: '13px',
                          backgroundColor: '#fafafa',
                        },
                      },
                    }}
                  />
                </Box>
              )}
            </Box>
          )}

          {/* Validation / Submit Feedback */}
          {submitError && <ApiErrorAlert error={submitError} onClose={() => setSubmitError(null)} />}
          {paramErrors && <SolverParamsErrorPanel details={paramErrors} />}
          {validatedSuccess && !paramErrors && !submitError && (
            <Alert
              severity="success"
              icon={<CheckCircleOutlinedIcon />}
              sx={{
                borderRadius: '8px',
                border: '1px solid #a8dab5',
                backgroundColor: '#e6f4ea',
                color: '#137333',
              }}
            >
              Hyperparameters passed backend validation and are ready to save.
            </Alert>
          )}

          {/* Actions */}
          <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', flexWrap: 'wrap', pt: '4px' }}>
            <Button
              variant="outlined"
              disabled={validating || submitting || !selectedBuilder || Boolean(jsonSyntaxError)}
              startIcon={validating ? <CircularProgress size={16} /> : <VerifiedOutlinedIcon />}
              onClick={handleValidate}
              sx={{
                textTransform: 'none',
                borderColor: '#1a73e8',
                color: '#1a73e8',
                borderRadius: '6px',
                px: '18px',
                fontWeight: 500,
                '&:hover': { borderColor: '#1557b0', backgroundColor: '#e8f0fe' },
              }}
            >
              Validate
            </Button>

            <Button
              variant="contained"
              disabled={submitting || validating || !selectedBuilder || Boolean(jsonSyntaxError)}
              startIcon={submitting ? <CircularProgress size={16} color="inherit" /> : <SaveIcon />}
              onClick={handleCreate}
              sx={{
                textTransform: 'none',
                backgroundColor: '#2e7d32',
                '&:hover': { backgroundColor: '#1b5e20' },
                borderRadius: '6px',
                px: '22px',
                fontWeight: 500,
                boxShadow: 'none',
              }}
            >
              Create Solver
            </Button>
          </Box>
        </Box>
        </SectionCard>
      )}
    </PageShell>
  )
}
