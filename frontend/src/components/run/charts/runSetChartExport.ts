import type { RunMetricPoint, RunSetStats } from '../../../types'
import {
  computeHistogramBins,
  computeKdeCurve,
  computeNiceTicks,
  computeTrajectory,
  formatRuntimeCompact,
  formatSecondsCompact,
  utilizationColor,
  type ExtendedRunSetStats,
  type HistogramBinMode,
} from './runSetStatsModel'

export type RunSetChartTab = 'distribution' | 'trajectory' | 'scatter'
export type RunSetExportFormat = 'png' | 'svg'

export interface RunSetChartExportContext {
  title: string
  subtitle: string
  stats: RunSetStats
  extended: ExtendedRunSetStats
  points: RunMetricPoint[]
  histogramBins?: HistogramBinMode
  fileNameBase?: string
}

const SANS_FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"
const MONO_FONT = "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"

function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function sanitizeFileName(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return cleaned || 'run-set-analytics'
}

function renderHeaderSvg(
  width: number,
  title: string,
  subtitle: string,
  badgeText: string,
): string {
  const parts: string[] = []
  parts.push(
    `<text x="32" y="40" font-family="${SANS_FONT}" font-size="18" font-weight="700" fill="#202124">${escapeXml(title)}</text>`,
  )
  parts.push(
    `<text x="32" y="60" font-family="${SANS_FONT}" font-size="12" fill="#5f6368">${escapeXml(subtitle)}</text>`,
  )
  parts.push(
    `<text x="${width - 32}" y="42" text-anchor="end" font-family="${MONO_FONT}" font-size="12" font-weight="600" fill="#2e7d32">${escapeXml(badgeText)}</text>`,
  )
  parts.push(`<line x1="32" y1="74" x2="${width - 32}" y2="74" stroke="#e0e0e0" stroke-width="1" />`)
  return parts.join('\n')
}

