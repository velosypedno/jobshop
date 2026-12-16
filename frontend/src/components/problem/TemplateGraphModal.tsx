import { useState } from 'react'
import {
  Box,
  Chip,
  Dialog,
  DialogContent,
  DialogTitle,
  IconButton,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material'
import CloseIcon from '@mui/icons-material/Close'
import GrainIcon from '@mui/icons-material/Grain'
import ViewStreamIcon from '@mui/icons-material/ViewStream'
import { DagNetworkGraph } from '../graph/DagNetworkGraph'
import { OperationsListView } from '../factory-config/OperationsListView'
import type { FactoryConfigData } from '../factory-config/FactoryConfigViewer'

type JobTemplateData = FactoryConfigData['job_templates'][number]

interface TemplateGraphModalProps {
  open: boolean
  template: JobTemplateData | null
  amount: number
  machineColorMap: Record<number, string>
  machineNameMap: Record<number, string>
  onClose: () => void
}

export function TemplateGraphModal({
  open,
  template,
  amount,
  machineColorMap,
  machineNameMap,
  onClose,
}: TemplateGraphModalProps) {
  const [viewMode, setViewMode] = useState<'graph' | 'list'>('graph')

  if (!template) return null

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="lg"
      fullWidth
      slotProps={{
        paper: {
          sx: {
            borderRadius: '12px',
            overflow: 'hidden',
          },
        },
      }}
    >
      <DialogTitle
        sx={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '12px',
          flexWrap: 'wrap',
          backgroundColor: '#f8f9fa',
          py: '14px',
          px: '24px',
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <Typography sx={{ fontSize: '18px', fontWeight: 600, color: '#202124' }}>
            {template.name || `Template #${template.id}`}
          </Typography>
          <Chip
            label={`ID #${template.id}`}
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
          <Chip
            label={`× ${amount} in this order`}
            size="small"
            sx={{
              height: '24px',
              fontSize: '12px',
              fontWeight: 700,
              backgroundColor: '#e8f5e9',
              color: '#2e7d32',
              border: '1px solid #a8dab5',
              borderRadius: '4px',
            }}
          />
          <Typography sx={{ fontSize: '12px', color: '#5f6368' }}>
            {template.operations.length} ops · {template.edges.length} edges
          </Typography>
        </Box>

        <Box sx={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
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

          <IconButton onClick={onClose} size="small" aria-label="Close template graph">
            <CloseIcon fontSize="small" />
          </IconButton>
        </Box>
      </DialogTitle>

      <DialogContent
        dividers
        sx={{
          p: '24px',
          backgroundColor: '#ffffff',
          borderTopColor: '#e0e0e0',
          borderBottom: 'none',
        }}
      >
        {viewMode === 'graph' ? (
          <DagNetworkGraph
            operations={template.operations}
            edges={template.edges}
            machineColorMap={machineColorMap}
            exportFileName={template.name || `template-${template.id}`}
          />
        ) : (
          <OperationsListView
            operations={template.operations}
            edges={template.edges}
            machineColorMap={machineColorMap}
            machineNameMap={machineNameMap}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}
