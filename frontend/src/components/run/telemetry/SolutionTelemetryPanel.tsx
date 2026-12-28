import { useState } from 'react'
import {
  Box,
  Button,
  Chip,
  CircularProgress,
  Menu,
  MenuItem,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material'
import CodeIcon from '@mui/icons-material/Code'
import DownloadIcon from '@mui/icons-material/Download'
import ShowChartIcon from '@mui/icons-material/ShowChart'
import type {
  AnnealingTelemetry,
  GaTelemetry,
  SolverItem,
  TabuTelemetry,
} from '../../../types'
import { computeNiceTicks, formatSecondsCompact } from '../charts/runSetStatsModel'
import {
  buildAnnealingTelemetrySvg,
  buildGaTelemetrySvg,
  buildTabuTelemetrySvg,
  exportTelemetrySvgOrPng,
} from './telemetryExport'

interface SolutionTelemetryPanelProps {
  telemetry: Record<string, unknown>
  solver: SolverItem | null
  title: string
  subtitle: string
  fileNameBase: string
}

interface HoverState {
  xPct: number
  yPct: number
  lines: string[]
}

const VIEW_W = 920
const SANS = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"
const MONO = "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"

function isAnnealingTelemetry(raw: Record<string, unknown>): raw is Record<string, unknown> & AnnealingTelemetry {
  return Array.isArray(raw.steps) && typeof raw.total_steps === 'number'
}

function isGaTelemetry(raw: Record<string, unknown>): raw is Record<string, unknown> & GaTelemetry {
  return Array.isArray(raw.generations) && typeof raw.total_generations === 'number'
}

function isTabuTelemetry(raw: Record<string, unknown>): raw is Record<string, unknown> & TabuTelemetry {
  return Array.isArray(raw.iterations) && typeof raw.total_iterations === 'number'
}

type ResolvedTelemetry =
  | { kind: 'annealing'; data: AnnealingTelemetry }
  | { kind: 'ga'; data: GaTelemetry }
  | { kind: 'tabu'; data: TabuTelemetry }
  | { kind: 'raw'; data: Record<string, unknown> }

function resolveTelemetry(
  telemetry: Record<string, unknown>,
  solver: SolverItem | null,
): ResolvedTelemetry {
  const key = solver ? `${solver.family}/${solver.subtype}/${solver.version}` : ''
  if (
    (key === 'simulated_annealing/default/2026.12.17.1' ||
      key === 'simulated_annealing/adaptive_swaps/2026.12.28.1') &&
    isAnnealingTelemetry(telemetry)
  ) {
    return { kind: 'annealing', data: telemetry }
  }
  if (
    (key === 'genetic_algorithm/default/2026.12.17.1' ||
      key === 'genetic_algorithm/arithmetic_crossover/2026.12.21.1') &&
    isGaTelemetry(telemetry)
  ) {
    return { kind: 'ga', data: telemetry }
  }
  if (key === 'tabu_search/default/2026.12.17.1' && isTabuTelemetry(telemetry)) {
    return { kind: 'tabu', data: telemetry }
  }
  return { kind: 'raw', data: telemetry }
}

export function SolutionTelemetryPanel({
  telemetry,
  solver,
  title,
  subtitle,
  fileNameBase,
}: SolutionTelemetryPanelProps) {
  const resolved = resolveTelemetry(telemetry, solver)
  const [viewMode, setViewMode] = useState<'chart' | 'json'>(resolved.kind === 'raw' ? 'json' : 'chart')
  const [hover, setHover] = useState<HoverState | null>(null)
  const [exportAnchor, setExportAnchor] = useState<null | HTMLElement>(null)
  const [exporting, setExporting] = useState(false)

  const canExportChart = resolved.kind !== 'raw'

  const handleExport = async (format: 'png' | 'svg') => {
    setExportAnchor(null)
    if (!canExportChart) return
    setExporting(true)
    try {
      const built =
        resolved.kind === 'annealing'
          ? buildAnnealingTelemetrySvg(resolved.data, title, subtitle)
          : resolved.kind === 'ga'
            ? buildGaTelemetrySvg(resolved.data, title, subtitle)
            : buildTabuTelemetrySvg(resolved.data, title, subtitle)
      await exportTelemetrySvgOrPng(built, format, fileNameBase)
    } finally {
      setExporting(false)
    }
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      {/* Summary Chips + View Mode + Export */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          {solver && (
            <Chip
              size="small"
              label={`${solver.family}/${solver.subtype}/${solver.version}`}
              sx={{
                fontFamily: 'monospace',
                fontSize: '11.5px',
                backgroundColor: '#f1f3f4',
                color: '#3c4043',
                borderRadius: '4px',
              }}
            />
          )}

          {resolved.kind === 'annealing' && (
            <>
              <Chip size="small" label={`Steps: ${resolved.data.total_steps}`} sx={{ fontFamily: 'monospace', fontSize: '11.5px' }} />
              <Chip size="small" label={`Evals: ${resolved.data.total_evaluations}`} sx={{ fontFamily: 'monospace', fontSize: '11.5px' }} />
              <Chip
                size="small"
                label={`Accepted: ${resolved.data.accepted_moves} (↑${resolved.data.improving_moves} / ↓${resolved.data.worsening_accepted_moves})`}
                sx={{ fontFamily: 'monospace', fontSize: '11.5px', backgroundColor: '#e8f5e9', color: '#2e7d32' }}
              />
              <Chip
                size="small"
                label={`Rejected: ${resolved.data.rejected_moves}`}
                sx={{ fontFamily: 'monospace', fontSize: '11.5px', backgroundColor: '#f1f3f4', color: '#5f6368' }}
              />
              {resolved.data.downsampled && (
                <Chip
                  size="small"
                  label={`Sampled: ${resolved.data.steps.length} pts`}
                  sx={{ fontFamily: 'monospace', fontSize: '11px', backgroundColor: '#fef7e0', color: '#b06000' }}
                />
              )}
            </>
          )}

          {resolved.kind === 'ga' && (
            <>
              <Chip size="small" label={`Generations: ${resolved.data.total_generations}`} sx={{ fontFamily: 'monospace', fontSize: '11.5px' }} />
              <Chip size="small" label={`Evals: ${resolved.data.total_evaluations}`} sx={{ fontFamily: 'monospace', fontSize: '11.5px' }} />
              {resolved.data.downsampled && (
                <Chip
                  size="small"
                  label={`Sampled: ${resolved.data.generations.length} pts`}
                  sx={{ fontFamily: 'monospace', fontSize: '11px', backgroundColor: '#fef7e0', color: '#b06000' }}
                />
              )}
            </>
          )}

          {resolved.kind === 'tabu' && (
            <>
              <Chip size="small" label={`Iterations: ${resolved.data.total_iterations}`} sx={{ fontFamily: 'monospace', fontSize: '11.5px' }} />
              <Chip size="small" label={`Evals: ${resolved.data.total_evaluations}`} sx={{ fontFamily: 'monospace', fontSize: '11.5px' }} />
              <Chip
                size="small"
                label={`Aspiration Overrides: ${resolved.data.aspiration_overrides}`}
                sx={{ fontFamily: 'monospace', fontSize: '11.5px', backgroundColor: '#f3e8fd', color: '#7627bb' }}
              />
              <Chip
                size="small"
                label={`Tabu Blocked: ${resolved.data.tabu_blocked_moves}`}
                sx={{ fontFamily: 'monospace', fontSize: '11.5px', backgroundColor: '#f1f3f4', color: '#5f6368' }}
              />
              {resolved.data.downsampled && (
                <Chip
                  size="small"
                  label={`Sampled: ${resolved.data.iterations.length} pts`}
                  sx={{ fontFamily: 'monospace', fontSize: '11px', backgroundColor: '#fef7e0', color: '#b06000' }}
                />
              )}
            </>
          )}
        </Box>

        <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          {canExportChart && (
            <ToggleButtonGroup
              size="small"
              exclusive
              value={viewMode}
              onChange={(_, next) => {
                if (next) setViewMode(next)
              }}
            >
              <ToggleButton value="chart" sx={{ textTransform: 'none', px: '10px', py: '4px', fontSize: '12px' }}>
                <ShowChartIcon sx={{ fontSize: '16px', mr: '4px' }} />
                Chart
              </ToggleButton>
              <ToggleButton value="json" sx={{ textTransform: 'none', px: '10px', py: '4px', fontSize: '12px' }}>
                <CodeIcon sx={{ fontSize: '16px', mr: '4px' }} />
                JSON
              </ToggleButton>
            </ToggleButtonGroup>
          )}

          {canExportChart && viewMode === 'chart' && (
            <>
              <Button
                size="small"
                variant="outlined"
                disabled={exporting}
                startIcon={exporting ? <CircularProgress size={14} /> : <DownloadIcon fontSize="small" />}
                onClick={(e) => setExportAnchor(e.currentTarget)}
                sx={{
                  textTransform: 'none',
                  fontSize: '12.5px',
                  fontWeight: 500,
                  borderColor: '#dadce0',
                  color: '#3c4043',
                  borderRadius: '6px',
                  '&:hover': { borderColor: '#2e7d32', color: '#2e7d32', backgroundColor: '#f1f8e9' },
                }}
              >
                {exporting ? 'Exporting…' : 'Export'}
              </Button>
              <Menu anchorEl={exportAnchor} open={Boolean(exportAnchor)} onClose={() => setExportAnchor(null)}>
                <MenuItem onClick={() => handleExport('png')} sx={{ fontSize: '13px' }}>
                  Export Chart (PNG · 3× HiDPI)
                </MenuItem>
                <MenuItem onClick={() => handleExport('svg')} sx={{ fontSize: '13px' }}>
                  Export Chart (SVG)
                </MenuItem>
              </Menu>
            </>
          )}
        </Box>
      </Box>

      {/* Chart or JSON View */}
      {viewMode === 'json' || resolved.kind === 'raw' ? (
        <Box
          component="pre"
          sx={{
            m: 0,
            p: '14px 16px',
            borderRadius: '8px',
            border: '1px solid #e0e0e0',
            backgroundColor: '#f8f9fa',
            fontFamily: 'monospace',
            fontSize: '12px',
            maxHeight: '360px',
            overflow: 'auto',
            color: '#202124',
          }}
        >
          {JSON.stringify(telemetry, null, 2)}
        </Box>
      ) : (
        <Box
          sx={{
            position: 'relative',
            p: '14px 16px',
            borderRadius: '8px',
            border: '1px solid #e0e0e0',
            backgroundColor: '#ffffff',
          }}
          onMouseLeave={() => setHover(null)}
        >
          {resolved.kind === 'annealing' && <AnnealingChart tel={resolved.data} onHover={setHover} />}
          {resolved.kind === 'ga' && <GaChart tel={resolved.data} onHover={setHover} />}
          {resolved.kind === 'tabu' && <TabuChart tel={resolved.data} onHover={setHover} />}

          {hover && (
            <Box
              sx={{
                position: 'absolute',
                left: `${Math.min(82, Math.max(18, hover.xPct))}%`,
                top: `${Math.max(8, hover.yPct - 3)}%`,
                transform: 'translate(-50%, -100%)',
                pointerEvents: 'none',
                backgroundColor: 'rgba(32, 33, 36, 0.94)',
                color: '#ffffff',
                px: '10px',
                py: '6px',
                borderRadius: '6px',
                fontSize: '11.5px',
                fontFamily: 'monospace',
                lineHeight: 1.45,
                whiteSpace: 'nowrap',
                boxShadow: '0 4px 12px rgba(0,0,0,0.18)',
                zIndex: 10,
              }}
            >
              {hover.lines.map((line, i) => (
                <div key={i}>{line}</div>
              ))}
            </Box>
          )}
        </Box>
      )}
    </Box>
  )
}

function AnnealingChart({
  tel,
  onHover,
}: {
  tel: AnnealingTelemetry
  onHover: (h: HoverState | null) => void
}) {
  const steps = tel.steps
  if (steps.length === 0) {
    return (
      <Typography sx={{ fontSize: '13px', color: '#5f6368', textAlign: 'center', py: '20px' }}>
        No cooling steps recorded.
      </Typography>
    )
  }

  const padL = 66
  const padR = 24
  const plotW = VIEW_W - padL - padR
  const topY = 18
  const topH = 210
  const botY = topY + topH + 46
  const botH = 110
  const viewH = botY + botH + 38

  const minStep = steps[0].step
  const maxStep = steps[steps.length - 1].step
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

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const svgX = ((e.clientX - rect.left) / rect.width) * VIEW_W
    if (svgX < padL || svgX > padL + plotW) {
      onHover(null)
      return
    }
    const ratio = (svgX - padL) / plotW
    const targetStep = minStep + ratio * stepSpan
    let nearest = steps[0]
    let bestDist = Math.abs(nearest.step - targetStep)
    for (const s of steps) {
      const d = Math.abs(s.step - targetStep)
      if (d < bestDist) {
        bestDist = d
        nearest = s
      }
    }
    onHover({
      xPct: (toX(nearest.step) / VIEW_W) * 100,
      yPct: (toY(nearest.current_makespan_seconds) / viewH) * 100,
      lines: [
        `Step #${nearest.step} · T = ${nearest.temperature.toFixed(3)}`,
        `Current: ${formatSecondsCompact(nearest.current_makespan_seconds)} · Best: ${formatSecondsCompact(nearest.best_makespan_seconds)}`,
        `Acceptance Rate: ${(nearest.acceptance_rate * 100).toFixed(1)}%`,
      ],
    })
  }

  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: '6px', flexWrap: 'wrap', gap: '8px' }}>
        <Typography sx={{ fontSize: '12.5px', fontWeight: 600, color: '#3c4043' }}>
          Simulated Annealing Convergence &amp; Cooling Schedule
        </Typography>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: '12px', fontSize: '11.5px', color: '#5f6368', flexWrap: 'wrap' }}>
          <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <Box sx={{ width: '14px', height: '2px', backgroundColor: '#b06000' }} />
            <span>Current</span>
          </Box>
          <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <Box sx={{ width: '14px', height: '2.5px', backgroundColor: '#2e7d32' }} />
            <span>Best</span>
          </Box>
          <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <Box sx={{ width: '14px', height: '2px', backgroundColor: '#1a73e8' }} />
            <span>Acceptance %</span>
          </Box>
          <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <Box sx={{ width: '14px', height: 0, borderTop: '2px dashed #d93025' }} />
            <span>Temperature</span>
          </Box>
        </Box>
      </Box>

      <svg
        viewBox={`0 0 ${VIEW_W} ${viewH}`}
        style={{ width: '100%', height: 'auto', display: 'block' }}
        onMouseMove={handleMouseMove}
      >
        <rect x={padL} y={topY} width={plotW} height={topH} fill="#fafbfc" stroke="#e0e0e0" rx={4} />
        {yTicks.map((t) => {
          const y = toY(t)
          return (
            <g key={t}>
              <line x1={padL} y1={y} x2={padL + plotW} y2={y} stroke="#eceff1" />
              <text x={padL - 8} y={y + 4} textAnchor="end" fontFamily={MONO} fontSize={10.5} fill="#5f6368">
                {formatSecondsCompact(t)}
              </text>
            </g>
          )
        })}
        {steps.length > 1 && (
          <>
            <polyline fill="none" stroke="#b06000" strokeWidth={1.5} strokeOpacity={0.72} points={curLine} />
            <polyline fill="none" stroke="#2e7d32" strokeWidth={2.4} points={bestLine} />
          </>
        )}

        <text x={padL} y={botY - 10} fontFamily={SANS} fontSize={11.5} fontWeight={600} fill="#3c4043">
          Acceptance Rate &amp; Relative Temperature
        </text>
        <rect x={padL} y={botY} width={plotW} height={botH} fill="#fafbfc" stroke="#e0e0e0" rx={4} />
        {[0, 0.5, 1].map((pct) => {
          const y = botY + botH - pct * botH
          return (
            <g key={pct}>
              <line x1={padL} y1={y} x2={padL + plotW} y2={y} stroke="#eceff1" />
              <text x={padL - 8} y={y + 4} textAnchor="end" fontFamily={MONO} fontSize={10} fill="#5f6368">
                {Math.round(pct * 100)}%
              </text>
            </g>
          )
        })}
        {steps.length > 1 && (
          <>
            <polyline fill="none" stroke="#1a73e8" strokeWidth={1.8} points={accLine} />
            {tempLine && (
              <polyline fill="none" stroke="#d93025" strokeWidth={1.5} strokeDasharray="4 3" points={tempLine} />
            )}
          </>
        )}

        {xTicks.map((idx) => {
          const x = toX(idx)
          return (
            <g key={idx}>
              <line x1={x} y1={botY + botH} x2={x} y2={botY + botH + 5} stroke="#9aa0a6" />
              <text x={x} y={botY + botH + 18} textAnchor="middle" fontFamily={MONO} fontSize={10} fill="#5f6368">
                {idx}
              </text>
            </g>
          )
        })}
        <text x={padL + plotW / 2} y={botY + botH + 34} textAnchor="middle" fontFamily={SANS} fontSize={11} fontWeight={600} fill="#5f6368">
          Cooling Step
        </text>
      </svg>
    </Box>
  )
}

