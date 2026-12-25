import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Box, Button, IconButton, Tooltip, Typography } from '@mui/material'
import CloseIcon from '@mui/icons-material/Close'
import FitScreenIcon from '@mui/icons-material/FitScreen'
import ZoomInIcon from '@mui/icons-material/ZoomIn'
import ZoomOutIcon from '@mui/icons-material/ZoomOut'
import { computeTimeAxis, formatOffsetTime } from '../run/gantt/ganttModel'
import { getMachineColor } from '../../utils/colorUtils'
import {
  computeInitialHorizon,
  fitHorizonForMaxEnd,
  makeDowntimeRowKey,
  mergeMachineWindows,
  nextHorizonUp,
  prevHorizonDown,
  type DerivedMachine,
  type DowntimeWindowSec,
} from './downtimeUtils'

interface DowntimeTimelineEditorProps {
  machines: DerivedMachine[]
  windows: DowntimeWindowSec[]
  onChangeWindows: (next: DowntimeWindowSec[]) => void
}

const LEFT_COL_WIDTH = 216
const ROW_HEIGHT = 48
const BLOCK_PAD_Y = 6
const BLOCK_HEIGHT = ROW_HEIGHT - BLOCK_PAD_Y * 2

const SNAP_OPTIONS: Array<{ label: string; sec: number }> = [
  { label: '5m', sec: 5 * 60 },
  { label: '15m', sec: 15 * 60 },
  { label: '30m', sec: 30 * 60 },
  { label: '1h', sec: 60 * 60 },
]

type DragMode = 'create' | 'move' | 'resize-left' | 'resize-right'

interface ActiveDrag {
  mode: DragMode
  machineId: number
  rowKey: string
  trackLeft: number
  trackWidth: number
  startClientX: number
  moved: boolean
  // For create
  anchorSec: number
  // For move / resize
  origOffsetSec: number
  origDurationSec: number
  pointerStartSec: number
  // Live preview values
  offsetSec: number
  durationSec: number
}

function snapValue(sec: number, snapSec: number): number {
  return Math.max(0, Math.round(sec / snapSec) * snapSec)
}