function renderDistributionInner(
  offsetX: number,
  offsetY: number,
  width: number,
  extended: ExtendedRunSetStats,
  points: RunMetricPoint[],
  binMode: HistogramBinMode = 'auto',
): { body: string; height: number } {
  const bins = computeHistogramBins(points, extended, binMode)
  const minVal = extended.min
  const maxVal = extended.max
  const span = maxVal - minVal
  const binWidth = bins.length > 0 && span > 0 ? span / bins.length : 0
  const kde = computeKdeCurve(points, extended, binWidth, 96)

  const padL = 62
  const padR = 28
  const plotW = width - padL - padR
  const histTop = 38
  const histH = 268
  const totalH = histTop + histH + 64

  const toX = (val: number) =>
    span <= 0 ? padL + plotW / 2 : padL + ((val - minVal) / span) * plotW

  const maxBar = Math.max(1, ...bins.map((b) => b.count))
  const maxKde = kde.reduce((acc, p) => Math.max(acc, p.yCount), 0)
  const yMax = Math.max(maxBar, Math.ceil(maxKde * 1.06))
  const toY = (val: number) => histTop + histH - (val / yMax) * (histH - 18)

  const yTicks = computeNiceTicks(0, yMax, 5).filter((t) => Number.isInteger(t) || t === yMax)
  const xTicks = computeNiceTicks(minVal, maxVal, 9)

  const parts: string[] = []
  parts.push(`<g transform="translate(${offsetX}, ${offsetY})">`)

  // Section title & legend
  parts.push(
    `<text x="0" y="14" font-family="${SANS_FONT}" font-size="14" font-weight="700" fill="#202124">Makespan Distribution (${bins.length} bins)</text>`,
  )
  parts.push(
    `<g transform="translate(${width - 345}, 5)" font-family="${SANS_FONT}" font-size="10.5" fill="#5f6368">
      <rect x="0" y="1" width="10" height="10" rx="2" fill="#2e7d32" />
      <text x="14" y="10">Best bin</text>
      <rect x="68" y="1" width="10" height="10" rx="2" fill="#64b5f6" />
      <text x="82" y="10">Runs</text>
      <line x1="120" y1="6" x2="136" y2="6" stroke="#0d47a1" stroke-width="2.2" />
      <text x="141" y="10">KDE</text>
      <line x1="176" y1="0" x2="176" y2="12" stroke="#1a73e8" stroke-width="2" />
      <text x="182" y="10">Median</text>
      <line x1="234" y1="0" x2="234" y2="12" stroke="#b06000" stroke-width="2" stroke-dasharray="3 2" />
      <text x="240" y="10">Mean</text>
    </g>`,
  )

  // Histogram background
  parts.push(
    `<rect x="${padL}" y="${histTop}" width="${plotW}" height="${histH}" fill="#fafbfc" stroke="#e0e0e0" stroke-width="1" rx="4" />`,
  )

  // Horizontal grid + Y ticks
  for (const t of yTicks) {
    const y = toY(t)
    parts.push(`<line x1="${padL}" y1="${y.toFixed(1)}" x2="${padL + plotW}" y2="${y.toFixed(1)}" stroke="#eceff1" stroke-width="1" />`)
    parts.push(
      `<text x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-family="${MONO_FONT}" font-size="10.5" fill="#5f6368">${t}</text>`,
    )
  }

  // Vertical grid + X ticks
  for (const t of xTicks) {
    const x = toX(t)
    parts.push(`<line x1="${x.toFixed(1)}" y1="${histTop}" x2="${x.toFixed(1)}" y2="${histTop + histH}" stroke="#f1f3f4" stroke-width="1" />`)
    parts.push(`<line x1="${x.toFixed(1)}" y1="${histTop + histH}" x2="${x.toFixed(1)}" y2="${histTop + histH + 5}" stroke="#9aa0a6" stroke-width="1" />`)
    parts.push(
      `<text x="${x.toFixed(1)}" y="${histTop + histH + 18}" text-anchor="middle" font-family="${MONO_FONT}" font-size="10" fill="#5f6368">${escapeXml(formatSecondsCompact(t))}</text>`,
    )
  }

  // Y axis label
  parts.push(
    `<text x="16" y="${histTop + histH / 2}" transform="rotate(-90 16 ${histTop + histH / 2})" text-anchor="middle" font-family="${SANS_FONT}" font-size="11" font-weight="600" fill="#5f6368">Runs</text>`,
  )

  // Histogram bars
  const singleBarW = bins.length > 0 ? plotW / bins.length : plotW
  const barGap = singleBarW > 14 ? 2 : 1
  for (const bin of bins) {
    const bx = padL + bin.index * singleBarW + barGap / 2
    const bw = Math.max(2, singleBarW - barGap)
    const by = toY(bin.count)
    const bh = Math.max(0, histTop + histH - by)
    const fill = bin.containsBest ? '#2e7d32' : '#64b5f6'
    const stroke = bin.containsBest ? '#1b5e20' : '#1e88e5'
    parts.push(
      `<rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" fill="${fill}" fill-opacity="0.78" stroke="${stroke}" stroke-width="${singleBarW > 12 ? 1 : 0.6}" rx="1.5" />`,
    )
    if (bin.count > 0 && bw >= 18) {
      parts.push(
        `<text x="${(bx + bw / 2).toFixed(1)}" y="${(by - 4).toFixed(1)}" text-anchor="middle" font-family="${MONO_FONT}" font-size="9.5" fill="#3c4043">${bin.count}</text>`,
      )
    }
  }

  // Smooth KDE curve
  if (kde.length > 1) {
    const kdePath = kde
      .map((pt, idx) => `${idx === 0 ? 'M' : 'L'}${toX(pt.x).toFixed(1)},${toY(pt.yCount).toFixed(1)}`)
      .join(' ')
    parts.push(
      `<path d="${kdePath}" fill="none" stroke="#0d47a1" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" />`,
    )
  }

  // Median & Mean reference lines
  const medianX = toX(extended.median)
  const meanX = toX(extended.mean)
  parts.push(
    `<line x1="${medianX.toFixed(1)}" y1="${histTop}" x2="${medianX.toFixed(1)}" y2="${histTop + histH}" stroke="#1a73e8" stroke-width="2" />`,
  )
  parts.push(
    `<line x1="${meanX.toFixed(1)}" y1="${histTop}" x2="${meanX.toFixed(1)}" y2="${histTop + histH}" stroke="#b06000" stroke-width="2" stroke-dasharray="4 3" />`,
  )

  // Footer caption
  parts.push(
    `<text x="${padL}" y="${histTop + histH + 44}" font-family="${MONO_FONT}" font-size="10.5" fill="#5f6368">StdDev: ${escapeXml(formatSecondsCompact(extended.stdDev))} · Median: ${escapeXml(formatSecondsCompact(extended.median))} · Mean: ${escapeXml(formatSecondsCompact(extended.mean))}</text>`,
  )

  parts.push('</g>')
  return { body: parts.join('\n'), height: totalH }
}

