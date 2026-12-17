import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Box,
  Chip,
  IconButton,
  InputAdornment,
  MenuItem,
  Select,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material'
import SearchIcon from '@mui/icons-material/Search'
import ContentCopyIcon from '@mui/icons-material/ContentCopy'
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined'
import OpenInNewIcon from '@mui/icons-material/OpenInNew'
import type { SolverItem } from '../../types'
import { getFamilyStyle } from './familyMeta'

interface SolversTableProps {
  solvers: SolverItem[]
  onClone: (solver: SolverItem) => void
  onDelete: (solver: SolverItem) => void
}

export function SolversTable({ solvers, onClone, onDelete }: SolversTableProps) {
  const [search, setSearch] = useState('')
  const [familyFilter, setFamilyFilter] = useState<string>('all')

  const families = useMemo(() => {
    const unique = Array.from(new Set(solvers.map((s) => s.family)))
    unique.sort()
    return unique
  }, [solvers])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return solvers.filter((s) => {
      if (familyFilter !== 'all' && s.family !== familyFilter) return false
      if (!q) return true
      return (
        s.name.toLowerCase().includes(q) ||
        (s.description || '').toLowerCase().includes(q) ||
        s.family.toLowerCase().includes(q) ||
        s.subtype.toLowerCase().includes(q) ||
        s.version.toLowerCase().includes(q) ||
        s.id.toLowerCase().includes(q)
      )
    })
  }, [solvers, search, familyFilter])

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <Box sx={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
        <TextField
          size="small"
          placeholder="Search solvers by name, description, family, subtype..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          sx={{ flex: 1, minWidth: '240px', backgroundColor: '#ffffff' }}
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon sx={{ fontSize: '18px', color: '#80868b' }} />
                </InputAdornment>
              ),
            },
          }}
        />
        <Select
          size="small"
          value={familyFilter}
          onChange={(e) => setFamilyFilter(e.target.value)}
          sx={{ minWidth: '190px', backgroundColor: '#ffffff', fontSize: '14px' }}
        >
          <MenuItem value="all">All Families ({solvers.length})</MenuItem>
          {families.map((fam) => (
            <MenuItem key={fam} value={fam}>
              {getFamilyStyle(fam).label}
            </MenuItem>
          ))}
        </Select>
      </Box>

      {filtered.length === 0 ? (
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
          {solvers.length === 0
            ? 'No solvers configured yet. Create one from the Builder Registry or click "New Solver".'
            : 'No solvers match your search criteria.'}
        </Box>
      ) : (
        <TableContainer
          sx={{
            border: '1px solid #e0e0e0',
            borderRadius: '8px',
            overflowX: 'auto',
          }}
        >
          <Table size="small">
            <TableHead>
              <TableRow sx={{ backgroundColor: '#f8f9fa' }}>
                <TableCell sx={{ fontWeight: 600, color: '#3c4043', fontSize: '12px' }}>Name</TableCell>
                <TableCell sx={{ fontWeight: 600, color: '#3c4043', fontSize: '12px' }}>Builder</TableCell>
                <TableCell sx={{ fontWeight: 600, color: '#3c4043', fontSize: '12px' }}>Status</TableCell>
                <TableCell sx={{ fontWeight: 600, color: '#3c4043', fontSize: '12px' }}>Params</TableCell>
                <TableCell sx={{ fontWeight: 600, color: '#3c4043', fontSize: '12px' }}>Created</TableCell>
                <TableCell align="right" sx={{ fontWeight: 600, color: '#3c4043', fontSize: '12px' }}>
                  Actions
                </TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {filtered.map((solver) => {
                const famStyle = getFamilyStyle(solver.family)
                const paramCount = Object.keys(solver.params || {}).length
                const canClone = solver.is_available && !solver.is_deprecated

                return (
                  <TableRow
                    key={solver.id}
                    hover
                    sx={{ '&:last-child td': { borderBottom: 0 } }}
                  >
                    <TableCell sx={{ maxWidth: '260px' }}>
                      <Box sx={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                        <Typography
                          component={Link}
                          to={`/solvers/${solver.id}`}
                          sx={{
                            fontSize: '14px',
                            fontWeight: 600,
                            color: '#1a73e8',
                            textDecoration: 'none',
                            '&:hover': { textDecoration: 'underline' },
                          }}
                        >
                          {solver.name}
                        </Typography>
                        {solver.description && (
                          <Typography
                            sx={{
                              fontSize: '12px',
                              color: '#5f6368',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {solver.description}
                          </Typography>
                        )}
                      </Box>
                    </TableCell>

                    <TableCell>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                        <Chip
                          label={famStyle.label}
                          size="small"
                          sx={{
                            height: '20px',
                            fontSize: '11px',
                            fontWeight: 600,
                            backgroundColor: famStyle.bg,
                            color: famStyle.color,
                            border: `1px solid ${famStyle.border}`,
                            borderRadius: '4px',
                          }}
                        />
                        <Typography sx={{ fontSize: '12px', fontFamily: 'monospace', color: '#3c4043' }}>
                          {solver.subtype}
                        </Typography>
                        <Typography sx={{ fontSize: '11px', fontFamily: 'monospace', color: '#80868b' }}>
                          v{solver.version}
                        </Typography>
                      </Box>
                    </TableCell>

                    <TableCell>
                      {!solver.is_available ? (
                        <Chip
                          label="Unavailable"
                          size="small"
                          sx={{
                            height: '20px',
                            fontSize: '11px',
                            fontWeight: 600,
                            backgroundColor: '#fce8e6',
                            color: '#c5221f',
                            borderRadius: '4px',
                          }}
                        />
                      ) : solver.is_deprecated ? (
                        <Chip
                          label="Deprecated"
                          size="small"
                          sx={{
                            height: '20px',
                            fontSize: '11px',
                            fontWeight: 600,
                            backgroundColor: '#fef7e0',
                            color: '#b06000',
                            borderRadius: '4px',
                          }}
                        />
                      ) : (
                        <Chip
                          label="Active"
                          size="small"
                          sx={{
                            height: '20px',
                            fontSize: '11px',
                            fontWeight: 600,
                            backgroundColor: '#e8f5e9',
                            color: '#2e7d32',
                            borderRadius: '4px',
                          }}
                        />
                      )}
                    </TableCell>

                    <TableCell>
                      <Typography sx={{ fontSize: '12px', color: '#5f6368', fontFamily: 'monospace' }}>
                        {paramCount === 0 ? 'none' : `${paramCount} params`}
                      </Typography>
                    </TableCell>

                    <TableCell sx={{ whiteSpace: 'nowrap', fontSize: '12px', color: '#5f6368' }}>
                      {new Date(solver.created_at).toLocaleString()}
                    </TableCell>

                    <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                      <Tooltip title="Open details">
                        <IconButton
                          component={Link}
                          to={`/solvers/${solver.id}`}
                          size="small"
                          sx={{ color: '#5f6368', '&:hover': { color: '#1a73e8' } }}
                        >
                          <OpenInNewIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>

                      <Tooltip
                        title={
                          canClone
                            ? 'Clone as new solver'
                            : 'Cannot clone: builder is deprecated or unavailable'
                        }
                      >
                        <span>
                          <IconButton
                            size="small"
                            disabled={!canClone}
                            onClick={() => onClone(solver)}
                            sx={{ color: '#5f6368', '&:hover': { color: '#2e7d32' } }}
                          >
                            <ContentCopyIcon fontSize="small" />
                          </IconButton>
                        </span>
                      </Tooltip>

                      <Tooltip title="Delete solver">
                        <IconButton
                          size="small"
                          onClick={() => onDelete(solver)}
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
      )}
    </Box>
  )
}
