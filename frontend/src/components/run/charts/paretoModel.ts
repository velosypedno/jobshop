import type { RunSetItem, SolverItem } from '../../../types'
import { getFamilyStyle } from '../../solver/familyMeta'

export type ParetoMakespanMetric = 'mean' | 'median' | 'best'
export type RuntimeScaleMode = 'linear' | 'log'

export const PARETO_METRIC_LABELS: Record<ParetoMakespanMetric, string> = {
  mean: 'Mean Makespan',
  median: 'Median Makespan',
  best: 'Best Makespan',
}

export interface ParetoPoint {
  runSetId: string
  solverId: string
  solverName: string
  family: string
  familyLabel: string
  subtype: string | null
  color: string
  bg: string
  textColor: string
  makespanSec: number
  makespanDisplay: string
  bestMakespanDisplay: string
  medianMakespanDisplay: string
  meanMakespanDisplay: string
  runtimeMs: number
  utilization: number
  completedRuns: number
  plannedRuns: number
  isPareto: boolean
  gapVsBestPct: number
}

export interface ParetoFamilyLegendItem {
  family: string
  label: string
  color: string
  bg: string
  textColor: string
  totalCount: number
  paretoCount: number
}

export interface ParetoModel {
  points: ParetoPoint[]
  frontier: ParetoPoint[]
  families: ParetoFamilyLegendItem[]
  minRuntimeMs: number
  maxRuntimeMs: number
  minMakespanSec: number
  maxMakespanSec: number
  bestMakespanSec: number
}

function getMakespanForMetric(
  rs: RunSetItem,
  metric: ParetoMakespanMetric,
): { sec: number; display: string } | null {
  if (!rs.stats) return null
  switch (metric) {
    case 'best':
      return { sec: rs.stats.best_makespan_seconds, display: rs.stats.best_makespan_display }
    case 'median':
      return { sec: rs.stats.median_makespan_seconds, display: rs.stats.median_makespan_display }
    case 'mean':
      return { sec: rs.stats.mean_makespan_seconds, display: rs.stats.mean_makespan_display }
  }
}

