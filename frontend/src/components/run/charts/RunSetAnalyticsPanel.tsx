import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Box,
  Button,
  CircularProgress,
  Divider,
  Menu,
  MenuItem,
  Tab,
  Tabs,
  Typography,
} from '@mui/material'
import BarChartIcon from '@mui/icons-material/BarChart'
import DownloadIcon from '@mui/icons-material/Download'
import ScatterPlotIcon from '@mui/icons-material/ScatterPlot'
import ShowChartIcon from '@mui/icons-material/ShowChart'
import type { RunMetricPoint, RunSetStats } from '../../../types'
import {
  computeExtendedStats,
  computeHistogramBins,
  computeKdeCurve,
  computeNiceTicks,
  computeTrajectory,
  formatRuntimeCompact,
  formatSecondsCompact,
  utilizationColor,
  type HistogramBinMode,
} from './runSetStatsModel'
import {
  exportRunSetChart,
  exportRunSetFullReportPng,
  type RunSetChartTab,
} from './runSetChartExport'

interface RunSetAnalyticsPanelProps {
  title: string
  subtitle: string
  stats: RunSetStats
  points: RunMetricPoint[]
  loading?: boolean
  error?: string | null
  onRetry?: () => void
}

interface HoverTooltipState {
  xPct: number
  yPct: number
  lines: string[]
}

const VIEW_W = 920
const SANS = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"
const MONO = "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"

const BIN_OPTIONS: HistogramBinMode[] = ['auto', 10, 20, 30, 50]