export function DowntimeTimelineEditor({
  machines,
  windows,
  onChangeWindows,
}: DowntimeTimelineEditorProps) {
  const [snapSec, setSnapSec] = useState<number>(15 * 60)
  const [horizonSec, setHorizonSec] = useState<number>(() => computeInitialHorizon(windows))
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const [drag, setDrag] = useState<ActiveDrag | null>(null)
  const [hoverTimeSec, setHoverTimeSec] = useState<number | null>(null)

  const maxWindowEndSec = useMemo(() => {
    let maxEnd = 0
    for (const w of windows) {
      const end = w.offsetSec + w.durationSec
      if (end > maxEnd) maxEnd = end
    }
    return maxEnd
  }, [windows])

  // Ensure horizon always covers existing windows (e.g. added via Form mode or cloned)
  const effectiveHorizonSec =
    maxWindowEndSec > horizonSec ? fitHorizonForMaxEnd(maxWindowEndSec) : horizonSec

  const horizonRef = useRef(effectiveHorizonSec)
  const dragRef = useRef<ActiveDrag | null>(null)
  const windowsRef = useRef(windows)
  const snapRef = useRef(snapSec)
  const lastExpandAtRef = useRef(0)
  const lastPointerClientXRef = useRef(0)

  useEffect(() => {
    horizonRef.current = effectiveHorizonSec
  }, [effectiveHorizonSec])

  useEffect(() => {
    dragRef.current = drag
  }, [drag])

  useEffect(() => {
    windowsRef.current = windows
  }, [windows])

  useEffect(() => {
    snapRef.current = snapSec
  }, [snapSec])

  const sortedMachines = useMemo(
    () => [...machines].sort((a, b) => a.id - b.id),
    [machines],
  )

  const windowsByMachine = useMemo(() => {
    const map = new Map<number, DowntimeWindowSec[]>()
    for (const w of windows) {
      const list = map.get(w.machineId)
      if (list) list.push(w)
      else map.set(w.machineId, [w])
    }
    return map
  }, [windows])

  const axis = useMemo(
    () => computeTimeAxis(effectiveHorizonSec, 8),
    [effectiveHorizonSec],
  )

  const handleDeleteWindow = useCallback(
    (rowKey: string) => {
      onChangeWindows(windows.filter((w) => w.rowKey !== rowKey))
      setSelectedKey((prev) => (prev === rowKey ? null : prev))
    },
    [windows, onChangeWindows],
  )

  // Keyboard Delete / Backspace for selected block
  useEffect(() => {
    if (!selectedKey) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Delete' && e.key !== 'Backspace') return
      const target = e.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return
      }
      e.preventDefault()
      handleDeleteWindow(selectedKey)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [selectedKey, handleDeleteWindow])

  const updateDragFromClientX = useCallback((clientX: number, currentHorizon: number) => {
    const d = dragRef.current
    if (!d) return
    const snap = snapRef.current
    const relX = clientX - d.trackLeft
    const clampedX = Math.max(0, Math.min(d.trackWidth, relX))
    const rawSec = (clampedX / Math.max(1, d.trackWidth)) * currentHorizon
    const snappedSec = snapValue(rawSec, snap)
    const moved = d.moved || Math.abs(clientX - d.startClientX) >= 4

    let nextOffset = d.offsetSec
    let nextDuration = d.durationSec

    if (d.mode === 'create') {
      if (snappedSec >= d.anchorSec) {
        nextOffset = d.anchorSec
        nextDuration = Math.max(snap, snappedSec - d.anchorSec)
      } else {
        nextOffset = snappedSec
        nextDuration = Math.max(snap, d.anchorSec - snappedSec)
      }
    } else if (d.mode === 'move') {
      const delta = snappedSec - d.pointerStartSec
      nextOffset = Math.max(0, snapValue(d.origOffsetSec + delta, snap))
      nextDuration = d.origDurationSec
    } else if (d.mode === 'resize-right') {
      const targetEnd = Math.max(d.origOffsetSec + snap, snappedSec)
      nextOffset = d.origOffsetSec
      nextDuration = targetEnd - d.origOffsetSec
    } else if (d.mode === 'resize-left') {
      const origEnd = d.origOffsetSec + d.origDurationSec
      const clampedStart = Math.max(0, Math.min(origEnd - snap, snappedSec))
      nextOffset = clampedStart
      nextDuration = origEnd - clampedStart
    }

    const updated: ActiveDrag = {
      ...d,
      moved,
      offsetSec: nextOffset,
      durationSec: nextDuration,
    }
    dragRef.current = updated
    setDrag(updated)
  }, [])

  const isDragging = drag !== null

  // Window-level pointermove / pointerup + adaptive horizon expansion while dragging near right edge
  useEffect(() => {
    if (!isDragging) return

    const maybeAutoExpand = (clientX: number) => {
      const d = dragRef.current
      if (!d || d.mode === 'resize-left') return
      const ratio = (clientX - d.trackLeft) / Math.max(1, d.trackWidth)
      if (ratio < 0.88) return

      const now = Date.now()
      if (now - lastExpandAtRef.current < 260) return
      lastExpandAtRef.current = now

      const nextH = nextHorizonUp(horizonRef.current)
      horizonRef.current = nextH
      setHorizonSec(nextH)
      updateDragFromClientX(clientX, nextH)
    }

    const onPointerMove = (e: PointerEvent) => {
      lastPointerClientXRef.current = e.clientX
      maybeAutoExpand(e.clientX)
      updateDragFromClientX(e.clientX, horizonRef.current)
    }

    const onPointerUp = () => {
      const d = dragRef.current
      dragRef.current = null
      setDrag(null)
      if (!d) return

      if (d.mode === 'create' && !d.moved) {
        setSelectedKey(null)
        return
      }

      if (d.durationSec <= 0) return

      const base = windowsRef.current
      let nextList: DowntimeWindowSec[]
      if (d.mode === 'create') {
        nextList = [
          ...base,
          {
            rowKey: d.rowKey,
            machineId: d.machineId,
            offsetSec: d.offsetSec,
            durationSec: d.durationSec,
          },
        ]
      } else {
        nextList = base.map((w) =>
          w.rowKey === d.rowKey
            ? { ...w, offsetSec: d.offsetSec, durationSec: d.durationSec }
            : w,
        )
      }

      const merged = mergeMachineWindows(nextList)
      onChangeWindows(merged)
      // Keep selection if window still exists under same key
      if (merged.some((w) => w.rowKey === d.rowKey)) {
        setSelectedKey(d.rowKey)
      } else {
        setSelectedKey(null)
      }
    }

    // Continuous smooth expansion while pointer stays held near right edge
    const edgeTimer = window.setInterval(() => {
      maybeAutoExpand(lastPointerClientXRef.current)
    }, 280)

    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('pointercancel', onPointerUp)
    return () => {
      window.clearInterval(edgeTimer)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('pointercancel', onPointerUp)
    }
  }, [isDragging, onChangeWindows, updateDragFromClientX])

  const startTrackCreate = (e: React.PointerEvent<HTMLDivElement>, machineId: number) => {
    if (e.button !== 0) return
    const rect = e.currentTarget.getBoundingClientRect()
    const relX = Math.max(0, Math.min(rect.width, e.clientX - rect.left))
    const anchorSec = snapValue((relX / Math.max(1, rect.width)) * effectiveHorizonSec, snapSec)
    lastPointerClientXRef.current = e.clientX

    const nextDrag: ActiveDrag = {
      mode: 'create',
      machineId,
      rowKey: makeDowntimeRowKey(),
      trackLeft: rect.left,
      trackWidth: rect.width,
      startClientX: e.clientX,
      moved: false,
      anchorSec,
      origOffsetSec: anchorSec,
      origDurationSec: snapSec,
      pointerStartSec: anchorSec,
      offsetSec: anchorSec,
      durationSec: snapSec,
    }
    dragRef.current = nextDrag
    setDrag(nextDrag)
  }

  const startBlockDrag = (
    e: React.PointerEvent<HTMLDivElement>,
    mode: Exclude<DragMode, 'create'>,
    win: DowntimeWindowSec,
  ) => {
    if (e.button !== 0) return
    e.stopPropagation()
    const trackEl = e.currentTarget.closest('[data-downtime-track="true"]') as HTMLElement | null
    if (!trackEl) return
    const rect = trackEl.getBoundingClientRect()
    const relX = Math.max(0, Math.min(rect.width, e.clientX - rect.left))
    const pointerSec = snapValue((relX / Math.max(1, rect.width)) * effectiveHorizonSec, snapSec)
    lastPointerClientXRef.current = e.clientX

    setSelectedKey(win.rowKey)
    const nextDrag: ActiveDrag = {
      mode,
      machineId: win.machineId,
      rowKey: win.rowKey,
      trackLeft: rect.left,
      trackWidth: rect.width,
      startClientX: e.clientX,
      moved: false,
      anchorSec: win.offsetSec,
      origOffsetSec: win.offsetSec,
      origDurationSec: win.durationSec,
      pointerStartSec: pointerSec,
      offsetSec: win.offsetSec,
      durationSec: win.durationSec,
    }
    dragRef.current = nextDrag
    setDrag(nextDrag)
  }

  const handleExpandHorizon = () => {
    setHorizonSec(nextHorizonUp(effectiveHorizonSec))
  }

  const handleShrinkHorizon = () => {
    setHorizonSec(prevHorizonDown(effectiveHorizonSec, maxWindowEndSec))
  }

  const handleFitHorizon = () => {
    setHorizonSec(fitHorizonForMaxEnd(maxWindowEndSec))
  }

  if (sortedMachines.length === 0) {
    return (
      <Box
        sx={{
          p: '20px',
          borderRadius: '6px',
          border: '1px dashed #dadce0',
          backgroundColor: '#ffffff',
          textAlign: 'center',
          color: '#5f6368',
          fontSize: '13px',
        }}
      >
        Select a valid factory configuration to configure machine downtime windows.
      </Box>
    )
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
      {/* Interactive Toolbar: Snap + Horizon controls */}
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '10px',
          flexWrap: 'wrap',
        }}
      >
        {/* Snap Selector */}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <Typography sx={{ fontSize: '12px', fontWeight: 600, color: '#5f6368' }}>
            Snap:
          </Typography>
          <Box
            sx={{
              display: 'inline-flex',
              border: '1px solid #dadce0',
              borderRadius: '6px',
              backgroundColor: '#ffffff',
              overflow: 'hidden',
            }}
          >
            {SNAP_OPTIONS.map((opt, idx) => {
              const active = snapSec === opt.sec
              return (
                <Button
                  key={opt.label}
                  size="small"
                  onClick={() => setSnapSec(opt.sec)}
                  sx={{
                    minWidth: '38px',
                    px: '8px',
                    py: '2px',
                    borderRadius: 0,
                    borderLeft: idx > 0 ? '1px solid #eceff1' : 'none',
                    textTransform: 'none',
                    fontSize: '11.5px',
                    fontFamily: 'monospace',
                    fontWeight: active ? 700 : 500,
                    backgroundColor: active ? '#e6f4ea' : 'transparent',
                    color: active ? '#137333' : '#3c4043',
                    '&:hover': {
                      backgroundColor: active ? '#e6f4ea' : '#f1f3f4',
                    },
                  }}
                >
                  {opt.label}
                </Button>
              )
            })}
          </Box>

          {/* Horizon Scale Controls */}
          <Typography sx={{ fontSize: '12px', fontWeight: 600, color: '#5f6368', ml: '4px' }}>
            Scale:
          </Typography>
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
            <Tooltip title="Shrink time horizon">
              <span>
                <IconButton
                  size="small"
                  onClick={handleShrinkHorizon}
                  disabled={effectiveHorizonSec <= Math.max(4 * 3600, maxWindowEndSec)}
                  sx={{ borderRadius: 0, p: '3px 6px', color: '#3c4043' }}
                >
                  <ZoomInIcon sx={{ fontSize: '15px' }} />
                </IconButton>
              </span>
            </Tooltip>
            <Typography
              sx={{
                fontSize: '11.5px',
                fontFamily: 'monospace',
                fontVariantNumeric: 'tabular-nums',
                fontWeight: 600,
                color: '#202124',
                minWidth: '48px',
                textAlign: 'center',
                borderLeft: '1px solid #eceff1',
                borderRight: '1px solid #eceff1',
                px: '6px',
                py: '2px',
              }}
            >
              0–{formatOffsetTime(effectiveHorizonSec)}
            </Typography>
            <Tooltip title="Expand time horizon (also expands automatically while dragging right)">
              <IconButton
                size="small"
                onClick={handleExpandHorizon}
                sx={{ borderRadius: 0, p: '3px 6px', color: '#3c4043' }}
              >
                <ZoomOutIcon sx={{ fontSize: '15px' }} />
              </IconButton>
            </Tooltip>
            <Tooltip title="Fit scale to existing windows">
              <Button
                size="small"
                onClick={handleFitHorizon}
                startIcon={<FitScreenIcon sx={{ fontSize: '14px !important' }} />}
                sx={{
                  borderRadius: 0,
                  borderLeft: '1px solid #eceff1',
                  textTransform: 'none',
                  fontSize: '11.5px',
                  fontWeight: 500,
                  color: '#3c4043',
                  minWidth: 0,
                  px: '8px',
                  py: '2px',
                }}
              >
                Fit
              </Button>
            </Tooltip>
          </Box>
        </Box>

        <Typography sx={{ fontSize: '11.5px', color: '#5f6368' }}>
          Drag track to add · Drag edges to resize · Drag block to move · Click × or Delete to remove
        </Typography>
      </Box>

      {/* Timeline Grid Container */}
      <Box
        sx={{
          border: '1px solid #dadce0',
          borderRadius: '8px',
          backgroundColor: '#ffffff',
          overflow: 'hidden',
          userSelect: 'none',
        }}
      >
        {/* Top Time Ruler */}
        <Box
          sx={{
            display: 'flex',
            height: '36px',
            backgroundColor: '#f8f9fa',
            borderBottom: '1px solid #dadce0',
          }}
        >
          <Box
            sx={{
              width: `${LEFT_COL_WIDTH}px`,
              flexShrink: 0,
              px: '12px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              borderRight: '1px solid #dadce0',
            }}
          >
            <Typography sx={{ fontSize: '11.5px', fontWeight: 600, color: '#3c4043' }}>
              Machines ({sortedMachines.length})
            </Typography>
            <Typography sx={{ fontSize: '10.5px', color: '#80868b', fontFamily: 'monospace' }}>
              #1 → #{sortedMachines[sortedMachines.length - 1]?.id}
            </Typography>
          </Box>

          <Box sx={{ position: 'relative', flex: 1, minWidth: 0, height: '100%' }}>
            {/* Minor ticks */}
            {axis.minor.map((mt) => {
              const pct = (mt / effectiveHorizonSec) * 100
              return (
                <Box
                  key={`dt-min-${mt}`}
                  sx={{
                    position: 'absolute',
                    left: `${pct}%`,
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
              const pct = (tick.seconds / effectiveHorizonSec) * 100
              const isZero = tick.seconds === 0
              const isEnd = Math.abs(tick.seconds - effectiveHorizonSec) < 1
              return (
                <Box
                  key={`dt-maj-${tick.seconds}`}
                  sx={{
                    position: 'absolute',
                    left: `${pct}%`,
                    bottom: 0,
                    height: '100%',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'flex-end',
                    alignItems: isZero ? 'flex-start' : isEnd ? 'flex-end' : 'center',
                    transform: isZero
                      ? 'none'
                      : isEnd
                        ? 'translateX(-100%)'
                        : 'translateX(-50%)',
                    pointerEvents: 'none',
                  }}
                >
                  <Typography
                    sx={{
                      fontSize: '10.5px',
                      fontFamily: 'monospace',
                      fontVariantNumeric: 'tabular-nums',
                      fontWeight: isZero ? 700 : 500,
                      color: isZero ? '#202124' : '#5f6368',
                      px: isZero || isEnd ? '4px' : 0,
                      mb: '2px',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {tick.label}
                  </Typography>
                  <Box sx={{ width: '1px', height: '6px', backgroundColor: '#80868b' }} />
                </Box>
              )
            })}

            {/* Hover crosshair time pill */}
            {hoverTimeSec !== null && !drag && (
              <Box
                sx={{
                  position: 'absolute',
                  left: `${(hoverTimeSec / effectiveHorizonSec) * 100}%`,
                  bottom: 0,
                  transform: 'translateX(-50%)',
                  px: '5px',
                  py: '1px',
                  borderRadius: '3px 3px 0 0',
                  backgroundColor: '#202124',
                  color: '#ffffff',
                  pointerEvents: 'none',
                  zIndex: 4,
                }}
              >
                <Typography
                  sx={{
                    fontSize: '10px',
                    fontFamily: 'monospace',
                    fontWeight: 600,
                    whiteSpace: 'nowrap',
                  }}
                >
                  {formatOffsetTime(hoverTimeSec)}
                </Typography>
              </Box>
            )}
          </Box>
        </Box>

        {/* Machine Rows */}
        <Box sx={{ maxHeight: '420px', overflowY: 'auto' }}>
          {sortedMachines.map((machine, idx) => {
            const rowBg = idx % 2 === 1 ? '#fafbfc' : '#ffffff'
            const typeColor = getMachineColor(machine.typeId)
            const machineWindows = windowsByMachine.get(machine.id) ?? []
            const totalDowntimeSec = machineWindows.reduce((sum, w) => sum + w.durationSec, 0)
            const isCreatingHere = drag?.mode === 'create' && drag.machineId === machine.id && drag.moved

            return (
              <Box
                key={machine.id}
                sx={{
                  display: 'flex',
                  height: `${ROW_HEIGHT}px`,
                  backgroundColor: rowBg,
                  borderBottom: idx < sortedMachines.length - 1 ? '1px solid #eceff1' : 'none',
                }}
              >
                {/* Left Machine Label */}
                <Box
                  sx={{
                    width: `${LEFT_COL_WIDTH}px`,
                    flexShrink: 0,
                    borderRight: '1px solid #dadce0',
                    display: 'flex',
                    alignItems: 'center',
                    pl: '8px',
                    pr: '10px',
                    gap: '8px',
                  }}
                >
                  <Box
                    sx={{
                      width: '4px',
                      height: '30px',
                      borderRadius: '2px',
                      backgroundColor: typeColor,
                      flexShrink: 0,
                    }}
                  />
                  <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Typography
                      sx={{
                        fontSize: '12px',
                        fontWeight: 600,
                        color: '#202124',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        lineHeight: 1.25,
                      }}
                      title={`#${machine.id} · ${machine.typeName} (Type ${machine.typeId})`}
                    >
                      #{machine.id} · {machine.typeName}
                    </Typography>
                    <Typography
                      sx={{
                        fontSize: '10.5px',
                        fontFamily: 'monospace',
                        color: machineWindows.length > 0 ? '#475569' : '#9aa0a6',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {machineWindows.length === 0
                        ? `Type ${machine.typeId} · always up`
                        : `${machineWindows.length} win · ${formatOffsetTime(totalDowntimeSec)}`}
                    </Typography>
                  </Box>
                </Box>

                {/* Interactive Timeline Track */}
                <Box
                  data-downtime-track="true"
                  onPointerDown={(e) => startTrackCreate(e, machine.id)}
                  onPointerMove={(e) => {
                    if (drag) return
                    const rect = e.currentTarget.getBoundingClientRect()
                    const relX = Math.max(0, Math.min(rect.width, e.clientX - rect.left))
                    const t = snapValue((relX / Math.max(1, rect.width)) * effectiveHorizonSec, snapSec)
                    setHoverTimeSec(t)
                  }}
                  onPointerLeave={() => {
                    if (!drag) setHoverTimeSec(null)
                  }}
                  sx={{
                    position: 'relative',
                    flex: 1,
                    minWidth: 0,
                    height: '100%',
                    cursor: drag ? (drag.mode === 'move' ? 'grabbing' : 'ew-resize') : 'crosshair',
                    touchAction: 'none',
                  }}
                >
                  {/* Minor gridlines */}
                  {axis.minor.map((mt) => (
                    <Box
                      key={`gmin-${mt}`}
                      sx={{
                        position: 'absolute',
                        left: `${(mt / effectiveHorizonSec) * 100}%`,
                        top: 0,
                        bottom: 0,
                        width: '1px',
                        borderLeft: '1px solid #f1f3f4',
                        pointerEvents: 'none',
                      }}
                    />
                  ))}

                  {/* Major gridlines */}
                  {axis.major.map((tick) => (
                    <Box
                      key={`gmaj-${tick.seconds}`}
                      sx={{
                        position: 'absolute',
                        left: `${(tick.seconds / effectiveHorizonSec) * 100}%`,
                        top: 0,
                        bottom: 0,
                        width: '1px',
                        borderLeft: tick.seconds === 0 ? 'none' : '1px solid #e8eaed',
                        pointerEvents: 'none',
                      }}
                    />
                  ))}

                  {/* Hover vertical hairline */}
                  {hoverTimeSec !== null && !drag && (
                    <Box
                      sx={{
                        position: 'absolute',
                        left: `${(hoverTimeSec / effectiveHorizonSec) * 100}%`,
                        top: 0,
                        bottom: 0,
                        width: '1px',
                        borderLeft: '1px dashed rgba(26, 115, 232, 0.45)',
                        pointerEvents: 'none',
                        zIndex: 1,
                      }}
                    />
                  )}

                  {/* Existing Downtime Blocks */}
                  {machineWindows.map((win) => {
                    const isBeingEdited = drag && drag.mode !== 'create' && drag.rowKey === win.rowKey
                    const offsetSec = isBeingEdited ? drag.offsetSec : win.offsetSec
                    const durationSec = isBeingEdited ? drag.durationSec : win.durationSec
                    const endSec = offsetSec + durationSec

                    const leftPct = (offsetSec / effectiveHorizonSec) * 100
                    const widthPct = Math.max(0.5, (durationSec / effectiveHorizonSec) * 100)
                    const isSelected = selectedKey === win.rowKey

                    const rangeText = `${formatOffsetTime(offsetSec)} → ${formatOffsetTime(endSec)}`
                    const durText = formatOffsetTime(durationSec)

                    return (
                      <Tooltip
                        key={win.rowKey}
                        title={`${rangeText} (${durText}) · Drag to move, edges to resize`}
                        arrow
                        placement="top"
                        disableHoverListener={Boolean(drag)}
                      >
                        <Box
                          onPointerDown={(e) => startBlockDrag(e, 'move', win)}
                          onClick={(e) => {
                            e.stopPropagation()
                            setSelectedKey(win.rowKey)
                          }}
                          sx={{
                            position: 'absolute',
                            left: `${leftPct}%`,
                            top: `${BLOCK_PAD_Y}px`,
                            width: `${widthPct}%`,
                            minWidth: '14px',
                            height: `${BLOCK_HEIGHT}px`,
                            borderRadius: '4px',
                            background: isBeingEdited
                              ? 'repeating-linear-gradient(-45deg, rgba(26, 115, 232, 0.22), rgba(26, 115, 232, 0.22) 5px, rgba(232, 240, 254, 0.7) 5px, rgba(232, 240, 254, 0.7) 10px)'
                              : 'repeating-linear-gradient(-45deg, rgba(100, 116, 139, 0.24), rgba(100, 116, 139, 0.24) 5px, rgba(226, 232, 240, 0.55) 5px, rgba(226, 232, 240, 0.55) 10px)',
                            border: isSelected || isBeingEdited
                              ? '1.5px solid #1a73e8'
                              : '1px solid #64748b',
                            boxShadow: isSelected || isBeingEdited
                              ? '0 1px 6px rgba(26, 115, 232, 0.25)'
                              : 'none',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: isBeingEdited ? 'grabbing' : 'grab',
                            zIndex: isBeingEdited ? 6 : isSelected ? 4 : 2,
                            boxSizing: 'border-box',
                            px: '8px',
                            '&:hover .dt-delete-btn': {
                              opacity: 1,
                            },
                          }}
                        >
                          {/* Left Resize Handle */}
                          <Box
                            onPointerDown={(e) => startBlockDrag(e, 'resize-left', win)}
                            sx={{
                              position: 'absolute',
                              left: '-2px',
                              top: 0,
                              bottom: 0,
                              width: '7px',
                              cursor: 'ew-resize',
                              zIndex: 3,
                              '&:hover': {
                                backgroundColor: 'rgba(26, 115, 232, 0.28)',
                                borderRadius: '4px 0 0 4px',
                              },
                            }}
                          />

                          {/* Block Label */}
                          <Typography
                            component="span"
                            sx={{
                              fontSize: '10.5px',
                              fontFamily: 'monospace',
                              fontWeight: 600,
                              color: '#1e293b',
                              backgroundColor: 'rgba(255, 255, 255, 0.85)',
                              px: '5px',
                              py: '1px',
                              borderRadius: '3px',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              maxWidth: 'calc(100% - 14px)',
                              pointerEvents: 'none',
                            }}
                          >
                            {widthPct >= 14 ? `${rangeText} (${durText})` : durText}
                          </Typography>

                          {/* Right Resize Handle */}
                          <Box
                            onPointerDown={(e) => startBlockDrag(e, 'resize-right', win)}
                            sx={{
                              position: 'absolute',
                              right: '-2px',
                              top: 0,
                              bottom: 0,
                              width: '7px',
                              cursor: 'ew-resize',
                              zIndex: 3,
                              '&:hover': {
                                backgroundColor: 'rgba(26, 115, 232, 0.28)',
                                borderRadius: '0 4px 4px 0',
                              },
                            }}
                          />

                          {/* Quick Delete × Button */}
                          {!drag && (
                            <IconButton
                              className="dt-delete-btn"
                              size="small"
                              aria-label="Delete downtime window"
                              onPointerDown={(e) => e.stopPropagation()}
                              onClick={(e) => {
                                e.stopPropagation()
                                handleDeleteWindow(win.rowKey)
                              }}
                              sx={{
                                position: 'absolute',
                                top: '-7px',
                                right: '-7px',
                                width: '16px',
                                height: '16px',
                                p: 0,
                                backgroundColor: '#ffffff',
                                border: '1px solid #cbd5e1',
                                color: '#475569',
                                opacity: isSelected ? 1 : 0,
                                transition: 'opacity 0.12s ease',
                                zIndex: 5,
                                '&:hover': {
                                  backgroundColor: '#d93025',
                                  borderColor: '#d93025',
                                  color: '#ffffff',
                                },
                              }}
                            >
                              <CloseIcon sx={{ fontSize: '11px' }} />
                            </IconButton>
                          )}

                          {/* Live Floating Readout while moving/resizing */}
                          {isBeingEdited && (
                            <Box
                              sx={{
                                position: 'absolute',
                                top: '-26px',
                                left: '50%',
                                transform: 'translateX(-50%)',
                                px: '7px',
                                py: '2px',
                                borderRadius: '4px',
                                backgroundColor: '#202124',
                                color: '#ffffff',
                                pointerEvents: 'none',
                                whiteSpace: 'nowrap',
                                zIndex: 10,
                                boxShadow: '0 2px 6px rgba(0,0,0,0.2)',
                              }}
                            >
                              <Typography
                                sx={{ fontSize: '10.5px', fontFamily: 'monospace', fontWeight: 600 }}
                              >
                                {rangeText} ({durText})
                              </Typography>
                            </Box>
                          )}
                        </Box>
                      </Tooltip>
                    )
                  })}

                  {/* Active Creation Preview Block */}
                  {isCreatingHere && drag && (
                    <Box
                      sx={{
                        position: 'absolute',
                        left: `${(drag.offsetSec / effectiveHorizonSec) * 100}%`,
                        top: `${BLOCK_PAD_Y}px`,
                        width: `${Math.max(0.5, (drag.durationSec / effectiveHorizonSec) * 100)}%`,
                        minWidth: '10px',
                        height: `${BLOCK_HEIGHT}px`,
                        borderRadius: '4px',
                        background:
                          'repeating-linear-gradient(-45deg, rgba(46, 125, 50, 0.22), rgba(46, 125, 50, 0.22) 5px, rgba(230, 244, 234, 0.72) 5px, rgba(230, 244, 234, 0.72) 10px)',
                        border: '1.5px dashed #2e7d32',
                        pointerEvents: 'none',
                        zIndex: 7,
                        boxSizing: 'border-box',
                      }}
                    >
                      <Box
                        sx={{
                          position: 'absolute',
                          top: '-26px',
                          left: '50%',
                          transform: 'translateX(-50%)',
                          px: '7px',
                          py: '2px',
                          borderRadius: '4px',
                          backgroundColor: '#1b5e20',
                          color: '#ffffff',
                          whiteSpace: 'nowrap',
                          boxShadow: '0 2px 6px rgba(0,0,0,0.2)',
                        }}
                      >
                        <Typography
                          sx={{ fontSize: '10.5px', fontFamily: 'monospace', fontWeight: 600 }}
                        >
                          {formatOffsetTime(drag.offsetSec)} →{' '}
                          {formatOffsetTime(drag.offsetSec + drag.durationSec)} (
                          {formatOffsetTime(drag.durationSec)})
                        </Typography>
                      </Box>
                    </Box>
                  )}
                </Box>
              </Box>
            )
          })}
        </Box>
      </Box>
    </Box>
  )
}
