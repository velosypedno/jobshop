import { computeTimeAxis, formatOffsetTime, type GanttData } from './ganttModel'

export type GanttExportFormat = 'png' | 'svg'

export interface ExportGanttOptions {
  data: GanttData
  title: string
  makespanDisplay: string
  utilizationPct: string
  pinnedJobId: number | null
  showDependencies: boolean
  format: GanttExportFormat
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
  return cleaned || 'solution-gantt'
}

function truncateText(text: string, maxChars: number): string {
  if (maxChars <= 2) return ''
  if (text.length <= maxChars) return text
  return `${text.slice(0, maxChars - 1)}…`
}

export function buildGanttSvg({
  data,
  title,
  makespanDisplay,
  utilizationPct,
  pinnedJobId,
  showDependencies,
}: Omit<ExportGanttOptions, 'format' | 'fileNameBase'>): {
  svg: string
  width: number
  height: number
} {
  const pad = 32
  const headerH = 74
  const leftColW = 224
  const topAxisH = 44
  const bottomAxisH = 52
  const rowH = 56
  const blockPadY = 7
  const blockH = rowH - blockPadY * 2
  const timelinePadRight = 56
  const legendGap = 22
  const legendHeaderH = 38
  const legendColW = 236
  const legendItemH = 38

  const timelineInnerW = Math.max(
    1080,
    Math.min(2400, Math.max(data.maxOpsPerMachine * 105, data.totalOps * 16)),
  )
  const timelineTotalW = timelineInnerW + timelinePadRight

  const chartBodyH = Math.max(data.machines.length * rowH, 224)
  const chartBoxH = topAxisH + chartBodyH + bottomAxisH

  // Wrap right-side legend cleanly into columns so no job is ever truncated.
  const maxItemsPerCol = Math.max(8, Math.floor((chartBoxH - legendHeaderH - 12) / legendItemH))
  const legendCols = Math.max(1, Math.ceil(Math.max(1, data.jobs.length) / maxItemsPerCol))
  const itemsPerCol = Math.ceil(Math.max(1, data.jobs.length) / legendCols)
  const legendContentH = legendHeaderH + itemsPerCol * legendItemH + 14
  const legendTotalW = legendCols * legendColW + (legendCols - 1) * 12 + 20

  const contentH = Math.max(chartBoxH, legendContentH)
  const totalWidth = Math.ceil(pad * 2 + leftColW + timelineTotalW + legendGap + legendTotalW)
  const totalHeight = Math.ceil(pad * 2 + headerH + contentH)

  const chartX = pad
  const chartY = pad + headerH
  const timelineX = chartX + leftColW
  const rowsTopY = chartY + topAxisH
  const rowsBottomY = rowsTopY + chartBodyH
  const legendX = chartX + leftColW + timelineTotalW + legendGap
  const legendY = chartY

  const safeMakespan = data.makespanSec > 0 ? data.makespanSec : 1
  const secToX = (sec: number) => timelineX + (sec / safeMakespan) * timelineInnerW

  const axis = computeTimeAxis(data.makespanSec, Math.max(6, Math.round(timelineInnerW / 110)))

  const rowIndexByMachineId = new Map<number, number>()
  data.machines.forEach((m, idx) => rowIndexByMachineId.set(m.machineId, idx))

  const parts: string[] = []
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${totalWidth}" height="${totalHeight}" viewBox="0 0 ${totalWidth} ${totalHeight}">`,
  )

  parts.push('<defs>')
  parts.push(
    `<marker id="gantt-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">`,
    `<path d="M 0 1 L 10 5 L 0 9 z" fill="#3c4043"/>`,
    `</marker>`,
  )
  parts.push(
    `<pattern id="gantt-downtime-hatch" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">`,
    `<rect width="10" height="10" fill="#f1f5f9"/>`,
    `<rect width="5" height="10" fill="#cbd5e1" opacity="0.65"/>`,
    `</pattern>`,
  )
  parts.push('</defs>')

  // Document canvas background
  parts.push(`<rect width="${totalWidth}" height="${totalHeight}" fill="#ffffff"/>`)

  // Clean Header Card (native app aesthetic)
  const headerW = totalWidth - pad * 2
  parts.push(
    `<rect x="${pad}" y="${pad}" width="${headerW}" height="56" rx="8" fill="#f8f9fa" stroke="#dadce0" stroke-width="1"/>`,
  )
  parts.push(
    `<text x="${pad + 18}" y="${pad + 25}" font-family="${SANS_FONT}" font-size="16" font-weight="600" fill="#202124">${escapeXml(title)}</text>`,
  )
  parts.push(
    `<text x="${pad + 18}" y="${pad + 43}" font-family="${SANS_FONT}" font-size="11.5" fill="#5f6368">Production Schedule · Machine Gantt Chart</text>`,
  )

  // Right-aligned metric cells inside header card
  const metrics = [
    { label: 'Makespan', value: makespanDisplay, color: '#2e7d32' },
    { label: 'Utilization', value: utilizationPct, color: '#1a73e8' },
    { label: 'Ops', value: String(data.totalOps), color: '#202124' },
    { label: 'Machines', value: String(data.machines.length), color: '#202124' },
    { label: 'Jobs', value: String(data.jobs.length), color: '#202124' },
  ]
  const metricWidths = [118, 102, 72, 84, 72]
  const totalMetricsW = metricWidths.reduce((a, b) => a + b, 0)
  let mx = pad + headerW - totalMetricsW
  metrics.forEach((m, idx) => {
    const mw = metricWidths[idx]
    parts.push(
      `<line x1="${mx}" y1="${pad + 8}" x2="${mx}" y2="${pad + 48}" stroke="#e0e0e0" stroke-width="1"/>`,
    )
    parts.push(
      `<text x="${mx + mw / 2}" y="${pad + 21}" text-anchor="middle" font-family="${SANS_FONT}" font-size="10.5" font-weight="500" fill="#5f6368">${m.label}</text>`,
    )
    parts.push(
      `<text x="${mx + mw / 2}" y="${pad + 42}" text-anchor="middle" font-family="${MONO_FONT}" font-size="13.5" font-weight="700" fill="${m.color}">${escapeXml(m.value)}</text>`,
    )
    mx += mw
  })

  // Main Chart Container
  const chartTotalW = leftColW + timelineTotalW
  parts.push(
    `<rect x="${chartX}" y="${chartY}" width="${chartTotalW}" height="${chartBoxH}" rx="8" fill="#ffffff" stroke="#dadce0" stroke-width="1"/>`,
  )

  // Top & Bottom Axis Bands
  parts.push(
    `<path d="M ${chartX + 8} ${chartY + 0.5} H ${chartX + chartTotalW - 8} Q ${chartX + chartTotalW - 0.5} ${chartY + 0.5} ${chartX + chartTotalW - 0.5} ${chartY + 8} V ${rowsTopY} H ${chartX + 0.5} V ${chartY + 8} Q ${chartX + 0.5} ${chartY + 0.5} ${chartX + 8} ${chartY + 0.5} Z" fill="#f8f9fa"/>`,
  )
  parts.push(
    `<path d="M ${chartX + 0.5} ${rowsBottomY} H ${chartX + chartTotalW - 0.5} V ${chartY + chartBoxH - 8} Q ${chartX + chartTotalW - 0.5} ${chartY + chartBoxH - 0.5} ${chartX + chartTotalW - 8} ${chartY + chartBoxH - 0.5} H ${chartX + 8} Q ${chartX + 0.5} ${chartY + chartBoxH - 0.5} ${chartX + 0.5} ${chartY + chartBoxH - 8} Z" fill="#f8f9fa"/>`,
  )

  // Left Column Labels
  parts.push(
    `<text x="${chartX + 14}" y="${chartY + 26}" font-family="${SANS_FONT}" font-size="12" font-weight="600" fill="#3c4043">Machines (${data.machines.length})</text>`,
  )
  parts.push(
    `<text x="${chartX + 14}" y="${rowsBottomY + 28}" font-family="${SANS_FONT}" font-size="11" fill="#80868b">Machine · Utilization</text>`,
  )

  // Alternating Machine Rows & Labels
  data.machines.forEach((m, idx) => {
    const ry = rowsTopY + idx * rowH
    if (idx % 2 === 1) {
      parts.push(
        `<rect x="${chartX + 1}" y="${ry}" width="${chartTotalW - 2}" height="${rowH}" fill="#fafbfc"/>`,
      )
    }
    if (idx > 0) {
      parts.push(
        `<line x1="${chartX}" y1="${ry}" x2="${chartX + chartTotalW}" y2="${ry}" stroke="#eceff1" stroke-width="1"/>`,
      )
    }

    // Machine type color bar
    parts.push(
      `<rect x="${chartX + 10}" y="${ry + 10}" width="4" height="${rowH - 20}" rx="2" fill="${escapeXml(m.machineTypeColor)}"/>`,
    )

    // Machine name & utilization
    const nameLabel = truncateText(m.machineName, 25)
    parts.push(
      `<text x="${chartX + 23}" y="${ry + 24}" font-family="${SANS_FONT}" font-size="12.5" font-weight="600" fill="${m.isIdle ? '#80868b' : '#202124'}">${escapeXml(nameLabel)}</text>`,
    )
    const subLabel = m.isIdle
      ? 'Idle · 0%'
      : `${m.utilizationPct.toFixed(1)}% · ${m.ops.length} ops`
    parts.push(
      `<text x="${chartX + 23}" y="${ry + 41}" font-family="${MONO_FONT}" font-size="11" fill="${m.isIdle ? '#9aa0a6' : '#5f6368'}">${escapeXml(subLabel)}</text>`,
    )

    if (m.isIdle) {
      parts.push(
        `<text x="${timelineX + 16}" y="${ry + rowH / 2 + 4}" font-family="${SANS_FONT}" font-size="11.5" font-style="italic" fill="#9aa0a6">Idle — no scheduled operations</text>`,
      )
    }
  })

  // Minor gridlines & ruler ticks (top + bottom)
  for (const mt of axis.minor) {
    const x = secToX(mt)
    parts.push(
      `<line x1="${x.toFixed(1)}" y1="${rowsTopY}" x2="${x.toFixed(1)}" y2="${rowsBottomY}" stroke="#f1f3f4" stroke-width="1"/>`,
    )
    parts.push(
      `<line x1="${x.toFixed(1)}" y1="${rowsTopY - 4}" x2="${x.toFixed(1)}" y2="${rowsTopY}" stroke="#bdc1c6" stroke-width="1"/>`,
    )
    parts.push(
      `<line x1="${x.toFixed(1)}" y1="${rowsBottomY}" x2="${x.toFixed(1)}" y2="${rowsBottomY + 4}" stroke="#bdc1c6" stroke-width="1"/>`,
    )
  }

  // Major gridlines & ruler ticks (top + bottom)
  for (const tick of axis.major) {
    const x = secToX(tick.seconds)
    const isZero = tick.seconds === 0
    parts.push(
      `<line x1="${x.toFixed(1)}" y1="${rowsTopY}" x2="${x.toFixed(1)}" y2="${rowsBottomY}" stroke="${isZero ? '#bdc1c6' : '#e0e0e0'}" stroke-width="1"/>`,
    )
    // Top tick + label
    parts.push(
      `<line x1="${x.toFixed(1)}" y1="${rowsTopY - 7}" x2="${x.toFixed(1)}" y2="${rowsTopY}" stroke="#80868b" stroke-width="1"/>`,
    )
    parts.push(
      `<text x="${(isZero ? x + 4 : x).toFixed(1)}" y="${rowsTopY - 12}" text-anchor="${isZero ? 'start' : 'middle'}" font-family="${MONO_FONT}" font-size="11" font-weight="${isZero ? '700' : '500'}" fill="${isZero ? '#202124' : '#5f6368'}">${escapeXml(tick.label)}</text>`,
    )
    // Bottom tick + label
    parts.push(
      `<line x1="${x.toFixed(1)}" y1="${rowsBottomY}" x2="${x.toFixed(1)}" y2="${rowsBottomY + 7}" stroke="#80868b" stroke-width="1"/>`,
    )
    parts.push(
      `<text x="${(isZero ? x + 4 : x).toFixed(1)}" y="${rowsBottomY + 21}" text-anchor="${isZero ? 'start' : 'middle'}" font-family="${MONO_FONT}" font-size="11" font-weight="${isZero ? '700' : '500'}" fill="${isZero ? '#202124' : '#5f6368'}">${escapeXml(tick.label)}</text>`,
    )
  }

  // Bottom Axis Title
  parts.push(
    `<text x="${(timelineX + timelineInnerW / 2).toFixed(1)}" y="${rowsBottomY + 42}" text-anchor="middle" font-family="${SANS_FONT}" font-size="11" font-weight="500" fill="#5f6368">Elapsed Time (offset from 0h)</text>`,
  )

  // Clean Axis Dividers
  parts.push(
    `<line x1="${chartX}" y1="${rowsTopY}" x2="${chartX + chartTotalW}" y2="${rowsTopY}" stroke="#dadce0" stroke-width="1"/>`,
  )
  parts.push(
    `<line x1="${chartX}" y1="${rowsBottomY}" x2="${chartX + chartTotalW}" y2="${rowsBottomY}" stroke="#dadce0" stroke-width="1"/>`,
  )
  parts.push(
    `<line x1="${timelineX}" y1="${chartY}" x2="${timelineX}" y2="${chartY + chartBoxH}" stroke="#dadce0" stroke-width="1"/>`,
  )

  // Makespan vertical reference rule (app green accent)
  if (data.makespanSec > 0) {
    const endX = secToX(data.makespanSec)
    parts.push(
      `<line x1="${endX.toFixed(1)}" y1="${rowsTopY}" x2="${endX.toFixed(1)}" y2="${rowsBottomY}" stroke="#34a853" stroke-width="1.5" stroke-dasharray="5 3"/>`,
    )
    parts.push(
      `<rect x="${(endX - 38).toFixed(1)}" y="${chartY + 4}" width="76" height="17" rx="4" fill="#e6f4ea" stroke="#a8dab5" stroke-width="1"/>`,
    )
    parts.push(
      `<text x="${endX.toFixed(1)}" y="${chartY + 15.5}" text-anchor="middle" font-family="${MONO_FONT}" font-size="10" font-weight="700" fill="#137333">${escapeXml(formatOffsetTime(data.makespanSec))}</text>`,
    )
  }

  // Machine Downtime Windows (behind operation blocks)
  data.machines.forEach((m, idx) => {
    const ry = rowsTopY + idx * rowH
    for (const dt of m.downtimes) {
      if (dt.offsetSec >= safeMakespan) continue
      const clippedEnd = Math.min(dt.endSec, safeMakespan)
      const visibleDur = clippedEnd - dt.offsetSec
      if (visibleDur <= 0) continue

      const x = secToX(dt.offsetSec)
      const w = Math.max(3, (visibleDur / safeMakespan) * timelineInnerW)
      const y = ry + blockPadY

      parts.push(
        `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${blockH}" rx="3" fill="url(#gantt-downtime-hatch)" stroke="#94a3b8" stroke-width="1" stroke-dasharray="4 2"/>`,
      )
      if (w >= 64) {
        parts.push(
          `<rect x="${(x + w / 2 - 26).toFixed(1)}" y="${(y + blockH / 2 - 8).toFixed(1)}" width="52" height="16" rx="3" fill="rgba(255,255,255,0.82)"/>`,
        )
        parts.push(
          `<text x="${(x + w / 2).toFixed(1)}" y="${(y + blockH / 2 + 3.5).toFixed(1)}" text-anchor="middle" font-family="${SANS_FONT}" font-size="10" font-weight="600" fill="#475569">Downtime</text>`,
        )
      }
    }
  })

  // Operation Blocks (clean 3px radius, 2-line labels)
  data.machines.forEach((m, idx) => {
    const ry = rowsTopY + idx * rowH
    for (const op of m.ops) {
      const x = secToX(op.offsetSec)
      const rawW = (op.durationSec / safeMakespan) * timelineInnerW
      const w = Math.max(3, rawW)
      const y = ry + blockPadY

      const isDimmed = pinnedJobId !== null && op.jobId !== pinnedJobId
      const isHighlighted = pinnedJobId !== null && op.jobId === pinnedJobId
      const opacity = isDimmed ? '0.22' : '1'

      parts.push(`<g opacity="${opacity}">`)
      parts.push(
        `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${blockH}" rx="3" fill="${escapeXml(op.color.fill)}" stroke="${isHighlighted ? '#202124' : escapeXml(op.color.border)}" stroke-width="${isHighlighted ? '1.8' : '1'}"/>`,
      )

      if (w >= 56) {
        const line1Chars = Math.floor((w - 14) / 6.6)
        const line2Chars = Math.floor((w - 14) / 6.1)
        const l1 = truncateText(op.opName, line1Chars)
        const l2 = truncateText(`#${op.jobId} · ${formatOffsetTime(op.durationSec)}`, line2Chars)
        if (l1) {
          parts.push(
            `<text x="${(x + 7).toFixed(1)}" y="${(y + 18).toFixed(1)}" font-family="${SANS_FONT}" font-size="11.5" font-weight="600" fill="#ffffff">${escapeXml(l1)}</text>`,
          )
        }
        if (l2) {
          parts.push(
            `<text x="${(x + 7).toFixed(1)}" y="${(y + 33).toFixed(1)}" font-family="${MONO_FONT}" font-size="10" fill="rgba(255,255,255,0.88)">${escapeXml(l2)}</text>`,
          )
        }
      } else if (w >= 26) {
        const shortLabel = truncateText(`#${op.opId}`, Math.floor((w - 6) / 6.2))
        if (shortLabel) {
          parts.push(
            `<text x="${(x + w / 2).toFixed(1)}" y="${(y + blockH / 2 + 4).toFixed(1)}" text-anchor="middle" font-family="${MONO_FONT}" font-size="10" font-weight="600" fill="#ffffff">${escapeXml(shortLabel)}</text>`,
          )
        }
      }
      parts.push('</g>')
    }
  })

  // Dependency arrows for pinned job
  if (showDependencies && pinnedJobId !== null) {
    const edges = data.edgesByJobId.get(pinnedJobId) ?? []
    for (const edge of edges) {
      const fromOp = data.opsById.get(edge.fromOpId)
      const toOp = data.opsById.get(edge.toOpId)
      if (!fromOp || !toOp) continue
      const fromRow = rowIndexByMachineId.get(fromOp.machineId)
      const toRow = rowIndexByMachineId.get(toOp.machineId)
      if (fromRow === undefined || toRow === undefined) continue

      const x1 = secToX(fromOp.endSec)
      const y1 = rowsTopY + fromRow * rowH + rowH / 2
      const x2 = secToX(toOp.offsetSec)
      const y2 = rowsTopY + toRow * rowH + rowH / 2
      const dx = Math.max(24, Math.abs(x2 - x1) * 0.45)

      const d = `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${(x1 + dx).toFixed(1)} ${y1.toFixed(1)}, ${(x2 - dx).toFixed(1)} ${y2.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`
      parts.push(
        `<path d="${d}" fill="none" stroke="#3c4043" stroke-width="1.5" stroke-dasharray="4 3" marker-end="url(#gantt-arrow)" opacity="0.85"/>`,
      )
    }
  }

  // Right-side Legend Panel
  parts.push(
    `<rect x="${legendX}" y="${legendY}" width="${legendTotalW}" height="${contentH}" rx="8" fill="#ffffff" stroke="#dadce0" stroke-width="1"/>`,
  )
  parts.push(
    `<path d="M ${legendX + 8} ${legendY + 0.5} H ${legendX + legendTotalW - 8} Q ${legendX + legendTotalW - 0.5} ${legendY + 0.5} ${legendX + legendTotalW - 0.5} ${legendY + 8} V ${legendY + legendHeaderH} H ${legendX + 0.5} V ${legendY + 8} Q ${legendX + 0.5} ${legendY + 0.5} ${legendX + 8} ${legendY + 0.5} Z" fill="#f8f9fa"/>`,
  )
  parts.push(
    `<line x1="${legendX}" y1="${legendY + legendHeaderH}" x2="${legendX + legendTotalW}" y2="${legendY + legendHeaderH}" stroke="#e0e0e0" stroke-width="1"/>`,
  )
  parts.push(
    `<text x="${legendX + 14}" y="${legendY + 23}" font-family="${SANS_FONT}" font-size="12" font-weight="600" fill="#3c4043">Jobs Legend (${data.jobs.length})</text>`,
  )

  data.jobs.forEach((job, idx) => {
    const col = Math.floor(idx / itemsPerCol)
    const row = idx % itemsPerCol
    const ix = legendX + 10 + col * (legendColW + 12)
    const iy = legendY + legendHeaderH + 8 + row * legendItemH
    const isPinned = pinnedJobId === job.jobId
    const isDimmed = pinnedJobId !== null && !isPinned

    parts.push(`<g opacity="${isDimmed ? '0.45' : '1'}">`)
    if (isPinned) {
      parts.push(
        `<rect x="${ix}" y="${iy}" width="${legendColW}" height="${legendItemH - 4}" rx="4" fill="${escapeXml(job.color.softBg)}" stroke="${escapeXml(job.color.fill)}" stroke-width="1.2"/>`,
      )
    }
    parts.push(
      `<rect x="${ix + 6}" y="${iy + 7}" width="12" height="12" rx="2" fill="${escapeXml(job.color.fill)}" stroke="${escapeXml(job.color.border)}" stroke-width="1"/>`,
    )
    const titleStr = truncateText(`${job.jobName} (#${job.jobId})`, 28)
    parts.push(
      `<text x="${ix + 25}" y="${iy + 16}" font-family="${SANS_FONT}" font-size="12" font-weight="${isPinned ? '600' : '500'}" fill="#202124">${escapeXml(titleStr)}</text>`,
    )
    const spanStr = `${job.opsCount} ops · ${formatOffsetTime(job.startSec)} → ${formatOffsetTime(job.endSec)}`
    parts.push(
      `<text x="${ix + 25}" y="${iy + 30}" font-family="${MONO_FONT}" font-size="10.5" fill="#5f6368">${escapeXml(spanStr)}</text>`,
    )
    parts.push('</g>')
  })

  parts.push('</svg>')

  return {
    svg: parts.join('\n'),
    width: totalWidth,
    height: totalHeight,
  }
}