function renderTrajectoryInner(
  offsetX: number,
  offsetY: number,
  width: number,
  extended: ExtendedRunSetStats,
  points: RunMetricPoint[],
): { body: string; height: number } {
  const traj = computeTrajectory(points, extended.bestRunId)
  const padL = 68
  const padR = 28
  const plotW = width - padL - padR
  const plotTop = 36
  const plotH = 240
  const totalH = plotTop + plotH + 46

  const minY = extended.min
  const maxY = extended.max
  const padY = maxY > minY ? (maxY - minY) * 0.08 : Math.max(1, minY * 0.05)
  const yLo = Math.max(0, minY - padY)
  const yHi = maxY + padY
  const ySpan = yHi - yLo || 1

  const minIdx = traj[0]?.runIndex ?? 1
  const maxIdx = traj[traj.length - 1]?.runIndex ?? 1
  const idxSpan = Math.max(1, maxIdx - minIdx)

  const toX = (idx: number) =>
    traj.length <= 1 ? padL + plotW / 2 : padL + ((idx - minIdx) / idxSpan) * plotW
  const toY = (sec: number) => plotTop + plotH - ((sec - yLo) / ySpan) * plotH

  const yTicks = computeNiceTicks(yLo, yHi, 5)
  const xTicks = computeNiceTicks(minIdx, maxIdx, Math.min(8, Math.max(2, traj.length - 1)))
    .map((v) => Math.round(v))
    .filter((v, i, arr) => arr.indexOf(v) === i)

  const parts: string[] = []
  parts.push(`<g transform="translate(${offsetX}, ${offsetY})">`)

  parts.push(
    `<text x="0" y="14" font-family="${SANS_FONT}" font-size="14" font-weight="700" fill="#202124">Per-Run Makespan Trajectory &amp; Running Best</text>`,
  )
  parts.push(
    `<g transform="translate(${width - 320}, 5)" font-family="${SANS_FONT}" font-size="11" fill="#5f6368">
      <circle cx="5" cy="6" r="4" fill="#5f6368" />
      <text x="14" y="10">Run makespan</text>
      <line x1="104" y1="6" x2="122" y2="6" stroke="#2e7d32" stroke-width="2.5" />
      <text x="128" y="10">Running best</text>
      <line x1="214" y1="6" x2="232" y2="6" stroke="#1a73e8" stroke-width="1.5" stroke-dasharray="4 3" />
      <text x="238" y="10">Median</text>
    </g>`,
  )

  parts.push(
    `<rect x="${padL}" y="${plotTop}" width="${plotW}" height="${plotH}" fill="#fafbfc" stroke="#e0e0e0" stroke-width="1" rx="4" />`,
  )

  for (const t of yTicks) {
    const y = toY(t)
    parts.push(`<line x1="${padL}" y1="${y.toFixed(1)}" x2="${padL + plotW}" y2="${y.toFixed(1)}" stroke="#eceff1" stroke-width="1" />`)
    parts.push(
      `<text x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-family="${MONO_FONT}" font-size="10.5" fill="#5f6368">${escapeXml(formatSecondsCompact(t))}</text>`,
    )
  }

  // Median line
  const medY = toY(extended.median)
  parts.push(
    `<line x1="${padL}" y1="${medY.toFixed(1)}" x2="${padL + plotW}" y2="${medY.toFixed(1)}" stroke="#1a73e8" stroke-width="1.5" stroke-dasharray="5 4" />`,
  )

  // Raw makespan polyline
  if (traj.length > 1) {
    const rawPath = traj.map((p) => `${toX(p.runIndex).toFixed(1)},${toY(p.makespanSec).toFixed(1)}`).join(' ')
    parts.push(`<polyline fill="none" stroke="#9aa0a6" stroke-width="1.4" stroke-opacity="0.7" points="${rawPath}" />`)

    const bestPath = traj
      .map((p) => `${toX(p.runIndex).toFixed(1)},${toY(p.runningBestSec).toFixed(1)}`)
      .join(' ')
    parts.push(`<polyline fill="none" stroke="#2e7d32" stroke-width="2.4" points="${bestPath}" />`)
  }

  // Dots
  for (const pt of traj) {
    const cx = toX(pt.runIndex)
    const cy = toY(pt.makespanSec)
    const r = pt.isBest ? 5.5 : traj.length > 60 ? 3 : 4
    const fill = pt.isBest ? '#2e7d32' : '#5f6368'
    parts.push(
      `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r}" fill="${fill}" stroke="#ffffff" stroke-width="1" />`,
    )
  }

  // X ticks
  for (const idx of xTicks) {
    const x = toX(idx)
    parts.push(`<line x1="${x.toFixed(1)}" y1="${plotTop + plotH}" x2="${x.toFixed(1)}" y2="${plotTop + plotH + 5}" stroke="#9aa0a6" stroke-width="1" />`)
    parts.push(
      `<text x="${x.toFixed(1)}" y="${plotTop + plotH + 18}" text-anchor="middle" font-family="${MONO_FONT}" font-size="10.5" fill="#5f6368">#${idx}</text>`,
    )
  }
  parts.push(
    `<text x="${padL + plotW / 2}" y="${plotTop + plotH + 36}" text-anchor="middle" font-family="${SANS_FONT}" font-size="11" font-weight="600" fill="#5f6368">Run Index</text>`,
  )

  parts.push('</g>')
  return { body: parts.join('\n'), height: totalH }
}

