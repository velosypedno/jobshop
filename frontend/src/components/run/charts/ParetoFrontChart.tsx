import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Box,
  Button,
  Chip,
  CircularProgress,
  IconButton,
  Menu,
  MenuItem,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from '@mui/material'
import CenterFocusStrongIcon from '@mui/icons-material/CenterFocusStrong'
import CropFreeIcon from '@mui/icons-material/CropFree'
import DownloadIcon from '@mui/icons-material/Download'
import PanToolOutlinedIcon from '@mui/icons-material/PanToolOutlined'
import RestartAltIcon from '@mui/icons-material/RestartAlt'
import ZoomInIcon from '@mui/icons-material/ZoomIn'
import ZoomOutIcon from '@mui/icons-material/ZoomOut'
import type { RunSetItem, SolverItem } from '../../../types'
import { formatRuntimeMs } from '../StatusChips'
import {
  computeNiceTicks,
  formatRuntimeCompact,
} from './runSetStatsModel'
import {
  LOG_MIN_RUNTIME_MS,
  PARETO_METRIC_LABELS,
  computeAutoDomain,
  computeLogTicks,
  computeParetoLabelPlacements,
  computeParetoModel,
  computeTopClusterDomain,
  formatMakespanTick,
  type ParetoDomain,
  type ParetoMakespanMetric,
  type ParetoPoint,
  type RuntimeScaleMode,
} from './paretoModel'
import { exportParetoChart, type ParetoExportFormat } from './paretoExport'

interface ParetoFrontChartProps {
  title: string
  subtitle: string
  runSets: RunSetItem[]
  solverById: Record<string, SolverItem>
  metric: ParetoMakespanMetric
  onMetricChange: (metric: ParetoMakespanMetric) => void
}

type DragInteractionMode = 'zoom' | 'pan'

interface BoxSelection {
  x0: number
  y0: number
  x1: number
  y1: number
}

interface PanDragState {
  startSvgX: number
  startSvgY: number
  startDomain: ParetoDomain
}

interface AxisDragState {
  axis: 'x' | 'y'
  startSvgX: number
  startSvgY: number
  startDomain: ParetoDomain
}

const PAD_L = 82
const PAD_R = 24
const PAD_T = 20
const PAD_B = 48

const SANS = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"
const MONO = "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"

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

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v))
}

function zoomSingleAxis(
  domain: ParetoDomain,
  scaleMode: RuntimeScaleMode,
  axis: 'x' | 'y',
  factor: number,
  frac: number,
): ParetoDomain {
  if (axis === 'x') {
    let nextXMin: number
    let nextXMax: number
    if (scaleMode === 'log') {
      const lo = Math.log10(Math.max(LOG_MIN_RUNTIME_MS, domain.xMin))
      const hi = Math.log10(Math.max(LOG_MIN_RUNTIME_MS * 1.05, domain.xMax))
      const span = Math.max(0.05, hi - lo)
      const nextSpan = clamp(span * factor, 0.04, 12)
      const anchor = lo + frac * span
      const nLo = anchor - frac * nextSpan
      const nHi = nLo + nextSpan
      nextXMin = Math.max(LOG_MIN_RUNTIME_MS * 0.5, Math.pow(10, nLo))
      nextXMax = Math.pow(10, nHi)
    } else {
      const span = Math.max(1, domain.xMax - domain.xMin)
      const nextSpan = Math.max(1, span * factor)
      const anchor = domain.xMin + frac * span
      nextXMin = Math.max(0, anchor - frac * nextSpan)
      nextXMax = nextXMin + nextSpan
    }
    return { ...domain, xMin: nextXMin, xMax: nextXMax }
  }

  const ySpan = Math.max(1, domain.yMax - domain.yMin)
  const nextYSpan = Math.max(1, ySpan * factor)
  const yAnchor = domain.yMin + frac * ySpan
  const nextYMin = Math.max(0, yAnchor - frac * nextYSpan)
  const nextYMax = nextYMin + nextYSpan
  return { ...domain, yMin: nextYMin, yMax: nextYMax }
}

function zoomDomainAround(
  domain: ParetoDomain,
  scaleMode: RuntimeScaleMode,
  factor: number,
  xFrac: number,
  yFrac: number,
): ParetoDomain {
  const afterX = zoomSingleAxis(domain, scaleMode, 'x', factor, xFrac)
  return zoomSingleAxis(afterX, scaleMode, 'y', factor, yFrac)
}

