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
} from '@mui/material'
import type { FactoryConfigItem } from '../../types'

interface FactoryConfigTableProps {
  configs: FactoryConfigItem[]
  onSelect: (id: string) => void
  onDerive: (id: string) => void
  onDelete: (id: string) => void
}

const HEADER_CELL_SX = {
  color: '#5f6368',
  fontWeight: 600,
  background: '#f8f9fa',
  borderBottom: '1px solid #e0e0e0',
  padding: '16px 20px',
}

export function FactoryConfigTable({
  configs,
  onSelect,
  onDerive,
  onDelete,
}: FactoryConfigTableProps) {
  return (
    <TableContainer>
      <Table sx={{ width: '100%', borderCollapse: 'collapse' }}>
        <TableHead>
          <TableRow>
            <TableCell sx={HEADER_CELL_SX}>Name</TableCell>
            <TableCell sx={HEADER_CELL_SX}>Status</TableCell>
            <TableCell sx={HEADER_CELL_SX}>Version</TableCell>
            <TableCell sx={HEADER_CELL_SX}>Created At</TableCell>
            <TableCell sx={HEADER_CELL_SX}>Actions</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {configs.map((cfg) => (
            <TableRow
              key={cfg.id}
              onClick={() => onSelect(cfg.id)}
              sx={{
                cursor: 'pointer',
                transition: 'background 0.15s',
                '&:hover': { backgroundColor: '#f1f3f4' },
              }}
            >
              <TableCell sx={{ padding: '16px 20px', borderBottom: '1px solid #e0e0e0', fontSize: '14px', color: '#202124' }}>
                {cfg.name || 'Unnamed'}
              </TableCell>
              <TableCell sx={{ padding: '16px 20px', borderBottom: '1px solid #e0e0e0' }}>
                <Chip
                  label={cfg.is_valid ? 'Valid' : 'Invalid'}
                  size="small"
                  sx={{
                    background: cfg.is_valid ? '#e8f5e9' : '#fce8e6',
                    color: cfg.is_valid ? '#2e7d32' : '#c5221f',
                    borderRadius: '4px',
                    fontSize: '12px',
                    fontWeight: 600,
                  }}
                />
              </TableCell>
              <TableCell sx={{ padding: '16px 20px', borderBottom: '1px solid #e0e0e0' }}>
                <Chip
                  label={cfg.version}
                  size="small"
                  sx={{
                    background: '#f1f3f4',
                    color: '#3c4043',
                    borderRadius: '4px',
                    fontSize: '12px',
                    fontWeight: 500,
                  }}
                />
              </TableCell>
              <TableCell sx={{ padding: '16px 20px', borderBottom: '1px solid #e0e0e0', fontSize: '14px', color: '#5f6368' }}>
                {new Date(cfg.created_at).toLocaleString()}
              </TableCell>
              <TableCell sx={{ padding: '16px 20px', borderBottom: '1px solid #e0e0e0' }}>
                <Box sx={{ display: 'flex', gap: '8px' }}>
                  <Button
                    variant="contained"
                    size="small"
                    onClick={(e) => {
                      e.stopPropagation()
                      onDerive(cfg.id)
                    }}
                    sx={{
                      backgroundColor: '#e8f0fe',
                      color: '#1a73e8',
                      padding: '6px 12px',
                      fontSize: '13px',
                      borderRadius: '4px',
                      boxShadow: 'none',
                      textTransform: 'none',
                      fontWeight: 500,
                      '&:hover': {
                        backgroundColor: '#d2e3fc',
                        boxShadow: 'none',
                      },
                    }}
                  >
                    Derive
                  </Button>
                  <Button
                    variant="contained"
                    size="small"
                    onClick={(e) => {
                      e.stopPropagation()
                      onDelete(cfg.id)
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
                </Box>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  )
}
