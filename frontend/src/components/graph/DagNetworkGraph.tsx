import { useMemo, useCallback, useRef, useState } from 'react'
import { ReactFlow, Background, Controls, ReactFlowProvider, useReactFlow } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { Alert, Box, Button, Chip, ListItemText, Menu, MenuItem, Typography } from '@mui/material'
import DownloadIcon from '@mui/icons-material/Download'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import type { JobTemplateError } from '../../api/errors'
import {
  buildGraphValidationIndex,
  checkGraphRenderability,
  type GraphEdge,
  type GraphOperation,
  type GraphValidationIndex,
} from './graphValidationIndex'
import { buildLayoutedGraph } from './dagLayout'
import { customNodeTypes } from './MachineNode'
import { customEdgeTypes } from './CustomEdges'
import { exportGraphImage, type GraphExportFormat } from './graphExport'
import { useToast } from '../common/ToastContext'

export interface DagNetworkGraphProps {
  operations: GraphOperation[]
  edges: GraphEdge[]
  machineColorMap: Record<number, string>
  templateError?: JobTemplateError | null
  exportFileName?: string
}

function GraphWarningsBanner({ index }: { index: GraphValidationIndex }) {
  const hasCycles = index.cycles.length > 0
  const hasUnknownEdges = index.unknownEdges.length > 0
  const hasDuplicateEdges = index.duplicateEdges.length > 0
  const hasOpErrors = index.opErrorsById.size > 0

  if (!hasCycles && !hasUnknownEdges && !hasDuplicateEdges && !hasOpErrors) {
    return null
  }

  return (
    <Alert
      severity="warning"
      sx={{
        borderRadius: '8px',
        border: '1px solid #fdd663',
        backgroundColor: '#fef7e0',
        color: '#5f4300',
        '& .MuiAlert-message': { width: '100%' },
      }}
    >
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
        <Typography sx={{ fontSize: '13px', fontWeight: 600 }}>
          Graph rendered with validation warnings:
        </Typography>

        {hasCycles && (
          <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
            <Typography sx={{ fontSize: '12px' }}>Cyclic SCCs (highlighted in red):</Typography>
            {index.cycles.map((scc, idx) => (
              <Chip
                key={`${idx}-${scc.join('-')}`}
                label={scc.length === 1 ? `Self-loop [${scc[0]}]` : `{${scc.join(', ')}}`}
                size="small"
                sx={{
                  height: '20px',
                  fontSize: '11px',
                  fontFamily: 'monospace',
                  fontWeight: 600,
                  backgroundColor: '#fce8e6',
                  color: '#a50e0e',
                  borderRadius: '4px',
                }}
              />
            ))}
          </Box>
        )}

        {hasUnknownEdges && (
          <Typography sx={{ fontSize: '12px' }}>
            • {index.unknownEdges.length} edge(s) hidden because they reference unknown operations:{' '}
            {index.unknownEdges.map((e) => `#${e.edge_index} (${e.from}→${e.to})`).join(', ')}
          </Typography>
        )}

        {hasDuplicateEdges && (
          <Typography sx={{ fontSize: '12px' }}>
            • {index.duplicateEdges.length} duplicate edge group(s) collapsed:{' '}
            {index.duplicateEdges.map((d) => `${d.from}→${d.to}`).join(', ')}
          </Typography>
        )}

        {hasOpErrors && (
          <Typography sx={{ fontSize: '12px' }}>
            • {index.opErrorsById.size} operation node(s) have errors (marked in red on the graph).
          </Typography>
        )}
      </Box>
    </Alert>
  )
}