export function computeParetoModel(
  runSets: RunSetItem[],
  solverById: Record<string, SolverItem>,
  metric: ParetoMakespanMetric,
): ParetoModel {
  const rawPoints: ParetoPoint[] = []

  for (const rs of runSets) {
    if (!rs.stats || rs.counts.completed <= 0) continue
    const mk = getMakespanForMetric(rs, metric)
    if (!mk || !Number.isFinite(mk.sec) || !Number.isFinite(rs.stats.mean_runtime_ms)) continue

    const solverObj = solverById[rs.solver_id]
    const family = solverObj?.family || 'unknown'
    const famStyle = solverObj
      ? getFamilyStyle(solverObj.family)
      : {
          label: 'Unknown',
          accent: '#5f6368',
          bg: '#f1f3f4',
          color: '#3c4043',
          border: '#dadce0',
          rowBg: '#ffffff',
          rowHoverBg: '#f8f9fa',
        }

    rawPoints.push({
      runSetId: rs.id,
      solverId: rs.solver_id,
      solverName: solverObj?.name || `Solver ${rs.solver_id.slice(0, 8)}…`,
      family,
      familyLabel: famStyle.label,
      subtype: solverObj?.subtype ?? null,
      color: famStyle.accent,
      bg: famStyle.bg,
      textColor: famStyle.color,
      makespanSec: mk.sec,
      makespanDisplay: mk.display,
      bestMakespanDisplay: rs.stats.best_makespan_display,
      medianMakespanDisplay: rs.stats.median_makespan_display,
      meanMakespanDisplay: rs.stats.mean_makespan_display,
      runtimeMs: Math.max(0, rs.stats.mean_runtime_ms),
      utilization: rs.stats.mean_utilization,
      completedRuns: rs.counts.completed,
      plannedRuns: rs.planned_runs,
      isPareto: false,
      gapVsBestPct: 0,
    })
  }

  if (rawPoints.length === 0) {
    return {
      points: [],
      frontier: [],
      families: [],
      minRuntimeMs: 0,
      maxRuntimeMs: 0,
      minMakespanSec: 0,
      maxMakespanSec: 0,
      bestMakespanSec: 0,
    }
  }

  // Sort by runtime ASC, then makespan ASC for exact 2D Pareto sweep (minimizing both).
  const sorted = [...rawPoints].sort(
    (a, b) =>
      a.runtimeMs - b.runtimeMs ||
      a.makespanSec - b.makespanSec ||
      a.solverName.localeCompare(b.solverName),
  )

  const EPS = 1e-9
  let bestMakespanSoFar = Infinity
  let prevFrontierRuntime = -Infinity
  const frontier: ParetoPoint[] = []

  for (const pt of sorted) {
    const strictlyBetterMakespan = pt.makespanSec < bestMakespanSoFar - EPS
    const exactTieWithFrontier =
      Math.abs(pt.makespanSec - bestMakespanSoFar) <= EPS &&
      Math.abs(pt.runtimeMs - prevFrontierRuntime) <= EPS

    if (strictlyBetterMakespan || exactTieWithFrontier) {
      pt.isPareto = true
      frontier.push(pt)
      bestMakespanSoFar = pt.makespanSec
      prevFrontierRuntime = pt.runtimeMs
    }
  }

  let minRuntimeMs = Infinity
  let maxRuntimeMs = -Infinity
  let minMakespanSec = Infinity
  let maxMakespanSec = -Infinity

  for (const pt of sorted) {
    if (pt.runtimeMs < minRuntimeMs) minRuntimeMs = pt.runtimeMs
    if (pt.runtimeMs > maxRuntimeMs) maxRuntimeMs = pt.runtimeMs
    if (pt.makespanSec < minMakespanSec) minMakespanSec = pt.makespanSec
    if (pt.makespanSec > maxMakespanSec) maxMakespanSec = pt.makespanSec
  }

  const bestMakespanSec = minMakespanSec
  for (const pt of sorted) {
    pt.gapVsBestPct =
      bestMakespanSec > 0 ? ((pt.makespanSec - bestMakespanSec) / bestMakespanSec) * 100 : 0
  }

  // Build family legend entries
  const famMap = new Map<string, ParetoFamilyLegendItem>()
  for (const pt of sorted) {
    const existing = famMap.get(pt.family)
    if (existing) {
      existing.totalCount += 1
      if (pt.isPareto) existing.paretoCount += 1
    } else {
      famMap.set(pt.family, {
        family: pt.family,
        label: pt.familyLabel,
        color: pt.color,
        bg: pt.bg,
        textColor: pt.textColor,
        totalCount: 1,
        paretoCount: pt.isPareto ? 1 : 0,
      })
    }
  }

  const families = Array.from(famMap.values()).sort(
    (a, b) =>
      b.paretoCount - a.paretoCount ||
      b.totalCount - a.totalCount ||
      a.label.localeCompare(b.label),
  )

  return {
    points: sorted,
    frontier,
    families,
    minRuntimeMs,
    maxRuntimeMs,
    minMakespanSec,
    maxMakespanSec,
    bestMakespanSec,
  }
}

export const LOG_MIN_RUNTIME_MS = 0.5

export interface ParetoDomain {
  xMin: number
  xMax: number
  yMin: number
  yMax: number
}

export function computeLogRuntimeDomain(minMs: number, maxMs: number): [number, number] {
  const safeMin = Math.max(LOG_MIN_RUNTIME_MS, minMs)
  const safeMax = Math.max(safeMin * 1.5, maxMs)
  const minExp = Math.log10(safeMin)
  const maxExp = Math.log10(safeMax)
  const pad = Math.max(0.12, (maxExp - minExp) * 0.08)
  return [Math.pow(10, minExp - pad), Math.pow(10, maxExp + pad)]
}

