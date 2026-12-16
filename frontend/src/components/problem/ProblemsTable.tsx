import { Link } from 'react-router-dom'
import {
  Box,
  Button,
  Chip,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material'
import type { ProblemItem } from '../../types'

interface ProblemsTableProps {
  problems: ProblemItem[]
  showFactoryConfigColumn?: boolean
  configNameById?: Record<string, string>
  templateNameById?: Record<number, string>
  templateNamesByConfigId?: Record<string, Record<number, string>>
  onSelect: (id: string) => void
  onDelete: (id: string) => void
}

const HEADER_CELL_SX = {
  color: '#5f6368',
  fontWeight: 600,
  background: '#f8f9fa',
  borderBottom: '1px solid #e0e0e0',
  padding: '14px 18px',
  whiteSpace: 'nowrap',
}

export function ProblemsTable({
  problems,
  showFactoryConfigColumn = true,
  configNameById = {},
  templateNameById,
  templateNamesByConfigId,
  onSelect,
  onDelete,
}: ProblemsTableProps) {
  return (
    <TableContainer>
      <Table sx={{ width: '100%', borderCollapse: 'collapse' }}>
        <TableHead>
          <TableRow>
            <TableCell sx={HEADER_CELL_SX}>Name</TableCell>
            {showFactoryConfigColumn && <TableCell sx={HEADER_CELL_SX}>Factory Config</TableCell>}
            <TableCell sx={HEADER_CELL_SX}>Order Summary</TableCell>
            <TableCell sx={HEADER_CELL_SX}>Jobs / Ops</TableCell>
            <TableCell sx={HEADER_CELL_SX}>Created At</TableCell>
            <TableCell sx={HEADER_CELL_SX}>Actions</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {problems.map((p) => {
            const jobsCount = p.problem?.jobs?.length ?? 0
            const opsCount = (p.problem?.jobs ?? []).reduce(
              (acc, job) => acc + Object.keys(job.ops || {}).length,
              0,
            )
            const configLabel =
              configNameById[p.factory_config_id] || `${p.factory_config_id.slice(0, 8)}…`
            const resolvedTemplateMap =
              templateNameById ?? templateNamesByConfigId?.[p.factory_config_id]

            return (
              <TableRow
                key={p.id}
                onClick={() => onSelect(p.id)}
                sx={{
                  cursor: 'pointer',
                  transition: 'background 0.15s',
                  '&:hover': { backgroundColor: '#f1f3f4' },
                }}
              >
                <TableCell sx={{ padding: '14px 18px', borderBottom: '1px solid #e0e0e0' }}>
                  <Typography sx={{ fontSize: '14px', fontWeight: 600, color: '#202124' }}>
                    {p.name || 'Unnamed Problem'}
                  </Typography>
                  <Typography sx={{ fontSize: '11px', fontFamily: 'monospace', color: '#80868b' }}>
                    {p.id.slice(0, 8)}…
                  </Typography>
                </TableCell>

                {showFactoryConfigColumn && (
                  <TableCell sx={{ padding: '14px 18px', borderBottom: '1px solid #e0e0e0' }}>
                    <Chip
                      component={Link}
                      to={`/configs/${p.factory_config_id}`}
                      onClick={(e: React.MouseEvent) => e.stopPropagation()}
                      clickable
                      label={configLabel}
                      size="small"
                      sx={{
                        backgroundColor: '#e8f0fe',
                        color: '#1a73e8',
                        fontWeight: 500,
                        fontSize: '12px',
                        borderRadius: '4px',
                      }}
                    />
                  </TableCell>
                )}

                <TableCell sx={{ padding: '14px 18px', borderBottom: '1px solid #e0e0e0' }}>
                  <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                    {(p.order ?? []).map((entry, idx) => {
                      const tmplName = resolvedTemplateMap?.[entry.job_template_id]
                      const label = tmplName
                        ? `${tmplName} × ${entry.amount}`
                        : `T#${entry.job_template_id} × ${entry.amount}`
                      return (
                        <Chip
                          key={`${idx}-${entry.job_template_id}`}
                          label={label}
                          size="small"
                          sx={{
                            height: '22px',
                            fontSize: '11px',
                            fontWeight: 500,
                            backgroundColor: '#f1f3f4',
                            color: '#3c4043',
                            borderRadius: '4px',
                          }}
                        />
                      )
                    })}
                  </Box>
                </TableCell>

                <TableCell sx={{ padding: '14px 18px', borderBottom: '1px solid #e0e0e0', whiteSpace: 'nowrap' }}>
                  <Typography sx={{ fontSize: '13px', color: '#202124', fontWeight: 500 }}>
                    {jobsCount} jobs · {opsCount} ops
                  </Typography>
                </TableCell>

                <TableCell
                  sx={{
                    padding: '14px 18px',
                    borderBottom: '1px solid #e0e0e0',
                    fontSize: '13px',
                    color: '#5f6368',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {new Date(p.created_at).toLocaleString()}
                </TableCell>

                <TableCell sx={{ padding: '14px 18px', borderBottom: '1px solid #e0e0e0' }}>
                  <Button
                    variant="contained"
                    size="small"
                    onClick={(e) => {
                      e.stopPropagation()
                      onDelete(p.id)
                    }}
                    sx={{
                      backgroundColor: '#fce8e6',
                      color: '#c5221f',
                      padding: '6px 12px',
                      fontSize: '13px',
                      borderRadius: '4px',
                      boxShadow: 'none',
                      textTransform: 'none',
                      fontWeight: 500,
                      '&:hover': {
                        backgroundColor: '#fad2cf',
                        boxShadow: 'none',
                      },
                    }}
                  >
                    Delete
                  </Button>
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </TableContainer>
  )
}
