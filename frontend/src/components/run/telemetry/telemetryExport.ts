import type { AnnealingTelemetry, GaTelemetry, TabuTelemetry } from '../../../types'
import { computeNiceTicks, formatSecondsCompact } from '../charts/runSetStatsModel'

const SANS = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"
const MONO = "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"

function esc(raw: string): string {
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
  return cleaned || 'solution-telemetry'
}

function headerSvg(width: number, title: string, subtitle: string, badge: string): string {
  return [
    `<text x="32" y="38" font-family="${SANS}" font-size="17" font-weight="700" fill="#202124">${esc(title)}</text>`,
    `<text x="32" y="57" font-family="${SANS}" font-size="12" fill="#5f6368">${esc(subtitle)}</text>`,
    `<text x="${width - 32}" y="40" text-anchor="end" font-family="${MONO}" font-size="11.5" font-weight="600" fill="#2e7d32">${esc(badge)}</text>`,
    `<line x1="32" y1="70" x2="${width - 32}" y2="70" stroke="#e0e0e0" stroke-width="1" />`,
  ].join('\n')
}

export function buildAnnealingTelemetrySvg(
  tel: AnnealingTelemetry,
  title: string,
  subtitle: string,
): { svg: string; width: number; height: number } {
  const width = 980
  const padL = 72
  const padR = 32
  const plotW = width - padL - padR
  const topY = 104
  const topH = 220
  const botY = topY + topH + 56
  const botH = 120
  const height = botY + botH + 46

  const steps = tel.steps
  const minStep = steps[0]?.step ?? 1
  const maxStep = steps[steps.length - 1]?.step ?? 1
  const stepSpan = Math.max(1, maxStep - minStep)
  const toX = (s: number) =>
    steps.length <= 1 ? padL + plotW / 2 : padL + ((s - minStep) / stepSpan) * plotW

  let minMs = Infinity
  let maxMs = -Infinity
  let maxTemp = 0
  for (const s of steps) {
    if (s.current_makespan_seconds < minMs) minMs = s.current_makespan_seconds
    if (s.best_makespan_seconds < minMs) minMs = s.best_makespan_seconds
    if (s.current_makespan_seconds > maxMs) maxMs = s.current_makespan_seconds
    if (s.best_makespan_seconds > maxMs) maxMs = s.best_makespan_seconds
    if (s.temperature > maxTemp) maxTemp = s.temperature
  }
  const padMs = maxMs > minMs ? (maxMs - minMs) * 0.08 : Math.max(1, minMs * 0.05)
  const yLo = Math.max(0, minMs - padMs)
  const yHi = maxMs + padMs
  const ySpan = yHi - yLo || 1
  const toY = (sec: number) => topY + topH - ((sec - yLo) / ySpan) * topH

  const yTicks = computeNiceTicks(yLo, yHi, 5)
  const xTicks = computeNiceTicks(minStep, maxStep, 8)
    .map((v) => Math.round(v))
    .filter((v, i, a) => a.indexOf(v) === i)

  const curLine = steps.map((s) => `${toX(s.step).toFixed(1)},${toY(s.current_makespan_seconds).toFixed(1)}`).join(' ')
  const bestLine = steps.map((s) => `${toX(s.step).toFixed(1)},${toY(s.best_makespan_seconds).toFixed(1)}`).join(' ')
  const accLine = steps
    .map((s) => `${toX(s.step).toFixed(1)},${(botY + botH - s.acceptance_rate * botH).toFixed(1)}`)
    .join(' ')
  const tempLine =
    maxTemp > 0
      ? steps
          .map((s) => `${toX(s.step).toFixed(1)},${(botY + botH - (s.temperature / maxTemp) * botH).toFixed(1)}`)
          .join(' ')
      : ''

  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    `<rect width="${width}" height="${height}" fill="#ffffff" />`,
    headerSvg(width, title, subtitle, `SA · ${tel.total_steps} steps · ${tel.total_evaluations} evals`),
    `<text x="${padL}" y="94" font-family="${SANS}" font-size="12.5" font-weight="700" fill="#202124">Makespan Convergence (Current vs Best)</text>`,
    `<g transform="translate(${width - 260}, 85)" font-family="${SANS}" font-size="11" fill="#5f6368">
      <line x1="0" y1="5" x2="16" y2="5" stroke="#b06000" stroke-width="1.6" />
      <text x="21" y="9">Current</text>
      <line x1="86" y1="5" x2="102" y2="5" stroke="#2e7d32" stroke-width="2.4" />
      <text x="107" y="9">Best</text>
    </g>`,
    `<rect x="${padL}" y="${topY}" width="${plotW}" height="${topH}" fill="#fafbfc" stroke="#e0e0e0" rx="4" />`,
  ]

  for (const t of yTicks) {
    const y = toY(t)
    parts.push(`<line x1="${padL}" y1="${y.toFixed(1)}" x2="${padL + plotW}" y2="${y.toFixed(1)}" stroke="#eceff1" />`)
    parts.push(`<text x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-family="${MONO}" font-size="10.5" fill="#5f6368">${esc(formatSecondsCompact(t))}</text>`)
  }
  if (steps.length > 1) {
    parts.push(`<polyline fill="none" stroke="#b06000" stroke-width="1.5" stroke-opacity="0.72" points="${curLine}" />`)
    parts.push(`<polyline fill="none" stroke="#2e7d32" stroke-width="2.4" points="${bestLine}" />`)
  }

  // Bottom panel: Acceptance rate & Temperature
  parts.push(
    `<text x="${padL}" y="${botY - 10}" font-family="${SANS}" font-size="12" font-weight="700" fill="#202124">Acceptance Rate &amp; Relative Temperature</text>`,
  )
  parts.push(
    `<g transform="translate(${width - 280}, ${botY - 19})" font-family="${SANS}" font-size="10.5" fill="#5f6368">
      <line x1="0" y1="5" x2="16" y2="5" stroke="#1a73e8" stroke-width="2" />
      <text x="21" y="9">Acceptance %</text>
      <line x1="112" y1="5" x2="128" y2="5" stroke="#d93025" stroke-width="1.6" stroke-dasharray="4 3" />
      <text x="133" y="9">Temperature</text>
    </g>`,
  )
  parts.push(`<rect x="${padL}" y="${botY}" width="${plotW}" height="${botH}" fill="#fafbfc" stroke="#e0e0e0" rx="4" />`)
  for (const pct of [0, 0.5, 1]) {
    const y = botY + botH - pct * botH
    parts.push(`<line x1="${padL}" y1="${y.toFixed(1)}" x2="${padL + plotW}" y2="${y.toFixed(1)}" stroke="#eceff1" />`)
    parts.push(`<text x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-family="${MONO}" font-size="10" fill="#5f6368">${Math.round(pct * 100)}%</text>`)
  }
  if (steps.length > 1) {
    parts.push(`<polyline fill="none" stroke="#1a73e8" stroke-width="1.8" points="${accLine}" />`)
    if (tempLine) {
      parts.push(`<polyline fill="none" stroke="#d93025" stroke-width="1.5" stroke-dasharray="4 3" points="${tempLine}" />`)
    }
  }

  for (const idx of xTicks) {
    const x = toX(idx)
    parts.push(`<line x1="${x.toFixed(1)}" y1="${botY + botH}" x2="${x.toFixed(1)}" y2="${botY + botH + 5}" stroke="#9aa0a6" />`)
    parts.push(`<text x="${x.toFixed(1)}" y="${botY + botH + 18}" text-anchor="middle" font-family="${MONO}" font-size="10" fill="#5f6368">${idx}</text>`)
  }
  parts.push(`<text x="${padL + plotW / 2}" y="${botY + botH + 36}" text-anchor="middle" font-family="${SANS}" font-size="11" font-weight="600" fill="#5f6368">Cooling Step</text>`)
  parts.push(`</svg>`)
  return { svg: parts.join('\n'), width, height }
}

