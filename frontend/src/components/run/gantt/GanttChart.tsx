import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Box,
  Button,
  Chip,
  CircularProgress,
  FormControlLabel,
  IconButton,
  Menu,
  MenuItem,
  Switch,
  Tooltip,
  Typography,
} from '@mui/material'
import DownloadIcon from '@mui/icons-material/Download'
import FitScreenIcon from '@mui/icons-material/FitScreen'
import FullscreenIcon from '@mui/icons-material/Fullscreen'
import FullscreenExitIcon from '@mui/icons-material/FullscreenExit'
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown'
import ZoomInIcon from '@mui/icons-material/ZoomIn'
import ZoomOutIcon from '@mui/icons-material/ZoomOut'
import type { ProblemData, SolutionItem } from '../../../types'
import { useToast } from '../../common/ToastContext'
import { formatSecondsDisplay } from '../StatusChips'
import { exportGanttImage, type GanttExportFormat } from './ganttExport'
import { GanttJobTemplatePanel } from './GanttJobTemplatePanel'
import { GanttLegend } from './GanttLegend'
import {
  buildGanttData,
  computeDefaultZoom,
  computeTimeAxis,
  formatHoursDecimal,
  formatOffsetTime,
  type GanttOpBlock,
} from './ganttModel'
import { GanttTooltip } from './GanttTooltip'

interface GanttChartProps {
  solution: SolutionItem
  problemData?: ProblemData | null
  title?: string
  fileNameBase?: string
}

const LEFT_COL_WIDTH = 224
const TOP_AXIS_HEIGHT = 44
const BOTTOM_AXIS_HEIGHT = 50
const ROW_HEIGHT = 58
const BLOCK_PAD_Y = 7
const BLOCK_HEIGHT = ROW_HEIGHT - BLOCK_PAD_Y * 2
const TIMELINE_PAD_RIGHT = 52
const MIN_ZOOM = 1
const MAX_ZOOM = 8

interface HoveredBlockState {
  op: GanttOpBlock
  x: number
  y: number
}

interface CrosshairState {
  xPx: number
  seconds: number
}

