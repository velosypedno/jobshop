import {
  computeNiceTicks,
  formatRuntimeCompact,
} from './runSetStatsModel'
import {
  LOG_MIN_RUNTIME_MS,
  PARETO_METRIC_LABELS,
  computeLogTicks,
  computeParetoLabelPlacements,
  formatMakespanTick,
  type ParetoDomain,
  type ParetoMakespanMetric,
  type ParetoModel,
  type RuntimeScaleMode,
} from './paretoModel'

export type ParetoExportFormat = 'png' | 'svg'

export interface ParetoExportContext {
  title: string
  subtitle: string
  model: ParetoModel
  metric: ParetoMakespanMetric
  scaleMode: RuntimeScaleMode
  domain: ParetoDomain
  hiddenFamilies: string[]
  isZoomed: boolean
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
  return cleaned || 'pareto-front'
}

function buildStaircasePath(coords: Array<{ cx: number; cy: number }>): string {
  if (coords.length < 2) return ''
  const parts = [`M ${coords[0].cx.toFixed(1)} ${coords[0].cy.toFixed(1)}`]
  for (let i = 1; i < coords.length; i++) {
    parts.push(`H ${coords[i].cx.toFixed(1)}`)
    parts.push(`V ${coords[i].cy.toFixed(1)}`)
  }
  return parts.join(' ')
}

function buildPolylinePoints(coords: Array<{ cx: number; cy: number }>): string {
  return coords.map((c) => `${c.cx.toFixed(1)},${c.cy.toFixed(1)}`).join(' ')
}

