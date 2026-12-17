import { BaseEdge, type EdgeProps } from '@xyflow/react'

interface Point {
  x: number
  y: number
}

export interface RoutedEdgeData {
  routeY?: number
  stubX?: number
  nodeHalfHeight?: number
  [key: string]: unknown
}

/**
 * Builds a smooth SVG path with quadratic-rounded corners through orthogonal waypoints.
 */
function buildRoundedPolylinePath(points: Point[], radius = 14): string {
  if (points.length < 2) return ''

  // Remove consecutive duplicate points to avoid zero-length segments.
  const pts: Point[] = [points[0]]
  for (let i = 1; i < points.length; i++) {
    const prev = pts[pts.length - 1]
    if (Math.hypot(points[i].x - prev.x, points[i].y - prev.y) > 0.5) {
      pts.push(points[i])
    }
  }
  if (pts.length < 2) return ''

  let d = `M ${pts[0].x} ${pts[0].y}`
  for (let i = 1; i < pts.length - 1; i++) {
    const p0 = pts[i - 1]
    const p1 = pts[i]
    const p2 = pts[i + 1]

    const dx1 = p1.x - p0.x
    const dy1 = p1.y - p0.y
    const len1 = Math.hypot(dx1, dy1)

    const dx2 = p2.x - p1.x
    const dy2 = p2.y - p1.y
    const len2 = Math.hypot(dx2, dy2)

    if (len1 < 0.5 || len2 < 0.5) {
      d += ` L ${p1.x} ${p1.y}`
      continue
    }

    const r = Math.min(radius, len1 / 2, len2 / 2)
    const beforeX = p1.x - (dx1 / len1) * r
    const beforeY = p1.y - (dy1 / len1) * r
    const afterX = p1.x + (dx2 / len2) * r
    const afterY = p1.y + (dy2 / len2) * r

    d += ` L ${beforeX} ${beforeY} Q ${p1.x} ${p1.y} ${afterX} ${afterY}`
  }

  const last = pts[pts.length - 1]
  d += ` L ${last.x} ${last.y}`
  return d
}

/**
 * Renders a self-loop edge (A -> A) as a rounded orthogonal overhead arc cleanly
 * above the node card, guaranteed not to touch the card border.
 */
export function SelfLoopEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  data,
  style,
  markerEnd,
}: EdgeProps) {
  const edgeData = (data ?? {}) as RoutedEdgeData
  const stub = edgeData.stubX ?? 26
  const nodeHalfHeight = edgeData.nodeHalfHeight ?? 76
  const topY = edgeData.routeY ?? Math.min(sourceY, targetY) - nodeHalfHeight - 28

  const path = buildRoundedPolylinePath(
    [
      { x: sourceX, y: sourceY },
      { x: sourceX + stub, y: sourceY },
      { x: sourceX + stub, y: topY },
      { x: targetX - stub, y: topY },
      { x: targetX - stub, y: targetY },
      { x: targetX, y: targetY },
    ],
    14,
  )

  return <BaseEdge id={id} path={path} style={style} markerEnd={markerEnd} />
}

/**
 * Renders a backward cycle edge or obstacle-avoiding edge via a collision-free
 * horizontal corridor (`routeY`) computed by dagLayout.ts.
 */
export function RoutedChannelEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  data,
  style,
  markerEnd,
}: EdgeProps) {
  const edgeData = (data ?? {}) as RoutedEdgeData
  const stub = edgeData.stubX ?? 26
  const routeY = edgeData.routeY ?? Math.max(sourceY, targetY) + 110

  const exitX = sourceX + stub
  const entryX = targetX - stub

  const path = buildRoundedPolylinePath(
    [
      { x: sourceX, y: sourceY },
      { x: exitX, y: sourceY },
      { x: exitX, y: routeY },
      { x: entryX, y: routeY },
      { x: entryX, y: targetY },
      { x: targetX, y: targetY },
    ],
    14,
  )

  return <BaseEdge id={id} path={path} style={style} markerEnd={markerEnd} />
}

export const customEdgeTypes = {
  selfLoop: SelfLoopEdge,
  cycleBack: RoutedChannelEdge,
  avoidObstacle: RoutedChannelEdge,
}