export function GanttChart({
  solution,
  problemData,
  title = 'Solution Schedule — Gantt Chart',
  fileNameBase,
}: GanttChartProps) {
  const { showToast } = useToast()

  const scrollContainerRef = useRef<HTMLDivElement | null>(null)
  const [containerWidth, setContainerWidth] = useState<number>(960)
  const [userZoom, setUserZoom] = useState<number | null>(null)
  const [showDependencies, setShowDependencies] = useState<boolean>(false)
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false)

  const [hoveredBlock, setHoveredBlock] = useState<HoveredBlockState | null>(null)
  const [hoveredLegendJobId, setHoveredLegendJobId] = useState<number | null>(null)
  const [pinnedJobId, setPinnedJobId] = useState<number | null>(null)
  const [crosshair, setCrosshair] = useState<CrosshairState | null>(null)

  const [exportAnchorEl, setExportAnchorEl] = useState<HTMLElement | null>(null)
  const [exporting, setExporting] = useState<boolean>(false)

  const data = useMemo(() => buildGanttData(solution, problemData), [solution, problemData])

  // Track viewport width for responsive Fit-to-Width & default zoom calculations.
  // Debounce ResizeObserver so animated layout shifts (e.g. sidebar toggle) do not
  // trigger per-frame React re-renders of the entire Gantt chart.
  useEffect(() => {
    const el = scrollContainerRef.current
    if (!el) return
    let timerId: number | null = null
    const applyWidth = () => {
      const next = el.clientWidth
      if (next > 0) {
        setContainerWidth((prev) => (prev === next ? prev : next))
      }
    }
    applyWidth()
    const observer = new ResizeObserver(() => {
      if (timerId !== null) window.clearTimeout(timerId)
      timerId = window.setTimeout(() => {
        timerId = null
        applyWidth()
      }, 220)
    })
    observer.observe(el)
    return () => {
      if (timerId !== null) window.clearTimeout(timerId)
      observer.disconnect()
    }
  }, [isFullscreen])

  // Close fullscreen on Escape & lock background scroll while fullscreen
  useEffect(() => {
    if (!isFullscreen) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullscreen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [isFullscreen])

  const hoveredJobId = hoveredBlock?.op.jobId ?? hoveredLegendJobId
  const hoverSource: 'chart' | 'legend' | null =
    hoveredBlock !== null ? 'chart' : hoveredLegendJobId !== null ? 'legend' : null
  const activeJobId = hoveredJobId ?? pinnedJobId

  const baseTimelineWidth = Math.max(420, containerWidth - LEFT_COL_WIDTH - TIMELINE_PAD_RIGHT - 4)
  const autoZoom = useMemo(
    () => computeDefaultZoom(data, baseTimelineWidth),
    [data, baseTimelineWidth],
  )
  const effectiveZoom = userZoom ?? autoZoom
  const timelineWidth = Math.round(baseTimelineWidth * effectiveZoom)
  const safeMakespan = data.makespanSec > 0 ? data.makespanSec : 1

  const axis = useMemo(
    () => computeTimeAxis(data.makespanSec, Math.max(5, Math.floor(timelineWidth / 110))),
    [data.makespanSec, timelineWidth],
  )

  const rowIndexByMachineId = useMemo(() => {
    const map = new Map<number, number>()
    data.machines.forEach((m, idx) => map.set(m.machineId, idx))
    return map
  }, [data.machines])

  const pinnedJobItem = useMemo(
    () => (pinnedJobId !== null ? data.jobs.find((j) => j.jobId === pinnedJobId) ?? null : null),
    [pinnedJobId, data.jobs],
  )

  const pinnedProblemJob = useMemo(
    () =>
      pinnedJobId !== null
        ? problemData?.jobs?.find((j) => j.id === pinnedJobId) ?? null
        : null,
    [pinnedJobId, problemData],
  )

  const dependencyPaths = useMemo(() => {
    if (!showDependencies || activeJobId === null) return []
    const edges = data.edgesByJobId.get(activeJobId) ?? []
    const out: Array<{ key: string; d: string }> = []

    for (const edge of edges) {
      const fromOp = data.opsById.get(edge.fromOpId)
      const toOp = data.opsById.get(edge.toOpId)
      if (!fromOp || !toOp) continue
      const fromRow = rowIndexByMachineId.get(fromOp.machineId)
      const toRow = rowIndexByMachineId.get(toOp.machineId)
      if (fromRow === undefined || toRow === undefined) continue

      const x1 = (fromOp.endSec / safeMakespan) * timelineWidth
      const y1 = fromRow * ROW_HEIGHT + ROW_HEIGHT / 2
      const x2 = (toOp.offsetSec / safeMakespan) * timelineWidth
      const y2 = toRow * ROW_HEIGHT + ROW_HEIGHT / 2
      const dx = Math.max(22, Math.abs(x2 - x1) * 0.45)

      out.push({
        key: `${edge.fromOpId}-${edge.toOpId}`,
        d: `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${(x1 + dx).toFixed(1)} ${y1.toFixed(1)}, ${(x2 - dx).toFixed(1)} ${y2.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`,
      })
    }
    return out
  }, [showDependencies, activeJobId, data, rowIndexByMachineId, safeMakespan, timelineWidth])

  const handleTogglePinJob = useCallback((jobId: number) => {
    setPinnedJobId((prev) => (prev === jobId ? null : jobId))
  }, [])

  const handleZoomIn = () =>
    setUserZoom(Math.min(MAX_ZOOM, Number((effectiveZoom * 1.35).toFixed(2))))
  const handleZoomOut = () =>
    setUserZoom(Math.max(MIN_ZOOM, Number((effectiveZoom / 1.35).toFixed(2))))
  const handleZoomFit = () => setUserZoom(1)

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!e.ctrlKey && !e.metaKey) return
    e.preventDefault()
    if (e.deltaY < 0) {
      handleZoomIn()
    } else {
      handleZoomOut()
    }
  }

  const handleTimelineMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const relX = e.clientX - rect.left
    if (relX < 0 || relX > timelineWidth) {
      setCrosshair(null)
      return
    }
    setCrosshair({
      xPx: relX,
      seconds: (relX / timelineWidth) * safeMakespan,
    })
  }

  const makespanDisplay =
    solution.objectives.makespan_display || formatSecondsDisplay(solution.objectives.makespan_seconds)
  const utilizationPct = `${(solution.objectives.utilization * 100).toFixed(1)}%`

  const handleExport = async (format: GanttExportFormat) => {
    setExportAnchorEl(null)
    if (exporting) return
    setExporting(true)
    try {
      await exportGanttImage({
        data,
        title,
        makespanDisplay,
        utilizationPct,
        pinnedJobId,
        showDependencies,
        format,
        fileNameBase: fileNameBase || `gantt-${solution.id.slice(0, 8)}`,
      })
      showToast(`Gantt chart exported as ${format.toUpperCase()}`, 'success')
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Export failed'
      showToast(msg, 'error')
    } finally {
      setExporting(false)
    }
  }

  if (data.totalOps === 0) {
    return (
      <Box
        sx={{
          p: '40px 20px',
          borderRadius: '8px',
          border: '1px dashed #dadce0',
          backgroundColor: '#fafbfc',
          textAlign: 'center',
        }}
      >
        <Typography sx={{ fontSize: '14px', color: '#5f6368' }}>
          No scheduled operations to display in the Gantt chart.
        </Typography>
      </Box>
    )
  }

  const totalBodyHeight = data.machines.length * ROW_HEIGHT
  const viewportHeightLimit = isFullscreen ? 'calc(100vh - 154px)' : '78vh'

  return (
    <Box
      sx={
        isFullscreen
          ? {
              position: 'fixed',
              inset: 0,
              zIndex: 1400,
              backgroundColor: '#f8f9fa',
              p: '16px 20px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }
          : {
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }
      }
    >
      {/* Fullscreen Header Bar */}
      {isFullscreen && (
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px',
            px: '16px',
            py: '12px',
            border: '1px solid #dadce0',
            borderRadius: '8px',
            backgroundColor: '#ffffff',
          }}
        >
          <Box>
            <Typography sx={{ fontSize: '16px', fontWeight: 600, color: '#202124', lineHeight: 1.25 }}>
              {title}
            </Typography>
            <Typography sx={{ fontSize: '12px', color: '#5f6368', mt: '2px' }}>
              Fullscreen schedule view · Press Esc to exit
            </Typography>
          </Box>

          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: '18px',
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            <Box>
              <Typography sx={{ fontSize: '10.5px', color: '#5f6368', fontWeight: 600, textTransform: 'uppercase' }}>
                Makespan
              </Typography>
              <Typography sx={{ fontSize: '14px', fontFamily: 'monospace', color: '#2e7d32', fontWeight: 700 }}>
                {makespanDisplay}
              </Typography>
            </Box>
            <Box sx={{ borderLeft: '1px solid #e0e0e0', pl: '16px' }}>
              <Typography sx={{ fontSize: '10.5px', color: '#5f6368', fontWeight: 600, textTransform: 'uppercase' }}>
                Utilization
              </Typography>
              <Typography sx={{ fontSize: '14px', fontFamily: 'monospace', color: '#1a73e8', fontWeight: 700 }}>
                {utilizationPct}
              </Typography>
            </Box>
            <Box sx={{ borderLeft: '1px solid #e0e0e0', pl: '16px' }}>
              <Typography sx={{ fontSize: '10.5px', color: '#5f6368', fontWeight: 600, textTransform: 'uppercase' }}>
                Ops / Machines / Jobs
              </Typography>
              <Typography sx={{ fontSize: '14px', fontFamily: 'monospace', color: '#202124', fontWeight: 600 }}>
                {data.totalOps} / {data.machines.length} / {data.jobs.length}
              </Typography>
            </Box>
          </Box>
        </Box>
      )}

      {/* Controls Toolbar */}
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '10px',
          px: '12px',
          py: '8px',
          borderRadius: '8px',
          border: '1px solid #e0e0e0',
          backgroundColor: '#f8f9fa',
        }}
      >
        {/* Left: Scale & Dependency Controls */}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <Box
            sx={{
              display: 'inline-flex',
              alignItems: 'center',
              border: '1px solid #dadce0',
              borderRadius: '6px',
              backgroundColor: '#ffffff',
              overflow: 'hidden',
            }}
          >
            <Tooltip title="Zoom out">
              <span>
                <IconButton
                  size="small"
                  onClick={handleZoomOut}
                  disabled={effectiveZoom <= MIN_ZOOM}
                  sx={{ borderRadius: 0, p: '4px 7px', color: '#3c4043' }}
                >
                  <ZoomOutIcon sx={{ fontSize: '16px' }} />
                </IconButton>
              </span>
            </Tooltip>
            <Typography
              sx={{
                fontSize: '12px',
                fontFamily: 'monospace',
                fontVariantNumeric: 'tabular-nums',
                fontWeight: 600,
                color: '#202124',
                minWidth: '50px',
                textAlign: 'center',
                borderLeft: '1px solid #eceff1',
                borderRight: '1px solid #eceff1',
                py: '3px',
              }}
            >
              {Math.round(effectiveZoom * 100)}%
            </Typography>
            <Tooltip title="Zoom in (or Ctrl + scroll)">
              <span>
                <IconButton
                  size="small"
                  onClick={handleZoomIn}
                  disabled={effectiveZoom >= MAX_ZOOM}
                  sx={{ borderRadius: 0, p: '4px 7px', color: '#3c4043' }}
                >
                  <ZoomInIcon sx={{ fontSize: '16px' }} />
                </IconButton>
              </span>
            </Tooltip>
            <Tooltip title="Fit full makespan to viewport">
              <span>
                <Button
                  size="small"
                  onClick={handleZoomFit}
                  disabled={effectiveZoom === 1}
                  startIcon={<FitScreenIcon sx={{ fontSize: '15px !important' }} />}
                  sx={{
                    borderRadius: 0,
                    borderLeft: '1px solid #eceff1',
                    textTransform: 'none',
                    fontSize: '12px',
                    fontWeight: 500,
                    color: '#3c4043',
                    minWidth: 0,
                    px: '9px',
                    py: '3px',
                  }}
                >
                  Fit
                </Button>
              </span>
            </Tooltip>
          </Box>

          <FormControlLabel
            sx={{ ml: '2px', mr: 0 }}
            control={
              <Switch
                size="small"
                checked={showDependencies}
                onChange={(e) => setShowDependencies(e.target.checked)}
              />
            }
            label={
              <Typography sx={{ fontSize: '12.5px', color: '#3c4043', fontWeight: 500 }}>
                Dependency arrows
              </Typography>
            }
          />

          {data.totalDowntimeWindows > 0 && (
            <Box
              sx={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                px: '8px',
                py: '3px',
                borderRadius: '6px',
                border: '1px solid #dadce0',
                backgroundColor: '#ffffff',
              }}
            >
              <Box
                sx={{
                  width: '14px',
                  height: '12px',
                  borderRadius: '2px',
                  border: '1px dashed #64748b',
                  background:
                    'repeating-linear-gradient(-45deg, rgba(100,116,139,0.28), rgba(100,116,139,0.28) 3px, rgba(241,245,249,0.7) 3px, rgba(241,245,249,0.7) 6px)',
                }}
              />
              <Typography sx={{ fontSize: '12px', color: '#475569', fontWeight: 500 }}>
                Downtime ({data.totalDowntimeWindows})
              </Typography>
            </Box>
          )}

          {pinnedJobItem && (
            <Chip
              size="small"
              label={`Pinned: ${pinnedJobItem.jobName} (#${pinnedJobItem.jobId})`}
              onDelete={() => setPinnedJobId(null)}
              sx={{
                height: '25px',
                fontSize: '12px',
                fontWeight: 500,
                borderRadius: '6px',
                backgroundColor: pinnedJobItem.color.softBg,
                color: '#202124',
                border: `1px solid ${pinnedJobItem.color.fill}`,
                '& .MuiChip-deleteIcon': { color: '#5f6368', fontSize: '15px' },
              }}
            />
          )}
        </Box>

        {/* Right: Crosshair readout + Fullscreen + Export */}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          {crosshair && (
            <Typography
              sx={{
                fontSize: '11.5px',
                fontFamily: 'monospace',
                fontVariantNumeric: 'tabular-nums',
                fontWeight: 500,
                color: '#3c4043',
                px: '8px',
                py: '3px',
                backgroundColor: '#ffffff',
                border: '1px solid #dadce0',
                borderRadius: '6px',
                display: { xs: 'none', md: 'block' },
              }}
            >
              t = {formatOffsetTime(crosshair.seconds)} ({formatHoursDecimal(crosshair.seconds)})
            </Typography>
          )}

          <Button
            variant="outlined"
            size="small"
            startIcon={
              isFullscreen ? (
                <FullscreenExitIcon sx={{ fontSize: '16px' }} />
              ) : (
                <FullscreenIcon sx={{ fontSize: '16px' }} />
              )
            }
            onClick={() => setIsFullscreen((prev) => !prev)}
            sx={{
              textTransform: 'none',
              fontSize: '12.5px',
              fontWeight: 500,
              borderRadius: '6px',
              backgroundColor: '#ffffff',
              borderColor: '#dadce0',
              color: '#3c4043',
              px: '10px',
              '&:hover': { borderColor: '#bdc1c6', backgroundColor: '#f1f3f4' },
            }}
          >
            {isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
          </Button>

          <Button
            variant="outlined"
            size="small"
            disabled={exporting}
            startIcon={
              exporting ? (
                <CircularProgress size={14} />
              ) : (
                <DownloadIcon sx={{ fontSize: '16px' }} />
              )
            }
            endIcon={<KeyboardArrowDownIcon sx={{ fontSize: '16px' }} />}
            onClick={(e) => setExportAnchorEl(e.currentTarget)}
            sx={{
              textTransform: 'none',
              fontSize: '12.5px',
              fontWeight: 500,
              borderRadius: '6px',
              backgroundColor: '#ffffff',
              borderColor: '#dadce0',
              color: '#202124',
              px: '10px',
              '&:hover': { borderColor: '#1a73e8', color: '#1a73e8', backgroundColor: '#f8fbff' },
            }}
          >
            Export
          </Button>
          <Menu
            anchorEl={exportAnchorEl}
            open={Boolean(exportAnchorEl)}
            onClose={() => setExportAnchorEl(null)}
            anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
            transformOrigin={{ vertical: 'top', horizontal: 'right' }}
          >
            <MenuItem onClick={() => handleExport('png')} sx={{ fontSize: '13px' }}>
              Export as PNG (High-Res 3×)
            </MenuItem>
            <MenuItem onClick={() => handleExport('svg')} sx={{ fontSize: '13px' }}>
              Export as SVG (Vector)
            </MenuItem>
          </Menu>
        </Box>
      </Box>

      {/* Main Split Area: Timeline + Right Legend */}
      <Box
        sx={{
          display: 'flex',
          flexDirection: { xs: 'column', lg: 'row' },
          gap: '14px',
          alignItems: 'stretch',
          flex: isFullscreen ? 1 : 'none',
          minHeight: 0,
        }}
      >
        {/* Scrollable Gantt Viewport */}
        <Box
          ref={scrollContainerRef}
          onWheel={handleWheel}
          sx={{
            flex: 1,
            minWidth: 0,
            border: '1px solid #dadce0',
            borderRadius: '8px',
            backgroundColor: '#ffffff',
            overflow: 'auto',
            maxHeight: viewportHeightLimit,
            position: 'relative',
            contain: 'layout style',
          }}
        >
          <div
            style={{
              width: `${LEFT_COL_WIDTH + timelineWidth + TIMELINE_PAD_RIGHT}px`,
              minWidth: '100%',
              position: 'relative',
            }}
          >
            {/* Sticky TOP Time Ruler */}
            <Box
              sx={{
                position: 'sticky',
                top: 0,
                zIndex: 25,
                display: 'flex',
                height: `${TOP_AXIS_HEIGHT}px`,
                backgroundColor: '#f8f9fa',
                borderBottom: '1px solid #dadce0',
              }}
            >
              {/* Sticky Top-Left Cell */}
              <Box
                sx={{
                  position: 'sticky',
                  left: 0,
                  zIndex: 35,
                  width: `${LEFT_COL_WIDTH}px`,
                  flexShrink: 0,
                  px: '14px',
                  display: 'flex',
                  alignItems: 'center',
                  backgroundColor: '#f8f9fa',
                  borderRight: '1px solid #dadce0',
                }}
              >
                <Typography sx={{ fontSize: '12px', fontWeight: 600, color: '#3c4043' }}>
                  Machines ({data.machines.length})
                </Typography>
              </Box>

              {/* Top Ruler Track */}
              <div
                style={{
                  position: 'relative',
                  width: `${timelineWidth + TIMELINE_PAD_RIGHT}px`,
                  flexShrink: 0,
                  height: '100%',
                }}
              >
                {/* Minor ticks */}
                {axis.minor.map((mt) => {
                  const leftPx = (mt / safeMakespan) * timelineWidth
                  return (
                    <div
                      key={`top-min-${mt}`}
                      style={{
                        position: 'absolute',
                        left: `${leftPx}px`,
                        bottom: 0,
                        width: '1px',
                        height: '4px',
                        backgroundColor: '#bdc1c6',
                        pointerEvents: 'none',
                      }}
                    />
                  )
                })}

                {/* Major ticks + labels */}
                {axis.major.map((tick) => {
                  const leftPx = (tick.seconds / safeMakespan) * timelineWidth
                  const isZero = tick.seconds === 0
                  return (
                    <div
                      key={`top-maj-${tick.seconds}`}
                      style={{
                        position: 'absolute',
                        left: `${leftPx}px`,
                        bottom: 0,
                        height: '100%',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'flex-end',
                        alignItems: isZero ? 'flex-start' : 'center',
                        transform: isZero ? 'none' : 'translateX(-50%)',
                        pointerEvents: 'none',
                      }}
                    >
                      <span
                        style={{
                          fontSize: '11px',
                          fontFamily: 'monospace',
                          fontVariantNumeric: 'tabular-nums',
                          fontWeight: isZero ? 700 : 500,
                          color: isZero ? '#202124' : '#5f6368',
                          paddingLeft: isZero ? '4px' : 0,
                          marginBottom: '3px',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {tick.label}
                      </span>
                      <div style={{ width: '1px', height: '7px', backgroundColor: '#80868b' }} />
                    </div>
                  )
                })}

                {/* Makespan stamp on top ruler */}
                {data.makespanSec > 0 && (
                  <div
                    style={{
                      position: 'absolute',
                      left: `${timelineWidth}px`,
                      top: '3px',
                      transform: 'translateX(-50%)',
                      padding: '1px 6px',
                      borderRadius: '4px',
                      backgroundColor: '#e6f4ea',
                      border: '1px solid #a8dab5',
                      pointerEvents: 'none',
                    }}
                  >
                    <span
                      style={{
                        fontSize: '10px',
                        fontFamily: 'monospace',
                        fontVariantNumeric: 'tabular-nums',
                        fontWeight: 700,
                        color: '#137333',
                        lineHeight: 1.2,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {formatOffsetTime(data.makespanSec)}
                    </span>
                  </div>
                )}

                {/* Live crosshair time badge on top ruler */}
                {crosshair && (
                  <div
                    style={{
                      position: 'absolute',
                      left: `${crosshair.xPx}px`,
                      bottom: 0,
                      transform: 'translateX(-50%)',
                      padding: '2px 6px',
                      borderRadius: '4px 4px 0 0',
                      backgroundColor: '#202124',
                      color: '#ffffff',
                      pointerEvents: 'none',
                      zIndex: 5,
                    }}
                  >
                    <span
                      style={{
                        fontSize: '10px',
                        fontFamily: 'monospace',
                        fontVariantNumeric: 'tabular-nums',
                        fontWeight: 600,
                        lineHeight: 1.15,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {formatOffsetTime(crosshair.seconds)}
                    </span>
                  </div>
                )}
              </div>
            </Box>

            {/* Machine Rows Body */}
            <Box sx={{ position: 'relative' }}>
              {data.machines.map((machine, rowIdx) => {
                const rowBg = rowIdx % 2 === 1 ? '#fafbfc' : '#ffffff'
                return (
                  <Box
                    key={machine.machineId}
                    sx={{
                      display: 'flex',
                      height: `${ROW_HEIGHT}px`,
                      backgroundColor: rowBg,
                      borderBottom:
                        rowIdx < data.machines.length - 1 ? '1px solid #eceff1' : 'none',
                    }}
                  >
                    {/* Sticky Left Machine Header Cell */}
                    <Box
                      sx={{
                        position: 'sticky',
                        left: 0,
                        zIndex: 12,
                        width: `${LEFT_COL_WIDTH}px`,
                        flexShrink: 0,
                        backgroundColor: rowBg,
                        borderRight: '1px solid #dadce0',
                        display: 'flex',
                        alignItems: 'center',
                        pl: '10px',
                        pr: '12px',
                        gap: '9px',
                      }}
                    >
                      <Box
                        sx={{
                          width: '4px',
                          height: '36px',
                          borderRadius: '2px',
                          backgroundColor: machine.machineTypeColor,
                          flexShrink: 0,
                        }}
                      />
                      <Box sx={{ minWidth: 0, flex: 1 }}>
                        <Typography
                          sx={{
                            fontSize: '12.5px',
                            fontWeight: 600,
                            color: machine.isIdle ? '#80868b' : '#202124',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            lineHeight: 1.3,
                          }}
                          title={machine.machineName}
                        >
                          {machine.machineName}
                        </Typography>
                        <Typography
                          sx={{
                            fontSize: '11px',
                            fontFamily: 'monospace',
                            fontVariantNumeric: 'tabular-nums',
                            color: machine.isIdle ? '#9aa0a6' : '#5f6368',
                            whiteSpace: 'nowrap',
                            mt: '2px',
                          }}
                        >
                          {machine.isIdle
                            ? 'Idle · 0%'
                            : `${machine.utilizationPct.toFixed(1)}% · ${machine.ops.length} ops`}
                        </Typography>
                      </Box>
                    </Box>

                    {/* Timeline Track */}
                    <div
                      onMouseMove={handleTimelineMouseMove}
                      onMouseLeave={() => setCrosshair(null)}
                      style={{
                        position: 'relative',
                        width: `${timelineWidth + TIMELINE_PAD_RIGHT}px`,
                        flexShrink: 0,
                        height: '100%',
                      }}
                    >
                      {/* Minor vertical gridlines */}
                      {axis.minor.map((mt) => {
                        const leftPx = (mt / safeMakespan) * timelineWidth
                        return (
                          <div
                            key={`min-${mt}`}
                            style={{
                              position: 'absolute',
                              left: `${leftPx}px`,
                              top: 0,
                              bottom: 0,
                              width: '1px',
                              borderLeft: '1px solid #f1f3f4',
                              pointerEvents: 'none',
                            }}
                          />
                        )
                      })}

                      {/* Major vertical gridlines */}
                      {axis.major.map((tick) => {
                        const leftPx = (tick.seconds / safeMakespan) * timelineWidth
                        const isZero = tick.seconds === 0
                        return (
                          <div
                            key={`maj-${tick.seconds}`}
                            style={{
                              position: 'absolute',
                              left: `${leftPx}px`,
                              top: 0,
                              bottom: 0,
                              width: '1px',
                              borderLeft: isZero
                                ? '1px solid #bdc1c6'
                                : '1px solid #e0e0e0',
                              pointerEvents: 'none',
                            }}
                          />
                        )
                      })}

                      {/* Makespan vertical dashed rule */}
                      {data.makespanSec > 0 && (
                        <div
                          style={{
                            position: 'absolute',
                            left: `${timelineWidth}px`,
                            top: 0,
                            bottom: 0,
                            width: '1px',
                            borderLeft: '1.5px dashed #34a853',
                            pointerEvents: 'none',
                          }}
                        />
                      )}

                      {/* Idle row indicator */}
                      {machine.isIdle && (
                        <Typography
                          sx={{
                            position: 'absolute',
                            left: '16px',
                            top: '50%',
                            transform: 'translateY(-50%)',
                            fontSize: '11.5px',
                            fontStyle: 'italic',
                            color: '#9aa0a6',
                            pointerEvents: 'none',
                          }}
                        >
                          Idle — no scheduled operations
                        </Typography>
                      )}

                      {/* Machine Downtime Windows (behind operation blocks) */}
                      {machine.downtimes.map((dt, dtIdx) => {
                        if (dt.offsetSec >= safeMakespan) return null
                        const clippedEnd = Math.min(dt.endSec, safeMakespan)
                        const visibleDur = clippedEnd - dt.offsetSec
                        if (visibleDur <= 0) return null

                        const leftPx = (dt.offsetSec / safeMakespan) * timelineWidth
                        const widthPx = Math.max(3, (visibleDur / safeMakespan) * timelineWidth)
                        const isClipped = dt.endSec > safeMakespan
                        const tooltipText = `Downtime · ${dt.machineName}: ${formatOffsetTime(dt.offsetSec)} → ${formatOffsetTime(dt.endSec)} (${formatOffsetTime(dt.durationSec)})${isClipped ? ' · extends beyond makespan' : ''}`

                        return (
                          <Tooltip key={`dt-${dt.machineId}-${dtIdx}`} title={tooltipText} arrow placement="top">
                            <div
                              style={{
                                position: 'absolute',
                                left: `${leftPx}px`,
                                top: `${BLOCK_PAD_Y}px`,
                                width: `${widthPx}px`,
                                height: `${BLOCK_HEIGHT}px`,
                                borderRadius: '3px',
                                background:
                                  'repeating-linear-gradient(-45deg, rgba(100, 116, 139, 0.22), rgba(100, 116, 139, 0.22) 5px, rgba(226, 232, 240, 0.45) 5px, rgba(226, 232, 240, 0.45) 10px)',
                                border: '1px dashed #94a3b8',
                                borderRight: isClipped ? '2px dotted #64748b' : '1px dashed #94a3b8',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                overflow: 'hidden',
                                zIndex: 1,
                                boxSizing: 'border-box',
                              }}
                            >
                              {widthPx >= 64 && (
                                <span
                                  style={{
                                    fontSize: '10px',
                                    fontWeight: 600,
                                    color: '#475569',
                                    backgroundColor: 'rgba(255,255,255,0.75)',
                                    padding: '1px 5px',
                                    borderRadius: '3px',
                                    whiteSpace: 'nowrap',
                                    userSelect: 'none',
                                  }}
                                >
                                  Downtime
                                </span>
                              )}
                            </div>
                          </Tooltip>
                        )
                      })}

                      {/* Operation Blocks */}
                      {machine.ops.map((op) => {
                        const leftPx = (op.offsetSec / safeMakespan) * timelineWidth
                        const rawWidth = (op.durationSec / safeMakespan) * timelineWidth
                        const widthPx = Math.max(3, rawWidth)

                        const isJobHighlighted = activeJobId === op.jobId
                        const isDimmed = activeJobId !== null && !isJobHighlighted
                        const isDirectHover = hoveredBlock?.op.opId === op.opId

                        const showTwoLines = widthPx >= 64
                        const showShortId = !showTwoLines && widthPx >= 28

                        return (
                          <div
                            key={op.opId}
                            onMouseEnter={(e) =>
                              setHoveredBlock({ op, x: e.clientX, y: e.clientY })
                            }
                            onMouseMove={(e) =>
                              setHoveredBlock({ op, x: e.clientX, y: e.clientY })
                            }
                            onMouseLeave={() => setHoveredBlock(null)}
                            onClick={() => handleTogglePinJob(op.jobId)}
                            style={{
                              position: 'absolute',
                              left: `${leftPx}px`,
                              top: `${BLOCK_PAD_Y}px`,
                              width: `${widthPx}px`,
                              height: `${BLOCK_HEIGHT}px`,
                              borderRadius: '3px',
                              backgroundColor: op.color.fill,
                              border: `1px solid ${isJobHighlighted ? '#202124' : op.color.border}`,
                              color: op.color.text,
                              padding: showTwoLines ? '0 7px' : '0 2px',
                              display: 'flex',
                              flexDirection: 'column',
                              justifyContent: 'center',
                              alignItems: showTwoLines ? 'flex-start' : 'center',
                              overflow: 'hidden',
                              cursor: 'pointer',
                              userSelect: 'none',
                              opacity: isDimmed ? 0.22 : 1,
                              zIndex: isDirectHover ? 8 : isJobHighlighted ? 5 : 2,
                              boxShadow: isDirectHover
                                ? '0 2px 8px rgba(0, 0, 0, 0.22), 0 0 0 1.5px #202124'
                                : isJobHighlighted
                                  ? '0 0 0 1px #202124'
                                  : 'none',
                              transition: 'opacity 0.1s ease, box-shadow 0.1s ease',
                              boxSizing: 'border-box',
                            }}
                          >
                            {showTwoLines ? (
                              <>
                                <span
                                  style={{
                                    fontSize: '11.5px',
                                    fontWeight: 600,
                                    lineHeight: 1.25,
                                    width: '100%',
                                    whiteSpace: 'nowrap',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    color: '#ffffff',
                                  }}
                                >
                                  {op.opName}
                                </span>
                                <span
                                  style={{
                                    fontSize: '10px',
                                    fontFamily: 'monospace',
                                    fontVariantNumeric: 'tabular-nums',
                                    lineHeight: 1.2,
                                    width: '100%',
                                    whiteSpace: 'nowrap',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    color: 'rgba(255,255,255,0.88)',
                                    marginTop: '1px',
                                  }}
                                >
                                  #{op.jobId} · {formatOffsetTime(op.durationSec)}
                                </span>
                              </>
                            ) : showShortId ? (
                              <span
                                style={{
                                  fontSize: '10px',
                                  fontFamily: 'monospace',
                                  fontWeight: 600,
                                  lineHeight: 1,
                                  whiteSpace: 'nowrap',
                                  color: '#ffffff',
                                }}
                              >
                                #{op.opId}
                              </span>
                            ) : null}
                          </div>
                        )
                      })}
                    </div>
                  </Box>
                )
              })}

              {/* Vertical Crosshair Hairline across all rows */}
              {crosshair && (
                <div
                  style={{
                    position: 'absolute',
                    left: `${LEFT_COL_WIDTH + crosshair.xPx}px`,
                    top: 0,
                    height: `${totalBodyHeight}px`,
                    width: '1px',
                    borderLeft: '1px solid rgba(32, 33, 36, 0.35)',
                    pointerEvents: 'none',
                    zIndex: 9,
                  }}
                />
              )}

              {/* SVG Dependency Arrows Overlay */}
              {dependencyPaths.length > 0 && (
                <Box
                  component="svg"
                  width={timelineWidth + TIMELINE_PAD_RIGHT}
                  height={totalBodyHeight}
                  sx={{
                    position: 'absolute',
                    left: `${LEFT_COL_WIDTH}px`,
                    top: 0,
                    pointerEvents: 'none',
                    zIndex: 10,
                    overflow: 'visible',
                  }}
                >
                  <defs>
                    <marker
                      id="gantt-live-arrow"
                      viewBox="0 0 10 10"
                      refX="8"
                      refY="5"
                      markerWidth="6"
                      markerHeight="6"
                      orient="auto-start-reverse"
                    >
                      <path d="M 0 1 L 10 5 L 0 9 z" fill="#3c4043" />
                    </marker>
                  </defs>
                  {dependencyPaths.map((p) => (
                    <path
                      key={p.key}
                      d={p.d}
                      fill="none"
                      stroke="#3c4043"
                      strokeWidth={1.5}
                      strokeDasharray="4 3"
                      markerEnd="url(#gantt-live-arrow)"
                      opacity={0.85}
                    />
                  ))}
                </Box>
              )}
            </Box>

            {/* Sticky BOTTOM Time Ruler + Axis Title */}
            <Box
              sx={{
                position: 'sticky',
                bottom: 0,
                zIndex: 25,
                display: 'flex',
                height: `${BOTTOM_AXIS_HEIGHT}px`,
                backgroundColor: '#f8f9fa',
                borderTop: '1px solid #dadce0',
              }}
            >
              {/* Sticky Bottom-Left Cell */}
              <Box
                sx={{
                  position: 'sticky',
                  left: 0,
                  zIndex: 35,
                  width: `${LEFT_COL_WIDTH}px`,
                  flexShrink: 0,
                  px: '14px',
                  display: 'flex',
                  alignItems: 'center',
                  backgroundColor: '#f8f9fa',
                  borderRight: '1px solid #dadce0',
                }}
              >
                <Typography sx={{ fontSize: '11px', color: '#80868b' }}>
                  Machine · Utilization
                </Typography>
              </Box>

              {/* Bottom Ruler Track */}
              <div
                style={{
                  position: 'relative',
                  width: `${timelineWidth + TIMELINE_PAD_RIGHT}px`,
                  flexShrink: 0,
                  height: '100%',
                }}
              >
                {/* Minor ticks */}
                {axis.minor.map((mt) => {
                  const leftPx = (mt / safeMakespan) * timelineWidth
                  return (
                    <div
                      key={`bot-min-${mt}`}
                      style={{
                        position: 'absolute',
                        left: `${leftPx}px`,
                        top: 0,
                        width: '1px',
                        height: '4px',
                        backgroundColor: '#bdc1c6',
                        pointerEvents: 'none',
                      }}
                    />
                  )
                })}

                {/* Major ticks + labels */}
                {axis.major.map((tick) => {
                  const leftPx = (tick.seconds / safeMakespan) * timelineWidth
                  const isZero = tick.seconds === 0
                  return (
                    <div
                      key={`bot-maj-${tick.seconds}`}
                      style={{
                        position: 'absolute',
                        left: `${leftPx}px`,
                        top: 0,
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: isZero ? 'flex-start' : 'center',
                        transform: isZero ? 'none' : 'translateX(-50%)',
                        pointerEvents: 'none',
                      }}
                    >
                      <div style={{ width: '1px', height: '7px', backgroundColor: '#80868b' }} />
                      <span
                        style={{
                          fontSize: '11px',
                          fontFamily: 'monospace',
                          fontVariantNumeric: 'tabular-nums',
                          fontWeight: isZero ? 700 : 500,
                          color: isZero ? '#202124' : '#5f6368',
                          paddingLeft: isZero ? '4px' : 0,
                          marginTop: '2px',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {tick.label}
                      </span>
                    </div>
                  )
                })}

                {/* Axis title */}
                <span
                  style={{
                    position: 'absolute',
                    left: `${timelineWidth / 2}px`,
                    bottom: '4px',
                    transform: 'translateX(-50%)',
                    fontSize: '11px',
                    fontWeight: 500,
                    color: '#5f6368',
                    whiteSpace: 'nowrap',
                    pointerEvents: 'none',
                  }}
                >
                  Elapsed Time (offset from 0h)
                </span>
              </div>
            </Box>
          </div>
        </Box>

        {/* Right-side Jobs Legend */}
        <GanttLegend
          jobs={data.jobs}
          hoveredJobId={hoveredJobId}
          pinnedJobId={pinnedJobId}
          hoverSource={hoverSource}
          onHoverJob={setHoveredLegendJobId}
          onTogglePinJob={handleTogglePinJob}
          onClearPin={() => setPinnedJobId(null)}
          maxHeight={viewportHeightLimit}
        />
      </Box>

      {/* Job Template DAG Inspector (inline below Gantt when a job is pinned) */}
      {!isFullscreen && problemData && (
        pinnedProblemJob && pinnedJobItem ? (
          <GanttJobTemplatePanel
            job={pinnedProblemJob}
            legendItem={pinnedJobItem}
            allJobs={data.jobs}
            machines={problemData.machines ?? []}
            onSelectJob={(jobId) => setPinnedJobId(jobId)}
            onClose={() => setPinnedJobId(null)}
          />
        ) : (
          <Box
            sx={{
              px: '14px',
              py: '10px',
              borderRadius: '8px',
              border: '1px dashed #dadce0',
              backgroundColor: '#fafbfc',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '10px',
            }}
          >
            <Typography sx={{ fontSize: '12.5px', color: '#5f6368' }}>
              Click any job on the Gantt chart or in the legend to inspect its operation DAG template below.
            </Typography>
          </Box>
        )
      )}

      {/* Floating Tooltip */}
      {hoveredBlock && (
        <GanttTooltip
          op={hoveredBlock.op}
          x={hoveredBlock.x}
          y={hoveredBlock.y}
          isPinned={pinnedJobId === hoveredBlock.op.jobId}
        />
      )}
    </Box>
  )
}