function renderScatterInner(
  offsetX: number,
  offsetY: number,
  width: number,
  extended: ExtendedRunSetStats,
  points: RunMetricPoint[],
): { body: string; height: number } {
  const padL = 68
  const padR = 28
  const plotW = width - padL - padR
  const plotTop = 36
  const plotH = 240
  const totalH = plotTop + plotH + 46

  const minY = extended.min
  const maxY = extended.max
  const padY = maxY > minY ? (maxY - minY) * 0.08 : Math.max(1, minY * 0.05)
  const yLo = Math.max(0, minY - padY)
  const yHi = maxY + padY
  const ySpan = yHi - yLo || 1

  const minX = extended.minRuntimeMs
  const maxX = extended.maxRuntimeMs
  const padX = maxX > minX ? (maxX - minX) * 0.08 : Math.max(10, minX * 0.1)
  const xLo = Math.max(0, minX - padX)
  const xHi = maxX + padX
  const xSpan = xHi - xLo || 1

  const toX = (ms: number) => padL + ((ms - xLo) / xSpan) * plotW
  const toY = (sec: number) => plotTop + plotH - ((sec - yLo) / ySpan) * plotH

  const yTicks = computeNiceTicks(yLo, yHi, 5)
  const xTicks = computeNiceTicks(xLo, xHi, 6)

  const parts: string[] = []
  parts.push(`<g transform="translate(${offsetX}, ${offsetY})">`)

  parts.push(
    `<text x="0" y="14" font-family="${SANS_FONT}" font-size="14" font-weight="700" fill="#202124">Makespan vs Runtime (Colored by Utilization)</text>`,
  )
  parts.push(
    `<g transform="translate(${width - 305}, 5)" font-family="${SANS_FONT}" font-size="10.5" fill="#5f6368">
      <circle cx="5" cy="6" r="4" fill="#b06000" /><text x="13" y="10">&lt;45%</text>
      <circle cx="58" cy="6" r="4" fill="#1a73e8" /><text x="66" y="10">45–65%</text>
      <circle cx="122" cy="6" r="4" fill="#00897b" /><text x="130" y="10">65–80%</text>
      <circle cx="186" cy="6" r="4" fill="#2e7d32" /><text x="194" y="10">&ge;80% Util</text>
    </g>`,
  )

  parts.push(
    `<rect x="${padL}" y="${plotTop}" width="${plotW}" height="${plotH}" fill="#fafbfc" stroke="#e0e0e0" stroke-width="1" rx="4" />`,
  )

  for (const t of yTicks) {
    const y = toY(t)
    parts.push(`<line x1="${padL}" y1="${y.toFixed(1)}" x2="${padL + plotW}" y2="${y.toFixed(1)}" stroke="#eceff1" stroke-width="1" />`)
    parts.push(
      `<text x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-family="${MONO_FONT}" font-size="10.5" fill="#5f6368">${escapeXml(formatSecondsCompact(t))}</text>`,
    )
  }

  for (const t of xTicks) {
    const x = toX(t)
    parts.push(`<line x1="${x.toFixed(1)}" y1="${plotTop}" x2="${x.toFixed(1)}" y2="${plotTop + plotH}" stroke="#eceff1" stroke-width="1" />`)
    parts.push(
      `<text x="${x.toFixed(1)}" y="${plotTop + plotH + 18}" text-anchor="middle" font-family="${MONO_FONT}" font-size="10.5" fill="#5f6368">${escapeXml(formatRuntimeCompact(t))}</text>`,
    )
  }

  // Mean crosshair
  const meanX = toX(extended.meanRuntimeMs)
  const meanY = toY(extended.mean)
  parts.push(`<line x1="${meanX.toFixed(1)}" y1="${plotTop}" x2="${meanX.toFixed(1)}" y2="${plotTop + plotH}" stroke="#b06000" stroke-width="1.2" stroke-dasharray="4 3" stroke-opacity="0.7" />`)
  parts.push(`<line x1="${padL}" y1="${meanY.toFixed(1)}" x2="${padL + plotW}" y2="${meanY.toFixed(1)}" stroke="#b06000" stroke-width="1.2" stroke-dasharray="4 3" stroke-opacity="0.7" />`)

  // Scatter points
  for (const pt of points) {
    const cx = toX(pt.runtime_ms)
    const cy = toY(pt.makespan_seconds)
    const isBest = pt.run_id === extended.bestRunId
    const fill = utilizationColor(pt.utilization)
    parts.push(
      `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${isBest ? 6.5 : 4.5}" fill="${fill}" fill-opacity="0.85" stroke="${isBest ? '#202124' : '#ffffff'}" stroke-width="${isBest ? 2 : 1}" />`,
    )
  }

  parts.push(
    `<text x="${padL + plotW / 2}" y="${plotTop + plotH + 36}" text-anchor="middle" font-family="${SANS_FONT}" font-size="11" font-weight="600" fill="#5f6368">Solver Runtime</text>`,
  )

  parts.push('</g>')
  return { body: parts.join('\n'), height: totalH }
}