export function buildGaTelemetrySvg(
  tel: GaTelemetry,
  title: string,
  subtitle: string,
): { svg: string; width: number; height: number } {
  const width = 980
  const padL = 72
  const padR = 32
  const plotW = width - padL - padR
  const plotY = 104
  const plotH = 290
  const height = plotY + plotH + 52

  const gens = tel.generations
  const minGen = gens[0]?.generation ?? 0
  const maxGen = gens[gens.length - 1]?.generation ?? 0
  const genSpan = Math.max(1, maxGen - minGen)
  const toX = (g: number) =>
    gens.length <= 1 ? padL + plotW / 2 : padL + ((g - minGen) / genSpan) * plotW

  let minMs = Infinity
  let maxMs = -Infinity
  for (const g of gens) {
    if (g.global_best_makespan_seconds < minMs) minMs = g.global_best_makespan_seconds
    if (g.best_makespan_seconds < minMs) minMs = g.best_makespan_seconds
    if (g.worst_makespan_seconds > maxMs) maxMs = g.worst_makespan_seconds
  }
  const padMs = maxMs > minMs ? (maxMs - minMs) * 0.08 : Math.max(1, minMs * 0.05)
  const yLo = Math.max(0, minMs - padMs)
  const yHi = maxMs + padMs
  const ySpan = yHi - yLo || 1
  const toY = (sec: number) => plotY + plotH - ((sec - yLo) / ySpan) * plotH

  const yTicks = computeNiceTicks(yLo, yHi, 6)
  const xTicks = computeNiceTicks(minGen, maxGen, 8)
    .map((v) => Math.round(v))
    .filter((v, i, a) => a.indexOf(v) === i)

  const bandPolygon =
    gens.length > 1
      ? [
          ...gens.map((g) => `${toX(g.generation).toFixed(1)},${toY(g.best_makespan_seconds).toFixed(1)}`),
          ...[...gens].reverse().map((g) => `${toX(g.generation).toFixed(1)},${toY(g.worst_makespan_seconds).toFixed(1)}`),
        ].join(' ')
      : ''

  const bestGenLine = gens.map((g) => `${toX(g.generation).toFixed(1)},${toY(g.best_makespan_seconds).toFixed(1)}`).join(' ')
  const meanLine = gens.map((g) => `${toX(g.generation).toFixed(1)},${toY(g.mean_makespan_seconds).toFixed(1)}`).join(' ')
  const globalBestLine = gens
    .map((g) => `${toX(g.generation).toFixed(1)},${toY(g.global_best_makespan_seconds).toFixed(1)}`)
    .join(' ')

  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    `<rect width="${width}" height="${height}" fill="#ffffff" />`,
    headerSvg(width, title, subtitle, `GA · ${tel.total_generations} generations · ${tel.total_evaluations} evals`),
    `<text x="${padL}" y="94" font-family="${SANS}" font-size="12.5" font-weight="700" fill="#202124">Population Convergence by Generation</text>`,
    `<g transform="translate(${width - 390}, 85)" font-family="${SANS}" font-size="10.5" fill="#5f6368">
      <line x1="0" y1="5" x2="16" y2="5" stroke="#1a73e8" stroke-width="2.2" />
      <text x="20" y="9">Gen Best</text>
      <line x1="84" y1="5" x2="100" y2="5" stroke="#2e7d32" stroke-width="2" stroke-dasharray="4 3" />
      <text x="104" y="9">Global Best</text>
      <line x1="180" y1="5" x2="196" y2="5" stroke="#b06000" stroke-width="1.6" />
      <text x="200" y="9">Mean</text>
      <rect x="246" y="0" width="12" height="10" rx="2" fill="#1a73e8" fill-opacity="0.12" />
      <text x="262" y="9">Best–Worst Band</text>
    </g>`,
    `<rect x="${padL}" y="${plotY}" width="${plotW}" height="${plotH}" fill="#fafbfc" stroke="#e0e0e0" rx="4" />`,
  ]

  for (const t of yTicks) {
    const y = toY(t)
    parts.push(`<line x1="${padL}" y1="${y.toFixed(1)}" x2="${padL + plotW}" y2="${y.toFixed(1)}" stroke="#eceff1" />`)
    parts.push(`<text x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-family="${MONO}" font-size="10.5" fill="#5f6368">${esc(formatSecondsCompact(t))}</text>`)
  }
  if (bandPolygon) {
    parts.push(`<polygon points="${bandPolygon}" fill="#1a73e8" fill-opacity="0.10" />`)
  }
  if (gens.length > 1) {
    parts.push(`<polyline fill="none" stroke="#b06000" stroke-width="1.5" stroke-opacity="0.8" points="${meanLine}" />`)
    parts.push(`<polyline fill="none" stroke="#1a73e8" stroke-width="2.2" points="${bestGenLine}" />`)
    parts.push(`<polyline fill="none" stroke="#2e7d32" stroke-width="2" stroke-dasharray="5 3" points="${globalBestLine}" />`)
  }

  for (const idx of xTicks) {
    const x = toX(idx)
    parts.push(`<line x1="${x.toFixed(1)}" y1="${plotY + plotH}" x2="${x.toFixed(1)}" y2="${plotY + plotH + 5}" stroke="#9aa0a6" />`)
    parts.push(`<text x="${x.toFixed(1)}" y="${plotY + plotH + 18}" text-anchor="middle" font-family="${MONO}" font-size="10" fill="#5f6368">${idx}</text>`)
  }
  parts.push(`<text x="${padL + plotW / 2}" y="${plotY + plotH + 38}" text-anchor="middle" font-family="${SANS}" font-size="11" font-weight="600" fill="#5f6368">Generation</text>`)
  parts.push(`</svg>`)
  return { svg: parts.join('\n'), width, height }
}

