import { Box, Typography } from '@mui/material'
import { formatHoursDecimal, formatOffsetTime, type GanttOpBlock } from './ganttModel'

interface GanttTooltipProps {
  op: GanttOpBlock
  x: number
  y: number
  isPinned: boolean
}

const TOOLTIP_WIDTH = 286
const TOOLTIP_EST_HEIGHT = 180
const CURSOR_OFFSET = 14

export function GanttTooltip({ op, x, y, isPinned }: GanttTooltipProps) {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800

  let left = x + CURSOR_OFFSET
  if (left + TOOLTIP_WIDTH > vw - 12) {
    left = Math.max(12, x - TOOLTIP_WIDTH - CURSOR_OFFSET)
  }

  let top = y + CURSOR_OFFSET
  if (top + TOOLTIP_EST_HEIGHT > vh - 12) {
    top = Math.max(12, y - TOOLTIP_EST_HEIGHT - CURSOR_OFFSET)
  }

  return (
    <Box
      sx={{
        position: 'fixed',
        left: `${left}px`,
        top: `${top}px`,
        width: `${TOOLTIP_WIDTH}px`,
        zIndex: 1700,
        pointerEvents: 'none',
        backgroundColor: 'rgba(32, 33, 36, 0.96)',
        color: '#f8f9fa',
        borderRadius: '8px',
        border: '1px solid rgba(255,255,255,0.1)',
        borderLeft: `4px solid ${op.color.fill}`,
        boxShadow: '0 8px 24px rgba(0, 0, 0, 0.24)',
        overflow: 'hidden',
      }}
    >
      <Box sx={{ p: '10px 12px', display: 'flex', flexDirection: 'column', gap: '7px' }}>
        {/* Operation header */}
        <Box sx={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '8px' }}>
          <Typography
            sx={{
              fontSize: '13px',
              fontWeight: 600,
              color: '#ffffff',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {op.opName}
          </Typography>
          <Typography
            sx={{
              fontSize: '11px',
              fontFamily: 'monospace',
              color: '#9aa0a6',
              flexShrink: 0,
            }}
          >
            Op #{op.opId}
          </Typography>
        </Box>

        {/* Job & Machine */}
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Box
              sx={{
                width: '9px',
                height: '9px',
                borderRadius: '2px',
                backgroundColor: op.color.fill,
                flexShrink: 0,
              }}
            />
            <Typography sx={{ fontSize: '12px', color: '#e8eaed', fontWeight: 500 }}>
              {op.jobName}{' '}
              <Box component="span" sx={{ fontFamily: 'monospace', color: '#9aa0a6', fontSize: '11px' }}>
                (#{op.jobId})
              </Box>
            </Typography>
          </Box>
          <Typography sx={{ fontSize: '11.5px', color: '#bdc1c6' }}>
            Machine: <strong style={{ color: '#f1f3f4', fontWeight: 500 }}>{op.machineName}</strong>
          </Typography>
        </Box>

        {/* Timing table */}
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            borderTop: '1px solid rgba(255,255,255,0.1)',
            borderBottom: '1px solid rgba(255,255,255,0.08)',
            py: '6px',
            gap: '6px',
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          <Box>
            <Typography sx={{ fontSize: '10px', color: '#9aa0a6' }}>Start</Typography>
            <Typography sx={{ fontSize: '12px', fontFamily: 'monospace', fontWeight: 600, color: '#ffffff' }}>
              {formatOffsetTime(op.offsetSec)}
            </Typography>
            <Typography sx={{ fontSize: '10px', fontFamily: 'monospace', color: '#9aa0a6' }}>
              {formatHoursDecimal(op.offsetSec)}
            </Typography>
          </Box>
          <Box sx={{ borderLeft: '1px solid rgba(255,255,255,0.08)', pl: '8px' }}>
            <Typography sx={{ fontSize: '10px', color: '#9aa0a6' }}>Duration</Typography>
            <Typography sx={{ fontSize: '12px', fontFamily: 'monospace', fontWeight: 600, color: '#81c995' }}>
              {formatOffsetTime(op.durationSec)}
            </Typography>
            <Typography sx={{ fontSize: '10px', fontFamily: 'monospace', color: '#9aa0a6' }}>
              {formatHoursDecimal(op.durationSec)}
            </Typography>
          </Box>
          <Box sx={{ borderLeft: '1px solid rgba(255,255,255,0.08)', pl: '8px' }}>
            <Typography sx={{ fontSize: '10px', color: '#9aa0a6' }}>End</Typography>
            <Typography sx={{ fontSize: '12px', fontFamily: 'monospace', fontWeight: 600, color: '#ffffff' }}>
              {formatOffsetTime(op.endSec)}
            </Typography>
            <Typography sx={{ fontSize: '10px', fontFamily: 'monospace', color: '#9aa0a6' }}>
              {formatHoursDecimal(op.endSec)}
            </Typography>
          </Box>
        </Box>

        {/* Footer */}
        <Box
          sx={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontSize: '10.5px',
            color: '#9aa0a6',
          }}
        >
          <span>
            Deps: {op.predecessors.length} pred · {op.successors.length} succ
          </span>
          <span>{isPinned ? 'Click to unpin' : 'Click to pin job'}</span>
        </Box>
      </Box>
    </Box>
  )
}
