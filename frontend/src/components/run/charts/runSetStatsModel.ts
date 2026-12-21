import type { RunMetricPoint } from '../../../types'

export interface ExtendedRunSetStats {
  count: number
  min: number
  q1: number
  median: number
  q3: number
  iqr: number
  max: number
  mean: number
  stdDev: number
  cvPct: number
  whiskerLow: number
  whiskerHigh: number
  outliers: RunMetricPoint[]
  bestRunId: string | null
  meanUtilization: number
  meanRuntimeMs: number
  minRuntimeMs: number
  maxRuntimeMs: number
}

export type HistogramBinMode = 'auto' | 10 | 20 | 30 | 50

export interface HistogramBin {
  index: number
  start: number
  end: number
  count: number
  pct: number
  cumulativePct: number
  containsBest: boolean
}

export interface KdePoint {
  x: number
  yCount: number
}

export interface TrajectoryPoint {
  runId: string
  runIndex: number
  makespanSec: number
  runningBestSec: number
  utilization: number
  runtimeMs: number
  isBest: boolean
}

function percentileSorted(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0
  if (sorted.length === 1) return sorted[0]
  const pos = (sorted.length - 1) * p
  const lo = Math.floor(pos)
  const hi = Math.ceil(pos)
  if (lo === hi) return sorted[lo]
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo)
}

export function computeExtendedStats(points: RunMetricPoint[]): ExtendedRunSetStats | null {
  if (points.length === 0) return null

  const sortedByMakespan = [...points].sort(
    (a, b) => a.makespan_seconds - b.makespan_seconds || a.run_index - b.run_index,
  )
  const values = sortedByMakespan.map((p) => p.makespan_seconds)
  const n = values.length

  const min = values[0]
  const max = values[n - 1]
  const q1 = percentileSorted(values, 0.25)
  const median = percentileSorted(values, 0.5)
  const q3 = percentileSorted(values, 0.75)
  const iqr = q3 - q1

  let sum = 0
  let sumUtil = 0
  let sumRt = 0
  let minRt = Infinity
  let maxRt = -Infinity
  for (const p of points) {
    sum += p.makespan_seconds
    sumUtil += p.utilization
    sumRt += p.runtime_ms
    if (p.runtime_ms < minRt) minRt = p.runtime_ms
    if (p.runtime_ms > maxRt) maxRt = p.runtime_ms
  }
  const mean = sum / n

  let sumSq = 0
  for (const v of values) {
    const d = v - mean
    sumSq += d * d
  }
  const stdDev = n > 1 ? Math.sqrt(sumSq / (n - 1)) : 0
  const cvPct = mean > 0 ? (stdDev / mean) * 100 : 0

  const lowFence = q1 - 1.5 * iqr
  const highFence = q3 + 1.5 * iqr

  let whiskerLow = min
  let whiskerHigh = max
  const outliers: RunMetricPoint[] = []

  if (iqr > 0) {
    const inliers = sortedByMakespan.filter(
      (p) => p.makespan_seconds >= lowFence && p.makespan_seconds <= highFence,
    )
    if (inliers.length > 0) {
      whiskerLow = inliers[0].makespan_seconds
      whiskerHigh = inliers[inliers.length - 1].makespan_seconds
    }
    for (const p of sortedByMakespan) {
      if (p.makespan_seconds < lowFence || p.makespan_seconds > highFence) {
        outliers.push(p)
      }
    }
  }

  return {
    count: n,
    min,
    q1,
    median,
    q3,
    iqr,
    max,
    mean,
    stdDev,
    cvPct,
    whiskerLow,
    whiskerHigh,
    outliers,
    bestRunId: sortedByMakespan[0]?.run_id ?? null,
    meanUtilization: sumUtil / n,
    meanRuntimeMs: sumRt / n,
    minRuntimeMs: Number.isFinite(minRt) ? minRt : 0,
    maxRuntimeMs: Number.isFinite(maxRt) ? maxRt : 0,
  }
}

export function computeHistogramBins(
  points: RunMetricPoint[],
  stats: ExtendedRunSetStats,
  binMode: HistogramBinMode = 'auto',
): HistogramBin[] {
  if (points.length === 0) return []

  const span = stats.max - stats.min
  if (span <= 0) {
    return [
      {
        index: 0,
        start: stats.min,
        end: stats.max,
        count: points.length,
        pct: 100,
        cumulativePct: 100,
        containsBest: true,
      },
    ]
  }

  let binCount: number
  if (typeof binMode === 'number') {
    binCount = binMode
  } else {
    // Higher-detail automatic binning: Freedman-Diaconis with sqrt(n)*2 fallback, clamped to [10, 30]
    if (stats.iqr > 0 && points.length >= 8) {
      const fdWidth = (1.6 * stats.iqr) / Math.cbrt(points.length)
      binCount = fdWidth > 0 ? Math.ceil(span / fdWidth) : Math.ceil(Math.sqrt(points.length) * 2)
    } else {
      binCount = Math.ceil(Math.sqrt(points.length) * 2)
    }
    binCount = Math.max(10, Math.min(30, binCount))
  }

  const width = span / binCount
  const bins: HistogramBin[] = Array.from({ length: binCount }, (_, idx) => ({
    index: idx,
    start: stats.min + idx * width,
    end: idx === binCount - 1 ? stats.max : stats.min + (idx + 1) * width,
    count: 0,
    pct: 0,
    cumulativePct: 0,
    containsBest: false,
  }))

  for (const pt of points) {
    const rawIdx = Math.floor((pt.makespan_seconds - stats.min) / width)
    const idx = Math.max(0, Math.min(binCount - 1, rawIdx))
    bins[idx].count += 1
    if (pt.run_id === stats.bestRunId) {
      bins[idx].containsBest = true
    }
  }

  let running = 0
  for (const bin of bins) {
    running += bin.count
    bin.pct = (bin.count / points.length) * 100
    bin.cumulativePct = (running / points.length) * 100
  }

  return bins
}