export function RunSetAnalyticsPanel({
  title,
  subtitle,
  stats,
  points,
  loading = false,
  error = null,
  onRetry,
}: RunSetAnalyticsPanelProps) {
  const navigate = useNavigate()
  const [tab, setTab] = useState<RunSetChartTab>('distribution')
  const [binMode, setBinMode] = useState<HistogramBinMode>('auto')
  const [hover, setHover] = useState<HoverTooltipState | null>(null)
  const [exportAnchor, setExportAnchor] = useState<null | HTMLElement>(null)
  const [exporting, setExporting] = useState(false)

  const extended = useMemo(() => computeExtendedStats(points), [points])
  const bins = useMemo(
    () => (extended ? computeHistogramBins(points, extended, binMode) : []),
    [points, extended, binMode],
  )
  const kde = useMemo(() => {
    if (!extended || bins.length === 0) return []
    const span = extended.max - extended.min
    if (span <= 0) return []
    return computeKdeCurve(points, extended, span / bins.length, 96)
  }, [points, extended, bins.length])
  const trajectory = useMemo(
    () => (extended ? computeTrajectory(points, extended.bestRunId) : []),
    [points, extended],
  )

  const handleExport = async (kind: 'png' | 'svg' | 'report') => {
    setExportAnchor(null)
    if (!extended) return
    setExporting(true)
    try {
      const ctx = {
        title,
        subtitle,
        stats,
        extended,
        points,
        histogramBins: binMode,
        fileNameBase: title,
      }
      if (kind === 'report') {
        await exportRunSetFullReportPng(ctx)
      } else {
        await exportRunSetChart(tab, kind, ctx)
      }
    } finally {
      setExporting(false)
    }
  }

  if (loading && points.length === 0) {
    return (
      <Box
        sx={{
          p: '32px',
          borderRadius: '8px',
          border: '1px solid #e0e0e0',
          backgroundColor: '#fafbfc',
          display: 'flex',
          justifyContent: 'center',
        }}
      >
        <CircularProgress size={26} sx={{ color: '#2e7d32' }} />
      </Box>
    )
  }

  if (error && points.length === 0) {
    return (
      <Box
        sx={{
          p: '20px 24px',
          borderRadius: '8px',
          border: '1px solid #f5c2c0',
          backgroundColor: '#fce8e6',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          flexWrap: 'wrap',
        }}
      >
        <Typography sx={{ fontSize: '13px', color: '#c5221f' }}>
          Failed to load run metrics for charts: {error}
        </Typography>
        {onRetry && (
          <Button
            size="small"
            variant="outlined"
            onClick={onRetry}
            sx={{
              textTransform: 'none',
              borderColor: '#c5221f',
              color: '#c5221f',
              borderRadius: '6px',
            }}
          >
            Retry
          </Button>
        )}
      </Box>
    )
  }

  if (!extended) {
    return (
      <Box
        sx={{
          p: '24px',
          borderRadius: '8px',
          border: '1px dashed #dadce0',
          backgroundColor: '#f8f9fa',
          textAlign: 'center',
          fontSize: '13px',
          color: '#5f6368',
        }}
      >
        No completed run metrics available yet for charts.
      </Box>
    )
  }

  return (
    <Box
      sx={{
        borderRadius: '8px',
        border: '1px solid #e0e0e0',
        backgroundColor: '#ffffff',
        overflow: 'hidden',
      }}
    >
      {/* Top Toolbar: Tabs + Export Menu */}
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '8px',
          px: '14px',
          borderBottom: '1px solid #e0e0e0',
          backgroundColor: '#f8f9fa',
        }}
      >
        <Tabs
          value={tab}
          onChange={(_, next: RunSetChartTab) => {
            setTab(next)
            setHover(null)
          }}
          sx={{
            minHeight: '42px',
            '& .MuiTabs-indicator': { backgroundColor: '#2e7d32' },
            '& .MuiTab-root': {
              minHeight: '42px',
              py: '6px',
              textTransform: 'none',
              fontSize: '13px',
              fontWeight: 600,
              color: '#5f6368',
              '&.Mui-selected': { color: '#2e7d32' },
            },
          }}
        >
          <Tab
            value="distribution"
            icon={<BarChartIcon sx={{ fontSize: '17px' }} />}
            iconPosition="start"
            label="Distribution"
          />
          <Tab
            value="trajectory"
            icon={<ShowChartIcon sx={{ fontSize: '17px' }} />}
            iconPosition="start"
            label="Per-Run Trajectory"
          />
          <Tab
            value="scatter"
            icon={<ScatterPlotIcon sx={{ fontSize: '17px' }} />}
            iconPosition="start"
            label="Makespan vs Runtime"
          />
        </Tabs>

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
            backgroundColor: '#ffffff',
            borderRadius: '6px',
            '&:hover': { borderColor: '#2e7d32', color: '#2e7d32', backgroundColor: '#f1f8e9' },
          }}
        >
          {exporting ? 'Exporting…' : 'Export'}
        </Button>

        <Menu
          anchorEl={exportAnchor}
          open={Boolean(exportAnchor)}
          onClose={() => setExportAnchor(null)}
        >
          <MenuItem onClick={() => handleExport('png')} sx={{ fontSize: '13px' }}>
            Current Chart (PNG · 3× HiDPI)
          </MenuItem>
          <MenuItem onClick={() => handleExport('svg')} sx={{ fontSize: '13px' }}>
            Current Chart (SVG)
          </MenuItem>
          <Divider />
          <MenuItem onClick={() => handleExport('report')} sx={{ fontSize: '13px', fontWeight: 600, color: '#2e7d32' }}>
            Full Report — All 3 Charts (PNG)
          </MenuItem>
        </Menu>
      </Box>

      {/* Compact Extended Statistical Strip: StdDev, Median, Mean */}
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px',
          px: '18px',
          py: '10px',
          borderBottom: '1px solid #eceff1',
          backgroundColor: '#fafbfc',
          fontSize: '12px',
          color: '#5f6368',
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap', fontFamily: 'monospace' }}>
          <span>
            <strong style={{ color: '#3c4043' }}>StdDev:</strong> {formatSecondsCompact(extended.stdDev)}
          </span>
          <span>
            <strong style={{ color: '#1a73e8' }}>Median:</strong> {formatSecondsCompact(extended.median)}
          </span>
          <span>
            <strong style={{ color: '#b06000' }}>Mean:</strong> {formatSecondsCompact(extended.mean)}
          </span>
        </Box>
        <Typography sx={{ fontSize: '11.5px', color: '#80868b' }}>
          {extended.count} completed {extended.count === 1 ? 'run' : 'runs'} · click any point to inspect
        </Typography>
      </Box>

      {/* Interactive Chart Canvas */}
      <Box sx={{ position: 'relative', p: '16px 18px 14px' }} onMouseLeave={() => setHover(null)}>
        {tab === 'distribution' && (
          <DistributionSvg
            extended={extended}
            bins={bins}
            kde={kde}
            binMode={binMode}
            onBinModeChange={setBinMode}
            onHover={setHover}
          />
        )}
        {tab === 'trajectory' && (
          <TrajectorySvg
            extended={extended}
            trajectory={trajectory}
            onHover={setHover}
            onOpenRun={(runId) => navigate(`/runs/${runId}`)}
          />
        )}
        {tab === 'scatter' && (
          <ScatterSvg
            extended={extended}
            points={points}
            onHover={setHover}
            onOpenRun={(runId) => navigate(`/runs/${runId}`)}
          />
        )}

        {/* Single shared lightweight floating hover tooltip */}
        {hover && (
          <Box
            sx={{
              position: 'absolute',
              left: `${Math.min(82, Math.max(18, hover.xPct))}%`,
              top: `${Math.max(6, hover.yPct - 4)}%`,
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
    </Box>
  )
}

function DistributionSvg({
  extended,
  bins,
  kde,
  binMode,
  onBinModeChange,
  onHover,
}: {
  extended: NonNullable<ReturnType<typeof computeExtendedStats>>
  bins: ReturnType<typeof computeHistogramBins>
  kde: ReturnType<typeof computeKdeCurve>
  binMode: HistogramBinMode
  onBinModeChange: (next: HistogramBinMode) => void
  onHover: (state: HoverTooltipState | null) => void
}) {
  const padL = 56
  const padR = 24
  const plotW = VIEW_W - padL - padR
  const histTop = 18
  const histH = 276
  const viewH = histTop + histH + 40

  const minVal = extended.min
  const maxVal = extended.max
  const span = maxVal - minVal
  const toX = (val: number) =>
    span <= 0 ? padL + plotW / 2 : padL + ((val - minVal) / span) * plotW

  const maxBar = Math.max(1, ...bins.map((b) => b.count))
  const maxKde = kde.reduce((acc, p) => Math.max(acc, p.yCount), 0)
  const yMax = Math.max(maxBar, Math.ceil(maxKde * 1.06))
  const toY = (val: number) => histTop + histH - (val / yMax) * (histH - 18)

  const yTicks = computeNiceTicks(0, yMax, 5).filter((t) => Number.isInteger(t) || t === yMax)
  const xTicks = computeNiceTicks(minVal, maxVal, 9)
  const singleBarW = bins.length > 0 ? plotW / bins.length : plotW
  const barGap = singleBarW > 14 ? 2 : 1
  const medianX = toX(extended.median)
  const meanX = toX(extended.mean)
  const kdePath =
    kde.length > 1
      ? kde
          .map((pt, idx) => `${idx === 0 ? 'M' : 'L'}${toX(pt.x).toFixed(1)},${toY(pt.yCount).toFixed(1)}`)
          .join(' ')
      : ''

  return (
    <Box>
      <Box
        sx={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          mb: '10px',
          flexWrap: 'wrap',
          gap: '10px',
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <Typography sx={{ fontSize: '12.5px', fontWeight: 600, color: '#3c4043' }}>
            Makespan Distribution ({bins.length} bins)
          </Typography>

          {/* Compact Bins selector */}
          <Box
            sx={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '2px',
              p: '2px',
              borderRadius: '6px',
              backgroundColor: '#f1f3f4',
              border: '1px solid #e0e0e0',
            }}
          >
            <Typography sx={{ fontSize: '11px', color: '#5f6368', px: '6px', fontWeight: 500 }}>
              Bins:
            </Typography>
            {BIN_OPTIONS.map((opt) => {
              const selected = binMode === opt
              return (
                <Box
                  key={String(opt)}
                  component="button"
                  type="button"
                  onClick={() => onBinModeChange(opt)}
                  sx={{
                    border: 'none',
                    borderRadius: '4px',
                    px: '7px',
                    py: '2px',
                    fontSize: '11px',
                    fontFamily: opt === 'auto' ? 'inherit' : 'monospace',
                    fontWeight: selected ? 600 : 500,
                    cursor: 'pointer',
                    backgroundColor: selected ? '#ffffff' : 'transparent',
                    color: selected ? '#2e7d32' : '#5f6368',
                    boxShadow: selected ? '0 1px 2px rgba(0,0,0,0.12)' : 'none',
                    '&:hover': { color: '#202124' },
                  }}
                >
                  {opt === 'auto' ? 'Auto' : opt}
                </Box>
              )
            })}
          </Box>
        </Box>

        <Box sx={{ display: 'flex', alignItems: 'center', gap: '12px', fontSize: '11.5px', color: '#5f6368', flexWrap: 'wrap' }}>
          <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <Box sx={{ width: '10px', height: '10px', borderRadius: '2px', backgroundColor: '#2e7d32' }} />
            <span>Best bin</span>
          </Box>
          <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <Box sx={{ width: '10px', height: '10px', borderRadius: '2px', backgroundColor: '#64b5f6' }} />
            <span>Runs</span>
          </Box>
          <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <Box sx={{ width: '14px', height: '2.2px', backgroundColor: '#0d47a1' }} />
            <span>KDE</span>
          </Box>
          <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <Box sx={{ width: '2.5px', height: '12px', backgroundColor: '#1a73e8' }} />
            <span>Median</span>
          </Box>
          <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <Box sx={{ width: '2px', height: '12px', borderLeft: '2px dashed #b06000' }} />
            <span>Mean</span>
          </Box>
        </Box>
      </Box>

      <svg
        viewBox={`0 0 ${VIEW_W} ${viewH}`}
        style={{ width: '100%', height: 'auto', display: 'block' }}
      >
        <rect x={padL} y={histTop} width={plotW} height={histH} fill="#fafbfc" stroke="#e0e0e0" rx={4} />

        {/* Horizontal grid + Y ticks */}
        {yTicks.map((t) => {
          const y = toY(t)
          return (
            <g key={t}>
              <line x1={padL} y1={y} x2={padL + plotW} y2={y} stroke="#eceff1" />
              <text x={padL - 8} y={y + 4} textAnchor="end" fontFamily={MONO} fontSize={10.5} fill="#5f6368">
                {t}
              </text>
            </g>
          )
        })}

        {/* Vertical grid + X ticks */}
        {xTicks.map((t) => {
          const x = toX(t)
          return (
            <g key={t}>
              <line x1={x} y1={histTop} x2={x} y2={histTop + histH} stroke="#f1f3f4" />
              <line x1={x} y1={histTop + histH} x2={x} y2={histTop + histH + 5} stroke="#9aa0a6" />
              <text x={x} y={histTop + histH + 18} textAnchor="middle" fontFamily={MONO} fontSize={10} fill="#5f6368">
                {formatSecondsCompact(t)}
              </text>
            </g>
          )
        })}

        <text
          x={14}
          y={histTop + histH / 2}
          transform={`rotate(-90 14 ${histTop + histH / 2})`}
          textAnchor="middle"
          fontFamily={SANS}
          fontSize={11}
          fontWeight={600}
          fill="#5f6368"
        >
          Runs
        </text>

        <text
          x={padL + plotW / 2}
          y={histTop + histH + 34}
          textAnchor="middle"
          fontFamily={SANS}
          fontSize={11}
          fontWeight={600}
          fill="#5f6368"
        >
          Makespan
        </text>

        {/* Histogram bars */}
        {bins.map((bin) => {
          const bx = padL + bin.index * singleBarW + barGap / 2
          const bw = Math.max(2, singleBarW - barGap)
          const by = toY(bin.count)
          const bh = Math.max(0, histTop + histH - by)
          return (
            <g
              key={bin.index}
              style={{ cursor: 'default' }}
              onMouseEnter={() =>
                onHover({
                  xPct: ((bx + bw / 2) / VIEW_W) * 100,
                  yPct: (Math.min(by, histTop + histH - 24) / viewH) * 100,
                  lines: [
                    `Range: ${formatSecondsCompact(bin.start)} – ${formatSecondsCompact(bin.end)}`,
                    `Runs: ${bin.count} (${bin.pct.toFixed(1)}% · cum ${bin.cumulativePct.toFixed(1)}%)`,
                    ...(bin.containsBest ? ['★ Contains Best Run'] : []),
                  ],
                })
              }
            >
              {/* Invisible full-height hit strip so empty or short bins still respond smoothly */}
              <rect x={bx} y={histTop} width={bw} height={histH} fill="transparent" />
              <rect
                x={bx}
                y={by}
                width={bw}
                height={bh}
                rx={1.5}
                fill={bin.containsBest ? '#2e7d32' : '#64b5f6'}
                fillOpacity={0.78}
                stroke={bin.containsBest ? '#1b5e20' : '#1e88e5'}
                strokeWidth={singleBarW > 12 ? 1 : 0.6}
              />
              {bin.count > 0 && bw >= 18 && (
                <text
                  x={bx + bw / 2}
                  y={by - 4}
                  textAnchor="middle"
                  fontFamily={MONO}
                  fontSize={9.5}
                  fill="#3c4043"
                >
                  {bin.count}
                </text>
              )}
            </g>
          )
        })}

        {/* Smooth KDE density curve */}
        {kdePath && (
          <path
            d={kdePath}
            fill="none"
            stroke="#0d47a1"
            strokeWidth={2.2}
            strokeLinejoin="round"
            strokeLinecap="round"
            style={{ pointerEvents: 'none' }}
          />
        )}

        {/* Median & Mean reference lines */}
        <line
          x1={medianX}
          y1={histTop}
          x2={medianX}
          y2={histTop + histH}
          stroke="#1a73e8"
          strokeWidth={2}
          style={{ pointerEvents: 'none' }}
        />
        <line
          x1={meanX}
          y1={histTop}
          x2={meanX}
          y2={histTop + histH}
          stroke="#b06000"
          strokeWidth={2}
          strokeDasharray="4 3"
          style={{ pointerEvents: 'none' }}
        />
      </svg>
    </Box>
  )
}

function TrajectorySvg({
  extended,
  trajectory,
  onHover,
  onOpenRun,
}: {
  extended: NonNullable<ReturnType<typeof computeExtendedStats>>
  trajectory: ReturnType<typeof computeTrajectory>
  onHover: (state: HoverTooltipState | null) => void
  onOpenRun: (runId: string) => void
}) {
  const padL = 64
  const padR = 24
  const plotW = VIEW_W - padL - padR
  const plotTop = 20
  const plotH = 245
  const viewH = plotTop + plotH + 42

  const minY = extended.min
  const maxY = extended.max
  const padY = maxY > minY ? (maxY - minY) * 0.08 : Math.max(1, minY * 0.05)
  const yLo = Math.max(0, minY - padY)
  const yHi = maxY + padY
  const ySpan = yHi - yLo || 1

  const minIdx = trajectory[0]?.runIndex ?? 1
  const maxIdx = trajectory[trajectory.length - 1]?.runIndex ?? 1
  const idxSpan = Math.max(1, maxIdx - minIdx)

  const toX = (idx: number) =>
    trajectory.length <= 1 ? padL + plotW / 2 : padL + ((idx - minIdx) / idxSpan) * plotW
  const toY = (sec: number) => plotTop + plotH - ((sec - yLo) / ySpan) * plotH

  const yTicks = computeNiceTicks(yLo, yHi, 5)
  const xTicks = computeNiceTicks(minIdx, maxIdx, Math.min(8, Math.max(2, trajectory.length - 1)))
    .map((v) => Math.round(v))
    .filter((v, i, arr) => arr.indexOf(v) === i)

  const rawPoints = trajectory.map((p) => `${toX(p.runIndex).toFixed(1)},${toY(p.makespanSec).toFixed(1)}`).join(' ')
  const bestPoints = trajectory.map((p) => `${toX(p.runIndex).toFixed(1)},${toY(p.runningBestSec).toFixed(1)}`).join(' ')
  const medY = toY(extended.median)

  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: '6px', flexWrap: 'wrap', gap: '8px' }}>
        <Typography sx={{ fontSize: '12.5px', fontWeight: 600, color: '#3c4043' }}>
          Per-Run Makespan &amp; Running Best
        </Typography>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: '14px', fontSize: '11.5px', color: '#5f6368', flexWrap: 'wrap' }}>
          <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <Box sx={{ width: '9px', height: '9px', borderRadius: '50%', backgroundColor: '#5f6368' }} />
            <span>Run makespan</span>
          </Box>
          <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <Box sx={{ width: '16px', height: '2.5px', backgroundColor: '#2e7d32' }} />
            <span>Running best</span>
          </Box>
          <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <Box sx={{ width: '16px', height: 0, borderTop: '2px dashed #1a73e8' }} />
            <span>Median</span>
          </Box>
        </Box>
      </Box>

      <svg viewBox={`0 0 ${VIEW_W} ${viewH}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
        <rect x={padL} y={plotTop} width={plotW} height={plotH} fill="#fafbfc" stroke="#e0e0e0" rx={4} />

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

        <line x1={padL} y1={medY} x2={padL + plotW} y2={medY} stroke="#1a73e8" strokeWidth={1.5} strokeDasharray="5 4" />

        {trajectory.length > 1 && (
          <>
            <polyline fill="none" stroke="#9aa0a6" strokeWidth={1.4} strokeOpacity={0.7} points={rawPoints} />
            <polyline fill="none" stroke="#2e7d32" strokeWidth={2.4} points={bestPoints} />
          </>
        )}

        {trajectory.map((pt) => {
          const cx = toX(pt.runIndex)
          const cy = toY(pt.makespanSec)
          const r = pt.isBest ? 6 : trajectory.length > 60 ? 3.5 : 4.5
          return (
            <circle
              key={pt.runId}
              cx={cx}
              cy={cy}
              r={r}
              fill={pt.isBest ? '#2e7d32' : '#5f6368'}
              stroke="#ffffff"
              strokeWidth={1.2}
              style={{ cursor: 'pointer' }}
              onClick={() => onOpenRun(pt.runId)}
              onMouseEnter={() =>
                onHover({
                  xPct: (cx / VIEW_W) * 100,
                  yPct: (cy / viewH) * 100,
                  lines: [
                    `Run #${pt.runIndex}${pt.isBest ? ' ★ Best' : ''}`,
                    `Makespan: ${formatSecondsCompact(pt.makespanSec)}`,
                    `Running Best: ${formatSecondsCompact(pt.runningBestSec)}`,
                    `Util: ${(pt.utilization * 100).toFixed(1)}% · Runtime: ${formatRuntimeCompact(pt.runtimeMs)}`,
                  ],
                })
              }
            />
          )
        })}

        {xTicks.map((idx) => {
          const x = toX(idx)
          return (
            <g key={idx}>
              <line x1={x} y1={plotTop + plotH} x2={x} y2={plotTop + plotH + 5} stroke="#9aa0a6" />
              <text x={x} y={plotTop + plotH + 18} textAnchor="middle" fontFamily={MONO} fontSize={10.5} fill="#5f6368">
                #{idx}
              </text>
            </g>
          )
        })}

        <text
          x={padL + plotW / 2}
          y={plotTop + plotH + 36}
          textAnchor="middle"
          fontFamily={SANS}
          fontSize={11}
          fontWeight={600}
          fill="#5f6368"
        >
          Run Index
        </text>
      </svg>
    </Box>
  )
}

