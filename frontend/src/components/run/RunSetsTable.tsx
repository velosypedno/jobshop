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
  Tooltip,
  Typography,
} from '@mui/material'
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined'
import EmojiEventsOutlinedIcon from '@mui/icons-material/EmojiEventsOutlined'
import OpenInNewIcon from '@mui/icons-material/OpenInNew'
import type { RunSetItem, SolverItem } from '../../types'
import { getFamilyStyle } from '../solver/familyMeta'
import { AggregateStatusChip } from './StatusChips'

interface RunSetsTableProps {
  runSets: RunSetItem[]
  problemNameById?: Record<string, string>
  solverById?: Record<string, SolverItem>
  batchNameById?: Record<string, string>
  hideProblemColumn?: boolean
  hideSolverColumn?: boolean
  hideBatchColumn?: boolean
  emptyMessage?: string
  onDelete?: (runSet: RunSetItem) => void
}

export function RunSetsTable({
  runSets,
  problemNameById = {},
  solverById = {},
  batchNameById = {},
  hideProblemColumn = false,
  hideSolverColumn = false,
  hideBatchColumn = false,
  emptyMessage = 'No run sets found.',
  onDelete,
}: RunSetsTableProps) {
  if (runSets.length === 0) {
    return (
      <Box
        sx={{
          p: '32px 24px',
          borderRadius: '8px',
          border: '1px dashed #dadce0',
          backgroundColor: '#f8f9fa',
          textAlign: 'center',
          color: '#5f6368',
          fontSize: '14px',
        }}
      >
        {emptyMessage}
      </Box>
    )
  }

  return (
    <TableContainer sx={{ border: '1px solid #e0e0e0', borderRadius: '8px', overflowX: 'auto' }}>
      <Table size="small">
        <TableHead>
          <TableRow sx={{ backgroundColor: '#f8f9fa' }}>
            <TableCell sx={{ fontWeight: 600, fontSize: '12px', color: '#3c4043' }}>Run Set</TableCell>
            {!hideProblemColumn && (
              <TableCell sx={{ fontWeight: 600, fontSize: '12px', color: '#3c4043' }}>Problem</TableCell>
            )}
            {!hideSolverColumn && (
              <TableCell sx={{ fontWeight: 600, fontSize: '12px', color: '#3c4043' }}>Solver</TableCell>
            )}
            {!hideBatchColumn && (
              <TableCell sx={{ fontWeight: 600, fontSize: '12px', color: '#3c4043' }}>Batch</TableCell>
            )}
            <TableCell sx={{ fontWeight: 600, fontSize: '12px', color: '#3c4043' }}>Status</TableCell>
            <TableCell sx={{ fontWeight: 600, fontSize: '12px', color: '#3c4043', minWidth: '150px' }}>
              Progress
            </TableCell>
            <TableCell sx={{ fontWeight: 600, fontSize: '12px', color: '#3c4043', whiteSpace: 'nowrap' }}>
              Best / Median
            </TableCell>
            <TableCell sx={{ fontWeight: 600, fontSize: '12px', color: '#3c4043' }}>Mean Util</TableCell>
            <TableCell align="right" sx={{ fontWeight: 600, fontSize: '12px', color: '#3c4043' }}>
              Actions
            </TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {runSets.map((rs) => {
            const problemLabel = problemNameById[rs.problem_id] || `Problem ${rs.problem_id.slice(0, 8)}…`
            const solverObj = solverById[rs.solver_id]
            const solverLabel = solverObj?.name || `Solver ${rs.solver_id.slice(0, 8)}…`
            const famStyle = solverObj ? getFamilyStyle(solverObj.family) : null

            const done = rs.counts.completed + rs.counts.failed
            const denom = Math.max(rs.counts.total, rs.planned_runs, 1)
            const pct = Math.min(100, Math.round((done / denom) * 100))

            return (
              <TableRow key={rs.id} hover sx={{ '&:last-child td': { borderBottom: 0 } }}>
                <TableCell sx={{ maxWidth: '220px' }}>
                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                    <Typography
                      component={Link}
                      to={`/run-sets/${rs.id}`}
                      sx={{
                        fontSize: '13.5px',
                        fontWeight: 600,
                        color: '#1a73e8',
                        textDecoration: 'none',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        '&:hover': { textDecoration: 'underline' },
                      }}
                    >
                      {rs.name || `Set ${rs.id.slice(0, 8)}…`}
                    </Typography>
                    <Typography sx={{ fontSize: '11px', fontFamily: 'monospace', color: '#80868b' }}>
                      ×{rs.planned_runs} {rs.planned_runs === 1 ? 'run' : 'runs'} · {new Date(rs.created_at).toLocaleDateString()}
                    </Typography>
                  </Box>
                </TableCell>

                {!hideProblemColumn && (
                  <TableCell>
                    <Typography
                      component={Link}
                      to={`/problems/${rs.problem_id}`}
                      sx={{
                        fontSize: '13px',
                        fontWeight: 500,
                        color: '#202124',
                        textDecoration: 'none',
                        '&:hover': { color: '#1a73e8', textDecoration: 'underline' },
                      }}
                    >
                      {problemLabel}
                    </Typography>
                  </TableCell>
                )}

                {!hideSolverColumn && (
                  <TableCell>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                      <Typography
                        component={Link}
                        to={`/solvers/${rs.solver_id}`}
                        sx={{
                          fontSize: '13px',
                          fontWeight: 500,
                          color: '#202124',
                          textDecoration: 'none',
                          '&:hover': { color: '#1a73e8', textDecoration: 'underline' },
                        }}
                      >
                        {solverLabel}
                      </Typography>
                      {famStyle && (
                        <Chip
                          label={famStyle.label}
                          size="small"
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
                    </Box>
                  </TableCell>
                )}

                {!hideBatchColumn && (
                  <TableCell>
                    {rs.batch_id ? (
                      <Chip
                        component={Link}
                        to={`/batches/${rs.batch_id}`}
                        clickable
                        size="small"
                        label={batchNameById[rs.batch_id] || `Batch ${rs.batch_id.slice(0, 8)}…`}
                        sx={{
                          height: '20px',
                          fontSize: '11px',
                          fontWeight: 500,
                          backgroundColor: '#f1f3f4',
                          color: '#3c4043',
                          borderRadius: '4px',
                          textDecoration: 'none',
                        }}
                      />
                    ) : (
                      <Typography sx={{ fontSize: '12px', color: '#9aa0a6' }}>Standalone</Typography>
                    )}
                  </TableCell>
                )}

                <TableCell>
                  <AggregateStatusChip status={rs.status} />
                </TableCell>

                <TableCell>
                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: '#5f6368', fontFamily: 'monospace' }}>
                      <span>
                        {rs.counts.completed}/{rs.counts.total} ok
                        {rs.counts.failed > 0 ? ` · ${rs.counts.failed} err` : ''}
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

                <TableCell sx={{ fontFamily: 'monospace', fontSize: '12px', whiteSpace: 'nowrap' }}>
                  {rs.stats ? (
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: '1px' }}>
                      <Typography sx={{ fontSize: '12.5px', fontFamily: 'monospace', fontWeight: 700, color: '#2e7d32' }}>
                        {rs.stats.best_makespan_display}
                      </Typography>
                      <Typography sx={{ fontSize: '11px', fontFamily: 'monospace', color: '#5f6368' }}>
                        med {rs.stats.median_makespan_display}
                      </Typography>
                    </Box>
                  ) : (
                    <Typography sx={{ fontSize: '12px', color: '#9aa0a6' }}>—</Typography>
                  )}
                </TableCell>

                <TableCell sx={{ fontFamily: 'monospace', fontSize: '12px', color: '#3c4043', whiteSpace: 'nowrap' }}>
                  {rs.stats ? `${(rs.stats.mean_utilization * 100).toFixed(1)}%` : '—'}
                </TableCell>

                <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                  {rs.stats?.best_run_id && (
                    <Tooltip title="Open best run & Gantt chart">
                      <IconButton
                        component={Link}
                        to={`/runs/${rs.stats.best_run_id}`}
                        size="small"
                        sx={{ color: '#2e7d32', '&:hover': { backgroundColor: '#e8f5e9' } }}
                      >
                        <EmojiEventsOutlinedIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  )}
                  <Tooltip title="Open run set details">
                    <IconButton
                      component={Link}
                      to={`/run-sets/${rs.id}`}
                      size="small"
                      sx={{ color: '#5f6368', '&:hover': { color: '#1a73e8' } }}
                    >
                      <OpenInNewIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                  {onDelete && (
                    <Tooltip title="Delete run set and all its runs">
                      <IconButton
                        size="small"
                        onClick={() => onDelete(rs)}
                        sx={{ color: '#5f6368', '&:hover': { color: '#d93025' } }}
                      >
                        <DeleteOutlineIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  )}
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </TableContainer>
  )
}