export function ParetoFrontChart({
  title,
  subtitle,
  runSets,
  solverById,
  metric,
  onMetricChange,
}: ParetoFrontChartProps) {
  const navigate = useNavigate()
  const clipId = useId().replace(/:/g, '')
  const containerRef = useRef<HTMLDivElement | null>(null)
  const svgRef = useRef<SVGSVGElement | null>(null)
  const didDragRef = useRef(false)

  const [chartWidth, setChartWidth] = useState(960)
  const [scaleMode, setScaleMode] = useState<RuntimeScaleMode>('linear')
  const [hiddenFamilies, setHiddenFamilies] = useState<string[]>([])
  const [zoomDomain, setZoomDomain] = useState<ParetoDomain | null>(null)
  const [dragMode, setDragMode] = useState<DragInteractionMode>('zoom')
  const [boxSel, setBoxSel] = useState<BoxSelection | null>(null)
  const [panDrag, setPanDrag] = useState<PanDragState | null>(null)
  const [axisDrag, setAxisDrag] = useState<AxisDragState | null>(null)
  const [hoveredAxis, setHoveredAxis] = useState<'x' | 'y' | null>(null)
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const [exportAnchor, setExportAnchor] = useState<null | HTMLElement>(null)
  const [exporting, setExporting] = useState(false)

  // Measure actual container CSS pixel width so 1 SVG unit = 1 CSS pixel at any viewport/zoom level
  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const updateSize = () => {
      const w = Math.round(el.clientWidth)
      if (w > 0) setChartWidth(clamp(w, 480, 2600))
    }
    updateSize()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(updateSize)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const viewW = chartWidth
  const viewH = clamp(Math.round(chartWidth * 0.42), 380, 560)
  const plotW = Math.max(200, viewW - PAD_L - PAD_R)
  const plotH = Math.max(200, viewH - PAD_T - PAD_B)

  const model = useMemo(
    () => computeParetoModel(runSets, solverById, metric),
    [runSets, solverById, metric],
  )

  // Keep only hidden families that actually exist in the current model
  const activeHiddenSet = useMemo(() => {
    const valid = new Set(model.families.map((f) => f.family))
    const next = new Set<string>()
    for (const f of hiddenFamilies) {
      if (valid.has(f)) next.add(f)
    }
    // Never allow all families to be hidden simultaneously
    if (next.size >= valid.size && valid.size > 0) {
      return new Set<string>()
    }
    return next
  }, [hiddenFamilies, model.families])

  const visiblePoints = useMemo(() => {
    if (activeHiddenSet.size === 0) return model.points
    return model.points.filter((p) => !activeHiddenSet.has(p.family))
  }, [model.points, activeHiddenSet])

  const autoDomain = useMemo(
    () => computeAutoDomain(visiblePoints, scaleMode),
    [visiblePoints, scaleMode],
  )

  const activeDomain = zoomDomain ?? autoDomain
  const isZoomed = zoomDomain !== null

  const topClusterDomain = useMemo(
    () => computeTopClusterDomain(visiblePoints, scaleMode),
    [visiblePoints, scaleMode],
  )

  const { xTicks, yTicks, toX, toY, fromX, fromY } = useMemo(() => {
    const { xMin, xMax, yMin, yMax } = activeDomain
    const targetXTicks = clamp(Math.round(plotW / 110), 4, 14)
    const targetYTicks = clamp(Math.round(plotH / 62), 4, 10)
    const computedXTicks =
      scaleMode === 'log'
        ? computeLogTicks(xMin, xMax, targetXTicks)
        : computeNiceTicks(xMin, xMax, targetXTicks)
    const computedYTicks = computeNiceTicks(yMin, yMax, targetYTicks)

    const mapX = (ms: number) => {
      if (scaleMode === 'log') {
        const safe = Math.max(LOG_MIN_RUNTIME_MS, ms)
        const lo = Math.log10(Math.max(LOG_MIN_RUNTIME_MS, xMin))
        const hi = Math.log10(Math.max(LOG_MIN_RUNTIME_MS * 1.05, xMax))
        const t = hi > lo ? (Math.log10(safe) - lo) / (hi - lo) : 0.5
        return PAD_L + t * plotW
      }
      const t = xMax > xMin ? (ms - xMin) / (xMax - xMin) : 0.5
      return PAD_L + t * plotW
    }

    const mapY = (sec: number) => {
      const t = yMax > yMin ? (sec - yMin) / (yMax - yMin) : 0.5
      return PAD_T + plotH - t * plotH
    }

    const invX = (svgX: number) => {
      const t = (svgX - PAD_L) / plotW
      if (scaleMode === 'log') {
        const lo = Math.log10(Math.max(LOG_MIN_RUNTIME_MS, xMin))
        const hi = Math.log10(Math.max(LOG_MIN_RUNTIME_MS * 1.05, xMax))
        return Math.pow(10, lo + t * (hi - lo))
      }
      return xMin + t * (xMax - xMin)
    }

    const invY = (svgY: number) => {
      const t = (PAD_T + plotH - svgY) / plotH
      return yMin + t * (yMax - yMin)
    }

    return {
      xTicks: computedXTicks,
      yTicks: computedYTicks,
      toX: mapX,
      toY: mapY,
      fromX: invX,
      fromY: invY,
    }
  }, [activeDomain, scaleMode, plotW, plotH])

  const ySpan = Math.max(1e-6, activeDomain.yMax - activeDomain.yMin)

  const pointCoords = useMemo(() => {
    return visiblePoints.map((point) => ({
      point,
      cx: toX(point.runtimeMs),
      cy: toY(point.makespanSec),
    }))
  }, [visiblePoints, toX, toY])

  const allFrontierCoords = useMemo(() => {
    return model.frontier.map((point) => ({
      point,
      cx: toX(point.runtimeMs),
      cy: toY(point.makespanSec),
    }))
  }, [model.frontier, toX, toY])

  const visibleFrontierCoords = useMemo(() => {
    if (activeHiddenSet.size === 0) return allFrontierCoords
    return allFrontierCoords.filter((c) => !activeHiddenSet.has(c.point.family))
  }, [allFrontierCoords, activeHiddenSet])

  const labelPlacements = useMemo(() => {
    const inView = visibleFrontierCoords.filter(
      (c) =>
        c.cx >= PAD_L &&
        c.cx <= PAD_L + plotW &&
        c.cy >= PAD_T &&
        c.cy <= PAD_T + plotH,
    )
    return computeParetoLabelPlacements(inView, {
      left: PAD_L,
      right: PAD_L + plotW,
      top: PAD_T,
      bottom: PAD_T + plotH,
    })
  }, [visibleFrontierCoords, plotW, plotH])

  const hoveredEntry = useMemo(() => {
    if (!hoveredId || boxSel || panDrag || axisDrag) return null
    return pointCoords.find((c) => c.point.runSetId === hoveredId) ?? null
  }, [hoveredId, boxSel, panDrag, axisDrag, pointCoords])

  const getSvgCoords = useCallback(
    (clientX: number, clientY: number): { x: number; y: number } | null => {
      const svg = svgRef.current
      if (!svg) return null
      const rect = svg.getBoundingClientRect()
      if (rect.width <= 0 || rect.height <= 0) return null
      return {
        x: ((clientX - rect.left) / rect.width) * viewW,
        y: ((clientY - rect.top) / rect.height) * viewH,
      }
    },
    [viewW, viewH],
  )

  // Non-passive wheel listener for smooth cursor-centered zooming (both axes or single axis)
  useEffect(() => {
    const svg = svgRef.current
    if (!svg || model.points.length === 0) return

    const onWheel = (e: WheelEvent) => {
      const pt = getSvgCoords(e.clientX, e.clientY)
      if (!pt) return

      const inPlot =
        pt.x >= PAD_L && pt.x <= PAD_L + plotW && pt.y >= PAD_T && pt.y <= PAD_T + plotH
      const onXAxis = pt.x >= PAD_L && pt.x <= PAD_L + plotW && pt.y > PAD_T + plotH
      const onYAxis = pt.x < PAD_L && pt.y >= PAD_T && pt.y <= PAD_T + plotH

      if (!inPlot && !onXAxis && !onYAxis) return

      e.preventDefault()
      const xFrac = clamp((pt.x - PAD_L) / plotW, 0, 1)
      const yFrac = clamp((PAD_T + plotH - pt.y) / plotH, 0, 1)
      const factor = e.deltaY > 0 ? 1.22 : 1 / 1.22

      if (onXAxis || (inPlot && e.shiftKey)) {
        setZoomDomain((prev) => zoomSingleAxis(prev ?? autoDomain, scaleMode, 'x', factor, xFrac))
      } else if (onYAxis || (inPlot && e.altKey)) {
        setZoomDomain((prev) => zoomSingleAxis(prev ?? autoDomain, scaleMode, 'y', factor, yFrac))
      } else {
        setZoomDomain((prev) => zoomDomainAround(prev ?? autoDomain, scaleMode, factor, xFrac, yFrac))
      }
    }

    svg.addEventListener('wheel', onWheel, { passive: false })
    return () => svg.removeEventListener('wheel', onWheel)
  }, [model.points.length, getSvgCoords, autoDomain, scaleMode, plotW, plotH])

  // Global mousemove/mouseup while stretching an axis so pulling past the axis edge stays smooth
  useEffect(() => {
    if (!axisDrag) return

    const onWinMove = (e: MouseEvent) => {
      const pt = getSvgCoords(e.clientX, e.clientY)
      if (!pt) return
      if (axisDrag.axis === 'x') {
        const deltaPx = pt.x - axisDrag.startSvgX
        const factor = Math.exp(-deltaPx / 180)
        setZoomDomain(zoomSingleAxis(axisDrag.startDomain, scaleMode, 'x', factor, 0))
      } else {
        const deltaPx = axisDrag.startSvgY - pt.y
        const factor = Math.exp(-deltaPx / 150)
        setZoomDomain(zoomSingleAxis(axisDrag.startDomain, scaleMode, 'y', factor, 0))
      }
    }

    const onWinUp = () => {
      setAxisDrag(null)
    }

    window.addEventListener('mousemove', onWinMove)
    window.addEventListener('mouseup', onWinUp)
    return () => {
      window.removeEventListener('mousemove', onWinMove)
      window.removeEventListener('mouseup', onWinUp)
    }
  }, [axisDrag, getSvgCoords, scaleMode])

  const handleMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    if (e.button !== 0) return
    const pt = getSvgCoords(e.clientX, e.clientY)
    if (!pt) return

    // Desmos-style direct drag on X or Y axis strips
    if (pt.x >= PAD_L && pt.x <= PAD_L + plotW && pt.y > PAD_T + plotH) {
      didDragRef.current = true
      setAxisDrag({
        axis: 'x',
        startSvgX: pt.x,
        startSvgY: pt.y,
        startDomain: activeDomain,
      })
      return
    }
    if (pt.x < PAD_L && pt.y >= PAD_T && pt.y <= PAD_T + plotH) {
      didDragRef.current = true
      setAxisDrag({
        axis: 'y',
        startSvgX: pt.x,
        startSvgY: pt.y,
        startDomain: activeDomain,
      })
      return
    }

    if (pt.x < PAD_L || pt.x > PAD_L + plotW || pt.y < PAD_T || pt.y > PAD_T + plotH) {
      return
    }
    didDragRef.current = false
    const usePan = dragMode === 'pan' || e.shiftKey
    if (usePan) {
      setPanDrag({
        startSvgX: pt.x,
        startSvgY: pt.y,
        startDomain: activeDomain,
      })
    } else {
      setBoxSel({ x0: pt.x, y0: pt.y, x1: pt.x, y1: pt.y })
    }
  }

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!boxSel && !panDrag) return
    const pt = getSvgCoords(e.clientX, e.clientY)
    if (!pt) return

    if (boxSel) {
      const clampedX = clamp(pt.x, PAD_L, PAD_L + plotW)
      const clampedY = clamp(pt.y, PAD_T, PAD_T + plotH)
      if (Math.abs(clampedX - boxSel.x0) > 6 || Math.abs(clampedY - boxSel.y0) > 6) {
        didDragRef.current = true
      }
      setBoxSel((prev) => (prev ? { ...prev, x1: clampedX, y1: clampedY } : null))
      return
    }

    if (panDrag) {
      const dxPx = pt.x - panDrag.startSvgX
      const dyPx = pt.y - panDrag.startSvgY
      if (Math.abs(dxPx) > 4 || Math.abs(dyPx) > 4) {
        didDragRef.current = true
      }
      const d = panDrag.startDomain
      const dxFrac = dxPx / plotW
      const dyFrac = dyPx / plotH

      let nextXMin: number
      let nextXMax: number
      if (scaleMode === 'log') {
        const lo = Math.log10(Math.max(LOG_MIN_RUNTIME_MS, d.xMin))
        const hi = Math.log10(Math.max(LOG_MIN_RUNTIME_MS * 1.05, d.xMax))
        const span = hi - lo
        nextXMin = Math.max(LOG_MIN_RUNTIME_MS * 0.5, Math.pow(10, lo - dxFrac * span))
        nextXMax = Math.pow(10, hi - dxFrac * span)
      } else {
        const span = d.xMax - d.xMin
        nextXMin = Math.max(0, d.xMin - dxFrac * span)
        nextXMax = nextXMin + span
      }

      const ySpanStart = d.yMax - d.yMin
      const nextYMin = Math.max(0, d.yMin + dyFrac * ySpanStart)
      const nextYMax = nextYMin + ySpanStart

      setZoomDomain({ xMin: nextXMin, xMax: nextXMax, yMin: nextYMin, yMax: nextYMax })
    }
  }

  const finishDrag = () => {
    if (boxSel) {
      const minX = Math.min(boxSel.x0, boxSel.x1)
      const maxX = Math.max(boxSel.x0, boxSel.x1)
      const minY = Math.min(boxSel.y0, boxSel.y1)
      const maxY = Math.max(boxSel.y0, boxSel.y1)

      if (maxX - minX >= 10 && maxY - minY >= 10) {
        const nextXMin = Math.max(scaleMode === 'log' ? LOG_MIN_RUNTIME_MS * 0.5 : 0, fromX(minX))
        const nextXMax = fromX(maxX)
        const nextYMin = Math.max(0, fromY(maxY))
        const nextYMax = fromY(minY)
        if (nextXMax > nextXMin && nextYMax > nextYMin) {
          setZoomDomain({ xMin: nextXMin, xMax: nextXMax, yMin: nextYMin, yMax: nextYMax })
        }
      }
      setBoxSel(null)
    }
    if (panDrag) {
      setPanDrag(null)
    }
  }

  const handleToggleFamily = (family: string) => {
    setZoomDomain(null)
    setHiddenFamilies((prev) => {
      const next = new Set(prev)
      if (next.has(family)) {
        next.delete(family)
      } else {
        // Prevent hiding the last remaining visible family
        const visibleCount = model.families.filter((f) => !next.has(f.family)).length
        if (visibleCount <= 1) return prev
        next.add(family)
      }
      return Array.from(next)
    })
  }

  const handleResetFamilies = () => {
    setHiddenFamilies([])
    setZoomDomain(null)
  }

  const handleScaleChange = (next: RuntimeScaleMode) => {
    setScaleMode(next)
    setZoomDomain(null)
  }

  const handleMetricChange = (next: ParetoMakespanMetric) => {
    onMetricChange(next)
    setZoomDomain(null)
  }

  const handleZoomStep = (factor: number) => {
    setZoomDomain((prev) => zoomDomainAround(prev ?? autoDomain, scaleMode, factor, 0.5, 0.5))
  }

  const handleFocusTop = () => {
    if (topClusterDomain) {
      setZoomDomain(topClusterDomain)
    }
  }

  const handleExport = async (format: ParetoExportFormat) => {
    setExportAnchor(null)
    if (model.points.length === 0) return
    setExporting(true)
    try {
      await exportParetoChart(format, {
        title,
        subtitle,
        model,
        metric,
        scaleMode,
        domain: activeDomain,
        hiddenFamilies: Array.from(activeHiddenSet),
        isZoomed,
      })
    } finally {
      setExporting(false)
    }
  }

  if (model.points.length === 0) {
    return (
      <Box
        sx={{
          p: '36px 24px',
          borderRadius: '8px',
          border: '1px dashed #dadce0',
          backgroundColor: '#f8f9fa',
          textAlign: 'center',
          color: '#5f6368',
          fontSize: '14px',
        }}
      >
        No completed solver runs yet to plot the Pareto front.
      </Box>
    )
  }

  const staircasePath = buildStaircasePath(allFrontierCoords)
  const polylinePoints = buildPolylinePoints(allFrontierCoords)
  const dominatedCoords = pointCoords.filter((c) => !c.point.isPareto)

  return (
    <Box
      sx={{
        borderRadius: '10px',
        border: '1px solid #e0e0e0',
        backgroundColor: '#ffffff',
        overflow: 'hidden',
      }}
    >
      {/* Top Controls Toolbar */}
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '10px',
          px: '16px',
          py: '10px',
          borderBottom: '1px solid #e0e0e0',
          backgroundColor: '#f8f9fa',
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <Chip
            size="small"
            label={`${model.frontier.length} Pareto-optimal`}
            sx={{
              height: '24px',
              fontSize: '12px',
              fontWeight: 700,
              fontFamily: 'monospace',
              backgroundColor: '#e8f5e9',
              color: '#1b5e20',
              border: '1px solid #2e7d3240',
            }}
          />
          <Chip
            size="small"
            label={`${visiblePoints.length}${visiblePoints.length !== model.points.length ? `/${model.points.length}` : ''} ${model.points.length === 1 ? 'solver' : 'solvers'}`}
            sx={{
              height: '24px',
              fontSize: '11.5px',
              fontFamily: 'monospace',
              backgroundColor: '#ffffff',
              border: '1px solid #dadce0',
              color: '#3c4043',
            }}
          />
          {topClusterDomain && (
            <Tooltip title="Zoom directly into the tight cluster of top-performing solvers">
              <Button
                size="small"
                variant="outlined"
                startIcon={<CenterFocusStrongIcon sx={{ fontSize: '15px !important' }} />}
                onClick={handleFocusTop}
                sx={{
                  textTransform: 'none',
                  fontSize: '12px',
                  fontWeight: 600,
                  py: '2px',
                  px: '10px',
                  borderRadius: '6px',
                  borderColor: '#2e7d3266',
                  color: '#2e7d32',
                  backgroundColor: '#f1f8e9',
                  '&:hover': { borderColor: '#2e7d32', backgroundColor: '#e8f5e9' },
                }}
              >
                Focus Top
              </Button>
            </Tooltip>
          )}
          {isZoomed && (
            <Button
              size="small"
              variant="outlined"
              startIcon={<RestartAltIcon sx={{ fontSize: '15px !important' }} />}
              onClick={() => setZoomDomain(null)}
              sx={{
                textTransform: 'none',
                fontSize: '12px',
                fontWeight: 600,
                py: '2px',
                px: '9px',
                borderRadius: '6px',
                borderColor: '#1a73e866',
                color: '#1a73e8',
                backgroundColor: '#e8f0fe',
                '&:hover': { borderColor: '#1a73e8', backgroundColor: '#d2e3fc' },
              }}
            >
              Reset Zoom
            </Button>
          )}
        </Box>

        <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          {/* Interaction Mode: Box Zoom vs Pan + +/- buttons */}
          <ToggleButtonGroup
            size="small"
            exclusive
            value={dragMode}
            onChange={(_, next: DragInteractionMode | null) => {
              if (next) setDragMode(next)
            }}
            sx={{
              '& .MuiToggleButton-root': {
                textTransform: 'none',
                px: '7px',
                py: '3px',
                color: '#5f6368',
                backgroundColor: '#ffffff',
                '&.Mui-selected': {
                  backgroundColor: '#e8f0fe',
                  color: '#1a73e8',
                  '&:hover': { backgroundColor: '#d2e3fc' },
                },
              },
            }}
          >
            <ToggleButton value="zoom" aria-label="Box zoom mode">
              <Tooltip title="Drag to box-zoom">
                <CropFreeIcon sx={{ fontSize: '16px' }} />
              </Tooltip>
            </ToggleButton>
            <ToggleButton value="pan" aria-label="Pan mode">
              <Tooltip title="Drag to pan (or hold Shift + drag)">
                <PanToolOutlinedIcon sx={{ fontSize: '16px' }} />
              </Tooltip>
            </ToggleButton>
          </ToggleButtonGroup>

          <Box
            sx={{
              display: 'inline-flex',
              alignItems: 'center',
              border: '1px solid #dadce0',
              borderRadius: '6px',
              backgroundColor: '#ffffff',
            }}
          >
            <Tooltip title="Zoom in">
              <IconButton size="small" onClick={() => handleZoomStep(1 / 1.4)} sx={{ p: '4px', color: '#3c4043' }}>
                <ZoomInIcon sx={{ fontSize: '16px' }} />
              </IconButton>
            </Tooltip>
            <Tooltip title="Zoom out">
              <IconButton size="small" onClick={() => handleZoomStep(1.4)} sx={{ p: '4px', color: '#3c4043' }}>
                <ZoomOutIcon sx={{ fontSize: '16px' }} />
              </IconButton>
            </Tooltip>
          </Box>

          {/* Makespan metric selector */}
          <ToggleButtonGroup
            size="small"
            exclusive
            value={metric}
            onChange={(_, next: ParetoMakespanMetric | null) => {
              if (next) handleMetricChange(next)
            }}
            sx={{
              '& .MuiToggleButton-root': {
                textTransform: 'none',
                px: '10px',
                py: '3px',
                fontSize: '12px',
                fontWeight: 500,
                color: '#5f6368',
                backgroundColor: '#ffffff',
                '&.Mui-selected': {
                  backgroundColor: '#e8f5e9',
                  color: '#2e7d32',
                  fontWeight: 600,
                  '&:hover': { backgroundColor: '#dcf0dd' },
                },
              },
            }}
          >
            <ToggleButton value="mean">Mean</ToggleButton>
            <ToggleButton value="median">Median</ToggleButton>
            <ToggleButton value="best">Best</ToggleButton>
          </ToggleButtonGroup>

          {/* Runtime axis scale toggle */}
          <ToggleButtonGroup
            size="small"
            exclusive
            value={scaleMode}
            onChange={(_, next: RuntimeScaleMode | null) => {
              if (next) handleScaleChange(next)
            }}
            sx={{
              '& .MuiToggleButton-root': {
                textTransform: 'none',
                px: '10px',
                py: '3px',
                fontSize: '12px',
                fontWeight: 500,
                color: '#5f6368',
                backgroundColor: '#ffffff',
                '&.Mui-selected': {
                  backgroundColor: '#e8f0fe',
                  color: '#1a73e8',
                  fontWeight: 600,
                  '&:hover': { backgroundColor: '#d2e3fc' },
                },
              },
            }}
          >
            <ToggleButton value="linear">Linear X</ToggleButton>
            <ToggleButton value="log">Log X</ToggleButton>
          </ToggleButtonGroup>

          {/* Export dropdown */}
          <Button
            size="small"
            variant="outlined"
            disabled={exporting}
            startIcon={exporting ? <CircularProgress size={14} /> : <DownloadIcon fontSize="small" />}
            onClick={(e) => setExportAnchor(e.currentTarget)}
            sx={{
              textTransform: 'none',
              fontSize: '12px',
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
              Current View (PNG · 3× HiDPI)
            </MenuItem>
            <MenuItem onClick={() => handleExport('svg')} sx={{ fontSize: '13px' }}>
              Current View (SVG)
            </MenuItem>
          </Menu>
        </Box>
      </Box>

      {/* Interactive Solver Family Legend (toggle visibility + auto-rescale) */}
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '8px',
          px: '16px',
          py: '10px',
          borderBottom: '1px solid #eceff1',
          backgroundColor: '#fafbfc',
        }}
      >
        <Typography sx={{ fontSize: '11.5px', fontWeight: 600, color: '#5f6368', mr: '2px' }}>
          Families:
        </Typography>
        <Chip
          size="small"
          label={`All (${model.points.length})`}
          onClick={handleResetFamilies}
          sx={{
            height: '24px',
            fontSize: '11.5px',
            fontWeight: activeHiddenSet.size === 0 ? 700 : 500,
            cursor: 'pointer',
            backgroundColor: activeHiddenSet.size === 0 ? '#202124' : '#ffffff',
            color: activeHiddenSet.size === 0 ? '#ffffff' : '#5f6368',
            border: '1px solid #dadce0',
            '&:hover': {
              backgroundColor: activeHiddenSet.size === 0 ? '#202124' : '#f1f3f4',
            },
          }}
        />
        {model.families.map((fam) => {
          const isHidden = activeHiddenSet.has(fam.family)
          return (
            <Tooltip
              key={fam.family}
              title={isHidden ? `Show ${fam.label} (rescales axes)` : `Hide ${fam.label} (rescales axes)`}
            >
              <Chip
                size="small"
                onClick={() => handleToggleFamily(fam.family)}
                icon={
                  <Box
                    component="span"
                    sx={{
                      width: '9px',
                      height: '9px',
                      borderRadius: '50%',
                      backgroundColor: isHidden ? '#bdc1c6' : fam.color,
                      ml: '6px !important',
                      flexShrink: 0,
                    }}
                  />
                }
                label={`${fam.label} (${fam.paretoCount > 0 ? `${fam.paretoCount}★ / ` : ''}${fam.totalCount})`}
                sx={{
                  height: '24px',
                  fontSize: '11.5px',
                  fontWeight: isHidden ? 500 : 600,
                  textDecoration: isHidden ? 'line-through' : 'none',
                  cursor: 'pointer',
                  backgroundColor: isHidden ? '#f8f9fa' : '#ffffff',
                  color: isHidden ? '#9aa0a6' : '#3c4043',
                  border: isHidden ? '1px dashed #dadce0' : `1px solid ${fam.color}80`,
                  opacity: isHidden ? 0.65 : 1,
                  transition: 'opacity 0.15s ease, border-color 0.15s ease',
                  '&:hover': {
                    opacity: 1,
                    borderColor: fam.color,
                    backgroundColor: fam.bg,
                  },
                }}
              />
            </Tooltip>
          )
        })}
      </Box>

      {/* Main Interactive SVG Chart */}
      <Box
        ref={containerRef}
        sx={{
          position: 'relative',
          px: { xs: '8px', sm: '14px' },
          pt: '8px',
          pb: '6px',
          userSelect: 'none',
        }}
      >
        <svg
          ref={svgRef}
          viewBox={`0 0 ${viewW} ${viewH}`}
          style={{
            width: '100%',
            height: `${viewH}px`,
            display: 'block',
            cursor:
              axisDrag?.axis === 'x'
                ? 'ew-resize'
                : axisDrag?.axis === 'y'
                  ? 'ns-resize'
                  : panDrag
                    ? 'grabbing'
                    : dragMode === 'pan'
                      ? 'grab'
                      : 'crosshair',
          }}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={finishDrag}
          onMouseLeave={() => {
            setHoveredId(null)
            setHoveredAxis(null)
            finishDrag()
          }}
          onDoubleClick={() => setZoomDomain(null)}
        >
          <defs>
            <clipPath id={`pareto-clip-${clipId}`}>
              <rect x={PAD_L} y={PAD_T} width={plotW} height={plotH} />
            </clipPath>
          </defs>

          {/* Plot background */}
          <rect
            x={PAD_L}
            y={PAD_T}
            width={plotW}
            height={plotH}
            fill="#fcfdfd"
            stroke="#e8eaed"
            strokeWidth={1}
            rx={4}
          />

          {/* Horizontal grid & Y ticks */}
          {yTicks.map((t, i) => {
            const y = toY(t)
            if (y < PAD_T - 2 || y > PAD_T + plotH + 2) return null
            return (
              <g key={`y-${i}`}>
                <line
                  x1={PAD_L}
                  y1={y}
                  x2={PAD_L + plotW}
                  y2={y}
                  stroke="#eceff1"
                  strokeWidth={1}
                />
                <text
                  x={PAD_L - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  fontFamily={MONO}
                  fontSize={10}
                  fill="#5f6368"
                >
                  {formatMakespanTick(t, ySpan)}
                </text>
              </g>
            )
          })}

          {/* Vertical grid & X ticks */}
          {xTicks.map((t, i) => {
            const x = toX(t)
            if (x < PAD_L - 2 || x > PAD_L + plotW + 2) return null
            return (
              <g key={`x-${i}`}>
                <line
                  x1={x}
                  y1={PAD_T}
                  x2={x}
                  y2={PAD_T + plotH}
                  stroke="#eceff1"
                  strokeWidth={1}
                />
                <text
                  x={x}
                  y={PAD_T + plotH + 15}
                  textAnchor="middle"
                  fontFamily={MONO}
                  fontSize={10}
                  fill="#5f6368"
                >
                  {formatRuntimeCompact(t)}
                </text>
              </g>
            )
          })}

          {/* Interactive Desmos-style Y-Axis Stretch Zone */}
          <rect
            x={0}
            y={PAD_T}
            width={PAD_L}
            height={plotH}
            fill={hoveredAxis === 'y' || axisDrag?.axis === 'y' ? 'rgba(46, 125, 50, 0.06)' : 'transparent'}
            rx={4}
            style={{ cursor: 'ns-resize' }}
            onMouseEnter={() => setHoveredAxis('y')}
            onMouseLeave={() => setHoveredAxis((prev) => (prev === 'y' ? null : prev))}
          >
            <title>Drag up/down or scroll to stretch/compress Y-axis (Makespan)</title>
          </rect>

          {/* Interactive Desmos-style X-Axis Stretch Zone */}
          <rect
            x={PAD_L}
            y={PAD_T + plotH}
            width={plotW}
            height={viewH - (PAD_T + plotH)}
            fill={hoveredAxis === 'x' || axisDrag?.axis === 'x' ? 'rgba(46, 125, 50, 0.06)' : 'transparent'}
            rx={4}
            style={{ cursor: 'ew-resize' }}
            onMouseEnter={() => setHoveredAxis('x')}
            onMouseLeave={() => setHoveredAxis((prev) => (prev === 'x' ? null : prev))}
          >
            <title>Drag left/right or scroll to stretch/compress X-axis (Runtime)</title>
          </rect>

          {/* Axes */}
          <line
            x1={PAD_L}
            y1={PAD_T}
            x2={PAD_L}
            y2={PAD_T + plotH}
            stroke={hoveredAxis === 'y' || axisDrag?.axis === 'y' ? '#2e7d32' : '#dadce0'}
            strokeWidth={hoveredAxis === 'y' || axisDrag?.axis === 'y' ? 2.2 : 1.1}
            pointerEvents="none"
          />
          <line
            x1={PAD_L}
            y1={PAD_T + plotH}
            x2={PAD_L + plotW}
            y2={PAD_T + plotH}
            stroke={hoveredAxis === 'x' || axisDrag?.axis === 'x' ? '#2e7d32' : '#dadce0'}
            strokeWidth={hoveredAxis === 'x' || axisDrag?.axis === 'x' ? 2.2 : 1.1}
            pointerEvents="none"
          />

          {/* Axis labels */}
          <text
            x={PAD_L + plotW / 2}
            y={viewH - 8}
            textAnchor="middle"
            fontFamily={SANS}
            fontSize={11}
            fontWeight={600}
            fill={hoveredAxis === 'x' || axisDrag?.axis === 'x' ? '#2e7d32' : '#3c4043'}
            pointerEvents="none"
          >
            Mean Runtime ({scaleMode === 'log' ? 'log scale' : 'linear scale'}) →
          </text>
          <text
            x={16}
            y={PAD_T + plotH / 2}
            textAnchor="middle"
            transform={`rotate(-90 16 ${PAD_T + plotH / 2})`}
            fontFamily={SANS}
            fontSize={11}
            fontWeight={600}
            fill={hoveredAxis === 'y' || axisDrag?.axis === 'y' ? '#2e7d32' : '#3c4043'}
            pointerEvents="none"
          >
            {PARETO_METRIC_LABELS[metric]} →
          </text>

          {/* Clipped Plot Contents */}
          <g clipPath={`url(#pareto-clip-${clipId})`}>
            {/* Bottom-left ideal corner indicator */}
            <text
              x={PAD_L + 10}
              y={PAD_T + plotH - 9}
              fontFamily={SANS}
              fontSize={9.5}
              fontWeight={600}
              fill="#2e7d32"
              opacity={0.7}
              pointerEvents="none"
            >
              ↙ Better (faster &amp; shorter)
            </text>

            {/* Global Pareto Frontier Lines (clipped to viewport) */}
            {allFrontierCoords.length >= 2 && (
              <g pointerEvents="none">
                <path
                  d={staircasePath}
                  fill="none"
                  stroke="#2e7d32"
                  strokeWidth={1.7}
                  strokeLinejoin="round"
                  opacity={0.82}
                />
                <polyline
                  points={polylinePoints}
                  fill="none"
                  stroke="#2e7d32"
                  strokeWidth={1.1}
                  strokeDasharray="4 4"
                  opacity={0.45}
                />
              </g>
            )}

            {/* Hover Crosshairs inside plot */}
            {hoveredEntry && (
              <g pointerEvents="none">
                <line
                  x1={hoveredEntry.cx}
                  y1={PAD_T}
                  x2={hoveredEntry.cx}
                  y2={PAD_T + plotH}
                  stroke={hoveredEntry.point.color}
                  strokeWidth={1.1}
                  strokeDasharray="4 3"
                  opacity={0.65}
                />
                <line
                  x1={PAD_L}
                  y1={hoveredEntry.cy}
                  x2={PAD_L + plotW}
                  y2={hoveredEntry.cy}
                  stroke={hoveredEntry.point.color}
                  strokeWidth={1.1}
                  strokeDasharray="4 3"
                  opacity={0.65}
                />
              </g>
            )}

            {/* Dominated Points */}
            {dominatedCoords.map(({ point, cx, cy }) => {
              const isHovered = hoveredId === point.runSetId && !boxSel && !panDrag && !axisDrag
              return (
                <g
                  key={point.runSetId}
                  style={{ cursor: 'pointer' }}
                  onMouseEnter={() => setHoveredId(point.runSetId)}
                  onClick={(e) => {
                    if (didDragRef.current) return
                    e.stopPropagation()
                    navigate(`/run-sets/${point.runSetId}`)
                  }}
                >
                  {isHovered && (
                    <circle
                      cx={cx}
                      cy={cy}
                      r={8.5}
                      fill={point.color}
                      fillOpacity={0.22}
                      stroke={point.color}
                      strokeWidth={1.3}
                    />
                  )}
                  <circle
                    cx={cx}
                    cy={cy}
                    r={isHovered ? 5.2 : 3.6}
                    fill={point.color}
                    fillOpacity={isHovered ? 1 : 0.8}
                    stroke="#ffffff"
                    strokeWidth={isHovered ? 1.5 : 1}
                  />
                  <circle cx={cx} cy={cy} r={11} fill="transparent" />
                </g>
              )
            })}

            {/* Visible Pareto-Optimal Points (always on top) */}
            {visibleFrontierCoords.map(({ point, cx, cy }) => {
              const isHovered = hoveredId === point.runSetId && !boxSel && !panDrag && !axisDrag
              return (
                <g
                  key={point.runSetId}
                  style={{ cursor: 'pointer' }}
                  onMouseEnter={() => setHoveredId(point.runSetId)}
                  onClick={(e) => {
                    if (didDragRef.current) return
                    e.stopPropagation()
                    navigate(`/run-sets/${point.runSetId}`)
                  }}
                >
                  <circle
                    cx={cx}
                    cy={cy}
                    r={isHovered ? 9.5 : 7.2}
                    fill={point.color}
                    fillOpacity={isHovered ? 0.24 : 0.14}
                    stroke="#2e7d32"
                    strokeWidth={isHovered ? 1.7 : 1.2}
                    strokeOpacity={0.9}
                  />
                  <circle
                    cx={cx}
                    cy={cy}
                    r={isHovered ? 5.8 : 4.6}
                    fill={point.color}
                    fillOpacity={1}
                    stroke="#ffffff"
                    strokeWidth={1.5}
                  />
                  <circle cx={cx} cy={cy} r={12} fill="transparent" />
                </g>
              )
            })}

            {/* Collision-avoiding Labels for Pareto-Optimal Points in viewport */}
            {labelPlacements.map((lbl) => {
              const isHovered = hoveredId === lbl.point.runSetId
              return (
                <text
                  key={`lbl-${lbl.point.runSetId}`}
                  x={lbl.x}
                  y={lbl.y}
                  textAnchor={lbl.anchor}
                  fontFamily={SANS}
                  fontSize={10}
                  fontWeight={isHovered ? 700 : 600}
                  fill={isHovered ? '#1b5e20' : '#202124'}
                  opacity={0.92}
                  pointerEvents="none"
                  style={{
                    paintOrder: 'stroke',
                    stroke: '#ffffff',
                    strokeWidth: 2.6,
                    strokeLinejoin: 'round',
                  }}
                >
                  {lbl.text}
                </text>
              )
            })}

            {/* Box-Zoom Selection Overlay */}
            {boxSel && (
              <rect
                x={Math.min(boxSel.x0, boxSel.x1)}
                y={Math.min(boxSel.y0, boxSel.y1)}
                width={Math.abs(boxSel.x1 - boxSel.x0)}
                height={Math.abs(boxSel.y1 - boxSel.y0)}
                fill="rgba(46, 125, 50, 0.12)"
                stroke="#2e7d32"
                strokeWidth={1.4}
                strokeDasharray="4 3"
                pointerEvents="none"
              />
            )}
          </g>

          {/* Axis Readout Pills on Hover (outside clipPath so always visible) */}
          {hoveredEntry &&
            hoveredEntry.cx >= PAD_L &&
            hoveredEntry.cx <= PAD_L + plotW &&
            hoveredEntry.cy >= PAD_T &&
            hoveredEntry.cy <= PAD_T + plotH && (
              <g pointerEvents="none">
                <rect
                  x={clamp(hoveredEntry.cx - 30, PAD_L, PAD_L + plotW - 60)}
                  y={PAD_T + plotH + 3}
                  width={60}
                  height={16}
                  rx={3}
                  fill="#202124"
                />
                <text
                  x={clamp(hoveredEntry.cx, PAD_L + 30, PAD_L + plotW - 30)}
                  y={PAD_T + plotH + 14}
                  textAnchor="middle"
                  fontFamily={MONO}
                  fontSize={9.5}
                  fontWeight={600}
                  fill="#ffffff"
                >
                  {formatRuntimeCompact(hoveredEntry.point.runtimeMs)}
                </text>
                <rect
                  x={PAD_L - 74}
                  y={clamp(hoveredEntry.cy - 8, PAD_T, PAD_T + plotH - 16)}
                  width={68}
                  height={16}
                  rx={3}
                  fill="#202124"
                />
                <text
                  x={PAD_L - 40}
                  y={clamp(hoveredEntry.cy + 3, PAD_T + 11, PAD_T + plotH - 5)}
                  textAnchor="middle"
                  fontFamily={MONO}
                  fontSize={9.5}
                  fontWeight={600}
                  fill="#ffffff"
                >
                  {formatMakespanTick(hoveredEntry.point.makespanSec, ySpan)}
                </text>
              </g>
            )}
        </svg>

        {/* Rich Hover Tooltip */}
        {hoveredEntry &&
          hoveredEntry.cx >= PAD_L &&
          hoveredEntry.cx <= PAD_L + plotW &&
          hoveredEntry.cy >= PAD_T &&
          hoveredEntry.cy <= PAD_T + plotH && (
            <ParetoTooltip
              point={hoveredEntry.point}
              xPct={(hoveredEntry.cx / viewW) * 100}
              yPct={(hoveredEntry.cy / viewH) * 100}
              metric={metric}
            />
          )}
      </Box>

      {/* Subtle Footer Legend Note */}
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '8px',
          px: '16px',
          py: '8px',
          borderTop: '1px solid #eceff1',
          backgroundColor: '#fafbfc',
          fontSize: '11.5px',
          color: '#5f6368',
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
          <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <Box
              component="span"
              sx={{
                width: '12px',
                height: '12px',
                borderRadius: '50%',
                border: '2px solid #2e7d32',
                backgroundColor: '#e8f5e9',
                display: 'inline-block',
              }}
            />
            <span>Pareto-optimal</span>
          </Box>
          <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <Box
              component="span"
              sx={{
                width: '18px',
                height: '2px',
                backgroundColor: '#2e7d32',
                display: 'inline-block',
              }}
            />
            <span>Pareto frontier</span>
          </Box>
          <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <Box
              component="span"
              sx={{
                width: '18px',
                borderTop: '1.5px dashed #2e7d32',
                display: 'inline-block',
              }}
            />
            <span>Trade-off slope</span>
          </Box>
        </Box>
        <span>
          Drag/scroll axes to stretch X or Y · Drag plot to box-zoom · Shift+drag to pan · Double-click to reset
        </span>
      </Box>
    </Box>
  )
}