function ScatterSvg({
  extended,
  points,
  onHover,
  onOpenRun,
}: {
  extended: NonNullable<ReturnType<typeof computeExtendedStats>>
  points: RunMetricPoint[]
  onHover: (state: HoverTooltipState | null) => void
  onOpenRun: (runId: string) => void
}) {
  const padL = 64
  const padR = 24
  const plotW = VIEW_W - padL - padR
  const plotTop = 20
  const plotH = 245
  const viewH = plotTop + plotH + 42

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
  const meanX = toX(extended.meanRuntimeMs)
  const meanY = toY(extended.mean)

  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: '6px', flexWrap: 'wrap', gap: '8px' }}>
        <Typography sx={{ fontSize: '12.5px', fontWeight: 600, color: '#3c4043' }}>
          Makespan vs Solver Runtime (Colored by Utilization)
        </Typography>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: '12px', fontSize: '11.5px', color: '#5f6368', flexWrap: 'wrap' }}>
          {[
            { color: '#b06000', label: '<45%' },
            { color: '#1a73e8', label: '45–65%' },
            { color: '#00897b', label: '65–80%' },
            { color: '#2e7d32', label: '≥80% Util' },
          ].map((item) => (
            <Box key={item.label} sx={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
              <Box sx={{ width: '9px', height: '9px', borderRadius: '50%', backgroundColor: item.color }} />
              <span>{item.label}</span>
            </Box>
          ))}
        </Box>
      </Box>

      <svg viewBox={`0 0 ${VIEW_W} ${viewH}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
        <rect x={padL} y={plotTop} width={plotW} height={plotH} fill="#fafbfc" stroke="#e0e0e0" rx={4} />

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

        {xTicks.map((t) => {
          const x = toX(t)
          return (
            <g key={t}>
              <line x1={x} y1={plotTop} x2={x} y2={plotTop + plotH} stroke="#eceff1" />
              <text x={x} y={plotTop + plotH + 18} textAnchor="middle" fontFamily={MONO} fontSize={10.5} fill="#5f6368">
                {formatRuntimeCompact(t)}
              </text>
            </g>
          )
        })}

        <line
          x1={meanX}
          y1={plotTop}
          x2={meanX}
          y2={plotTop + plotH}
          stroke="#b06000"
          strokeWidth={1.2}
          strokeDasharray="4 3"
          strokeOpacity={0.7}
        />
        <line
          x1={padL}
          y1={meanY}
          x2={padL + plotW}
          y2={meanY}
          stroke="#b06000"
          strokeWidth={1.2}
          strokeDasharray="4 3"
          strokeOpacity={0.7}
        />

        {points.map((pt) => {
          const cx = toX(pt.runtime_ms)
          const cy = toY(pt.makespan_seconds)
          const isBest = pt.run_id === extended.bestRunId
          return (
            <circle
              key={pt.run_id}
              cx={cx}
              cy={cy}
              r={isBest ? 6.5 : 4.8}
              fill={utilizationColor(pt.utilization)}
              fillOpacity={0.85}
              stroke={isBest ? '#202124' : '#ffffff'}
              strokeWidth={isBest ? 2 : 1}
              style={{ cursor: 'pointer' }}
              onClick={() => onOpenRun(pt.run_id)}
              onMouseEnter={() =>
                onHover({
                  xPct: (cx / VIEW_W) * 100,
                  yPct: (cy / viewH) * 100,
                  lines: [
                    `Run #${pt.run_index}${isBest ? ' ★ Best' : ''}`,
                    `Makespan: ${formatSecondsCompact(pt.makespan_seconds)}`,
                    `Runtime: ${formatRuntimeCompact(pt.runtime_ms)}`,
                    `Utilization: ${(pt.utilization * 100).toFixed(1)}%`,
                  ],
                })
              }
            />
          )
        })}

        <text
          x={padL + plotW / 2}
          y={plotTop + plotH + 36}
          textAnchor="middle"
          fontFamily={SANS}
          fontSize={11}
          fontWeight={600}
          fill="#5f6368"
        >
          Solver Runtime
        </text>
      </svg>
    </Box>
  )
}
