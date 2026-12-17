import { useMemo, useState } from 'react'
import {
  Box,
  Button,
  Chip,
  Collapse,
  InputAdornment,
  MenuItem,
  Select,
  TextField,
  Typography,
} from '@mui/material'
import AddIcon from '@mui/icons-material/Add'
import SearchIcon from '@mui/icons-material/Search'
import CodeIcon from '@mui/icons-material/Code'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import ExpandLessIcon from '@mui/icons-material/ExpandLess'
import type { SolverBuilderInfo } from '../../types'
import { CopyButton } from '../common/CommonComponents'
import {
  formatConstraintHint,
  getBuilderKey,
  getFamilyStyle,
  getOrderedSchemaEntries,
} from './familyMeta'

interface BuilderRegistryCatalogProps {
  builders: SolverBuilderInfo[]
  onCreateFromBuilder: (builder: SolverBuilderInfo) => void
}

export function BuilderRegistryCatalog({
  builders,
  onCreateFromBuilder,
}: BuilderRegistryCatalogProps) {
  const [search, setSearch] = useState('')
  const [familyFilter, setFamilyFilter] = useState<string>('all')
  const [expandedSchemas, setExpandedSchemas] = useState<Record<string, boolean>>({})

  const families = useMemo(() => {
    const unique = Array.from(new Set(builders.map((b) => b.family)))
    unique.sort()
    return unique
  }, [builders])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return builders.filter((b) => {
      if (familyFilter !== 'all' && b.family !== familyFilter) return false
      if (!q) return true
      return (
        b.display_name.toLowerCase().includes(q) ||
        b.family.toLowerCase().includes(q) ||
        b.subtype.toLowerCase().includes(q) ||
        b.version.toLowerCase().includes(q) ||
        b.description.toLowerCase().includes(q)
      )
    })
  }, [builders, search, familyFilter])

  const toggleSchema = (key: string) => {
    setExpandedSchemas((prev) => ({ ...prev, [key]: !prev[key] }))
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* Filter Bar */}
      <Box sx={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
        <TextField
          size="small"
          placeholder="Search builders by name, family, subtype, version..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          sx={{ flex: 1, minWidth: '240px', backgroundColor: '#ffffff' }}
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon sx={{ fontSize: '18px', color: '#80868b' }} />
                </InputAdornment>
              ),
            },
          }}
        />
        <Select
          size="small"
          value={familyFilter}
          onChange={(e) => setFamilyFilter(e.target.value)}
          sx={{ minWidth: '190px', backgroundColor: '#ffffff', fontSize: '14px' }}
        >
          <MenuItem value="all">All Families ({builders.length})</MenuItem>
          {families.map((fam) => (
            <MenuItem key={fam} value={fam}>
              {getFamilyStyle(fam).label}
            </MenuItem>
          ))}
        </Select>
      </Box>

      {filtered.length === 0 ? (
        <Box
          sx={{
            p: '32px',
            borderRadius: '8px',
            border: '1px dashed #dadce0',
            backgroundColor: '#f8f9fa',
            textAlign: 'center',
            color: '#5f6368',
            fontSize: '14px',
          }}
        >
          No solver builders match your filter.
        </Box>
      ) : (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {filtered.map((builder) => {
            const key = getBuilderKey(builder)
            const famStyle = getFamilyStyle(builder.family)
            const entries = getOrderedSchemaEntries(builder.param_schema)
            const requiredSet = new Set(builder.param_schema.required || [])
            const schemaOpen = Boolean(expandedSchemas[key])
            const schemaJson = JSON.stringify(builder.param_schema, null, 2)

            return (
              <Box
                key={key}
                sx={{
                  border: '1px solid #dadce0',
                  borderRadius: '10px',
                  backgroundColor: '#ffffff',
                  p: '18px 20px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px',
                  opacity: builder.deprecated ? 0.8 : 1,
                }}
              >
                {/* Header */}
                <Box
                  sx={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    flexWrap: 'wrap',
                    gap: '12px',
                  }}
                >
                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: '6px', flex: 1, minWidth: '240px' }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <Typography sx={{ fontSize: '16px', fontWeight: 600, color: '#202124' }}>
                        {builder.display_name}
                      </Typography>
                      <Chip
                        label={famStyle.label}
                        size="small"
                        sx={{
                          height: '22px',
                          fontSize: '11px',
                          fontWeight: 600,
                          backgroundColor: famStyle.bg,
                          color: famStyle.color,
                          border: `1px solid ${famStyle.border}`,
                          borderRadius: '4px',
                        }}
                      />
                      <Chip
                        label={builder.subtype}
                        size="small"
                        sx={{
                          height: '22px',
                          fontSize: '11px',
                          fontFamily: 'monospace',
                          backgroundColor: '#f1f3f4',
                          color: '#3c4043',
                          borderRadius: '4px',
                        }}
                      />
                      <Chip
                        label={`v${builder.version}`}
                        size="small"
                        sx={{
                          height: '22px',
                          fontSize: '11px',
                          fontFamily: 'monospace',
                          fontWeight: 600,
                          backgroundColor: '#e8f5e9',
                          color: '#2e7d32',
                          borderRadius: '4px',
                        }}
                      />
                      {builder.deprecated && (
                        <Chip
                          label="Deprecated"
                          size="small"
                          sx={{
                            height: '22px',
                            fontSize: '11px',
                            fontWeight: 600,
                            backgroundColor: '#fce8e6',
                            color: '#c5221f',
                            borderRadius: '4px',
                          }}
                        />
                      )}
                    </Box>

                    <Typography sx={{ fontSize: '13px', color: '#5f6368', lineHeight: 1.5 }}>
                      {builder.description}
                    </Typography>
                  </Box>

                  <Button
                    variant="contained"
                    size="small"
                    startIcon={<AddIcon />}
                    disabled={builder.deprecated}
                    onClick={() => onCreateFromBuilder(builder)}
                    sx={{
                      textTransform: 'none',
                      backgroundColor: '#2e7d32',
                      boxShadow: 'none',
                      borderRadius: '6px',
                      px: '14px',
                      '&:hover': { backgroundColor: '#1b5e20', boxShadow: 'none' },
                    }}
                  >
                    Create Solver
                  </Button>
                </Box>

                {/* Hyperparameters Summary */}
                <Box
                  sx={{
                    backgroundColor: '#f8f9fa',
                    borderRadius: '8px',
                    border: '1px solid #e8eaed',
                    p: '12px 14px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                  }}
                >
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                    <Typography sx={{ fontSize: '12px', fontWeight: 600, color: '#5f6368', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                      Hyperparameters ({entries.length})
                    </Typography>

                    <Button
                      size="small"
                      startIcon={<CodeIcon sx={{ fontSize: '15px' }} />}
                      endIcon={schemaOpen ? <ExpandLessIcon /> : <ExpandMoreIcon />}
                      onClick={() => toggleSchema(key)}
                      sx={{ textTransform: 'none', fontSize: '12px', color: '#1a73e8', py: '2px' }}
                    >
                      {schemaOpen ? 'Hide JSON Schema' : 'View JSON Schema'}
                    </Button>
                  </Box>

                  {entries.length === 0 ? (
                    <Typography sx={{ fontSize: '13px', color: '#80868b', fontStyle: 'italic' }}>
                      No hyperparameters required.
                    </Typography>
                  ) : (
                    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)' }, gap: '8px' }}>
                      {entries.map(([field, prop]) => {
                        const hint = formatConstraintHint(prop)
                        return (
                          <Box
                            key={field}
                            sx={{
                              backgroundColor: '#ffffff',
                              border: '1px solid #e0e0e0',
                              borderRadius: '6px',
                              p: '8px 10px',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '2px',
                            }}
                          >
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                              <Typography sx={{ fontSize: '12px', fontFamily: 'monospace', fontWeight: 600, color: '#202124' }}>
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
                              {requiredSet.has(field) && (
                                <Typography sx={{ fontSize: '10px', fontWeight: 600, color: '#d93025' }}>
                                  required
                                </Typography>
                              )}
                            </Box>
                            {prop.description && (
                              <Typography sx={{ fontSize: '12px', color: '#5f6368', lineHeight: 1.4 }}>
                                {prop.description}
                              </Typography>
                            )}
                            {hint && (
                              <Typography sx={{ fontSize: '11px', fontFamily: 'monospace', color: '#80868b' }}>
                                {hint}
                              </Typography>
                            )}
                          </Box>
                        )
                      })}
                    </Box>
                  )}

                  <Collapse in={schemaOpen}>
                    <Box sx={{ mt: '6px', position: 'relative' }}>
                      <Box sx={{ position: 'absolute', top: '6px', right: '6px' }}>
                        <CopyButton text={schemaJson} label="Copy JSON Schema" toastMessage="JSON Schema copied" />
                      </Box>
                      <Box
                        component="pre"
                        sx={{
                          m: 0,
                          p: '12px',
                          borderRadius: '6px',
                          backgroundColor: '#202124',
                          color: '#e8eaed',
                          fontSize: '12px',
                          fontFamily: 'monospace',
                          overflowX: 'auto',
                          maxHeight: '320px',
                        }}
                      >
                        {schemaJson}
                      </Box>
                    </Box>
                  </Collapse>
                </Box>
              </Box>
            )
          })}
        </Box>
      )}
    </Box>
  )
}
