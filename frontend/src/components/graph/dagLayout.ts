import { MarkerType, type Edge as FlowEdge, type Node } from '@xyflow/react'
import dagre from 'dagre'
import {
  getOpProcessingOptions,
  isEdgeInCycle,
  type GraphEdge,
  type GraphOperation,
  type GraphValidationIndex,
} from './graphValidationIndex'
import type { MachineNodeData } from './MachineNode'
import type { RoutedEdgeData } from './CustomEdges'

const NODE_WIDTH = 240
const NORMAL_NODE_HEIGHT = 116
const ISSUE_NODE_HEIGHT = 152
const NODE_CLEARANCE = 14
const CHANNEL_GAP = 24
const LANE_STEP = 18
const STUB_X = 26

interface NodeBox {
  id: string
  left: number
  right: number
  top: number
  bottom: number
  centerY: number
  height: number
}

interface ClaimedChannel {
  minX: number
  maxX: number
  y: number
}

function segmentIntersectsBox(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  box: NodeBox,
  pad: number,
): boolean {
  const minX = box.left - pad
  const maxX = box.right + pad
  const minY = box.top - pad
  const maxY = box.bottom + pad

  // Fast AABB rejection.
  if (Math.max(ax, bx) < minX || Math.min(ax, bx) > maxX) return false
  if (Math.max(ay, by) < minY || Math.min(ay, by) > maxY) return false

  // Liang-Barsky line-segment vs AABB intersection test.
  const dx = bx - ax
  const dy = by - ay
  let t0 = 0
  let t1 = 1

  const checks: Array<[number, number]> = [
    [-dx, ax - minX],
    [dx, maxX - ax],
    [-dy, ay - minY],
    [dy, maxY - ay],
  ]

  for (const [p, q] of checks) {
    if (Math.abs(p) < 1e-9) {
      if (q < 0) return false
    } else {
      const r = q / p
      if (p < 0) {
        if (r > t1) return false
        if (r > t0) t0 = r
      } else {
        if (r < t0) return false
        if (r < t1) t1 = r
      }
    }
  }
  return t0 <= t1
}

function isOrthogonalRouteClear(
  src: NodeBox,
  tgt: NodeBox,
  routeY: number,
  allBoxes: NodeBox[],
  stub: number,
): boolean {
  const exitX = src.right + stub
  const entryX = tgt.left - stub
  const minX = Math.min(exitX, entryX)
  const maxX = Math.max(exitX, entryX)

  for (const box of allBoxes) {
    // Horizontal corridor at routeY must not overlap any node (including src/tgt).
    if (box.right + NODE_CLEARANCE >= minX && box.left - NODE_CLEARANCE <= maxX) {
      if (routeY >= box.top - NODE_CLEARANCE && routeY <= box.bottom + NODE_CLEARANCE) {
        return false
      }
    }

    // Vertical exit segment at exitX (from src.centerY to routeY) must not hit other nodes.
    if (box.id !== src.id) {
      const vMinY = Math.min(src.centerY, routeY)
      const vMaxY = Math.max(src.centerY, routeY)
      if (exitX >= box.left - NODE_CLEARANCE && exitX <= box.right + NODE_CLEARANCE) {
        if (vMaxY >= box.top - NODE_CLEARANCE && vMinY <= box.bottom + NODE_CLEARANCE) {
          return false
        }
      }
    }

    // Vertical entry segment at entryX (from tgt.centerY to routeY) must not hit other nodes.
    if (box.id !== tgt.id) {
      const vMinY = Math.min(tgt.centerY, routeY)
      const vMaxY = Math.max(tgt.centerY, routeY)
      if (entryX >= box.left - NODE_CLEARANCE && entryX <= box.right + NODE_CLEARANCE) {
        if (vMaxY >= box.top - NODE_CLEARANCE && vMinY <= box.bottom + NODE_CLEARANCE) {
          return false
        }
      }
    }
  }
  return true
}

