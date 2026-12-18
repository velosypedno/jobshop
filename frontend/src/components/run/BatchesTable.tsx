import { Link } from 'react-router-dom'
import {
  Box,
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
import OpenInNewIcon from '@mui/icons-material/OpenInNew'
import type { BatchItem } from '../../types'
import { BatchStatusChip } from './StatusChips'

interface BatchesTableProps {
  batches: BatchItem[]
  emptyMessage?: string
  onDelete: (batch: BatchItem) => void
}

export function BatchesTable({
  batches,
  emptyMessage = 'No experiment batches launched yet.',
  onDelete,
}: BatchesTableProps) {
  if (batches.length === 0) {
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
            <TableCell sx={{ fontWeight: 600, fontSize: '12px', color: '#3c4043' }}>Batch Name</TableCell>
            <TableCell sx={{ fontWeight: 600, fontSize: '12px', color: '#3c4043' }}>Status</TableCell>
            <TableCell sx={{ fontWeight: 600, fontSize: '12px', color: '#3c4043', minWidth: '180px' }}>
              Progress
            </TableCell>
            <TableCell sx={{ fontWeight: 600, fontSize: '12px', color: '#3c4043' }}>Runs / Pair</TableCell>
            <TableCell sx={{ fontWeight: 600, fontSize: '12px', color: '#3c4043' }}>Created</TableCell>
            <TableCell align="right" sx={{ fontWeight: 600, fontSize: '12px', color: '#3c4043' }}>
              Actions
            </TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {batches.map((batch) => {
            const done = batch.counts.completed + batch.counts.failed
            const pct = batch.counts.total > 0 ? Math.round((done / batch.counts.total) * 100) : 100

            return (
              <TableRow key={batch.id} hover sx={{ '&:last-child td': { borderBottom: 0 } }}>
                <TableCell sx={{ maxWidth: '280px' }}>
                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                    <Typography
                      component={Link}
                      to={`/batches/${batch.id}`}
                      sx={{
                        fontSize: '14px',
                        fontWeight: 600,
                        color: '#1a73e8',
                        textDecoration: 'none',
                        '&:hover': { textDecoration: 'underline' },
                      }}
                    >
                      {batch.name}
                    </Typography>
                    {batch.description && (
                      <Typography
                        sx={{
                          fontSize: '12px',
                          color: '#5f6368',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {batch.description}
                      </Typography>
                    )}
                  </Box>
                </TableCell>

                <TableCell>
                  <BatchStatusChip status={batch.status} />
                </TableCell>

                <TableCell>
                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: '#5f6368', fontFamily: 'monospace' }}>
                      <span>
                        {batch.counts.completed}/{batch.counts.total} ok
                        {batch.counts.failed > 0 ? ` · ${batch.counts.failed} err` : ''}
                      </span>
                      <span>{pct}%</span>
                    </Box>
                    <LinearProgress
                      variant="determinate"
                      value={pct}
                      sx={{
                        height: '6px',
                        borderRadius: '999px',
                        backgroundColor: '#e8eaed',
                        '& .MuiLinearProgress-bar': {
                          backgroundColor: batch.counts.failed > 0 ? '#f29900' : '#2e7d32',
                          borderRadius: '999px',
                        },
                      }}
                    />
                  </Box>
                </TableCell>

                <TableCell sx={{ fontFamily: 'monospace', fontSize: '12px', color: '#5f6368' }}>
                  ×{batch.runs_per_pair}
                </TableCell>

                <TableCell sx={{ fontSize: '12px', color: '#5f6368', whiteSpace: 'nowrap' }}>
                  {new Date(batch.created_at).toLocaleString()}
                </TableCell>

                <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                  <Tooltip title="Open batch details">
                    <IconButton
                      component={Link}
                      to={`/batches/${batch.id}`}
                      size="small"
                      sx={{ color: '#5f6368', '&:hover': { color: '#1a73e8' } }}
                    >
                      <OpenInNewIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                  <Tooltip title="Delete batch and all its runs">
                    <IconButton
                      size="small"
                      onClick={() => onDelete(batch)}
                      sx={{ color: '#5f6368', '&:hover': { color: '#d93025' } }}
                    >
                      <DeleteOutlineIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </TableContainer>
  )
}
