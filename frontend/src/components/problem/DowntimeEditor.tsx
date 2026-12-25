import { useMemo, useState } from 'react'
import {
  Box,
  Button,
  Chip,
  FormControl,
  IconButton,
  MenuItem,
  Select,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from '@mui/material'
import AddIcon from '@mui/icons-material/Add'
import BuildCircleOutlinedIcon from '@mui/icons-material/BuildCircleOutlined'
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined'
import ListAltIcon from '@mui/icons-material/ListAlt'
import ViewTimelineIcon from '@mui/icons-material/ViewTimeline'
import { getMachineColor } from '../../utils/colorUtils'
import { DowntimeTimelineEditor } from './DowntimeTimelineEditor'
import {
  makeDowntimeRowKey,
  rowsToSecWindows,
  secWindowsToRows,
  type DerivedMachine,
  type DowntimeDraftRow,
  type DowntimeWindowSec,
} from './downtimeUtils'

type DowntimeEditorMode = 'timeline' | 'form'

interface DowntimeEditorProps {
  machines: DerivedMachine[]
  rows: DowntimeDraftRow[]
  onChange: (next: DowntimeDraftRow[]) => void
}

export function DowntimeEditor({ machines, rows, onChange }: DowntimeEditorProps) {
  const [editorMode, setEditorMode] = useState<DowntimeEditorMode>('timeline')

  const secWindows = useMemo(() => rowsToSecWindows(rows), [rows])
  const invalidRowsCount = rows.length - secWindows.length

  const handleTimelineWindowsChange = (nextWindows: DowntimeWindowSec[]) => {
    onChange(secWindowsToRows(nextWindows))
  }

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
      {/* Header + Mode Switcher */}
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
            label={
              rows.length === 0
                ? 'Optional'
                : `${rows.length} window${rows.length === 1 ? '' : 's'}`
            }
            sx={{
              height: '20px',
              fontSize: '11px',
              fontWeight: 600,
              backgroundColor: rows.length === 0 ? '#eef0f2' : '#e8f0fe',
              color: rows.length === 0 ? '#5f6368' : '#1a73e8',
              borderRadius: '4px',
            }}
          />
          {editorMode === 'timeline' && invalidRowsCount > 0 && (
            <Chip
              size="small"
              label={`${invalidRowsCount} unparsed in Form`}
              onClick={() => setEditorMode('form')}
              sx={{
                height: '20px',
                fontSize: '11px',
                fontWeight: 600,
                backgroundColor: '#fef7e0',
                color: '#b06000',
                borderRadius: '4px',
                cursor: 'pointer',
              }}
            />
          )}
        </Box>

        <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          {rows.length > 0 && (
            <Button
              size="small"
              variant="text"
              onClick={() => onChange([])}
              sx={{
                textTransform: 'none',
                fontSize: '12px',
                fontWeight: 500,
                color: '#5f6368',
                minWidth: 0,
                px: '8px',
                '&:hover': { color: '#d93025', backgroundColor: '#fce8e6' },
              }}
            >
              Clear All
            </Button>
          )}

          <ToggleButtonGroup
            size="small"
            exclusive
            value={editorMode}
            onChange={(_, val: DowntimeEditorMode | null) => {
              if (val) setEditorMode(val)
            }}
            sx={{
              backgroundColor: '#ffffff',
              '& .MuiToggleButton-root': {
                textTransform: 'none',
                fontSize: '12px',
                fontWeight: 500,
                py: '3px',
                px: '10px',
                gap: '5px',
                color: '#5f6368',
                borderColor: '#dadce0',
                '&.Mui-selected': {
                  backgroundColor: '#e6f4ea',
                  color: '#137333',
                  borderColor: '#a8dab5',
                  fontWeight: 600,
                  '&:hover': { backgroundColor: '#dcf0e1' },
                },
              },
            }}
          >
            <ToggleButton value="timeline">
              <ViewTimelineIcon sx={{ fontSize: '15px' }} />
              Timeline
            </ToggleButton>
            <ToggleButton value="form">
              <ListAltIcon sx={{ fontSize: '15px' }} />
              Form
            </ToggleButton>
          </ToggleButtonGroup>

          {editorMode === 'form' && (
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
                '&:hover': {
                  borderColor: '#2e7d32',
                  color: '#2e7d32',
                  backgroundColor: '#f6fbf7',
                },
              }}
            >
              Add Window
            </Button>
          )}
        </Box>
      </Box>

      {/* Visual Timeline Mode (Default) */}
      {editorMode === 'timeline' && (
        <DowntimeTimelineEditor
          machines={machines}
          windows={secWindows}
          onChangeWindows={handleTimelineWindowsChange}
        />
      )}

      {/* Exact Form Mode (Secondary) */}
      {editorMode === 'form' && (
        <>
          <Typography sx={{ fontSize: '12px', color: '#5f6368', lineHeight: 1.45 }}>
            Define exact maintenance or unavailability windows per machine using Go durations (e.g.{' '}
            <code>0s</code>, <code>30m</code>, <code>2h</code>, <code>1h30m</code>). Overlapping or
            adjacent windows on the same machine are merged automatically.
          </Typography>

          {rows.length > 0 && (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {rows.map((row) => {
                const matchedMachine = machines.find((m) => m.id === row.machineId)
                const badgeColor = matchedMachine
                  ? getMachineColor(matchedMachine.typeId)
                  : '#5f6368'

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
        </>
      )}
    </Box>
  )
}
