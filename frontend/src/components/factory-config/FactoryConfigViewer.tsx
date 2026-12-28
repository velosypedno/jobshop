import { useState, useMemo } from 'react'
import { Box, Typography, Button } from '@mui/material'
import CodeIcon from '@mui/icons-material/Code'
import VisibilityIcon from '@mui/icons-material/Visibility'
import UnfoldMoreIcon from '@mui/icons-material/UnfoldMore'
import UnfoldLessIcon from '@mui/icons-material/UnfoldLess'
import { MachineConfigCard } from './MachineConfigCard'
import { JobTemplateCard } from './JobTemplateCard'
import { CopyButton } from '../common/CommonComponents'
import { buildMachineColorMap } from '../../utils/colorUtils'
import type { FactoryConfigErrorDetails, JobTemplateError } from '../../api/errors'
import type { GraphOperation } from '../graph/graphValidationIndex'

export interface FactoryConfigData {
  machines: Array<{ type_id: number; type_name: string; count: number }>
  job_templates: Array<{
    id: number
    name: string
    operations: GraphOperation[]
    edges: Array<{ from_op_id: number; to_op_id: number }>
  }>
}

interface FactoryConfigViewerProps {
  configData: FactoryConfigData
  validationError?: FactoryConfigErrorDetails | null
}

export function FactoryConfigViewer({ configData, validationError }: FactoryConfigViewerProps) {
  const [showRawJson, setShowRawJson] = useState(false)
  const templates = useMemo(() => configData?.job_templates ?? [], [configData])

  // Auto-expand when there is a single template; otherwise track toggled indices.
  const [expandedIndices, setExpandedIndices] = useState<Set<number>>(() =>
    templates.length === 1 ? new Set([0]) : new Set(),
  )

  const machineColorMap = useMemo(() => {
    return buildMachineColorMap(configData?.machines || [])
  }, [configData?.machines])

  const machineNameMap = useMemo(() => {
    const map: Record<number, string> = {}
    for (const m of configData?.machines || []) {
      if (m.type_name && !map[m.type_id]) {
        map[m.type_id] = m.type_name
      }
    }
    return map
  }, [configData?.machines])

  const templateErrorsByIndex = useMemo(() => {
    const map = new Map<number, JobTemplateError>()
    for (const jtErr of validationError?.job_template_errors ?? []) {
      map.set(jtErr.index, jtErr)
    }
    return map
  }, [validationError])

  const formattedJson = useMemo(() => JSON.stringify(configData, null, 2), [configData])

  const allExpanded = templates.length > 0 && expandedIndices.size === templates.length

  const handleToggleAll = () => {
    if (allExpanded) {
      setExpandedIndices(new Set())
    } else {
      setExpandedIndices(new Set(templates.map((_, idx) => idx)))
    }
  }

  const handleToggleTemplate = (idx: number) => {
    setExpandedIndices((prev) => {
      const next = new Set(prev)
      if (next.has(idx)) next.delete(idx)
      else next.add(idx)
      return next
    })
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <Typography variant="h6" sx={{ fontSize: '18px', color: '#202124', fontWeight: 600 }}>
          Factory Infrastructure &amp; Templates
        </Typography>
        <Button
          size="small"
          variant="outlined"
          onClick={() => setShowRawJson(!showRawJson)}
          startIcon={showRawJson ? <VisibilityIcon /> : <CodeIcon />}
          sx={{
            borderColor: '#dadce0',
            color: '#3c4043',
            textTransform: 'none',
            '&:hover': { borderColor: '#2e7d32', backgroundColor: '#f8f9fa' },
          }}
        >
          {showRawJson ? 'Show Visual View' : 'Show Raw JSON'}
        </Button>
      </Box>

      {showRawJson ? (
        <Box sx={{ position: 'relative' }}>
          <Box
            sx={{
              position: 'absolute',
              top: '12px',
              right: '14px',
              zIndex: 2,
              backgroundColor: '#2d2d2d',
              borderRadius: '6px',
              border: '1px solid #444',
              display: 'flex',
              alignItems: 'center',
              px: '4px',
              '& .MuiIconButton-root': { color: '#d4d4d4' },
              '& .MuiIconButton-root:hover': { backgroundColor: '#3c3c3c', color: '#ffffff' },
            }}
          >
            <CopyButton text={formattedJson} label="Copy Raw JSON" toastMessage="JSON copied to clipboard" />
          </Box>
          <Box
            component="pre"
            sx={{
              background: '#1e1e1e',
              color: '#d4d4d4',
              border: '1px solid #333',
              padding: '24px',
              borderRadius: '8px',
              fontSize: '13px',
              fontFamily: 'monospace',
              maxHeight: '70vh',
              overflow: 'auto',
              margin: 0,
            }}
          >
            {formattedJson}
          </Box>
        </Box>
      ) : (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: '32px' }}>
          {/* Section 1: Machines */}
          <Box>
            <Typography
              sx={{
                fontSize: '13px',
                fontWeight: 600,
                color: '#5f6368',
                textTransform: 'uppercase',
                mb: '12px',
                letterSpacing: '0.8px',
              }}
            >
              1. Available Machines ({configData.machines?.length || 0})
            </Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)' }, gap: '16px' }}>
              {configData.machines?.map((machine, idx) => (
                <MachineConfigCard
                  key={`${machine.type_id}-${idx}`}
                  machine={machine}
                  color={machineColorMap[machine.type_id]}
                />
              ))}
            </Box>
          </Box>

          {/* Section 2: Job Templates */}
          <Box>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: '12px', flexWrap: 'wrap', gap: '8px' }}>
              <Typography
                sx={{
                  fontSize: '13px',
                  fontWeight: 600,
                  color: '#5f6368',
                  textTransform: 'uppercase',
                  letterSpacing: '0.8px',
                }}
              >
                2. Job Templates &amp; DAG Workflows ({templates.length})
              </Typography>

              {templates.length > 1 && (
                <Button
                  size="small"
                  variant="text"
                  onClick={handleToggleAll}
                  startIcon={allExpanded ? <UnfoldLessIcon fontSize="small" /> : <UnfoldMoreIcon fontSize="small" />}
                  sx={{ textTransform: 'none', fontSize: '12px', color: '#1a73e8', fontWeight: 500 }}
                >
                  {allExpanded ? 'Collapse All' : 'Expand All'}
                </Button>
              )}
            </Box>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {templates.map((template, idx) => (
                <JobTemplateCard
                  key={`${template.id}-${idx}`}
                  template={template}
                  machineColorMap={machineColorMap}
                  machineNameMap={machineNameMap}
                  templateError={templateErrorsByIndex.get(idx) ?? null}
                  expanded={expandedIndices.has(idx)}
                  onToggleExpand={() => handleToggleTemplate(idx)}
                />
              ))}
            </Box>
          </Box>
        </Box>
      )}
    </Box>
  )
}