function separateFromClaimedChannels(
  minX: number,
  maxX: number,
  preferredY: number,
  direction: 1 | -1,
  allBoxes: NodeBox[],
  src: NodeBox,
  tgt: NodeBox,
  claimed: ClaimedChannel[],
  stub: number,
): number | null {
  let y = preferredY
  for (let attempt = 0; attempt < 12; attempt++) {
    const overlapsClaimed = claimed.some(
      (c) => c.maxX >= minX && c.minX <= maxX && Math.abs(c.y - y) < LANE_STEP - 2,
    )
    if (!overlapsClaimed && isOrthogonalRouteClear(src, tgt, y, allBoxes, stub)) {
      return y
    }
    y += direction * LANE_STEP
  }
  return null
}

function findSafeChannelY(
  src: NodeBox,
  tgt: NodeBox,
  allBoxes: NodeBox[],
  claimed: ClaimedChannel[],
  preferAbove: boolean,
): number {
  const exitX = src.right + STUB_X
  const entryX = tgt.left - STUB_X
  const minX = Math.min(exitX, entryX)
  const maxX = Math.max(exitX, entryX)

  const inSpan = allBoxes.filter(
    (b) => b.right + NODE_CLEARANCE >= minX && b.left - NODE_CLEARANCE <= maxX,
  )

  const maxSpanBottom = inSpan.reduce((acc, b) => Math.max(acc, b.bottom), Math.max(src.bottom, tgt.bottom))
  const minSpanTop = inSpan.reduce((acc, b) => Math.min(acc, b.top), Math.min(src.top, tgt.top))

  const localBelow = Math.max(src.bottom, tgt.bottom) + CHANNEL_GAP
  const localAbove = Math.min(src.top, tgt.top) - CHANNEL_GAP
  const outerBelow = maxSpanBottom + CHANNEL_GAP
  const outerAbove = minSpanTop - CHANNEL_GAP

  const candidates: Array<{ y: number; dir: 1 | -1 }> = preferAbove
    ? [
        { y: localAbove, dir: -1 },
        { y: localBelow, dir: 1 },
        { y: outerAbove, dir: -1 },
        { y: outerBelow, dir: 1 },
      ]
    : [
        { y: localBelow, dir: 1 },
        { y: localAbove, dir: -1 },
        { y: outerBelow, dir: 1 },
        { y: outerAbove, dir: -1 },
      ]

  const midY = (src.centerY + tgt.centerY) / 2
  let bestY: number | null = null
  let bestCost = Infinity

  for (const cand of candidates) {
    const resolved = separateFromClaimedChannels(
      minX,
      maxX,
      cand.y,
      cand.dir,
      allBoxes,
      src,
      tgt,
      claimed,
      STUB_X,
    )
    if (resolved !== null) {
      const cost = Math.abs(resolved - midY)
      if (cost < bestCost) {
        bestCost = cost
        bestY = resolved
      }
    }
  }

  const finalY = bestY ?? outerBelow
  claimed.push({ minX, maxX, y: finalY })
  return finalY
}

