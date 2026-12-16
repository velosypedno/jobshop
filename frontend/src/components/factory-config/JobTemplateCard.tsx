import { useState } from 'react'
import {
  Box,
  Typography,
  Paper,
  Chip,
  Button,
  Collapse,
  ToggleButton,
  ToggleButtonGroup,
} from '@mui/material'
import AccountTreeIcon from '@mui/icons-material/AccountTree'
import ViewStreamIcon from '@mui/icons-material/ViewStream'
import GrainIcon from '@mui/icons-material/Grain'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import ExpandLessIcon from '@mui/icons-material/ExpandLess'
import { DagNetworkGraph } from '../graph/DagNetworkGraph'
import { OperationsListView } from './OperationsListView'
import type { JobTemplateError } from '../../api/errors'

interface Operation {
  id: number
  name: string
  machine_type: number
  processing_time: string
}

interface Edge {
  from_op_id: number
  to_op_id: number
}

interface JobTemplate {
  id: number
  name: string
  operations: Operation[]
  edges: Edge[]
}

export function JobTemplateCard({
  template,
  machineColorMap,
  machineNameMap = {},
  templateError,
  expanded: controlledExpanded,
  onToggleExpand,
}: {
  template: JobTemplate
  machineColorMap: Record<number, string>
  machineNameMap?: Record<number, string>
  templateError?: JobTemplateError | null
  expanded?: boolean
  onToggleExpand?: () => void
}) {
  const [internalExpanded, setInternalExpanded] = useState(false)
  const [viewMode, setViewMode] = useState<'graph' | 'list'>('graph')
  const expanded = controlledExpanded ?? internalExpanded
  const handleToggle = onToggleExpand ?? (() => setInternalExpanded((prev) => !prev))
  const hasErrors = Boolean(templateError)

  return (
    <Paper
      elevation={0}
      sx={{
        border: hasErrors ? '1px solid #f28b82' : '1px solid #dadce0',
        borderRadius: '8px',
        background: '#ffffff',
        overflow: 'hidden',
        transition: 'all 0.2s',
      }}
    >
      {/* Clickable Header */}
      <Box
        onClick={handleToggle}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            handleToggle()
          }
        }}
        sx={{
          p: '20px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          backgroundColor: '#f8f9fa',
          borderBottom: expanded ? '1px solid #e0e0e0' : 'none',
          cursor: 'pointer',
          transition: 'background-color 150ms ease',
          '&:hover': { backgroundColor: '#f1f3f4' },
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <Box
            sx={{
              width: 36,
              height: 36,
              borderRadius: '8px',
              backgroundColor: hasErrors ? '#fce8e6' : '#e8f0fe',
              color: hasErrors ? '#c5221f' : '#1a73e8',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <AccountTreeIcon fontSize="small" />
          </Box>
          <Box>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <Typography sx={{ fontSize: '16px', fontWeight: 600, color: '#202124' }}>
                {template.name.trim() ? template.name : '(unnamed template)'}
              </Typography>
              {hasErrors && (
                <Chip
                  label="Has validation errors"
                  size="small"
                  sx={{
                    height: '20px',
                    fontSize: '11px',
                    fontWeight: 600,
                    backgroundColor: '#fce8e6',
                    color: '#c5221f',
                    borderRadius: '4px',
                  }}
                />
              )}
            </Box>
            <Typography sx={{ fontSize: '12px', color: '#5f6368' }}>
              ID: {template.id} • {template.operations.length} operations • {template.edges.length}{' '}
              dependencies
            </Typography>
          </Box>
        </Box>

        <Button
          size="small"
          onClick={(e) => {
            e.stopPropagation()
            handleToggle()
          }}
          endIcon={expanded ? <ExpandLessIcon /> : <ExpandMoreIcon />}
          sx={{ textTransform: 'none', color: '#1a73e8', fontWeight: 500 }}
        >
          {expanded ? 'Hide Details' : 'View Operations'}
        </Button>
      </Box>

      {/* Expandable Body */}
      <Collapse in={expanded} timeout="auto" unmountOnExit>
        <Box sx={{ p: '20px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <Box
            sx={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 2,
            }}
          >
            <Typography
              sx={{
                fontSize: '12px',
                fontWeight: 600,
                color: '#5f6368',
                textTransform: 'uppercase',
                letterSpacing: '0.5px',
              }}
            >
              Operations Pipeline Topology
            </Typography>

            <ToggleButtonGroup
              value={viewMode}
              exclusive
              onChange={(_, newMode) => newMode && setViewMode(newMode)}
              size="small"
              sx={{
                backgroundColor: '#f1f3f4',
                '& .MuiToggleButton-root': {
                  textTransform: 'none',
                  fontSize: '12px',
                  px: '12px',
                  py: '4px',
                },
              }}
            >
              <ToggleButton value="graph">
                <GrainIcon sx={{ fontSize: '16px', mr: '6px' }} /> Graph Flow
              </ToggleButton>
              <ToggleButton value="list">
                <ViewStreamIcon sx={{ fontSize: '16px', mr: '6px' }} /> List View
              </ToggleButton>
            </ToggleButtonGroup>
          </Box>

          {viewMode === 'graph' ? (
            <DagNetworkGraph
              operations={template.operations}
              edges={template.edges}
              machineColorMap={machineColorMap}
              templateError={templateError}
              exportFileName={template.name || `template-${template.id}`}
            />
          ) : (
            <OperationsListView
              operations={template.operations}
              edges={template.edges}
              machineColorMap={machineColorMap}
              machineNameMap={machineNameMap}
              templateError={templateError}
            />
          )}
        </Box>
      </Collapse>
    </Paper>
  )
}