export function computeAutoDomain(
  points: ParetoPoint[],
  scaleMode: RuntimeScaleMode,
): ParetoDomain {
  if (points.length === 0) {
    return { xMin: 0, xMax: 100, yMin: 0, yMax: 100 }
  }

  let minRt = Infinity
  let maxRt = -Infinity
  let minMk = Infinity
  let maxMk = -Infinity

  for (const pt of points) {
    if (pt.runtimeMs < minRt) minRt = pt.runtimeMs
    if (pt.runtimeMs > maxRt) maxRt = pt.runtimeMs
    if (pt.makespanSec < minMk) minMk = pt.makespanSec
    if (pt.makespanSec > maxMk) maxMk = pt.makespanSec
  }

  let xMin: number
  let xMax: number
  if (scaleMode === 'log') {
    const [dMin, dMax] = computeLogRuntimeDomain(minRt, maxRt)
    xMin = dMin
    xMax = dMax
  } else {
    const xSpan = maxRt - minRt
    const xPad = xSpan > 0 ? xSpan * 0.08 : Math.max(10, maxRt * 0.15)
    xMin = Math.max(0, minRt - xPad)
    xMax = maxRt + xPad
    if (xMax <= xMin) xMax = xMin + 10
  }

  const ySpan = maxMk - minMk
  const yPad = ySpan > 0 ? ySpan * 0.11 : Math.max(1, maxMk * 0.1)
  const yMin = Math.max(0, minMk - yPad)
  const yMax = maxMk + yPad

  return { xMin, xMax, yMin, yMax }
}

/**
 * Computes a focused zoom domain around the tight competitive cluster of best-performing
 * solvers (filtering out far upper makespan outliers like Random/Greedy).
 */
export function computeTopClusterDomain(
  points: ParetoPoint[],
  scaleMode: RuntimeScaleMode,
): ParetoDomain | null {
  if (points.length < 3) return null

  const byMakespan = [...points].sort((a, b) => a.makespanSec - b.makespanSec)
  const best = byMakespan[0].makespanSec
  const worst = byMakespan[byMakespan.length - 1].makespanSec
  const totalSpan = worst - best
  if (totalSpan <= 0) return null

  // Primary heuristic: points within +5% of best makespan (or within 15% of total span)
  const pctThreshold = best * 1.05
  const spanThreshold = best + totalSpan * 0.18
  const threshold = Math.max(pctThreshold, spanThreshold)
  let cluster = byMakespan.filter((p) => p.makespanSec <= threshold)

  // Fallback if fewer than 3 points qualify: take the best 65% of solvers
  if (cluster.length < 3) {
    const takeCount = Math.max(3, Math.ceil(byMakespan.length * 0.65))
    cluster = byMakespan.slice(0, takeCount)
  }

  // If the cluster already includes every point, no meaningful focus zoom exists
  if (cluster.length === points.length) {
    return null
  }

  return computeAutoDomain(cluster, scaleMode)
}

export function computeLogTicks(
  domainMin: number,
  domainMax: number,
  targetCount = 6,
): number[] {
  const safeMin = Math.max(LOG_MIN_RUNTIME_MS, domainMin)
  const safeMax = Math.max(safeMin * 1.05, domainMax)
  const minLog = Math.log10(safeMin)
  const maxLog = Math.log10(safeMax)
  const decades = maxLog - minLog

  // When zoomed tightly within less than ~1.1 decades, use fine linear-like sub-steps
  if (decades < 1.1) {
    const step = (safeMax - safeMin) / Math.max(3, targetCount)
    const mag = Math.pow(10, Math.floor(Math.log10(Math.max(step, 1e-6))))
    const res = step / mag
    const niceStep =
      res <= 1.2 ? 1 * mag : res <= 2.2 ? 2 * mag : res <= 5.5 ? 5 * mag : 10 * mag
    const start = Math.ceil(safeMin / niceStep) * niceStep
    const ticks: number[] = []
    for (let v = start; v <= safeMax + niceStep * 0.01; v += niceStep) {
      if (v > 0) ticks.push(Number(v.toFixed(4)))
    }
    if (ticks.length >= 2) return ticks
  }

  const minExp = Math.floor(minLog)
  const maxExp = Math.ceil(maxLog)
  const ticksPerDecade = targetCount / Math.max(1, decades)
  const multipliers =
    ticksPerDecade >= 2.2 ? [1, 2, 5] : ticksPerDecade >= 1.2 ? [1, 3] : [1]

  const ticks: number[] = []
  for (let exp = minExp; exp <= maxExp; exp++) {
    const base = Math.pow(10, exp)
    for (const m of multipliers) {
      const val = base * m
      if (val >= safeMin * 0.99 && val <= safeMax * 1.01) {
        ticks.push(val)
      }
    }
  }
  if (ticks.length < 2) {
    return [safeMin, safeMax]
  }
  return ticks
}

