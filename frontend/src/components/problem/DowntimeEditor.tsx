import {
  Box,
  Button,
  Chip,
  FormControl,
  IconButton,
  MenuItem,
  Select,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material'
import AddIcon from '@mui/icons-material/Add'
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined'
import BuildCircleOutlinedIcon from '@mui/icons-material/BuildCircleOutlined'
import type { FactoryConfigData } from '../factory-config/FactoryConfigViewer'
import type { FactoryConfigItem, ProblemConstraints } from '../../types'
import { getMachineColor } from '../../utils/colorUtils'

export interface DerivedMachine {
  id: number
  typeId: number
  typeName: string
}

export interface DowntimeDraftRow {
  rowKey: string
  machineId: number
  offset: string
  duration: string
}

let nextRowCounter = 1

export function makeDowntimeRowKey(): string {
  nextRowCounter += 1
  return `dt-${nextRowCounter}`
}

/**
 * Mirrors `core.NewManufactory` deterministic machine numbering:
 * iterates `machines` in config order and assigns IDs 1..N.
 */
export function deriveMachinesFromConfig(cfg: FactoryConfigItem | null): DerivedMachine[] {
  if (!cfg) return []
  const data = cfg.config as FactoryConfigData | null
  if (!data?.machines) return []

  const out: DerivedMachine[] = []
  let nextId = 1
  for (const m of data.machines) {
    const count = Math.max(0, Number(m.count) || 0)
    for (let i = 0; i < count; i += 1) {
      out.push({
        id: nextId,
        typeId: m.type_id,
        typeName: m.type_name || `Type ${m.type_id}`,
      })
      nextId += 1
    }
  }
  return out
}

export function downtimeRowsFromConstraints(
  constraints?: ProblemConstraints | null,
): DowntimeDraftRow[] {
  const dtMap = constraints?.hard?.machine_downtime
  if (!dtMap) return []

  const rows: DowntimeDraftRow[] = []
  const sortedIds = Object.keys(dtMap)
    .map((k) => Number(k))
    .filter((n) => Number.isFinite(n))
    .sort((a, b) => a - b)

  for (const machineId of sortedIds) {
    const periods = dtMap[String(machineId)] ?? []
    for (const p of periods) {
      rows.push({
        rowKey: makeDowntimeRowKey(),
        machineId,
        offset: p.offset || '0s',
        duration: p.duration || '1h',
      })
    }
  }
  return rows
}

export function constraintsFromDowntimeRows(
  rows: DowntimeDraftRow[],
): ProblemConstraints | undefined {
  if (rows.length === 0) return undefined

  const dtMap: Record<string, Array<{ offset: string; duration: string }>> = {}
  for (const row of rows) {
    const key = String(row.machineId)
    if (!dtMap[key]) dtMap[key] = []
    dtMap[key].push({
      offset: row.offset.trim() || '0s',
      duration: row.duration.trim(),
    })
  }
  return {
    hard: {
      machine_downtime: dtMap,
    },
  }
}

interface DowntimeEditorProps {
  machines: DerivedMachine[]
  rows: DowntimeDraftRow[]
  onChange: (next: DowntimeDraftRow[]) => void
}

export function DowntimeEditor({ machines, rows, onChange }: DowntimeEditorProps) {
  const handleAddRow = () => {
    const defaultMachineId = machines[0]?.id ?? 1
    onChange([
      ...rows,
      {
        rowKey: makeDowntimeRowKey(),
        machineId: defaultMachineId,
        offset: '2h',
        duration: '1h',
      },
    ])
  }

  const handleUpdateRow = (rowKey: string, patch: Partial<Omit<DowntimeDraftRow, 'rowKey'>>) => {
    onChange(rows.map((r) => (r.rowKey === rowKey ? { ...r, ...patch } : r)))
  }

  const handleRemoveRow = (rowKey: string) => {
    onChange(rows.filter((r) => r.rowKey !== rowKey))
  }

  return (
    <Box
      sx={{
        p: '16px 18px',
        borderRadius: '8px',
        border: '1px solid #e0e0e0',
        backgroundColor: '#fafbfc',
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
      }}
    >
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          flexWrap: 'wrap',
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <BuildCircleOutlinedIcon sx={{ fontSize: '18px', color: '#5f6368' }} />
          <Typography sx={{ fontSize: '14px', fontWeight: 600, color: '#202124' }}>
            Machine Downtime (Hard Constraints)
          </Typography>
          <Chip
            size="small"
            label={rows.length === 0 ? 'Optional' : `${rows.length} window${rows.length === 1 ? '' : 's'}`}
            sx={{
              height: '20px',
              fontSize: '11px',
              fontWeight: 600,
              backgroundColor: rows.length === 0 ? '#eef0f2' : '#e8f0fe',
              color: rows.length === 0 ? '#5f6368' : '#1a73e8',
              borderRadius: '4px',
            }}
          />
        </Box>

        <Button
          size="small"
          variant="outlined"
          startIcon={<AddIcon sx={{ fontSize: '16px' }} />}
          disabled={machines.length === 0}
          onClick={handleAddRow}
          sx={{
            textTransform: 'none',
            fontSize: '12.5px',
            fontWeight: 500,
            borderRadius: '6px',
            backgroundColor: '#fff',
            borderColor: '#dadce0',
            color: '#202124',
            '&:hover': { borderColor: '#2e7d32', color: '#2e7d32', backgroundColor: '#f6fbf7' },
          }}
        >
          Add Downtime Window
        </Button>
      </Box>

      <Typography sx={{ fontSize: '12px', color: '#5f6368', lineHeight: 1.45 }}>
        Define maintenance or unavailability windows per machine using Go durations (e.g.{' '}
        <code>0s</code>, <code>30m</code>, <code>2h</code>, <code>1h30m</code>). Overlapping or
        adjacent windows on the same machine are merged automatically.
      </Typography>

      {rows.length > 0 && (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {rows.map((row) => {
            const matchedMachine = machines.find((m) => m.id === row.machineId)
            const badgeColor = matchedMachine ? getMachineColor(matchedMachine.typeId) : '#5f6368'

            return (
              <Box
                key={row.rowKey}
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  flexWrap: 'wrap',
                  p: '10px 12px',
                  borderRadius: '6px',
                  backgroundColor: '#ffffff',
                  border: '1px solid #e0e0e0',
                  borderLeft: `4px solid ${badgeColor}`,
                }}
              >
                <FormControl size="small" sx={{ minWidth: '210px', flex: '1 1 220px' }}>
                  <Select
                    value={row.machineId}
                    onChange={(e) =>
                      handleUpdateRow(row.rowKey, { machineId: Number(e.target.value) })
                    }
                    sx={{ fontSize: '13px', borderRadius: '6px' }}
                  >
                    {machines.map((m) => (
                      <MenuItem key={m.id} value={m.id} sx={{ fontSize: '13px' }}>
                        #{m.id} · {m.typeName} (Type {m.typeId})
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>

                <TextField
                  label="Offset (from 0h)"
                  placeholder="e.g. 2h or 30m"
                  size="small"
                  value={row.offset}
                  onChange={(e) => handleUpdateRow(row.rowKey, { offset: e.target.value })}
                  sx={{
                    width: '150px',
                    '& .MuiOutlinedInput-root': {
                      borderRadius: '6px',
                      fontFamily: 'monospace',
                      fontSize: '13px',
                      '&.Mui-focused fieldset': { borderColor: '#2e7d32' },
                    },
                  }}
                />

                <TextField
                  label="Duration"
                  placeholder="e.g. 1h30m"
                  size="small"
                  value={row.duration}
                  onChange={(e) => handleUpdateRow(row.rowKey, { duration: e.target.value })}
                  sx={{
                    width: '150px',
                    '& .MuiOutlinedInput-root': {
                      borderRadius: '6px',
                      fontFamily: 'monospace',
                      fontSize: '13px',
                      '&.Mui-focused fieldset': { borderColor: '#2e7d32' },
                    },
                  }}
                />

                <Tooltip title="Remove window">
                  <IconButton
                    size="small"
                    onClick={() => handleRemoveRow(row.rowKey)}
                    sx={{ color: '#5f6368', '&:hover': { color: '#d93025' } }}
                  >
                    <DeleteOutlinedIcon sx={{ fontSize: '18px' }} />
                  </IconButton>
                </Tooltip>
              </Box>
            )
          })}
        </Box>
      )}
    </Box>
  )
}