function FlowContent({
  operations,
  edges,
  machineColorMap,
  templateError,
  exportFileName,
}: DagNetworkGraphProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const { getNodes, getNodesBounds } = useReactFlow()
  const { showToast } = useToast()
  const [exportMenuAnchor, setExportMenuAnchor] = useState<HTMLElement | null>(null)
  const [exporting, setExporting] = useState(false)

  const validationIndex = useMemo(
    () => buildGraphValidationIndex(templateError),
    [templateError],
  )

  const renderability = useMemo(
    () => checkGraphRenderability(operations, templateError),
    [operations, templateError],
  )

  const { nodes, edges: flowEdges } = useMemo(() => {
    if (!renderability.canRender) {
      return { nodes: [], edges: [] }
    }
    return buildLayoutedGraph(operations, edges, machineColorMap, validationIndex)
  }, [renderability.canRender, operations, edges, machineColorMap, validationIndex])

  const handleExport = useCallback(
    async (format: GraphExportFormat) => {
      setExportMenuAnchor(null)
      const viewportElement = containerRef.current?.querySelector(
        '.react-flow__viewport',
      ) as HTMLElement | null
      if (!viewportElement) return

      setExporting(true)
      try {
        const currentNodes = getNodes()
        await exportGraphImage({
          viewportElement,
          nodes: currentNodes,
          rfBounds: getNodesBounds(currentNodes),
          format,
          fileNameBase: exportFileName || 'dag-topology-graph',
          hasCycles: validationIndex.cycles.length > 0,
        })
        showToast(`Exported graph as ${format.toUpperCase()}`, 'success')
      } catch (err) {
        console.error(`Failed to export graph as ${format}`, err)
        showToast(`Failed to export graph as ${format.toUpperCase()}`, 'error')
      } finally {
        setExporting(false)
      }
    },
    [getNodes, getNodesBounds, exportFileName, validationIndex.cycles.length, showToast],
  )

  if (!renderability.canRender) {
    return (
      <Alert
        severity="error"
        sx={{
          borderRadius: '8px',
          border: '1px solid #f5c2c0',
          backgroundColor: '#fce8e6',
          color: '#202124',
        }}
      >
        <Typography sx={{ fontSize: '13px', fontWeight: 600, mb: '2px' }}>
          Graph cannot be rendered
        </Typography>
        <Typography sx={{ fontSize: '13px', color: '#3c4043' }}>
          {renderability.reason}
        </Typography>
      </Alert>
    )
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <GraphWarningsBanner index={validationIndex} />

      <Box
        ref={containerRef}
        sx={{
          width: '100%',
          height: '550px',
          border: '1px solid #dadce0',
          borderRadius: '8px',
          background: '#f8f9fa',
          position: 'relative',
        }}
      >
        <Box sx={{ position: 'absolute', top: '16px', right: '16px', zIndex: 10 }}>
          <Button
            variant="outlined"
            size="small"
            disabled={exporting}
            onClick={(e) => setExportMenuAnchor(e.currentTarget)}
            startIcon={<DownloadIcon />}
            endIcon={<ExpandMoreIcon />}
            sx={{
              backgroundColor: '#fff',
              borderColor: '#dadce0',
              color: '#3c4043',
              textTransform: 'none',
              fontSize: '12px',
              fontWeight: 500,
              boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
              '&:hover': {
                backgroundColor: '#f1f3f4',
                borderColor: '#1a73e8',
                color: '#1a73e8',
              },
            }}
          >
            {exporting ? 'Exporting…' : 'Export'}
          </Button>
          <Menu
            anchorEl={exportMenuAnchor}
            open={Boolean(exportMenuAnchor)}
            onClose={() => setExportMenuAnchor(null)}
            anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
            transformOrigin={{ vertical: 'top', horizontal: 'right' }}
          >
            <MenuItem onClick={() => handleExport('png')}>
              <ListItemText
                primary="PNG (High-Res 3×)"
                secondary="Full graph, retina quality"
                slotProps={{
                  primary: { sx: { fontSize: '13px', fontWeight: 500 } },
                  secondary: { sx: { fontSize: '11px' } },
                }}
              />
            </MenuItem>
            <MenuItem onClick={() => handleExport('svg')}>
              <ListItemText
                primary="SVG (Vector)"
                secondary="Infinite resolution, scalable"
                slotProps={{
                  primary: { sx: { fontSize: '13px', fontWeight: 500 } },
                  secondary: { sx: { fontSize: '11px' } },
                }}
              />
            </MenuItem>
          </Menu>
        </Box>

        <ReactFlow
          nodes={nodes}
          edges={flowEdges}
          nodeTypes={customNodeTypes}
          edgeTypes={customEdgeTypes}
          fitView
          attributionPosition="bottom-left"
          minZoom={0.2}
        >
          <Background gap={20} size={1} color="#e0e0e0" />
          <Controls />
        </ReactFlow>
      </Box>
    </Box>
  )
}

export function DagNetworkGraph(props: DagNetworkGraphProps) {
  return (
    <ReactFlowProvider>
      <FlowContent {...props} />
    </ReactFlowProvider>
  )
}