function GaChart({
  tel,
  onHover,
}: {
  tel: GaTelemetry
  onHover: (h: HoverState | null) => void
}) {
  const gens = tel.generations
  if (gens.length === 0) {
    return (
      <Typography sx={{ fontSize: '13px', color: '#5f6368', textAlign: 'center', py: '20px' }}>
        No generations recorded.
      </Typography>
    )
  }

  const padL = 66
  const padR = 24
  const plotW = VIEW_W - padL - padR
  const plotY = 18
  const plotH = 265
  const viewH = plotY + plotH + 40

  const minGen = gens[0].generation
  const maxGen = gens[gens.length - 1].generation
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

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const svgX = ((e.clientX - rect.left) / rect.width) * VIEW_W
    if (svgX < padL || svgX > padL + plotW) {
      onHover(null)
      return
    }
    const targetGen = minGen + ((svgX - padL) / plotW) * genSpan
    let nearest = gens[0]
    let bestDist = Math.abs(nearest.generation - targetGen)
    for (const g of gens) {
      const d = Math.abs(g.generation - targetGen)
      if (d < bestDist) {
        bestDist = d
        nearest = g
      }
    }
    onHover({
      xPct: (toX(nearest.generation) / VIEW_W) * 100,
      yPct: (toY(nearest.best_makespan_seconds) / viewH) * 100,
      lines: [
        `Generation #${nearest.generation}`,
        `Gen Best: ${formatSecondsCompact(nearest.best_makespan_seconds)} · Global Best: ${formatSecondsCompact(nearest.global_best_makespan_seconds)}`,
        `Mean: ${formatSecondsCompact(nearest.mean_makespan_seconds)} · Worst: ${formatSecondsCompact(nearest.worst_makespan_seconds)}`,
      ],
    })
  }

  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: '6px', flexWrap: 'wrap', gap: '8px' }}>
        <Typography sx={{ fontSize: '12.5px', fontWeight: 600, color: '#3c4043' }}>
          Genetic Algorithm Population Convergence
        </Typography>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: '12px', fontSize: '11.5px', color: '#5f6368', flexWrap: 'wrap' }}>
          <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <Box sx={{ width: '14px', height: '2.2px', backgroundColor: '#1a73e8' }} />
            <span>Gen Best</span>
          </Box>
          <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <Box sx={{ width: '14px', height: 0, borderTop: '2px dashed #2e7d32' }} />
            <span>Global Best</span>
          </Box>
          <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <Box sx={{ width: '14px', height: '1.8px', backgroundColor: '#b06000' }} />
            <span>Mean</span>
          </Box>
          <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <Box sx={{ width: '12px', height: '10px', borderRadius: '2px', backgroundColor: 'rgba(26,115,232,0.12)' }} />
            <span>Best–Worst Band</span>
          </Box>
        </Box>
      </Box>

      <svg
        viewBox={`0 0 ${VIEW_W} ${viewH}`}
        style={{ width: '100%', height: 'auto', display: 'block' }}
        onMouseMove={handleMouseMove}
      >
        <rect x={padL} y={plotY} width={plotW} height={plotH} fill="#fafbfc" stroke="#e0e0e0" rx={4} />
        {yTicks.map((t) => {
          const y = toY(t)
          return (
            <g key={t}>
              <line x1={padL} y1={y} x2={padL + plotW} y2={y} stroke="#eceff1" />
              <text x={padL - 8} y={y + 4} textAnchor="end" fontFamily={MONO} fontSize={10.5} fill="#5f6368">
                {formatSecondsCompact(t)}
              </text>
            </g>
          )
        })}
        {bandPolygon && <polygon points={bandPolygon} fill="#1a73e8" fillOpacity={0.1} />}
        {gens.length > 1 && (
          <>
            <polyline fill="none" stroke="#b06000" strokeWidth={1.5} strokeOpacity={0.8} points={meanLine} />
            <polyline fill="none" stroke="#1a73e8" strokeWidth={2.2} points={bestGenLine} />
            <polyline fill="none" stroke="#2e7d32" strokeWidth={2} strokeDasharray="5 3" points={globalBestLine} />
          </>
        )}
        {xTicks.map((idx) => {
          const x = toX(idx)
          return (
            <g key={idx}>
              <line x1={x} y1={plotY + plotH} x2={x} y2={plotY + plotH + 5} stroke="#9aa0a6" />
              <text x={x} y={plotY + plotH + 18} textAnchor="middle" fontFamily={MONO} fontSize={10} fill="#5f6368">
                {idx}
              </text>
            </g>
          )
        })}
        <text x={padL + plotW / 2} y={plotY + plotH + 34} textAnchor="middle" fontFamily={SANS} fontSize={11} fontWeight={600} fill="#5f6368">
          Generation
        </text>
      </svg>
    </Box>
  )
}