function ParetoTooltip({
  point,
  xPct,
  yPct,
  metric,
}: {
  point: ParetoPoint
  xPct: number
  yPct: number
  metric: ParetoMakespanMetric
}) {
  const alignRight = xPct > 62
  const alignBottom = yPct < 36

  return (
    <Box
      sx={{
        position: 'absolute',
        left: `${xPct}%`,
        top: `${yPct}%`,
        transform: `translate(${alignRight ? 'calc(-100% - 14px)' : '14px'}, ${alignBottom ? '12px' : 'calc(-100% - 12px)'})`,
        pointerEvents: 'none',
        zIndex: 20,
        minWidth: '230px',
        maxWidth: '300px',
        p: '10px 12px',
        borderRadius: '8px',
        backgroundColor: 'rgba(32, 33, 36, 0.95)',
        color: '#ffffff',
        boxShadow: '0 6px 20px rgba(0, 0, 0, 0.22)',
        border: point.isPareto ? '1px solid #66bb6a' : '1px solid rgba(255,255,255,0.12)',
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', mb: '6px' }}>
        <Typography sx={{ fontSize: '12.5px', fontWeight: 700, color: '#ffffff', lineHeight: 1.25 }}>
          {point.solverName}
        </Typography>
        <Chip
          size="small"
          label={point.isPareto ? 'Pareto' : 'Dominated'}
          sx={{
            height: '18px',
            fontSize: '10px',
            fontWeight: 700,
            borderRadius: '4px',
            backgroundColor: point.isPareto ? '#2e7d32' : 'rgba(255,255,255,0.14)',
            color: point.isPareto ? '#ffffff' : '#dadce0',
            flexShrink: 0,
          }}
        />
      </Box>

      <Box sx={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', mb: '8px' }}>
        <Box
          component="span"
          sx={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '5px',
            fontSize: '11px',
            fontWeight: 600,
            color: '#e8eaed',
          }}
        >
          <Box
            component="span"
            sx={{
              width: '8px',
              height: '8px',
              borderRadius: '50%',
              backgroundColor: point.color,
            }}
          />
          {point.familyLabel}
        </Box>
        {point.subtype && (
          <Typography
            component="span"
            sx={{
              fontSize: '10.5px',
              fontFamily: 'monospace',
              color: '#bdc1c6',
              px: '5px',
              py: '1px',
              borderRadius: '4px',
              backgroundColor: 'rgba(255,255,255,0.08)',
            }}
          >
            {point.subtype}
          </Typography>
        )}
      </Box>

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: '1fr auto',
          rowGap: '3px',
          columnGap: '12px',
          fontSize: '11.5px',
          fontFamily: 'monospace',
        }}
      >
        <span style={{ color: '#bdc1c6' }}>{PARETO_METRIC_LABELS[metric]}:</span>
        <span style={{ fontWeight: 700, color: '#81c784' }}>
          {point.makespanDisplay}
          {point.gapVsBestPct > 0.005 ? ` (+${point.gapVsBestPct.toFixed(1)}%)` : ' (Best)'}
        </span>

        <span style={{ color: '#bdc1c6' }}>Mean Runtime:</span>
        <span style={{ fontWeight: 600, color: '#ffffff' }}>
          {formatRuntimeMs(Math.round(point.runtimeMs))}
        </span>

        <span style={{ color: '#bdc1c6' }}>Best / Median:</span>
        <span style={{ color: '#e8eaed' }}>
          {point.bestMakespanDisplay} / {point.medianMakespanDisplay}
        </span>

        <span style={{ color: '#bdc1c6' }}>Utilization:</span>
        <span style={{ color: '#e8eaed' }}>{(point.utilization * 100).toFixed(1)}%</span>

        <span style={{ color: '#bdc1c6' }}>Completed Runs:</span>
        <span style={{ color: '#e8eaed' }}>
          {point.completedRuns}/{point.plannedRuns}
        </span>
      </Box>

      <Typography
        sx={{
          mt: '8px',
          pt: '6px',
          borderTop: '1px solid rgba(255,255,255,0.12)',
          fontSize: '10.5px',
          color: '#9aa0a6',
        }}
      >
        Click point to open Run Set →
      </Typography>
    </Box>
  )
}