export function buildParetoStandaloneSvg(ctx: ParetoExportContext): string {
  const { title, subtitle, model, metric, scaleMode, domain, hiddenFamilies, isZoomed } = ctx
  const hiddenSet = new Set(hiddenFamilies)
  const visiblePoints = model.points.filter((p) => !hiddenSet.has(p.family))

  const width = 1040
  const padL = 88
  const padR = 36
  const plotTop = 106
  const plotH = 390
  const plotBottom = plotTop + plotH
  const plotW = width - padL - padR
  const legendTop = plotBottom + 54
  const height = legendTop + 44

  const { xMin, xMax, yMin, yMax } = domain
  const ySpan = Math.max(1e-6, yMax - yMin)
  const xTicks =
    scaleMode === 'log' ? computeLogTicks(xMin, xMax, 8) : computeNiceTicks(xMin, xMax, 8)
  const yTicks = computeNiceTicks(yMin, yMax, 6)

  const toX = (ms: number) => {
    if (scaleMode === 'log') {
      const safe = Math.max(LOG_MIN_RUNTIME_MS, ms)
      const lo = Math.log10(Math.max(LOG_MIN_RUNTIME_MS, xMin))
      const hi = Math.log10(Math.max(LOG_MIN_RUNTIME_MS * 1.05, xMax))
      const t = hi > lo ? (Math.log10(safe) - lo) / (hi - lo) : 0.5
      return padL + t * plotW
    }
    const t = xMax > xMin ? (ms - xMin) / (xMax - xMin) : 0.5
    return padL + t * plotW
  }

  const toY = (sec: number) => {
    const t = yMax > yMin ? (sec - yMin) / (yMax - yMin) : 0.5
    return plotBottom - t * plotH
  }

  const parts: string[] = []
  parts.push(
    `<defs><clipPath id="pareto-export-clip"><rect x="${padL}" y="${plotTop}" width="${plotW}" height="${plotH}" /></clipPath></defs>`,
  )
  parts.push(`<rect x="0" y="0" width="${width}" height="${height}" fill="#ffffff" />`)

  // Header
  const zoomSuffix = isZoomed ? ' · Zoomed' : ''
  const badge = `${model.frontier.length} Pareto-optimal · ${visiblePoints.length} solvers · ${PARETO_METRIC_LABELS[metric]} (${scaleMode === 'log' ? 'Log' : 'Linear'} X${zoomSuffix})`
  parts.push(
    `<text x="32" y="40" font-family="${SANS_FONT}" font-size="18" font-weight="700" fill="#202124">${escapeXml(title)}</text>`,
  )
  parts.push(
    `<text x="32" y="60" font-family="${SANS_FONT}" font-size="12" fill="#5f6368">${escapeXml(subtitle)}</text>`,
  )
  parts.push(
    `<text x="${width - 32}" y="42" text-anchor="end" font-family="${MONO_FONT}" font-size="11.5" font-weight="600" fill="#2e7d32">${escapeXml(badge)}</text>`,
  )
  parts.push(`<line x1="32" y1="74" x2="${width - 32}" y2="74" stroke="#e0e0e0" stroke-width="1" />`)

  // Plot background
  parts.push(
    `<rect x="${padL}" y="${plotTop}" width="${plotW}" height="${plotH}" fill="#fcfdfd" stroke="#e8eaed" stroke-width="1" rx="4" />`,
  )

  // Horizontal grid + Y ticks
  for (const t of yTicks) {
    const y = toY(t)
    if (y < plotTop - 2 || y > plotBottom + 2) continue
    parts.push(
      `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${padL + plotW}" y2="${y.toFixed(1)}" stroke="#eceff1" stroke-width="1" />`,
    )
    parts.push(
      `<text x="${padL - 10}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-family="${MONO_FONT}" font-size="11" fill="#5f6368">${escapeXml(formatMakespanTick(t, ySpan))}</text>`,
    )
  }

  // Vertical grid + X ticks
  for (const t of xTicks) {
    const x = toX(t)
    if (x < padL - 2 || x > padL + plotW + 2) continue
    parts.push(
      `<line x1="${x.toFixed(1)}" y1="${plotTop}" x2="${x.toFixed(1)}" y2="${plotBottom}" stroke="#eceff1" stroke-width="1" />`,
    )
    parts.push(
      `<text x="${x.toFixed(1)}" y="${(plotBottom + 18).toFixed(1)}" text-anchor="middle" font-family="${MONO_FONT}" font-size="11" fill="#5f6368">${escapeXml(formatRuntimeCompact(t))}</text>`,
    )
  }

  // Axes
  parts.push(`<line x1="${padL}" y1="${plotTop}" x2="${padL}" y2="${plotBottom}" stroke="#dadce0" stroke-width="1.2" />`)
  parts.push(`<line x1="${padL}" y1="${plotBottom}" x2="${padL + plotW}" y2="${plotBottom}" stroke="#dadce0" stroke-width="1.2" />`)

  // Axis titles
  parts.push(
    `<text x="${(padL + plotW / 2).toFixed(1)}" y="${(plotBottom + 38).toFixed(1)}" text-anchor="middle" font-family="${SANS_FONT}" font-size="12" font-weight="600" fill="#3c4043">Mean Runtime (${scaleMode === 'log' ? 'log scale' : 'linear scale'}) →</text>`,
  )
  parts.push(
    `<text x="20" y="${(plotTop + plotH / 2).toFixed(1)}" text-anchor="middle" transform="rotate(-90 20 ${(plotTop + plotH / 2).toFixed(1)})" font-family="${SANS_FONT}" font-size="12" font-weight="600" fill="#3c4043">${escapeXml(PARETO_METRIC_LABELS[metric])} →</text>`,
  )

  // Clipped data layer
  parts.push(`<g clip-path="url(#pareto-export-clip)">`)

  // Ideal corner hint
  parts.push(
    `<text x="${padL + 10}" y="${plotBottom - 10}" font-family="${SANS_FONT}" font-size="10.5" font-weight="600" fill="#2e7d32" opacity="0.75">↙ Better (faster &amp; shorter)</text>`,
  )

  // Global Frontier line (clipped cleanly to viewport)
  const allFrontierCoords = model.frontier.map((pt) => ({
    point: pt,
    cx: toX(pt.runtimeMs),
    cy: toY(pt.makespanSec),
  }))

  if (allFrontierCoords.length >= 2) {
    const stepPath = buildStaircasePath(allFrontierCoords)
    const polyPts = buildPolylinePoints(allFrontierCoords)
    parts.push(
      `<path d="${stepPath}" fill="none" stroke="#2e7d32" stroke-width="1.8" stroke-linejoin="round" opacity="0.85" />`,
    )
    parts.push(
      `<polyline points="${polyPts}" fill="none" stroke="#2e7d32" stroke-width="1.1" stroke-dasharray="4 4" opacity="0.48" />`,
    )
  }

  // Dominated visible points
  for (const pt of visiblePoints) {
    if (pt.isPareto) continue
    const cx = toX(pt.runtimeMs)
    const cy = toY(pt.makespanSec)
    parts.push(
      `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="3.8" fill="${escapeXml(pt.color)}" fill-opacity="0.78" stroke="#ffffff" stroke-width="1" />`,
    )
  }

  // Visible Pareto points on top
  const visibleFrontierCoords = allFrontierCoords.filter((c) => !hiddenSet.has(c.point.family))
  for (const { point: pt, cx, cy } of visibleFrontierCoords) {
    parts.push(
      `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="7.5" fill="${escapeXml(pt.color)}" fill-opacity="0.14" stroke="#2e7d32" stroke-width="1.2" stroke-opacity="0.88" />`,
    )
    parts.push(
      `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="4.8" fill="${escapeXml(pt.color)}" fill-opacity="1" stroke="#ffffff" stroke-width="1.5" />`,
    )
  }

  // Labels for visible Pareto points inside viewport
  const inViewFrontier = visibleFrontierCoords.filter(
    (c) => c.cx >= padL && c.cx <= padL + plotW && c.cy >= plotTop && c.cy <= plotBottom,
  )
  const labels = computeParetoLabelPlacements(inViewFrontier, {
    left: padL,
    right: padL + plotW,
    top: plotTop,
    bottom: plotBottom,
  })
  for (const lbl of labels) {
    parts.push(
      `<text x="${lbl.x.toFixed(1)}" y="${lbl.y.toFixed(1)}" text-anchor="${lbl.anchor}" font-family="${SANS_FONT}" font-size="10" font-weight="600" fill="#202124" opacity="0.92">${escapeXml(lbl.text)}</text>`,
    )
  }

  parts.push(`</g>`)

  // Family Legend at bottom
  let lx = padL
  for (const fam of model.families) {
    const isHidden = hiddenSet.has(fam.family)
    const text = `${fam.label} (${fam.paretoCount}/${fam.totalCount})`
    parts.push(
      `<circle cx="${lx + 6}" cy="${legendTop + 8}" r="5" fill="${escapeXml(fam.color)}" opacity="${isHidden ? '0.2' : '1'}" />`,
    )
    parts.push(
      `<text x="${lx + 16}" y="${legendTop + 12}" font-family="${SANS_FONT}" font-size="11.5" font-weight="600" fill="#3c4043" opacity="${isHidden ? '0.35' : '1'}">${escapeXml(text)}</text>`,
    )
    lx += 24 + text.length * 6.8 + 14
    if (lx > width - 160) break
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">\n${parts.join('\n')}\n</svg>`
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

async function svgToPngBlob(svgMarkup: string, scale = 3): Promise<Blob> {
  const parser = new DOMParser()
  const doc = parser.parseFromString(svgMarkup, 'image/svg+xml')
  const svgEl = doc.documentElement
  const width = Number(svgEl.getAttribute('width')) || 1040
  const height = Number(svgEl.getAttribute('height')) || 580

  const svgBlob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' })
  const url = URL.createObjectURL(svgBlob)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image()
      image.onload = () => resolve(image)
      image.onerror = () => reject(new Error('Failed to rasterize SVG chart'))
      image.src = url
    })

    const canvas = document.createElement('canvas')
    canvas.width = Math.round(width * scale)
    canvas.height = Math.round(height * scale)
    const ctx2d = canvas.getContext('2d')
    if (!ctx2d) throw new Error('Canvas 2D context unavailable')
    ctx2d.fillStyle = '#ffffff'
    ctx2d.fillRect(0, 0, canvas.width, canvas.height)
    ctx2d.scale(scale, scale)
    ctx2d.drawImage(img, 0, 0, width, height)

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

export async function exportParetoChart(
  format: ParetoExportFormat,
  ctx: ParetoExportContext,
): Promise<void> {
  const svgMarkup = buildParetoStandaloneSvg(ctx)
  const base = sanitizeFileName(ctx.fileNameBase || ctx.title)
  const zoomTag = ctx.isZoomed ? '-zoomed' : ''
  const filename = `${base}-pareto-${ctx.metric}-${ctx.scaleMode}${zoomTag}.${format}`

  if (format === 'svg') {
    triggerBlobDownload(new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' }), filename)
    return
  }

  const pngBlob = await svgToPngBlob(svgMarkup, 3)
  triggerBlobDownload(pngBlob, filename)
}