function TabuChart({
  tel,
  onHover,
}: {
  tel: TabuTelemetry
  onHover: (h: HoverState | null) => void
}) {
  const iters = tel.iterations
  if (iters.length === 0) {
    return (
      <Typography sx={{ fontSize: '13px', color: '#5f6368', textAlign: 'center', py: '20px' }}>
        No iterations recorded.
      </Typography>
    )
  }

  const padL = 66
  const padR = 24
  const plotW = VIEW_W - padL - padR
  const plotY = 18
  const plotH = 265
  const viewH = plotY + plotH + 40

  const minIter = iters[0].iteration
  const maxIter = iters[iters.length - 1].iteration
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

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const svgX = ((e.clientX - rect.left) / rect.width) * VIEW_W
    if (svgX < padL || svgX > padL + plotW) {
      onHover(null)
      return
    }
    const targetIter = minIter + ((svgX - padL) / plotW) * iterSpan
    let nearest = iters[0]
    let bestDist = Math.abs(nearest.iteration - targetIter)
    for (const it of iters) {
      const d = Math.abs(it.iteration - targetIter)
      if (d < bestDist) {
        bestDist = d
        nearest = it
      }
    }
    onHover({
      xPct: (toX(nearest.iteration) / VIEW_W) * 100,
      yPct: (toY(nearest.current_makespan_seconds) / viewH) * 100,
      lines: [
        `Iteration #${nearest.iteration}${nearest.aspiration_used ? ' ★ Aspiration Override' : ''}`,
        `Current: ${formatSecondsCompact(nearest.current_makespan_seconds)} · Best: ${formatSecondsCompact(nearest.best_makespan_seconds)}`,
        `Active Tabu Entries: ${nearest.active_tabu_count}`,
      ],
    })
  }

  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: '6px', flexWrap: 'wrap', gap: '8px' }}>
        <Typography sx={{ fontSize: '12.5px', fontWeight: 600, color: '#3c4043' }}>
          Tabu Search Convergence
        </Typography>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: '12px', fontSize: '11.5px', color: '#5f6368', flexWrap: 'wrap' }}>
          <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <Box sx={{ width: '14px', height: '1.8px', backgroundColor: '#5f6368' }} />
            <span>Current</span>
          </Box>
          <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <Box sx={{ width: '14px', height: '2.4px', backgroundColor: '#2e7d32' }} />
            <span>Best</span>
          </Box>
          <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <Box sx={{ width: '8px', height: '8px', backgroundColor: '#7627bb', transform: 'rotate(45deg)' }} />
            <span>Aspiration Override</span>
          </Box>
        </Box>
      </Box>

      <svg
        viewBox={`0 0 ${VIEW_W} ${viewH}`}
        style={{ width: '100%', height: 'auto', display: 'block' }}
        onMouseMove={handleMouseMove}
      >
        <rect x={padL} y={plotY} width={plotW} height={plotH} fill="#fafbfc" stroke="#e0e0e0" rx={4} />
        {yTicks.map((t) => {
          const y = toY(t)
          return (
            <g key={t}>
              <line x1={padL} y1={y} x2={padL + plotW} y2={y} stroke="#eceff1" />
              <text x={padL - 8} y={y + 4} textAnchor="end" fontFamily={MONO} fontSize={10.5} fill="#5f6368">
                {formatSecondsCompact(t)}
              </text>
            </g>
          )
        })}
        {iters.length > 1 && (
          <>
            <polyline fill="none" stroke="#5f6368" strokeWidth={1.4} strokeOpacity={0.7} points={curLine} />
            <polyline fill="none" stroke="#2e7d32" strokeWidth={2.4} points={bestLine} />
          </>
        )}
        {iters.map((it) => {
          if (!it.aspiration_used) return null
          const cx = toX(it.iteration)
          const cy = toY(it.current_makespan_seconds)
          return (
            <polygon
              key={it.iteration}
              points={`${cx},${cy - 5} ${cx + 5},${cy} ${cx},${cy + 5} ${cx - 5},${cy}`}
              fill="#7627bb"
              stroke="#ffffff"
              strokeWidth={1}
            />
          )
        })}
        {xTicks.map((idx) => {
          const x = toX(idx)
          return (
            <g key={idx}>
              <line x1={x} y1={plotY + plotH} x2={x} y2={plotY + plotH + 5} stroke="#9aa0a6" />
              <text x={x} y={plotY + plotH + 18} textAnchor="middle" fontFamily={MONO} fontSize={10} fill="#5f6368">
                {idx}
              </text>
            </g>
          )
        })}
        <text x={padL + plotW / 2} y={plotY + plotH + 34} textAnchor="middle" fontFamily={SANS} fontSize={11} fontWeight={600} fill="#5f6368">
          Iteration
        </text>
      </svg>
    </Box>
  )
}
