import { useMemo } from 'react'
import {
  Box,
  Button,
  Chip,
  FormControlLabel,
  MenuItem,
  Select,
  Switch,
  TextField,
  Typography,
} from '@mui/material'
import RestartAltIcon from '@mui/icons-material/RestartAlt'
import type { JSONSchema } from '../../types'
import type { ParamValidationError } from '../../api/errors'
import {
  buildDefaultParamsFromSchema,
  formatConstraintHint,
  getOrderedSchemaEntries,
} from './familyMeta'

interface DynamicParamsFormProps {
  schema: JSONSchema
  values: Record<string, unknown>
  onChange: (next: Record<string, unknown>) => void
  fieldErrors?: ParamValidationError[]
}

export function DynamicParamsForm({
  schema,
  values,
  onChange,
  fieldErrors = [],
}: DynamicParamsFormProps) {
  const entries = useMemo(() => getOrderedSchemaEntries(schema), [schema])
  const requiredSet = useMemo(() => new Set(schema.required || []), [schema])

  const errorsByField = useMemo(() => {
    const map: Record<string, string[]> = {}
    for (const err of fieldErrors) {
      if (!err.field) continue
      if (!map[err.field]) map[err.field] = []
      map[err.field].push(err.message)
    }
    return map
  }, [fieldErrors])

  const handleFieldChange = (field: string, value: unknown) => {
    onChange({
      ...values,
      [field]: value,
    })
  }

  const handleResetDefaults = () => {
    onChange(buildDefaultParamsFromSchema(schema))
  }

  if (entries.length === 0) {
    return (
      <Box
        sx={{
          p: '20px',
          borderRadius: '8px',
          border: '1px dashed #dadce0',
          backgroundColor: '#f8f9fa',
          color: '#5f6368',
          fontSize: '13px',
        }}
      >
        This solver builder takes no hyperparameters (<code>{'{}'}</code>). You can proceed directly to validation or creation.
      </Box>
    )
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
        <Typography sx={{ fontSize: '13px', color: '#5f6368' }}>
          {schema.description || 'Configure the builder hyperparameters below.'}
        </Typography>
        <Button
          size="small"
          variant="outlined"
          startIcon={<RestartAltIcon sx={{ fontSize: '16px' }} />}
          onClick={handleResetDefaults}
          sx={{
            textTransform: 'none',
            borderColor: '#dadce0',
            color: '#3c4043',
            fontSize: '12px',
            borderRadius: '6px',
            '&:hover': { borderColor: '#b0b3b8', backgroundColor: '#f8f9fa' },
          }}
        >
          Reset to Defaults
        </Button>
      </Box>

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)' },
          gap: '16px',
        }}
      >
        {entries.map(([field, prop]) => {
          const isRequired = requiredSet.has(field)
          const rawVal = values[field]
          const fieldErrs = errorsByField[field]
          const hasError = Boolean(fieldErrs && fieldErrs.length > 0)
          const constraintHint = formatConstraintHint(prop)

          return (
            <Box
              key={field}
              sx={{
                border: hasError ? '1px solid #d93025' : '1px solid #e0e0e0',
                borderRadius: '8px',
                p: '14px 16px',
                backgroundColor: hasError ? '#fff8f7' : '#ffffff',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                  <Typography sx={{ fontSize: '14px', fontWeight: 600, color: '#202124' }}>
                    {prop.title || field}
                  </Typography>
                  {isRequired && (
                    <Typography component="span" sx={{ color: '#d93025', fontWeight: 700, fontSize: '13px' }}>
                      *
                    </Typography>
                  )}
                </Box>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Typography sx={{ fontSize: '11px', fontFamily: 'monospace', color: '#5f6368' }}>
                    {field}
                  </Typography>
                  <Chip
                    label={prop.type}
                    size="small"
                    sx={{
                      height: '18px',
                      fontSize: '10px',
                      fontFamily: 'monospace',
                      backgroundColor: '#e8f0fe',
                      color: '#1967d2',
                      borderRadius: '4px',
                    }}
                  />
                </Box>
              </Box>

              {prop.description && (
                <Typography sx={{ fontSize: '12px', color: '#5f6368', lineHeight: 1.45 }}>
                  {prop.description}
                </Typography>
              )}

              {prop.type === 'boolean' ? (
                <FormControlLabel
                  control={
                    <Switch
                      checked={Boolean(rawVal)}
                      onChange={(e) => handleFieldChange(field, e.target.checked)}
                      color="success"
                    />
                  }
                  label={Boolean(rawVal) ? 'Enabled' : 'Disabled'}
                />
              ) : prop.enum && prop.enum.length > 0 ? (
                <Select
                  size="small"
                  fullWidth
                  value={rawVal !== undefined ? String(rawVal) : ''}
                  error={hasError}
                  onChange={(e) => handleFieldChange(field, e.target.value)}
                  sx={{ backgroundColor: '#ffffff' }}
                >
                  {prop.enum.map((opt) => (
                    <MenuItem key={String(opt)} value={String(opt)}>
                      {String(opt)}
                    </MenuItem>
                  ))}
                </Select>
              ) : prop.type === 'integer' || prop.type === 'number' ? (
                <TextField
                  size="small"
                  type="number"
                  fullWidth
                  error={hasError}
                  value={rawVal === undefined || rawVal === null ? '' : String(rawVal)}
                  onChange={(e) => {
                    const str = e.target.value
                    if (str === '') {
                      handleFieldChange(field, '')
                      return
                    }
                    const parsed = prop.type === 'integer' ? parseInt(str, 10) : parseFloat(str)
                    handleFieldChange(field, Number.isNaN(parsed) ? str : parsed)
                  }}
                  slotProps={{
                    htmlInput: {
                      step: prop.type === 'integer' ? 1 : 'any',
                      min: prop.minimum,
                      max: prop.maximum,
                    },
                  }}
                  sx={{ backgroundColor: '#ffffff' }}
                />
              ) : (
                <TextField
                  size="small"
                  fullWidth
                  error={hasError}
                  value={rawVal === undefined || rawVal === null ? '' : String(rawVal)}
                  onChange={(e) => handleFieldChange(field, e.target.value)}
                  sx={{ backgroundColor: '#ffffff' }}
                />
              )}

              {hasError ? (
                <Typography sx={{ fontSize: '12px', color: '#c5221f', fontWeight: 500 }}>
                  {fieldErrs.join('; ')}
                </Typography>
              ) : constraintHint ? (
                <Typography sx={{ fontSize: '11px', fontFamily: 'monospace', color: '#80868b' }}>
                  {constraintHint}
                </Typography>
              ) : null}
            </Box>
          )
        })}
      </Box>
    </Box>
  )
}
