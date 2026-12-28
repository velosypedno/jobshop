import type {
  DuplicateEdgeError,
  JobTemplateError,
  OpTemplateError,
  UnknownEdgeOpError,
} from '../../api/errors'
import type { ProcessingOptionData } from '../../types'

export interface GraphOperation {
  id: number
  name: string
  processing_options?: ProcessingOptionData[]
  // Legacy dag-v1 fallback for raw draft previews
  machine_type?: number
  processing_time?: string
}

export function getOpProcessingOptions(op: GraphOperation): ProcessingOptionData[] {
  if (op.processing_options && op.processing_options.length > 0) {
    return op.processing_options
  }
  if (op.machine_type !== undefined && op.processing_time !== undefined) {
    return [{ machine_type: op.machine_type, processing_time: op.processing_time }]
  }
  return []
}

export interface GraphEdge {
  from_op_id: number
  to_op_id: number
}

export interface GraphValidationIndex {
  opErrorsById: Map<number, OpTemplateError>
  cyclicNodeIds: Set<number>
  nodeSccIndex: Map<number, number>
  selfLoopNodeIds: Set<number>
  unknownEdgeIndices: Set<number>
  duplicateExtraEdgeIndices: Set<number>
  cycles: number[][]
  unknownEdges: UnknownEdgeOpError[]
  duplicateEdges: DuplicateEdgeError[]
}

export interface GraphRenderability {
  canRender: boolean
  reason?: string
}

export function buildGraphValidationIndex(
  templateError?: JobTemplateError | null,
): GraphValidationIndex {
  const opErrorsById = new Map<number, OpTemplateError>()
  const cyclicNodeIds = new Set<number>()
  const nodeSccIndex = new Map<number, number>()
  const selfLoopNodeIds = new Set<number>()
  const unknownEdgeIndices = new Set<number>()
  const duplicateExtraEdgeIndices = new Set<number>()

  const cycles = templateError?.cycles ?? []
  const unknownEdges = templateError?.unknown_edge_ops ?? []
  const duplicateEdges = templateError?.duplicate_edges ?? []

  for (const opErr of templateError?.op_errors ?? []) {
    opErrorsById.set(opErr.op_id, opErr)
  }

  cycles.forEach((scc, sccIdx) => {
    if (scc.length === 1) {
      selfLoopNodeIds.add(scc[0])
    }
    for (const nodeId of scc) {
      cyclicNodeIds.add(nodeId)
      nodeSccIndex.set(nodeId, sccIdx)
    }
  })

  for (const ue of unknownEdges) {
    unknownEdgeIndices.add(ue.edge_index)
  }

  for (const dup of duplicateEdges) {
    // Keep the first occurrence visible; collapse extra duplicates so edges don't overlap.
    for (let i = 1; i < dup.edge_indices.length; i++) {
      duplicateExtraEdgeIndices.add(dup.edge_indices[i])
    }
  }

  return {
    opErrorsById,
    cyclicNodeIds,
    nodeSccIndex,
    selfLoopNodeIds,
    unknownEdgeIndices,
    duplicateExtraEdgeIndices,
    cycles,
    unknownEdges,
    duplicateEdges,
  }
}

export function checkGraphRenderability(
  operations: GraphOperation[],
  templateError?: JobTemplateError | null,
): GraphRenderability {
  if (templateError?.empty_ops || !operations || operations.length === 0) {
    return {
      canRender: false,
      reason: 'This job template has no operations to render.',
    }
  }

  const seenIds = new Set<number>()
  const duplicateIds = new Set<number>()
  for (const op of operations) {
    if (seenIds.has(op.id)) {
      duplicateIds.add(op.id)
    }
    seenIds.add(op.id)
  }
  if (duplicateIds.size > 0) {
    return {
      canRender: false,
      reason: `Cannot render graph unambiguously because duplicate operation IDs exist: [${Array.from(duplicateIds).join(', ')}].`,
    }
  }

  return { canRender: true }
}

export function isEdgeInCycle(
  fromId: number,
  toId: number,
  index: GraphValidationIndex,
): boolean {
  if (fromId === toId) {
    return index.selfLoopNodeIds.has(fromId)
  }
  const fromScc = index.nodeSccIndex.get(fromId)
  const toScc = index.nodeSccIndex.get(toId)
  return fromScc !== undefined && fromScc === toScc
}
