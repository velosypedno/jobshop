import { useState, useMemo } from 'react'
import {
  Box,
  Button,
  FormControl,
  InputLabel,
  MenuItem,
  Select,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material'
import { ApiErrorAlert } from '../common/ApiErrorAlert'
import { FactoryConfigErrorPanel } from '../factory-config/FactoryConfigErrorPanel'
import { ConstraintsErrorPanel } from './ConstraintsErrorPanel'
import { DowntimeEditor } from './DowntimeEditor'
import {
  constraintsFromDowntimeRows,
  deriveMachinesFromConfig,
  downtimeRowsFromConstraints,
  type DowntimeDraftRow,
} from './downtimeUtils'
import { OrderErrorPanel } from './OrderErrorPanel'
import { OrderFormBuilder } from './OrderFormBuilder'
import { createProblem, uploadProblem } from '../../api/problems'
import {
  ApiError,
  ApiErrorCode,
  isConstraintsError,
  isFactoryConfigError,
  isOrderError,
  toApiError,
} from '../../api/errors'
import type { FactoryConfigData } from '../factory-config/FactoryConfigViewer'
import type { FactoryConfigItem, OrderEntry, ProblemConstraints } from '../../types'

type CreationMode = 'form' | 'json' | 'upload'

interface CreateProblemFormProps {
  /** When set, locks the form to this FactoryConfig and hides the selector dropdown. */
  fixedConfig?: FactoryConfigItem
  /** Available valid configs when not using fixedConfig. */
  configs?: FactoryConfigItem[]
  initialConfigId?: string
  initialName?: string
  initialOrder?: OrderEntry[]
  initialConstraints?: ProblemConstraints | null
  onCreated: (createdId: string) => void
  onCancel?: () => void
}

function getTemplatesForConfig(cfg: FactoryConfigItem | null): FactoryConfigData['job_templates'] {
  if (!cfg) return []
  const data = cfg.config as FactoryConfigData
  return data?.job_templates ?? []
}

function buildInitialAmounts(
  templates: FactoryConfigData['job_templates'],
  initialOrder?: OrderEntry[],
): Record<number, number> {
  const map: Record<number, number> = {}
  if (initialOrder && initialOrder.length > 0) {
    for (const t of templates) map[t.id] = 0
    for (const entry of initialOrder) map[entry.job_template_id] = entry.amount
    return map
  }
  for (const t of templates) map[t.id] = 1
  return map
}

function buildDefaultOrderJson(
  templates: FactoryConfigData['job_templates'],
  initialOrder?: OrderEntry[],
): string {
  const entries: OrderEntry[] =
    initialOrder && initialOrder.length > 0
      ? initialOrder
      : templates.map((t) => ({
          job_template_id: t.id,
          amount: 1,
        }))
  return JSON.stringify(entries, null, 2)
}

export function CreateProblemForm({
  fixedConfig,
  configs = [],
  initialConfigId,
  initialName = '',
  initialOrder,
  initialConstraints,
  onCreated,
  onCancel,
}: CreateProblemFormProps) {
  const initialSelectedConfig = useMemo(() => {
    if (fixedConfig) return fixedConfig
    if (initialConfigId) {
      const match = configs.find((c) => c.id === initialConfigId)
      if (match) return match
    }
    return configs[0] ?? null
  }, [fixedConfig, configs, initialConfigId])

  const [selectedConfigId, setSelectedConfigId] = useState(initialSelectedConfig?.id ?? '')
  const [name, setName] = useState(initialName)
  const [mode, setMode] = useState<CreationMode>('form')

  const initialTemplates = getTemplatesForConfig(initialSelectedConfig)
  const [amounts, setAmounts] = useState<Record<number, number>>(() =>
    buildInitialAmounts(initialTemplates, initialOrder),
  )
  const [jsonText, setJsonText] = useState(() =>
    buildDefaultOrderJson(initialTemplates, initialOrder),
  )
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [downtimeRows, setDowntimeRows] = useState<DowntimeDraftRow[]>(() =>
    downtimeRowsFromConstraints(initialConstraints),
  )

  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<ApiError | null>(null)

  const activeConfig = useMemo(() => {
    if (fixedConfig) return fixedConfig
    return configs.find((c) => c.id === selectedConfigId) ?? null
  }, [fixedConfig, configs, selectedConfigId])

  const templates = useMemo(() => getTemplatesForConfig(activeConfig), [activeConfig])
  const derivedMachines = useMemo(() => deriveMachinesFromConfig(activeConfig), [activeConfig])

  const handleConfigChange = (newId: string) => {
    setSelectedConfigId(newId)
    setSubmitError(null)
    const cfg = configs.find((c) => c.id === newId) ?? null
    const tmpls = getTemplatesForConfig(cfg)
    setAmounts(buildInitialAmounts(tmpls))
    setJsonText(buildDefaultOrderJson(tmpls))
    setDowntimeRows([])
  }

  const jsonSyntaxStatus = useMemo(() => {
    if (!jsonText.trim()) return { valid: false, error: 'JSON is empty' }
    try {
      const parsed = JSON.parse(jsonText) as unknown
      if (!Array.isArray(parsed)) {
        return { valid: false, error: 'Root JSON value must be an array' }
      }
      return { valid: true }
    } catch (err) {
      return {
        valid: false,
        error: err instanceof Error ? err.message : 'Invalid JSON syntax',
      }
    }
  }, [jsonText])

  const handleJsonKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Tab') {
      e.preventDefault()
      const textarea = e.currentTarget
      const start = textarea.selectionStart
      const end = textarea.selectionEnd
      const next = `${jsonText.slice(0, start)}  ${jsonText.slice(end)}`
      setJsonText(next)
      requestAnimationFrame(() => {
        textarea.selectionStart = start + 2
        textarea.selectionEnd = start + 2
      })
    }
  }

  const handleFormatJson = () => {
    try {
      const parsed = JSON.parse(jsonText)
      setJsonText(JSON.stringify(parsed, null, 2))
      setSubmitError(null)
    } catch (err) {
      setSubmitError(
        new ApiError(
          400,
          ApiErrorCode.INVALID_JSON,
          err instanceof Error ? err.message : 'Invalid JSON syntax',
        ),
      )
    }
  }

  const handleSubmit = async () => {
    const configId = activeConfig?.id
    if (!configId) return
    setSubmitError(null)
    setSubmitting(true)

    const trimmedName = name.trim() || null
    const constraints = constraintsFromDowntimeRows(downtimeRows)

    try {
      if (mode === 'upload') {
        if (!selectedFile) {
          setSubmitError(
            new ApiError(400, ApiErrorCode.MISSING_FILE, 'Please choose an order JSON file'),
          )
          return
        }
        const formData = new FormData()
        formData.append('factory_config_id', configId)
        if (trimmedName) formData.append('name', trimmedName)
        if (constraints) formData.append('constraints', JSON.stringify(constraints))
        formData.append('file', selectedFile)
        const created = await uploadProblem(formData)
        setName('')
        setSelectedFile(null)
        setDowntimeRows([])
        onCreated(created.id)
        return
      }

      let order: OrderEntry[]
      if (mode === 'form') {
        order = templates
          .filter((t) => (amounts[t.id] ?? 0) > 0)
          .map((t) => ({
            job_template_id: t.id,
            amount: amounts[t.id],
          }))
      } else {
        try {
          const parsed = JSON.parse(jsonText) as unknown
          if (!Array.isArray(parsed)) {
            setSubmitError(
              new ApiError(
                400,
                ApiErrorCode.INVALID_JSON,
                'Order JSON must be an array of { job_template_id, amount } objects',
              ),
            )
            return
          }
          order = parsed as OrderEntry[]
        } catch (err) {
          setSubmitError(
            new ApiError(
              400,
              ApiErrorCode.INVALID_JSON,
              err instanceof Error ? err.message : 'Invalid JSON syntax',
            ),
          )
          return
        }
      }

      const created = await createProblem({
        factory_config_id: configId,
        name: trimmedName,
        order,
        ...(constraints ? { constraints } : {}),
      })
      setName('')
      setDowntimeRows([])
      onCreated(created.id)
    } catch (err) {
      setSubmitError(toApiError(err, 'Failed to create problem'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {/* Top Row: Optional Config Selector + Problem Name */}
      <Box sx={{ display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
        {!fixedConfig && (
          <FormControl size="small" sx={{ flex: 1, minWidth: '240px', maxWidth: '420px' }}>
            <InputLabel id="factory-config-select-label">
              Factory Configuration (Valid Only)
            </InputLabel>
            <Select
              labelId="factory-config-select-label"
              label="Factory Configuration (Valid Only)"
              value={selectedConfigId}
              onChange={(e) => handleConfigChange(e.target.value)}
              sx={{ backgroundColor: '#fff', borderRadius: '6px' }}
            >
              {configs.map((cfg) => (
                <MenuItem key={cfg.id} value={cfg.id}>
                  {cfg.name || 'Unnamed'} ({cfg.id.slice(0, 8)}…)
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        )}

        <TextField
          label="Problem Name (optional)"
          placeholder="e.g. Morning Shift Batch"
          size="small"
          value={name}
          onChange={(e) => setName(e.target.value)}
          sx={{
            flex: 1,
            minWidth: '240px',
            maxWidth: '420px',
            backgroundColor: '#fff',
            '& .MuiOutlinedInput-root': {
              borderRadius: '6px',
              '&.Mui-focused fieldset': { borderColor: '#2e7d32' },
            },
          }}
        />
      </Box>

      {/* Mode Tabs */}
      <Box sx={{ borderBottom: '1px solid #e0e0e0' }}>
        <Tabs
          value={mode}
          onChange={(_, val: CreationMode) => {
            setMode(val)
            setSubmitError(null)
          }}
          sx={{
            '& .MuiTab-root': { textTransform: 'none', fontWeight: 500, fontSize: '14px' },
            '& .Mui-selected': { color: '#2e7d32 !important' },
            '& .MuiTabs-indicator': { backgroundColor: '#2e7d32' },
          }}
        >
          <Tab value="form" label="Order Form" />
          <Tab value="json" label="JSON Editor" />
          <Tab value="upload" label="Upload File" />
        </Tabs>
      </Box>

      {/* Mode Content */}
      {mode === 'form' && (
        <OrderFormBuilder
          templates={templates}
          amounts={amounts}
          onAmountChange={(templateId, amount) =>
            setAmounts((prev) => ({ ...prev, [templateId]: amount }))
          }
        />
      )}

      {mode === 'json' && (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Typography sx={{ fontSize: '13px', color: '#5f6368' }}>
              Order JSON array (<code>[{`{"job_template_id": 101, "amount": 2}`}]</code>):
            </Typography>
            <Button
              size="small"
              variant="text"
              onClick={handleFormatJson}
              sx={{ textTransform: 'none', fontSize: '12px', color: '#1a73e8' }}
            >
              Format JSON
            </Button>
          </Box>
          <Box
            component="textarea"
            value={jsonText}
            onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setJsonText(e.target.value)}
            onKeyDown={handleJsonKeyDown}
            spellCheck={false}
            sx={{
              width: '100%',
              minHeight: '220px',
              fontFamily: 'monospace',
              fontSize: '13px',
              lineHeight: 1.5,
              padding: '14px',
              borderRadius: '8px',
              border: jsonSyntaxStatus.valid ? '1px solid #333' : '1.5px solid #d93025',
              backgroundColor: '#1e1e1e',
              color: '#d4d4d4',
              resize: 'vertical',
              boxSizing: 'border-box',
              outline: 'none',
              '&:focus': { borderColor: jsonSyntaxStatus.valid ? '#2e7d32' : '#d93025' },
            }}
          />
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', px: '2px' }}>
            {jsonSyntaxStatus.valid ? (
              <Typography sx={{ fontSize: '12px', color: '#2e7d32', fontWeight: 500 }}>
                ✓ Valid JSON array
              </Typography>
            ) : (
              <Typography sx={{ fontSize: '12px', color: '#c5221f', fontWeight: 500 }}>
                ✕ {jsonSyntaxStatus.error}
              </Typography>
            )}
            <Typography sx={{ fontSize: '11px', color: '#80868b' }}>Tab: indent</Typography>
          </Box>
        </Box>
      )}

      {mode === 'upload' && (
        <Box
          sx={{
            p: '20px',
            borderRadius: '8px',
            border: '1px solid #e0e0e0',
            backgroundColor: '#f8f9fa',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
          }}
        >
          <Typography sx={{ fontSize: '13px', color: '#5f6368' }}>
            Upload an order JSON file in format{' '}
            <code>{`{"orders": [{"job_template_id": 101, "amount": 3}]}`}</code>:
          </Typography>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <Button
              component="label"
              variant="outlined"
              sx={{
                borderColor: '#dadce0',
                color: '#3c4043',
                backgroundColor: '#fff',
                textTransform: 'none',
                borderRadius: '6px',
                '&:hover': { borderColor: '#2e7d32', backgroundColor: '#fff' },
              }}
            >
              {selectedFile ? selectedFile.name : 'Choose Order JSON File...'}
              <input
                type="file"
                accept=".json"
                hidden
                onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
              />
            </Button>
          </Box>
        </Box>
      )}

      {/* Machine Downtime (Hard Constraints) */}
      <DowntimeEditor
        machines={derivedMachines}
        rows={downtimeRows}
        onChange={setDowntimeRows}
      />

      {/* Error Display */}
      {submitError &&
        (isOrderError(submitError) ? (
          <OrderErrorPanel
            details={submitError.details}
            onClose={() => setSubmitError(null)}
          />
        ) : isConstraintsError(submitError) ? (
          <ConstraintsErrorPanel
            details={submitError.details}
            onClose={() => setSubmitError(null)}
          />
        ) : isFactoryConfigError(submitError) ? (
          <FactoryConfigErrorPanel
            details={submitError.details}
            onClose={() => setSubmitError(null)}
          />
        ) : (
          <ApiErrorAlert error={submitError} onClose={() => setSubmitError(null)} />
        ))}

      {/* Actions */}
      <Box sx={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
        <Button
          variant="contained"
          onClick={handleSubmit}
          disabled={submitting || !activeConfig}
          sx={{
            backgroundColor: '#2e7d32',
            '&:hover': { backgroundColor: '#1b5e20' },
            textTransform: 'none',
            borderRadius: '6px',
            padding: '9px 22px',
            fontSize: '14px',
            fontWeight: 500,
            boxShadow: 'none',
          }}
        >
          {submitting ? 'Creating Problem...' : 'Create Problem'}
        </Button>

        {onCancel && (
          <Button
            variant="outlined"
            onClick={onCancel}
            disabled={submitting}
            sx={{
              borderColor: '#dadce0',
              color: '#3c4043',
              textTransform: 'none',
              borderRadius: '6px',
              padding: '9px 18px',
              fontSize: '14px',
              fontWeight: 500,
            }}
          >
            Cancel
          </Button>
        )}
      </Box>
    </Box>
  )
}
