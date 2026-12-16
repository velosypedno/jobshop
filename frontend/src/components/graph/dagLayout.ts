import { MarkerType, type Edge as FlowEdge, type Node } from '@xyflow/react'
import dagre from 'dagre'
import {
  isEdgeInCycle,
  type GraphEdge,
  type GraphOperation,
  type GraphValidationIndex,
} from './graphValidationIndex'
import type { MachineNodeData } from './MachineNode'

const NODE_WIDTH = 240
const NODE_HEIGHT = 128

export function buildLayoutedGraph(
  operations: GraphOperation[],
  edges: GraphEdge[],
  machineColorMap: Record<number, string>,
  validationIndex: GraphValidationIndex,
): { nodes: Node<MachineNodeData>[]; edges: FlowEdge[] } {
  const validNodeIds = new Set<number>()
  const initialNodes: Node<MachineNodeData>[] = []

  for (const op of operations) {
    validNodeIds.add(op.id)
    const machineColor = machineColorMap[op.machine_type] || '#5f6368'
    initialNodes.push({
      id: String(op.id),
      type: 'machineNode',
      position: { x: 0, y: 0 },
      data: {
        op,
        machineColor,
        opError: validationIndex.opErrorsById.get(op.id),
        isInCycle: validationIndex.cyclicNodeIds.has(op.id),
        hasSelfLoop: validationIndex.selfLoopNodeIds.has(op.id),
      },
    })
  }

  // Run dagre only on valid, non-duplicate, non-self-loop edges.
  const dagreGraph = new dagre.graphlib.Graph()
  dagreGraph.setDefaultEdgeLabel(() => ({}))
  dagreGraph.setGraph({ rankdir: 'LR', nodesep: 70, ranksep: 140 })

  for (const node of initialNodes) {
    dagreGraph.setNode(node.id, { width: NODE_WIDTH, height: NODE_HEIGHT })
  }

  const keptEdges: Array<{ idx: number; edge: GraphEdge; cyclic: boolean }> = []
  edges.forEach((edge, idx) => {
    if (validationIndex.unknownEdgeIndices.has(idx)) return
    if (validationIndex.duplicateExtraEdgeIndices.has(idx)) return
    if (!validNodeIds.has(edge.from_op_id) || !validNodeIds.has(edge.to_op_id)) return

    const cyclic = isEdgeInCycle(edge.from_op_id, edge.to_op_id, validationIndex)
    keptEdges.push({ idx, edge, cyclic })

    if (edge.from_op_id !== edge.to_op_id) {
      dagreGraph.setEdge(String(edge.from_op_id), String(edge.to_op_id))
    }
  })

  dagre.layout(dagreGraph)

  const positionById = new Map<string, { x: number; y: number }>()
  const layoutedNodes = initialNodes.map((node) => {
    const pos = dagreGraph.node(node.id)
    const x = pos.x - NODE_WIDTH / 2
    const y = pos.y - NODE_HEIGHT / 2
    positionById.set(node.id, { x, y })
    return {
      ...node,
      position: { x, y },
    }
  })

  const flowEdges: FlowEdge[] = keptEdges.map(({ idx, edge, cyclic }) => {
    const source = String(edge.from_op_id)
    const target = String(edge.to_op_id)
    const isSelfLoop = edge.from_op_id === edge.to_op_id
    const srcPos = positionById.get(source)
    const tgtPos = positionById.get(target)
    const isBackward = !isSelfLoop && Boolean(srcPos && tgtPos && srcPos.x >= tgtPos.x)

    const color = cyclic || isSelfLoop ? '#d93025' : '#1a73e8'
    let edgeType = 'default'
    if (isSelfLoop) edgeType = 'selfLoop'
    else if (isBackward) edgeType = 'cycleBack'

    return {
      id: `e-${idx}`,
      source,
      target,
      type: edgeType,
      animated: cyclic || isSelfLoop,
      style: {
        stroke: color,
        strokeWidth: cyclic || isSelfLoop ? 2.5 : 2.2,
        strokeDasharray: cyclic || isSelfLoop ? '6 4' : undefined,
      },
      markerEnd: {
        type: MarkerType.ArrowClosed,
        color,
        width: 18,
        height: 18,
      },
    }
  })

  return { nodes: layoutedNodes, edges: flowEdges }
}
