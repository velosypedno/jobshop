import {
  Box,
  Chip,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material'
import type { FactoryConfigData } from '../factory-config/FactoryConfigViewer'

interface OrderFormBuilderProps {
  templates: FactoryConfigData['job_templates']
  amounts: Record<number, number>
  onAmountChange: (templateId: number, amount: number) => void
}

const HEADER_CELL_SX = {
  color: '#5f6368',
  fontWeight: 600,
  fontSize: '12px',
  backgroundColor: '#f8f9fa',
  borderBottom: '1px solid #e0e0e0',
  py: '10px',
  px: '14px',
}

export function OrderFormBuilder({
  templates,
  amounts,
  onAmountChange,
}: OrderFormBuilderProps) {
  if (templates.length === 0) {
    return (
      <Box
        sx={{
          p: '24px',
          borderRadius: '8px',
          border: '1px dashed #dadce0',
          backgroundColor: '#f8f9fa',
          color: '#5f6368',
          fontSize: '13px',
          textAlign: 'center',
        }}
      >
        Selected factory configuration has no job templates.
      </Box>
    )
  }

  const totalJobs = templates.reduce((sum, t) => sum + Math.max(0, amounts[t.id] || 0), 0)

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Typography sx={{ fontSize: '13px', color: '#5f6368' }}>
          Specify how many jobs of each template to include in the order (entries with 0 are omitted).
        </Typography>
        <Chip
          label={`Total jobs: ${totalJobs}`}
          size="small"
          sx={{
            backgroundColor: totalJobs > 0 ? '#e8f5e9' : '#f1f3f4',
            color: totalJobs > 0 ? '#2e7d32' : '#5f6368',
            fontWeight: 600,
            fontSize: '12px',
            borderRadius: '4px',
          }}
        />
      </Box>

      <TableContainer
        sx={{
          border: '1px solid #e0e0e0',
          borderRadius: '8px',
        }}
      >
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell sx={HEADER_CELL_SX}>Template ID</TableCell>
              <TableCell sx={HEADER_CELL_SX}>Template Name</TableCell>
              <TableCell sx={HEADER_CELL_SX}>Operations</TableCell>
              <TableCell sx={{ ...HEADER_CELL_SX, width: '160px' }}>Amount</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {templates.map((t, idx) => {
              const current = amounts[t.id] ?? 0
              return (
                <TableRow
                  key={`${t.id}-${idx}`}
                  sx={{
                    backgroundColor: current > 0 ? '#f4fbf5' : '#ffffff',
                    '&:last-child td': { borderBottom: 'none' },
                  }}
                >
                  <TableCell sx={{ borderBottom: '1px solid #f1f3f4', py: '10px', px: '14px' }}>
                    <Chip
                      label={`#${t.id}`}
                      size="small"
                      sx={{
                        height: '22px',
                        fontSize: '11px',
                        fontFamily: 'monospace',
                        fontWeight: 700,
                        backgroundColor: '#f1f3f4',
                        color: '#3c4043',
                        borderRadius: '4px',
                      }}
                    />
                  </TableCell>
                  <TableCell sx={{ borderBottom: '1px solid #f1f3f4', py: '10px', px: '14px' }}>
                    <Typography sx={{ fontSize: '14px', fontWeight: 500, color: '#202124' }}>
                      {t.name || '(unnamed)'}
                    </Typography>
                  </TableCell>
                  <TableCell sx={{ borderBottom: '1px solid #f1f3f4', py: '10px', px: '14px' }}>
                    <Typography sx={{ fontSize: '13px', color: '#5f6368' }}>
                      {t.operations?.length ?? 0} ops · {t.edges?.length ?? 0} edges
                    </Typography>
                  </TableCell>
                  <TableCell sx={{ borderBottom: '1px solid #f1f3f4', py: '8px', px: '14px' }}>
                    <TextField
                      type="number"
                      size="small"
                      value={current}
                      onChange={(e) => {
                        const parsed = parseInt(e.target.value, 10)
                        onAmountChange(t.id, Number.isNaN(parsed) ? 0 : Math.max(0, parsed))
                      }}
                      slotProps={{ htmlInput: { min: 0, step: 1 } }}
                      sx={{
                        width: '120px',
                        backgroundColor: '#fff',
                        '& .MuiOutlinedInput-root': {
                          borderRadius: '6px',
                          '&.Mui-focused fieldset': { borderColor: '#2e7d32' },
                        },
                      }}
                    />
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </TableContainer>
    </Box>
  )
}