export function buildLayoutedGraph(
  operations: GraphOperation[],
  edges: GraphEdge[],
  machineColorMap: Record<number, string>,
  validationIndex: GraphValidationIndex,
): { nodes: Node<MachineNodeData>[]; edges: FlowEdge[] } {
  const validNodeIds = new Set<number>()
  const initialNodes: Node<MachineNodeData>[] = []
  const nodeHeightById = new Map<string, number>()

  for (const op of operations) {
    validNodeIds.add(op.id)
    const options = getOpProcessingOptions(op)
    const primaryType = options[0]?.machine_type
    const machineColor =
      primaryType !== undefined ? machineColorMap[primaryType] || '#5f6368' : '#5f6368'
    const opError = validationIndex.opErrorsById.get(op.id)
    const isInCycle = validationIndex.cyclicNodeIds.has(op.id)
    const hasSelfLoop = validationIndex.selfLoopNodeIds.has(op.id)
    const hasIssue = Boolean(opError || isInCycle || hasSelfLoop)
    const extraModeHeight = Math.max(0, options.length - 1) * 28
    const height = (hasIssue ? ISSUE_NODE_HEIGHT : NORMAL_NODE_HEIGHT) + extraModeHeight

    const id = String(op.id)
    nodeHeightById.set(id, height)
    initialNodes.push({
      id,
      type: 'machineNode',
      position: { x: 0, y: 0 },
      data: {
        op,
        machineColor,
        machineColorMap,
        opError,
        isInCycle,
        hasSelfLoop,
      },
    })
  }

  // Run dagre only on valid, non-duplicate, non-self-loop edges.
  const dagreGraph = new dagre.graphlib.Graph()
  dagreGraph.setDefaultEdgeLabel(() => ({}))
  dagreGraph.setGraph({ rankdir: 'LR', nodesep: 96, ranksep: 140 })

  for (const node of initialNodes) {
    dagreGraph.setNode(node.id, {
      width: NODE_WIDTH,
      height: nodeHeightById.get(node.id) ?? NORMAL_NODE_HEIGHT,
    })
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

  const boxById = new Map<string, NodeBox>()
  const allBoxes: NodeBox[] = []

  const layoutedNodes = initialNodes.map((node) => {
    const pos = dagreGraph.node(node.id)
    const height = nodeHeightById.get(node.id) ?? NORMAL_NODE_HEIGHT
    const x = pos.x - NODE_WIDTH / 2
    const y = pos.y - height / 2

    const box: NodeBox = {
      id: node.id,
      left: x,
      right: x + NODE_WIDTH,
      top: y,
      bottom: y + height,
      centerY: y + height / 2,
      height,
    }
    boxById.set(node.id, box)
    allBoxes.push(box)

    return {
      ...node,
      position: { x, y },
    }
  })

  const claimedChannels: ClaimedChannel[] = []

  const flowEdges: FlowEdge[] = keptEdges.map(({ idx, edge, cyclic }) => {
    const source = String(edge.from_op_id)
    const target = String(edge.to_op_id)
    const isSelfLoop = edge.from_op_id === edge.to_op_id
    const srcBox = boxById.get(source)
    const tgtBox = boxById.get(target)
    const isBackward = !isSelfLoop && Boolean(srcBox && tgtBox && srcBox.left >= tgtBox.left)

    const color = cyclic || isSelfLoop ? '#d93025' : '#1a73e8'
    let edgeType = 'default'
    let edgeData: RoutedEdgeData | undefined

    if (isSelfLoop && srcBox) {
      edgeType = 'selfLoop'
      const routeY = findSafeChannelY(srcBox, srcBox, allBoxes, claimedChannels, true)
      edgeData = {
        routeY,
        stubX: STUB_X,
        nodeHalfHeight: srcBox.height / 2,
      }
    } else if (isBackward && srcBox && tgtBox) {
      edgeType = 'cycleBack'
      const routeY = findSafeChannelY(srcBox, tgtBox, allBoxes, claimedChannels, false)
      edgeData = {
        routeY,
        stubX: STUB_X,
      }
    } else if (srcBox && tgtBox) {
      // Check if a direct forward edge would cross any intermediate node.
      const blocked = allBoxes.some(
        (box) =>
          box.id !== srcBox.id &&
          box.id !== tgtBox.id &&
          segmentIntersectsBox(srcBox.right, srcBox.centerY, tgtBox.left, tgtBox.centerY, box, 12),
      )
      if (blocked) {
        edgeType = 'avoidObstacle'
        const routeY = findSafeChannelY(srcBox, tgtBox, allBoxes, claimedChannels, false)
        edgeData = {
          routeY,
          stubX: STUB_X,
        }
      }
    }

    return {
      id: `e-${idx}`,
      source,
      target,
      type: edgeType,
      data: edgeData,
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