/**
 * Formats makespan axis ticks with adaptive precision: shows seconds when zoomed
 * into a narrow makespan band so adjacent ticks remain distinct.
 */
export function formatMakespanTick(sec: number, spanSec: number): string {
  if (!Number.isFinite(sec)) return '—'
  if (sec < 0) return `-${formatMakespanTick(-sec, spanSec)}`
  const total = Math.round(sec)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const showSeconds = spanSec < 1200

  if (h > 0) {
    if (showSeconds && s > 0) return `${h}h ${m}m ${s}s`
    if (showSeconds && m === 0 && s === 0) return `${h}h 0m`
    return `${h}h ${m}m`
  }
  if (m > 0) {
    return s > 0 || showSeconds ? `${m}m ${s}s` : `${m}m`
  }
  return `${s}s`
}

export interface LabelPlacement {
  point: ParetoPoint
  x: number
  y: number
  anchor: 'start' | 'end' | 'middle'
  text: string
  px: number
  py: number
}

interface BoxRect {
  x1: number
  y1: number
  x2: number
  y2: number
}

function rectsOverlap(a: BoxRect, b: BoxRect, pad = 4): boolean {
  return !(
    a.x2 + pad < b.x1 ||
    a.x1 - pad > b.x2 ||
    a.y2 + pad < b.y1 ||
    a.y1 - pad > b.y2
  )
}

function truncateLabel(name: string, maxLen = 22): string {
  if (name.length <= maxLen) return name
  return `${name.slice(0, maxLen - 1)}…`
}

/**
 * Greedy collision-avoidance label placer for Pareto-optimal points.
 */
export function computeParetoLabelPlacements(
  frontierCoords: Array<{ point: ParetoPoint; cx: number; cy: number }>,
  bounds: { left: number; right: number; top: number; bottom: number },
): LabelPlacement[] {
  const placed: LabelPlacement[] = []
  const placedBoxes: BoxRect[] = []
  const charW = 5.4
  const labelH = 12

  for (const { point, cx, cy } of frontierCoords) {
    const text = truncateLabel(point.solverName, 22)
    const w = text.length * charW + 6

    // Candidate offsets ordered by visual preference for a bottom-left Pareto front
    const candidates: Array<{ dx: number; dy: number; anchor: 'start' | 'end' | 'middle' }> = [
      { dx: 9, dy: -8, anchor: 'start' },
      { dx: 9, dy: 12, anchor: 'start' },
      { dx: -9, dy: -8, anchor: 'end' },
      { dx: -9, dy: 12, anchor: 'end' },
      { dx: 0, dy: -12, anchor: 'middle' },
      { dx: 0, dy: 16, anchor: 'middle' },
    ]

    for (const c of candidates) {
      const lx = cx + c.dx
      const ly = cy + c.dy
      let x1: number
      if (c.anchor === 'start') x1 = lx
      else if (c.anchor === 'end') x1 = lx - w
      else x1 = lx - w / 2
      const x2 = x1 + w
      const y1 = ly - labelH + 3
      const y2 = ly + 3

      // Keep inside plot bounds
      if (x1 < bounds.left + 2 || x2 > bounds.right - 2) continue
      if (y1 < bounds.top + 2 || y2 > bounds.bottom - 2) continue

      const box: BoxRect = { x1, y1, x2, y2 }
      const overlapsLabel = placedBoxes.some((b) => rectsOverlap(box, b, 3))
      const overlapsDot = frontierCoords.some(
        (other) =>
          other.point.runSetId !== point.runSetId &&
          rectsOverlap(box, {
            x1: other.cx - 8,
            y1: other.cy - 8,
            x2: other.cx + 8,
            y2: other.cy + 8,
          }, 2),
      )

      if (!overlapsLabel && !overlapsDot) {
        placedBoxes.push(box)
        placed.push({
          point,
          x: lx,
          y: ly,
          anchor: c.anchor,
          text,
          px: cx,
          py: cy,
        })
        break
      }
    }
  }

  return placed
}
