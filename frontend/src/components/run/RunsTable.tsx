import { Link } from 'react-router-dom'
import {
  Box,
  Chip,
  IconButton,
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
import OpenInNewIcon from '@mui/icons-material/OpenInNew'
import type { RunItem, SolverItem } from '../../types'
import { getFamilyStyle } from '../solver/familyMeta'
import { RunStatusChip, formatRuntimeMs } from './StatusChips'

interface RunsTableProps {
  runs: RunItem[]
  problemNameById?: Record<string, string>
  solverById?: Record<string, SolverItem>
  batchNameById?: Record<string, string>
  bestRunId?: string | null
  hideProblemColumn?: boolean
  hideSolverColumn?: boolean
  hideBatchColumn?: boolean
  hideRunSetColumn?: boolean
  emptyMessage?: string
  onDelete?: (run: RunItem) => void
}

export function RunsTable({
  runs,
  problemNameById = {},
  solverById = {},
  batchNameById = {},
  bestRunId = null,
  hideProblemColumn = false,
  hideSolverColumn = false,
  hideBatchColumn = false,
  hideRunSetColumn = false,
  emptyMessage = 'No runs found.',
  onDelete,
}: RunsTableProps) {
  if (runs.length === 0) {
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
            <TableCell sx={{ fontWeight: 600, fontSize: '12px', color: '#3c4043' }}>Run</TableCell>
            <TableCell sx={{ fontWeight: 600, fontSize: '12px', color: '#3c4043' }}>Status</TableCell>
            {!hideRunSetColumn && (
              <TableCell sx={{ fontWeight: 600, fontSize: '12px', color: '#3c4043' }}>Run Set</TableCell>
            )}
            {!hideProblemColumn && (
              <TableCell sx={{ fontWeight: 600, fontSize: '12px', color: '#3c4043' }}>Problem</TableCell>
            )}
            {!hideSolverColumn && (
              <TableCell sx={{ fontWeight: 600, fontSize: '12px', color: '#3c4043' }}>Solver</TableCell>
            )}
            {!hideBatchColumn && (
              <TableCell sx={{ fontWeight: 600, fontSize: '12px', color: '#3c4043' }}>Batch</TableCell>
            )}
            <TableCell sx={{ fontWeight: 600, fontSize: '12px', color: '#3c4043' }}>Makespan</TableCell>
            <TableCell sx={{ fontWeight: 600, fontSize: '12px', color: '#3c4043' }}>Util</TableCell>
            <TableCell sx={{ fontWeight: 600, fontSize: '12px', color: '#3c4043' }}>Runtime</TableCell>
            <TableCell sx={{ fontWeight: 600, fontSize: '12px', color: '#3c4043' }}>Created</TableCell>
            <TableCell align="right" sx={{ fontWeight: 600, fontSize: '12px', color: '#3c4043' }}>
              Actions
            </TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {runs.map((run) => {
            const problemLabel = problemNameById[run.problem_id] || `Problem ${run.problem_id.slice(0, 8)}…`
            const solverObj = solverById[run.solver_id]
            const solverLabel = solverObj?.name || `Solver ${run.solver_id.slice(0, 8)}…`
            const famStyle = solverObj ? getFamilyStyle(solverObj.family) : null
            const isBest = bestRunId !== null && run.id === bestRunId

            return (
              <TableRow
                key={run.id}
                hover
                sx={{
                  backgroundColor: isBest ? '#f1f8f2' : undefined,
                  '&:last-child td': { borderBottom: 0 },
                }}
              >
                <TableCell sx={{ whiteSpace: 'nowrap' }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Typography
                      component={Link}
                      to={`/runs/${run.id}`}
                      sx={{
                        fontSize: '13px',
                        fontFamily: 'monospace',
                        fontWeight: 600,
                        color: '#1a73e8',
                        textDecoration: 'none',
                        '&:hover': { textDecoration: 'underline' },
                      }}
                    >
                      #{run.run_index} · {run.id.slice(0, 8)}…
                    </Typography>
                    {isBest && (
                      <Chip
                        label="Best"
                        size="small"
                        sx={{
                          height: '18px',
                          fontSize: '10px',
                          fontWeight: 700,
                          backgroundColor: '#e8f5e9',
                          color: '#2e7d32',
                          border: '1px solid #a8dab5',
                          borderRadius: '4px',
                        }}
                      />
                    )}
                  </Box>
                </TableCell>

                <TableCell>
                  <Tooltip title={run.error_message || ''}>
                    <span>
                      <RunStatusChip status={run.status} />
                    </span>
                  </Tooltip>
                </TableCell>

                {!hideRunSetColumn && (
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>
                    <Chip
                      component={Link}
                      to={`/run-sets/${run.run_set_id}`}
                      clickable
                      size="small"
                      label={`Set ${run.run_set_id.slice(0, 8)}…`}
                      sx={{
                        height: '20px',
                        fontSize: '11px',
                        fontFamily: 'monospace',
                        backgroundColor: '#e8f0fe',
                        color: '#1967d2',
                        borderRadius: '4px',
                        textDecoration: 'none',
                      }}
                    />
                  </TableCell>
                )}

                {!hideProblemColumn && (
                  <TableCell>
                    <Typography
                      component={Link}
                      to={`/problems/${run.problem_id}`}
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
                        to={`/solvers/${run.solver_id}`}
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
                    {run.batch_id ? (
                      <Chip
                        component={Link}
                        to={`/batches/${run.batch_id}`}
                        clickable
                        size="small"
                        label={batchNameById[run.batch_id] || `Batch ${run.batch_id.slice(0, 8)}…`}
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

                <TableCell sx={{ fontFamily: 'monospace', fontSize: '12.5px', fontWeight: 600, color: '#2e7d32', whiteSpace: 'nowrap' }}>
                  {run.solution_summary ? run.solution_summary.makespan_display : '—'}
                </TableCell>

                <TableCell sx={{ fontFamily: 'monospace', fontSize: '12px', color: '#3c4043', whiteSpace: 'nowrap' }}>
                  {run.solution_summary ? `${(run.solution_summary.utilization * 100).toFixed(1)}%` : '—'}
                </TableCell>

                <TableCell sx={{ fontFamily: 'monospace', fontSize: '12px', color: '#5f6368', whiteSpace: 'nowrap' }}>
                  {formatRuntimeMs(run.runtime_ms)}
                </TableCell>

                <TableCell sx={{ fontSize: '12px', color: '#5f6368', whiteSpace: 'nowrap' }}>
                  {new Date(run.created_at).toLocaleString()}
                </TableCell>

                <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                  <Tooltip title="Open run & solution">
                    <IconButton
                      component={Link}
                      to={`/runs/${run.id}`}
                      size="small"
                      sx={{ color: '#5f6368', '&:hover': { color: '#1a73e8' } }}
                    >
                      <OpenInNewIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                  {onDelete && (
                    <Tooltip title="Delete run">
                      <IconButton
                        size="small"
                        onClick={() => onDelete(run)}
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