export async function exportGanttImage(options: ExportGanttOptions): Promise<void> {
  const { format, fileNameBase = 'solution-gantt' } = options
  const { svg, width, height } = buildGanttSvg(options)
  const fileName = `${sanitizeFileName(fileNameBase)}.${format}`

  if (format === 'svg') {
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    try {
      triggerDownload(url, fileName)
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    }
    return
  }

  // Render standalone SVG onto a HiDPI (3x) canvas for crisp PNG output.
  const maxCanvasDim = 16000
  const maxScaleW = maxCanvasDim / Math.max(width, 1)
  const maxScaleH = maxCanvasDim / Math.max(height, 1)
  const pixelRatio = Math.max(1, Math.min(3, maxScaleW, maxScaleH))

  const svgBlob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' })
  const svgUrl = URL.createObjectURL(svgBlob)

  try {
    const img = await loadImage(svgUrl)
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(width * pixelRatio)
    canvas.height = Math.round(height * pixelRatio)
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      throw new Error('Failed to acquire 2D canvas context for PNG export')
    }
    ctx.scale(pixelRatio, pixelRatio)
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, width, height)
    ctx.drawImage(img, 0, 0, width, height)

    const pngUrl = canvas.toDataURL('image/png')
    triggerDownload(pngUrl, fileName)
  } finally {
    URL.revokeObjectURL(svgUrl)
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Failed to render Gantt SVG for export'))
    img.src = src
  })
}

function triggerDownload(href: string, fileName: string) {
  const link = document.createElement('a')
  link.download = fileName
  link.href = href
  link.click()
}
