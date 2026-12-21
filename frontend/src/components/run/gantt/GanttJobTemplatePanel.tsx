import { useMemo, useState } from 'react'
import {
  Box,
  Chip,
  IconButton,
  MenuItem,
  Select,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material'
import CloseIcon from '@mui/icons-material/Close'
import GrainIcon from '@mui/icons-material/Grain'
import ViewStreamIcon from '@mui/icons-material/ViewStream'
import type { ProblemJobData, ProblemMachineData } from '../../../types'
import { getMachineColor } from '../../../utils/colorUtils'
import { OperationsListView } from '../../factory-config/OperationsListView'
import { DagNetworkGraph } from '../../graph/DagNetworkGraph'
import type { GraphEdge, GraphOperation } from '../../graph/graphValidationIndex'
import { formatOffsetTime, type GanttJobLegendItem } from './ganttModel'

interface GanttJobTemplatePanelProps {
  job: ProblemJobData
  legendItem: GanttJobLegendItem
  allJobs: GanttJobLegendItem[]
  machines: ProblemMachineData[]
  onSelectJob: (jobId: number) => void
  onClose: () => void
}

export function GanttJobTemplatePanel({
  job,
  legendItem,
  allJobs,
  machines,
  onSelectJob,
  onClose,
}: GanttJobTemplatePanelProps) {
  const [viewMode, setViewMode] = useState<'graph' | 'list'>('graph')

  const { operations, edges, machineColorMap, machineNameMap } = useMemo(() => {
    const opsList: GraphOperation[] = Object.values(job.ops || {})
      .map((op) => ({
        id: op.id,
        name: op.name,
        machine_type: op.machine_type,
        processing_time: op.processing_time,
      }))
      .sort((a, b) => a.id - b.id)

    const edgeSet = new Set<string>()
    const edgeList: GraphEdge[] = []
    for (const op of Object.values(job.ops || {})) {
      for (const succId of op.successors ?? []) {
        const key = `${op.id}->${succId}`
        if (!edgeSet.has(key)) {
          edgeSet.add(key)
          edgeList.push({ from_op_id: op.id, to_op_id: succId })
        }
      }
    }

    const colorMap: Record<number, string> = {}
    const nameMap: Record<number, string> = {}
    for (const m of machines) {
      if (colorMap[m.type] === undefined) {
        colorMap[m.type] = getMachineColor(m.type)
      }
      if (nameMap[m.type] === undefined) {
        // Strip instance suffix like " #1" or "-1" if present, otherwise use machine name
        const cleaned = m.name.replace(/\s*#?\d+$/, '').trim()
        nameMap[m.type] = cleaned || `Type ${m.type}`
      }
    }

    return {
      operations: opsList,
      edges: edgeList,
      machineColorMap: colorMap,
      machineNameMap: nameMap,
    }
  }, [job, machines])

  return (
    <Box
      sx={{
        border: '1px solid #dadce0',
        borderRadius: '8px',
        backgroundColor: '#ffffff',
        overflow: 'hidden',
      }}
    >
      {/* Header */}
      <Box
        sx={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px',
          px: '16px',
          py: '12px',
          backgroundColor: '#f8f9fa',
          borderBottom: '1px solid #e0e0e0',
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <Box
            sx={{
              width: '12px',
              height: '12px',
              borderRadius: '2px',
              backgroundColor: legendItem.color.fill,
              border: `1px solid ${legendItem.color.border}`,
              flexShrink: 0,
            }}
          />
          <Typography sx={{ fontSize: '15px', fontWeight: 600, color: '#202124' }}>
            {job.name || `Job #${job.id}`}
          </Typography>
          <Chip
            label={`Job #${job.id}`}
            size="small"
            sx={{
              height: '22px',
              fontSize: '11px',
              fontFamily: 'monospace',
              fontWeight: 600,
              backgroundColor: '#f1f3f4',
              color: '#3c4043',
              borderRadius: '4px',
            }}
          />
          <Typography sx={{ fontSize: '12px', color: '#5f6368', fontFamily: 'monospace' }}>
            {operations.length} ops · {edges.length} edges · {formatOffsetTime(legendItem.startSec)} →{' '}
            {formatOffsetTime(legendItem.endSec)}
          </Typography>
        </Box>

        <Box sx={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          {allJobs.length > 1 && (
            <Select
              size="small"
              value={job.id}
              onChange={(e) => onSelectJob(Number(e.target.value))}
              sx={{
                minWidth: '190px',
                height: '30px',
                fontSize: '12.5px',
                backgroundColor: '#ffffff',
                borderRadius: '6px',
              }}
            >
              {allJobs.map((j) => (
                <MenuItem key={j.jobId} value={j.jobId} sx={{ fontSize: '12.5px', gap: '8px' }}>
                  <Box
                    sx={{
                      width: '10px',
                      height: '10px',
                      borderRadius: '2px',
                      backgroundColor: j.color.fill,
                      flexShrink: 0,
                    }}
                  />
                  <span>
                    {j.jobName} (#{j.jobId})
                  </span>
                </MenuItem>
              ))}
            </Select>
          )}

          <ToggleButtonGroup
            value={viewMode}
            exclusive
            onChange={(_, next) => next && setViewMode(next)}
            size="small"
            sx={{
              backgroundColor: '#ffffff',
              '& .MuiToggleButton-root': {
                textTransform: 'none',
                fontSize: '12px',
                px: '10px',
                py: '4px',
                gap: '4px',
              },
            }}
          >
            <ToggleButton value="graph">
              <GrainIcon sx={{ fontSize: '15px' }} />
              Graph Flow
            </ToggleButton>
            <ToggleButton value="list">
              <ViewStreamIcon sx={{ fontSize: '15px' }} />
              List View
            </ToggleButton>
          </ToggleButtonGroup>

          <IconButton
            size="small"
            onClick={onClose}
            aria-label="Close job template view"
            sx={{ color: '#5f6368' }}
          >
            <CloseIcon fontSize="small" />
          </IconButton>
        </Box>
      </Box>

      {/* Body */}
      <Box sx={{ p: '16px' }}>
        {viewMode === 'graph' ? (
          <DagNetworkGraph
            key={job.id}
            operations={operations}
            edges={edges}
            machineColorMap={machineColorMap}
            exportFileName={`job-${job.id}-${job.name || 'dag'}`}
          />
        ) : (
          <OperationsListView
            operations={operations}
            edges={edges}
            machineColorMap={machineColorMap}
            machineNameMap={machineNameMap}
          />
        )}
      </Box>
    </Box>
  )
}
