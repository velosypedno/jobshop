import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import {
  Box,
  Chip,
  IconButton,
  LinearProgress,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from '@mui/material'
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined'
import OpenInNewIcon from '@mui/icons-material/OpenInNew'
import type { RunSetItem, SolverItem } from '../../types'
import { getFamilyStyle } from '../solver/familyMeta'
import { SolverParamsChips } from '../solver/SolverParamsChips'
import { AggregateStatusChip, formatRuntimeMs } from './StatusChips'

export type BatchRankMetric = 'mean' | 'median' | 'best' | 'runtime'
export type BatchTableView = 'detailed' | 'compact'

export interface RankedRunSet {
  runSet: RunSetItem
  rank: number | null
  metricValue: number | null
  gapPct: number | null
}

export const METRIC_LABELS: Record<BatchRankMetric, string> = {
  median: 'Median',
  best: 'Best',
  mean: 'Mean',
  runtime: 'Runtime',
}

export function extractMetricValue(rs: RunSetItem, metric: BatchRankMetric): number | null {
  if (!rs.stats) return null
  switch (metric) {
    case 'median':
      return rs.stats.median_makespan_seconds
    case 'best':
      return rs.stats.best_makespan_seconds
    case 'mean':
      return rs.stats.mean_makespan_seconds
    case 'runtime':
      return rs.stats.mean_runtime_ms
  }
}

export function formatWinnerMetric(rs: RunSetItem, metric: BatchRankMetric): string {
  if (!rs.stats) return '—'
  switch (metric) {
    case 'median':
      return rs.stats.median_makespan_display
    case 'best':
      return rs.stats.best_makespan_display
    case 'mean':
      return rs.stats.mean_makespan_display
    case 'runtime':
      return formatRuntimeMs(Math.round(rs.stats.mean_runtime_ms))
  }
}

export function rankProblemRunSets(
  items: RunSetItem[],
  metric: BatchRankMetric,
): RankedRunSet[] {
  const sorted = [...items].sort((a, b) => {
    const va = extractMetricValue(a, metric)
    const vb = extractMetricValue(b, metric)
    if (va === null && vb === null) return a.id.localeCompare(b.id)
    if (va === null) return 1
    if (vb === null) return -1
    if (va !== vb) return va - vb
    // Tie-breaker: best makespan, then runtime
    const ba = a.stats?.best_makespan_seconds ?? Infinity
    const bb = b.stats?.best_makespan_seconds ?? Infinity
    if (ba !== bb) return ba - bb
    return (a.stats?.mean_runtime_ms ?? Infinity) - (b.stats?.mean_runtime_ms ?? Infinity)
  })

  const leaderVal = sorted.length > 0 ? extractMetricValue(sorted[0], metric) : null
  return sorted.map((rs, idx) => {
    const val = extractMetricValue(rs, metric)
    if (val === null) {
      return { runSet: rs, rank: null, metricValue: null, gapPct: null }
    }
    const rank = idx + 1
    const gapPct =
      leaderVal !== null && leaderVal > 0 ? ((val - leaderVal) / leaderVal) * 100 : 0
    return { runSet: rs, rank, metricValue: val, gapPct }
  })
}

interface RankControlsBarProps {
  metric: BatchRankMetric
  onMetricChange: (metric: BatchRankMetric) => void
  viewMode: BatchTableView
  onViewModeChange: (viewMode: BatchTableView) => void
  rightExtra?: ReactNode
}

export function RankControlsBar({
  metric,
  onMetricChange,
  viewMode,
  onViewModeChange,
  rightExtra,
}: RankControlsBarProps) {
  return (
    <Box
      sx={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '12px',
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
        <Typography sx={{ fontSize: '13px', fontWeight: 600, color: '#3c4043' }}>
          Rank Solvers By:
        </Typography>
        <ToggleButtonGroup
          size="small"
          exclusive
          value={metric}
          onChange={(_, next: BatchRankMetric | null) => {
            if (next) onMetricChange(next)
          }}
          sx={{
            '& .MuiToggleButton-root': {
              textTransform: 'none',
              px: '12px',
              py: '4px',
              fontSize: '12.5px',
              fontWeight: 500,
              color: '#5f6368',
              '&.Mui-selected': {
                backgroundColor: '#e8f5e9',
                color: '#2e7d32',
                fontWeight: 600,
                '&:hover': { backgroundColor: '#dcf0dd' },
              },
            },
          }}
        >
          <ToggleButton value="mean">Mean Makespan</ToggleButton>
          <ToggleButton value="median">Median Makespan</ToggleButton>
          <ToggleButton value="best">Best Makespan</ToggleButton>
          <ToggleButton value="runtime">Mean Runtime</ToggleButton>
        </ToggleButtonGroup>
      </Box>

      <Box sx={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
        <ToggleButtonGroup
          size="small"
          exclusive
          value={viewMode}
          onChange={(_, next: BatchTableView | null) => {
            if (next) onViewModeChange(next)
          }}
          sx={{
            '& .MuiToggleButton-root': {
              textTransform: 'none',
              px: '10px',
              py: '4px',
              fontSize: '12px',
              fontWeight: 500,
              color: '#5f6368',
              '&.Mui-selected': {
                backgroundColor: '#e8f0fe',
                color: '#1a73e8',
                fontWeight: 600,
                '&:hover': { backgroundColor: '#d2e3fc' },
              },
            },
          }}
        >
          <ToggleButton value="detailed">Detailed</ToggleButton>
          <ToggleButton value="compact">Compact</ToggleButton>
        </ToggleButtonGroup>

        {rightExtra}
      </Box>
    </Box>
  )
}

interface ProblemRankedSolversTableProps {
  rows: RankedRunSet[]
  metric: BatchRankMetric
  viewMode: BatchTableView
  solverById: Record<string, SolverItem>
  onDelete?: (runSet: RunSetItem) => void
}

export function ProblemRankedSolversTable({
  rows,
  metric,
  viewMode,
  solverById,
  onDelete,
}: ProblemRankedSolversTableProps) {
  const isCompact = viewMode === 'compact'

  return (
    <TableContainer sx={{ overflowX: 'auto' }}>
      <Table size="small">
        <TableHead>
          <TableRow sx={{ backgroundColor: '#fafbfc' }}>
            <TableCell sx={{ fontWeight: 600, fontSize: '12px', color: '#3c4043', width: '64px' }}>
              Rank
            </TableCell>
            <TableCell sx={{ fontWeight: 600, fontSize: '12px', color: '#3c4043' }}>
              Solver
            </TableCell>
            {!isCompact && (
              <>
                <TableCell sx={{ fontWeight: 600, fontSize: '12px', color: '#3c4043' }}>
                  Status
                </TableCell>
                <TableCell sx={{ fontWeight: 600, fontSize: '12px', color: '#3c4043', minWidth: '130px' }}>
                  Progress
                </TableCell>
              </>
            )}
            {(!isCompact || metric === 'best') && (
              <TableCell
                sx={{
                  fontWeight: 600,
                  fontSize: '12px',
                  color: metric === 'best' ? '#2e7d32' : '#3c4043',
                }}
              >
                Best
              </TableCell>
            )}
            {(!isCompact || metric === 'median') && (
              <TableCell
                sx={{
                  fontWeight: 600,
                  fontSize: '12px',
                  color: metric === 'median' ? '#2e7d32' : '#3c4043',
                }}
              >
                Median
              </TableCell>
            )}
            {(!isCompact || metric === 'mean' || metric === 'runtime') && (
              <TableCell
                sx={{
                  fontWeight: 600,
                  fontSize: '12px',
                  color: metric === 'mean' ? '#2e7d32' : '#3c4043',
                }}
              >
                Mean
              </TableCell>
            )}
            <TableCell sx={{ fontWeight: 600, fontSize: '12px', color: '#3c4043' }}>
              Δ vs #1
            </TableCell>
            {!isCompact && (
              <TableCell sx={{ fontWeight: 600, fontSize: '12px', color: '#3c4043' }}>
                Util
              </TableCell>
            )}
            <TableCell
              sx={{
                fontWeight: 600,
                fontSize: '12px',
                color: metric === 'runtime' ? '#2e7d32' : '#3c4043',
              }}
            >
              Runtime
            </TableCell>
            <TableCell align="right" sx={{ fontWeight: 600, fontSize: '12px', color: '#3c4043' }}>
              Actions
            </TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.map(({ runSet: rs, rank, gapPct }) => {
            const solverObj = solverById[rs.solver_id]
            const solverLabel = solverObj?.name || `Solver ${rs.solver_id.slice(0, 8)}…`
            const famStyle = solverObj ? getFamilyStyle(solverObj.family) : null
            const done = rs.counts.completed + rs.counts.failed
            const denom = Math.max(rs.counts.total, rs.planned_runs, 1)
            const pct = Math.min(100, Math.round((done / denom) * 100))
            const isWinner = rank === 1

            return (
              <TableRow
                key={rs.id}
                hover
                sx={{
                  backgroundColor: famStyle ? famStyle.rowBg : isWinner ? '#f4fbf4' : 'inherit',
                  '&:hover': famStyle ? { backgroundColor: `${famStyle.rowHoverBg} !important` } : undefined,
                  '&:last-child td': { borderBottom: 0 },
                }}
              >
                <TableCell
                  sx={
                    famStyle
                      ? { boxShadow: `inset 4px 0 0 ${famStyle.accent}` }
                      : undefined
                  }
                >
                  {rank !== null ? (
                    <Chip
                      size="small"
                      label={`#${rank}`}
                      sx={{
                        height: '22px',
                        minWidth: '34px',
                        fontFamily: 'monospace',
                        fontSize: '11.5px',
                        fontWeight: 700,
                        borderRadius: '4px',
                        backgroundColor:
                          rank === 1
                            ? '#2e7d32'
                            : rank === 2
                              ? '#e8f0fe'
                              : '#f1f3f4',
                        color:
                          rank === 1
                            ? '#ffffff'
                            : rank === 2
                              ? '#1a73e8'
                              : '#5f6368',
                      }}
                    />
                  ) : (
                    <Typography sx={{ fontSize: '12px', color: '#9aa0a6', fontFamily: 'monospace' }}>
                      —
                    </Typography>
                  )}
                </TableCell>

                <TableCell sx={{ maxWidth: isCompact ? 'none' : '420px' }}>
                  <Box sx={{ display: 'flex', flexDirection: 'column' }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                      <Typography
                        component={Link}
                        to={`/run-sets/${rs.id}`}
                        sx={{
                          fontSize: '13px',
                          fontWeight: isWinner ? 700 : 600,
                          color: '#202124',
                          textDecoration: 'none',
                          '&:hover': { color: '#2e7d32', textDecoration: 'underline' },
                        }}
                      >
                        {solverLabel}
                      </Typography>
                      {famStyle && (
                        <Chip
                          size="small"
                          label={famStyle.label}
                          sx={{
                            height: '18px',
                            fontSize: '10px',
                            fontWeight: 600,
                            backgroundColor: famStyle.bg,
                            color: famStyle.color,
                            borderRadius: '4px',
                          }}
                        />
                      )}
                      {solverObj?.subtype && (
                        <Chip
                          size="small"
                          label={solverObj.subtype}
                          sx={{
                            height: '18px',
                            fontSize: '10px',
                            fontFamily: 'monospace',
                            backgroundColor: '#f1f3f4',
                            color: '#5f6368',
                            borderRadius: '4px',
                          }}
                        />
                      )}
                    </Box>
                    {solverObj && <SolverParamsChips params={solverObj.params} />}
                  </Box>
                </TableCell>

                {!isCompact && (
                  <>
                    <TableCell>
                      <AggregateStatusChip status={rs.status} />
                    </TableCell>

                    <TableCell>
                      <Box sx={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', fontFamily: 'monospace', color: '#3c4043' }}>
                          <span>
                            {rs.counts.completed}/{rs.planned_runs}
                            {rs.counts.failed > 0 ? ` (${rs.counts.failed} err)` : ''}
                          </span>
                          <span>{pct}%</span>
                        </Box>
                        <LinearProgress
                          variant="determinate"
                          value={pct}
                          sx={{
                            height: '5px',
                            borderRadius: '999px',
                            backgroundColor: '#e8eaed',
                            '& .MuiLinearProgress-bar': {
                              backgroundColor: rs.counts.failed > 0 ? '#f29900' : '#2e7d32',
                              borderRadius: '999px',
                            },
                          }}
                        />
                      </Box>
                    </TableCell>
                  </>
                )}

                {(!isCompact || metric === 'best') && (
                  <TableCell sx={{ fontFamily: 'monospace', fontSize: '12.5px', fontWeight: metric === 'best' ? 700 : 500, color: '#2e7d32' }}>
                    {rs.stats ? rs.stats.best_makespan_display : '—'}
                  </TableCell>
                )}

                {(!isCompact || metric === 'median') && (
                  <TableCell sx={{ fontFamily: 'monospace', fontSize: '12.5px', fontWeight: metric === 'median' ? 700 : 500, color: '#202124' }}>
                    {rs.stats ? rs.stats.median_makespan_display : '—'}
                  </TableCell>
                )}

                {(!isCompact || metric === 'mean' || metric === 'runtime') && (
                  <TableCell sx={{ fontFamily: 'monospace', fontSize: '12.5px', fontWeight: metric === 'mean' ? 700 : 400, color: metric === 'mean' ? '#202124' : '#5f6368' }}>
                    {rs.stats ? rs.stats.mean_makespan_display : '—'}
                  </TableCell>
                )}

                <TableCell sx={{ fontFamily: 'monospace', fontSize: '12px' }}>
                  {gapPct === null ? (
                    <span style={{ color: '#9aa0a6' }}>—</span>
                  ) : isWinner || gapPct <= 0.005 ? (
                    <Chip
                      size="small"
                      label="Best"
                      sx={{
                        height: '20px',
                        fontSize: '10.5px',
                        fontWeight: 700,
                        backgroundColor: '#e8f5e9',
                        color: '#2e7d32',
                        borderRadius: '4px',
                      }}
                    />
                  ) : (
                    <span style={{ color: gapPct > 10 ? '#c5221f' : '#b06000', fontWeight: 600 }}>
                      +{gapPct.toFixed(1)}%
                    </span>
                  )}
                </TableCell>

                {!isCompact && (
                  <TableCell sx={{ fontFamily: 'monospace', fontSize: '12px', color: '#5f6368' }}>
                    {rs.stats ? `${(rs.stats.mean_utilization * 100).toFixed(1)}%` : '—'}
                  </TableCell>
                )}

                <TableCell sx={{ fontFamily: 'monospace', fontSize: '12px', fontWeight: metric === 'runtime' ? 700 : 400, color: '#5f6368' }}>
                  {rs.stats ? formatRuntimeMs(Math.round(rs.stats.mean_runtime_ms)) : '—'}
                </TableCell>

                <TableCell align="right">
                  <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: '2px' }}>
                    <Tooltip title="Open Run Set details">
                      <IconButton
                        component={Link}
                        to={`/run-sets/${rs.id}`}
                        size="small"
                        sx={{ color: '#5f6368', '&:hover': { color: '#2e7d32' } }}
                      >
                        <OpenInNewIcon sx={{ fontSize: '16px' }} />
                      </IconButton>
                    </Tooltip>
                    {onDelete && (
                      <Tooltip title="Delete Run Set">
                        <IconButton
                          size="small"
                          onClick={() => onDelete(rs)}
                          sx={{ color: '#5f6368', '&:hover': { color: '#d93025' } }}
                        >
                          <DeleteOutlineIcon sx={{ fontSize: '16px' }} />
                        </IconButton>
                      </Tooltip>
                    )}
                  </Box>
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </TableContainer>
  )
}