export function buildSingleChartSvg(
  tab: RunSetChartTab,
  ctx: RunSetChartExportContext,
): { svg: string; width: number; height: number } {
  const width = 980
  const innerW = width - 64
  const rendered =
    tab === 'distribution'
      ? renderDistributionInner(32, 92, innerW, ctx.extended, ctx.points, ctx.histogramBins ?? 'auto')
      : tab === 'trajectory'
        ? renderTrajectoryInner(32, 92, innerW, ctx.extended, ctx.points)
        : renderScatterInner(32, 92, innerW, ctx.extended, ctx.points)

  const height = Math.ceil(92 + rendered.height + 24)
  const badge = `Best: ${ctx.stats.best_makespan_display} · Median: ${ctx.stats.median_makespan_display} · n=${ctx.extended.count}`
  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    `<rect width="${width}" height="${height}" fill="#ffffff" />`,
    renderHeaderSvg(width, ctx.title, ctx.subtitle, badge),
    rendered.body,
    `</svg>`,
  ].join('\n')

  return { svg, width, height }
}

export function buildFullReportSvg(
  ctx: RunSetChartExportContext,
): { svg: string; width: number; height: number } {
  const width = 1040
  const innerW = width - 64

  // KPI strip
  const kpiY = 92
  const kpiH = 58
  const kpis = [
    { label: 'BEST', value: ctx.stats.best_makespan_display, color: '#2e7d32' },
    { label: 'MEDIAN', value: ctx.stats.median_makespan_display, color: '#1a73e8' },
    { label: 'MEAN', value: ctx.stats.mean_makespan_display, color: '#b06000' },
    { label: 'WORST', value: ctx.stats.worst_makespan_display, color: '#c5221f' },
    { label: 'MEAN UTIL', value: `${(ctx.stats.mean_utilization * 100).toFixed(1)}%`, color: '#7627bb' },
    { label: 'MEAN RUNTIME', value: formatRuntimeCompact(ctx.stats.mean_runtime_ms), color: '#3c4043' },
  ]
  const cardGap = 10
  const cardW = (innerW - cardGap * (kpis.length - 1)) / kpis.length
  const kpiParts = kpis.map((k, idx) => {
    const x = 32 + idx * (cardW + cardGap)
    return `
      <rect x="${x.toFixed(1)}" y="${kpiY}" width="${cardW.toFixed(1)}" height="${kpiH}" rx="8" fill="#f8f9fa" stroke="#dadce0" stroke-width="1" />
      <text x="${(x + 12).toFixed(1)}" y="${kpiY + 20}" font-family="${SANS_FONT}" font-size="10" font-weight="600" fill="#5f6368">${k.label}</text>
      <text x="${(x + 12).toFixed(1)}" y="${kpiY + 44}" font-family="${MONO_FONT}" font-size="16" font-weight="700" fill="${k.color}">${escapeXml(k.value)}</text>
    `
  })

  const y1 = kpiY + kpiH + 24
  const dist = renderDistributionInner(32, y1, innerW, ctx.extended, ctx.points, ctx.histogramBins ?? 'auto')
  const y2 = y1 + dist.height + 24
  const traj = renderTrajectoryInner(32, y2, innerW, ctx.extended, ctx.points)
  const y3 = y2 + traj.height + 24
  const scat = renderScatterInner(32, y3, innerW, ctx.extended, ctx.points)
  const height = Math.ceil(y3 + scat.height + 28)

  const badge = `Statistical Report · n=${ctx.extended.count} completed runs`
  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    `<rect width="${width}" height="${height}" fill="#ffffff" />`,
    renderHeaderSvg(width, ctx.title, ctx.subtitle, badge),
    kpiParts.join('\n'),
    dist.body,
    `<line x1="32" y1="${y2 - 12}" x2="${width - 32}" y2="${y2 - 12}" stroke="#eceff1" stroke-width="1" />`,
    traj.body,
    `<line x1="32" y1="${y3 - 12}" x2="${width - 32}" y2="${y3 - 12}" stroke="#eceff1" stroke-width="1" />`,
    scat.body,
    `</svg>`,
  ].join('\n')

  return { svg, width, height }
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

