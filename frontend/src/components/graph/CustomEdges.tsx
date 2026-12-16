import { BaseEdge, type EdgeProps } from '@xyflow/react'

/**
 * Renders a self-loop edge (A -> A) as a crisp overhead arc above the node,
 * avoiding the collapsed line React Flow's default Bezier produces when source === target.
 */
export function SelfLoopEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  style,
  markerEnd,
}: EdgeProps) {
  const loopHeight = 90
  const horizontalSpread = 45
  const startX = sourceX
  const startY = sourceY
  const endX = targetX
  const endY = targetY

  // Arch cleanly from right handle, up and over the top of the card, into the left handle.
  const path = `M ${startX} ${startY} C ${startX + horizontalSpread} ${startY - loopHeight}, ${endX - horizontalSpread} ${endY - loopHeight}, ${endX} ${endY}`

  return <BaseEdge id={id} path={path} style={style} markerEnd={markerEnd} />
}

/**
 * Renders a backward cycle edge (sourceX >= targetX in LR layout) as a smooth
 * curved arc looping underneath the nodes so it does not cut across cards.
 */
export function CycleBackEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  style,
  markerEnd,
}: EdgeProps) {
  const dx = Math.abs(sourceX - targetX)
  const arcDrop = Math.min(200, Math.max(95, dx * 0.28 + 80))
  const lowerY = Math.max(sourceY, targetY) + arcDrop

  const path = `M ${sourceX} ${sourceY} C ${sourceX + 70} ${lowerY}, ${targetX - 70} ${lowerY}, ${targetX} ${targetY}`

  return <BaseEdge id={id} path={path} style={style} markerEnd={markerEnd} />
}

export const customEdgeTypes = {
  selfLoop: SelfLoopEdge,
  cycleBack: CycleBackEdge,
}