/**
 * Gaussian Kernel Density Estimate scaled to histogram counts (density * n * binWidth),
 * so the smooth curve overlays directly on top of the histogram bars.
 */
export function computeKdeCurve(
  points: RunMetricPoint[],
  stats: ExtendedRunSetStats,
  binWidth: number,
  sampleCount = 96,
): KdePoint[] {
  const n = points.length
  const span = stats.max - stats.min
  if (n < 2 || span <= 0 || binWidth <= 0) return []

  // Silverman's rule of thumb using min(stdDev, IQR / 1.34)
  const robustSigma =
    stats.iqr > 0 ? Math.min(stats.stdDev || stats.iqr / 1.34, stats.iqr / 1.34) : stats.stdDev
  const baseSigma = robustSigma > 0 ? robustSigma : span / 6
  const bandwidth = Math.max(binWidth * 0.6, 0.9 * baseSigma * Math.pow(n, -0.2))
  const invSqrt2Pi = 1 / Math.sqrt(2 * Math.PI)
  const scale = n * binWidth

  const result: KdePoint[] = []
  for (let i = 0; i <= sampleCount; i++) {
    const x = stats.min + (i / sampleCount) * span
    let sum = 0
    for (let j = 0; j < n; j++) {
      const u = (x - points[j].makespan_seconds) / bandwidth
      sum += Math.exp(-0.5 * u * u) * invSqrt2Pi
    }
    const density = sum / (n * bandwidth)
    result.push({ x, yCount: density * scale })
  }
  return result
}

export function computeTrajectory(
  points: RunMetricPoint[],
  bestRunId: string | null,
): TrajectoryPoint[] {
  const ordered = [...points].sort((a, b) => a.run_index - b.run_index)
  let runningBest = Infinity
  return ordered.map((pt) => {
    if (pt.makespan_seconds < runningBest) {
      runningBest = pt.makespan_seconds
    }
    return {
      runId: pt.run_id,
      runIndex: pt.run_index,
      makespanSec: pt.makespan_seconds,
      runningBestSec: runningBest,
      utilization: pt.utilization,
      runtimeMs: pt.runtime_ms,
      isBest: bestRunId !== null && pt.run_id === bestRunId,
    }
  })
}

export function computeNiceTicks(min: number, max: number, targetCount = 5): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [0]
  if (Math.abs(max - min) < 1e-9) return [min]
  const rawStep = (max - min) / Math.max(1, targetCount)
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)))
  const residual = rawStep / magnitude
  let niceStep: number
  if (residual <= 1.2) niceStep = 1 * magnitude
  else if (residual <= 2.2) niceStep = 2 * magnitude
  else if (residual <= 5.5) niceStep = 5 * magnitude
  else niceStep = 10 * magnitude

  const start = Math.ceil(min / niceStep) * niceStep
  const ticks: number[] = []
  for (let v = start; v <= max + niceStep * 0.01; v += niceStep) {
    ticks.push(Number(v.toFixed(6)))
  }
  if (ticks.length < 2) {
    return [min, max]
  }
  return ticks
}

export function formatSecondsCompact(sec: number): string {
  if (!Number.isFinite(sec)) return '—'
  if (sec < 0) return `-${formatSecondsCompact(-sec)}`
  const total = Math.round(sec)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  if (h > 0) return `${h}h ${m}m`
  if (m > 0) return s > 0 ? `${m}m ${s}s` : `${m}m`
  return `${s}s`
}

export function formatRuntimeCompact(ms: number): string {
  if (!Number.isFinite(ms)) return '—'
  if (ms < 1000) return `${Math.round(ms)}ms`
  if (ms < 60_000) return `${(ms / 1000).toFixed(2)}s`
  return `${(ms / 60_000).toFixed(1)}m`
}

/**
 * Maps machine utilization [0..1] to a clean perceptual palette:
 * low (#b06000 amber) -> medium (#1a73e8 blue) -> high (#2e7d32 green)
 */
export function utilizationColor(util: number): string {
  const clamped = Math.max(0, Math.min(1, util))
  if (clamped < 0.45) return '#b06000'
  if (clamped < 0.65) return '#1a73e8'
  if (clamped < 0.8) return '#00897b'
  return '#2e7d32'
}
