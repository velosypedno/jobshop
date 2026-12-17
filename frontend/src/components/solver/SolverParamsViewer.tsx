import { useState } from 'react'
import {
  Box,
  Chip,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material'
import TableRowsIcon from '@mui/icons-material/TableRows'
import CodeIcon from '@mui/icons-material/Code'
import type { JSONSchema } from '../../types'
import { CopyButton } from '../common/CommonComponents'

interface SolverParamsViewerProps {
  params: Record<string, unknown>
  schema?: JSONSchema
}

export function SolverParamsViewer({ params, schema }: SolverParamsViewerProps) {
  const [viewMode, setViewMode] = useState<'table' | 'json'>('table')
  const entries = Object.entries(params || {})
  const formattedJson = JSON.stringify(params || {}, null, 2)

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
        <Typography sx={{ fontSize: '16px', fontWeight: 600, color: '#202124' }}>
          Hyperparameters ({entries.length})
        </Typography>

        <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <CopyButton text={formattedJson} label="Copy params JSON" toastMessage="Parameters JSON copied" />
          <ToggleButtonGroup
            size="small"
            exclusive
            value={viewMode}
            onChange={(_, val) => {
              if (val) setViewMode(val)
            }}
          >
            <ToggleButton value="table" sx={{ textTransform: 'none', px: '10px', py: '4px', fontSize: '12px', gap: '4px' }}>
              <TableRowsIcon sx={{ fontSize: '15px' }} />
              Table
            </ToggleButton>
            <ToggleButton value="json" sx={{ textTransform: 'none', px: '10px', py: '4px', fontSize: '12px', gap: '4px' }}>
              <CodeIcon sx={{ fontSize: '15px' }} />
              JSON
            </ToggleButton>
          </ToggleButtonGroup>
        </Box>
      </Box>

      {viewMode === 'json' ? (
        <Box
          component="pre"
          sx={{
            m: 0,
            p: '14px 16px',
            borderRadius: '8px',
            backgroundColor: '#202124',
            color: '#e8eaed',
            fontSize: '13px',
            fontFamily: 'monospace',
            overflowX: 'auto',
          }}
        >
          {formattedJson}
        </Box>
      ) : entries.length === 0 ? (
        <Box
          sx={{
            p: '20px',
            borderRadius: '8px',
            border: '1px dashed #dadce0',
            backgroundColor: '#f8f9fa',
            color: '#5f6368',
            fontSize: '13px',
          }}
        >
          No hyperparameters configured for this solver.
        </Box>
      ) : (
        <TableContainer sx={{ border: '1px solid #e0e0e0', borderRadius: '8px' }}>
          <Table size="small">
            <TableHead>
              <TableRow sx={{ backgroundColor: '#f8f9fa' }}>
                <TableCell sx={{ fontWeight: 600, fontSize: '12px', color: '#3c4043' }}>Parameter</TableCell>
                <TableCell sx={{ fontWeight: 600, fontSize: '12px', color: '#3c4043' }}>Value</TableCell>
                <TableCell sx={{ fontWeight: 600, fontSize: '12px', color: '#3c4043' }}>Description</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {entries.map(([key, value]) => {
                const prop = schema?.properties?.[key]
                return (
                  <TableRow key={key} sx={{ '&:last-child td': { borderBottom: 0 } }}>
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>
                      <Box sx={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                        <Typography sx={{ fontSize: '13px', fontWeight: 600, color: '#202124' }}>
                          {prop?.title || key}
                        </Typography>
                        <Typography sx={{ fontSize: '11px', fontFamily: 'monospace', color: '#80868b' }}>
                          {key}
                        </Typography>
                      </Box>
                    </TableCell>
                    <TableCell>
                      <Chip
                        label={typeof value === 'object' ? JSON.stringify(value) : String(value)}
                        size="small"
                        sx={{
                          fontFamily: 'monospace',
                          fontWeight: 600,
                          fontSize: '12px',
                          backgroundColor: '#e8f5e9',
                          color: '#1b5e20',
                          borderRadius: '4px',
                        }}
                      />
                    </TableCell>
                    <TableCell sx={{ fontSize: '13px', color: '#5f6368' }}>
                      {prop?.description || '—'}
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