export function buildTabuTelemetrySvg(
  tel: TabuTelemetry,
  title: string,
  subtitle: string,
): { svg: string; width: number; height: number } {
  const width = 980
  const padL = 72
  const padR = 32
  const plotW = width - padL - padR
  const plotY = 104
  const plotH = 290
  const height = plotY + plotH + 52

  const iters = tel.iterations
  const minIter = iters[0]?.iteration ?? 1
  const maxIter = iters[iters.length - 1]?.iteration ?? 1
  const iterSpan = Math.max(1, maxIter - minIter)
  const toX = (it: number) =>
    iters.length <= 1 ? padL + plotW / 2 : padL + ((it - minIter) / iterSpan) * plotW

  let minMs = Infinity
  let maxMs = -Infinity
  for (const it of iters) {
    if (it.current_makespan_seconds < minMs) minMs = it.current_makespan_seconds
    if (it.best_makespan_seconds < minMs) minMs = it.best_makespan_seconds
    if (it.current_makespan_seconds > maxMs) maxMs = it.current_makespan_seconds
    if (it.best_makespan_seconds > maxMs) maxMs = it.best_makespan_seconds
  }
  const padMs = maxMs > minMs ? (maxMs - minMs) * 0.08 : Math.max(1, minMs * 0.05)
  const yLo = Math.max(0, minMs - padMs)
  const yHi = maxMs + padMs
  const ySpan = yHi - yLo || 1
  const toY = (sec: number) => plotY + plotH - ((sec - yLo) / ySpan) * plotH

  const yTicks = computeNiceTicks(yLo, yHi, 6)
  const xTicks = computeNiceTicks(minIter, maxIter, 8)
    .map((v) => Math.round(v))
    .filter((v, i, a) => a.indexOf(v) === i)

  const curLine = iters.map((it) => `${toX(it.iteration).toFixed(1)},${toY(it.current_makespan_seconds).toFixed(1)}`).join(' ')
  const bestLine = iters.map((it) => `${toX(it.iteration).toFixed(1)},${toY(it.best_makespan_seconds).toFixed(1)}`).join(' ')

  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    `<rect width="${width}" height="${height}" fill="#ffffff" />`,
    headerSvg(width, title, subtitle, `Tabu · ${tel.total_iterations} iters · ${tel.total_evaluations} evals`),
    `<text x="${padL}" y="94" font-family="${SANS}" font-size="12.5" font-weight="700" fill="#202124">Tabu Search Convergence</text>`,
    `<g transform="translate(${width - 330}, 85)" font-family="${SANS}" font-size="10.5" fill="#5f6368">
      <line x1="0" y1="5" x2="16" y2="5" stroke="#5f6368" stroke-width="1.5" />
      <text x="20" y="9">Current</text>
      <line x1="78" y1="5" x2="94" y2="5" stroke="#2e7d32" stroke-width="2.4" />
      <text x="98" y="9">Best</text>
      <polygon points="148,1 153,6 148,11 143,6" fill="#7627bb" />
      <text x="158" y="9">Aspiration Override</text>
    </g>`,
    `<rect x="${padL}" y="${plotY}" width="${plotW}" height="${plotH}" fill="#fafbfc" stroke="#e0e0e0" rx="4" />`,
  ]

  for (const t of yTicks) {
    const y = toY(t)
    parts.push(`<line x1="${padL}" y1="${y.toFixed(1)}" x2="${padL + plotW}" y2="${y.toFixed(1)}" stroke="#eceff1" />`)
    parts.push(`<text x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-family="${MONO}" font-size="10.5" fill="#5f6368">${esc(formatSecondsCompact(t))}</text>`)
  }
  if (iters.length > 1) {
    parts.push(`<polyline fill="none" stroke="#5f6368" stroke-width="1.4" stroke-opacity="0.7" points="${curLine}" />`)
    parts.push(`<polyline fill="none" stroke="#2e7d32" stroke-width="2.4" points="${bestLine}" />`)
  }
  for (const it of iters) {
    if (it.aspiration_used) {
      const cx = toX(it.iteration)
      const cy = toY(it.current_makespan_seconds)
      parts.push(
        `<polygon points="${cx.toFixed(1)},${(cy - 5).toFixed(1)} ${(cx + 5).toFixed(1)},${cy.toFixed(1)} ${cx.toFixed(1)},${(cy + 5).toFixed(1)} ${(cx - 5).toFixed(1)},${cy.toFixed(1)}" fill="#7627bb" stroke="#ffffff" stroke-width="1" />`,
      )
    }
  }

  for (const idx of xTicks) {
    const x = toX(idx)
    parts.push(`<line x1="${x.toFixed(1)}" y1="${plotY + plotH}" x2="${x.toFixed(1)}" y2="${plotY + plotH + 5}" stroke="#9aa0a6" />`)
    parts.push(`<text x="${x.toFixed(1)}" y="${plotY + plotH + 18}" text-anchor="middle" font-family="${MONO}" font-size="10" fill="#5f6368">${idx}</text>`)
  }
  parts.push(`<text x="${padL + plotW / 2}" y="${plotY + plotH + 38}" text-anchor="middle" font-family="${SANS}" font-size="11" font-weight="600" fill="#5f6368">Iteration</text>`)
  parts.push(`</svg>`)
  return { svg: parts.join('\n'), width, height }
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

export async function exportTelemetrySvgOrPng(
  built: { svg: string; width: number; height: number },
  format: 'png' | 'svg',
  fileNameBase: string,
): Promise<void> {
  const base = sanitizeFileName(fileNameBase)
  if (format === 'svg') {
    downloadBlob(new Blob([built.svg], { type: 'image/svg+xml;charset=utf-8' }), `${base}.svg`)
    return
  }

  const scale = 3
  const svgBlob = new Blob([built.svg], { type: 'image/svg+xml;charset=utf-8' })
  const url = URL.createObjectURL(svgBlob)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('Failed to rasterize telemetry SVG'))
      el.src = url
    })
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(built.width * scale)
    canvas.height = Math.round(built.height * scale)
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas 2D context unavailable')
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.scale(scale, scale)
    ctx.drawImage(img, 0, 0, built.width, built.height)
    const pngBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob)
        else reject(new Error('Failed to encode PNG'))
      }, 'image/png')
    })
    downloadBlob(pngBlob, `${base}.png`)
  } finally {
    URL.revokeObjectURL(url)
  }
}
