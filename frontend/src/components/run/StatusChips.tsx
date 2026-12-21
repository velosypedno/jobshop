import { Box, Chip, CircularProgress, IconButton, Tooltip } from '@mui/material'
import RefreshIcon from '@mui/icons-material/Refresh'
import { BatchStatus, RunStatus } from '../../types'

const RUN_STATUS_STYLES: Record<RunStatus, { label: string; bg: string; color: string }> = {
  [RunStatus.PENDING]: { label: 'Pending', bg: '#f1f3f4', color: '#5f6368' },
  [RunStatus.RUNNING]: { label: 'Running', bg: '#e8f0fe', color: '#1967d2' },
  [RunStatus.COMPLETED]: { label: 'Completed', bg: '#e8f5e9', color: '#2e7d32' },
  [RunStatus.FAILED]: { label: 'Failed', bg: '#fce8e6', color: '#c5221f' },
}

const BATCH_STATUS_STYLES: Record<BatchStatus, { label: string; bg: string; color: string }> = {
  [BatchStatus.PENDING]: { label: 'Pending', bg: '#f1f3f4', color: '#5f6368' },
  [BatchStatus.RUNNING]: { label: 'Running', bg: '#e8f0fe', color: '#1967d2' },
  [BatchStatus.COMPLETED]: { label: 'Completed', bg: '#e8f5e9', color: '#2e7d32' },
  [BatchStatus.COMPLETED_WITH_ERRORS]: { label: 'Partial', bg: '#fef7e0', color: '#b06000' },
  [BatchStatus.FAILED]: { label: 'Failed', bg: '#fce8e6', color: '#c5221f' },
}

export function RunStatusChip({ status }: { status: RunStatus }) {
  const s = RUN_STATUS_STYLES[status] ?? { label: status, bg: '#f1f3f4', color: '#5f6368' }
  return (
    <Chip
      size="small"
      icon={
        status === RunStatus.RUNNING ? (
          <CircularProgress size={10} sx={{ color: s.color, ml: '6px !important' }} />
        ) : undefined
      }
      label={s.label}
      sx={{
        height: '22px',
        fontSize: '11px',
        fontWeight: 600,
        backgroundColor: s.bg,
        color: s.color,
        borderRadius: '4px',
      }}
    />
  )
}

export function BatchStatusChip({ status }: { status: BatchStatus }) {
  const s = BATCH_STATUS_STYLES[status] ?? { label: status, bg: '#f1f3f4', color: '#5f6368' }
  return (
    <Chip
      size="small"
      icon={
        status === BatchStatus.RUNNING ? (
          <CircularProgress size={10} sx={{ color: s.color, ml: '6px !important' }} />
        ) : undefined
      }
      label={s.label}
      sx={{
        height: '22px',
        fontSize: '11px',
        fontWeight: 600,
        backgroundColor: s.bg,
        color: s.color,
        borderRadius: '4px',
      }}
    />
  )
}

export const AggregateStatusChip = BatchStatusChip

export function isRunActive(status: RunStatus): boolean {
  return status === RunStatus.PENDING || status === RunStatus.RUNNING
}

export function isBatchActive(status: BatchStatus): boolean {
  return status === BatchStatus.PENDING || status === BatchStatus.RUNNING
}

export const isAggregateActive = isBatchActive

export function formatRuntimeMs(ms?: number | null): string {
  if (ms === null || ms === undefined) return '—'
  if (ms < 1000) return `${ms} ms`
  return `${(ms / 1000).toFixed(2)} s`
}

export function formatSecondsDisplay(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '0s'
  const total = Math.round(sec)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  if (h > 0) return s > 0 ? `${h}h ${m}m ${s}s` : m > 0 ? `${h}h ${m}m` : `${h}h`
  if (m > 0) return s > 0 ? `${m}m ${s}s` : `${m}m`
  return `${s}s`
}

interface LivePollingIndicatorProps {
  active: boolean
  onRefresh: () => void
  refreshing?: boolean
}

export function LivePollingIndicator({ active, onRefresh, refreshing }: LivePollingIndicatorProps) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
      {active && (
        <Chip
          size="small"
          icon={<CircularProgress size={10} sx={{ color: '#1967d2', ml: '6px !important' }} />}
          label="Live · 5s"
          sx={{
            height: '24px',
            fontSize: '11px',
            fontWeight: 600,
            backgroundColor: '#e8f0fe',
            color: '#1967d2',
            borderRadius: '6px',
          }}
        />
      )}
      <Tooltip title="Refresh now">
        <IconButton
          size="small"
          onClick={onRefresh}
          disabled={refreshing}
          sx={{ color: '#5f6368', '&:hover': { color: '#202124', backgroundColor: '#f1f3f4' } }}
        >
          <RefreshIcon fontSize="small" />
        </IconButton>
      </Tooltip>
    </Box>
  )
}