async function svgToPngBlob(svg: string, width: number, height: number, scale = 3): Promise<Blob> {
  const svgBlob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' })
  const url = URL.createObjectURL(svgBlob)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('Failed to rasterize chart SVG'))
      el.src = url
    })

    const canvas = document.createElement('canvas')
    canvas.width = Math.round(width * scale)
    canvas.height = Math.round(height * scale)
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas 2D context unavailable')
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.scale(scale, scale)
    ctx.drawImage(img, 0, 0, width, height)

    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob)
        else reject(new Error('Failed to encode PNG'))
      }, 'image/png')
    })
  } finally {
    URL.revokeObjectURL(url)
  }
}

export async function exportRunSetChart(
  tab: RunSetChartTab,
  format: RunSetExportFormat,
  ctx: RunSetChartExportContext,
): Promise<void> {
  const { svg, width, height } = buildSingleChartSvg(tab, ctx)
  const base = `${sanitizeFileName(ctx.fileNameBase || ctx.title)}-${tab}`
  if (format === 'svg') {
    downloadBlob(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), `${base}.svg`)
    return
  }
  const pngBlob = await svgToPngBlob(svg, width, height, 3)
  downloadBlob(pngBlob, `${base}.png`)
}

export async function exportRunSetFullReportPng(ctx: RunSetChartExportContext): Promise<void> {
  const { svg, width, height } = buildFullReportSvg(ctx)
  const base = `${sanitizeFileName(ctx.fileNameBase || ctx.title)}-report`
  const pngBlob = await svgToPngBlob(svg, width, height, 3)
  downloadBlob(pngBlob, `${base}.png`)
}
