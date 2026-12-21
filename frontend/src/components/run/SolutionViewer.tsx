import { useMemo, useState } from 'react'
import {
  Box,
  Chip,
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
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material'
import CodeIcon from '@mui/icons-material/Code'
import SearchIcon from '@mui/icons-material/Search'
import TableRowsIcon from '@mui/icons-material/TableRows'
import ViewTimelineIcon from '@mui/icons-material/ViewTimeline'
import type { ProblemData, SolutionItem } from '../../types'
import { getMachineBackgroundColor, getMachineColor } from '../../utils/colorUtils'
import { CopyButton } from '../common/CommonComponents'
import { GanttChart } from './gantt/GanttChart'
import { formatRuntimeMs, formatSecondsDisplay } from './StatusChips'

interface SolutionViewerProps {
  solution: SolutionItem
  runtimeMs?: number | null
  problemData?: ProblemData | null
  chartTitle?: string
  chartFileNameBase?: string
}

interface ScheduleRow {
  opId: number
  opName: string
  jobId?: number
  jobName: string
  machineId: number
  machineName: string
  machineType?: number
  offsetSec: number
  durationSec: number
  endSec: number
}

function MetricCard({ label, value, color }: { label: string; value: string | number; color: string }) {
  return (
    <Box
      sx={{
        p: '14px 18px',
        borderRadius: '10px',
        border: `1px solid ${color}30`,
        backgroundColor: `${color}08`,
      }}
    >
      <Typography
        sx={{
          fontSize: '11px',
          fontWeight: 600,
          color: '#5f6368',
          textTransform: 'uppercase',
          letterSpacing: '0.6px',
        }}
      >
        {label}
      </Typography>
      <Typography sx={{ fontSize: '22px', fontWeight: 700, color, mt: '2px' }}>
        {value}
      </Typography>
    </Box>
  )
}

export function SolutionViewer({
  solution,
  runtimeMs,
  problemData,
  chartTitle,
  chartFileNameBase,
}: SolutionViewerProps) {
  const [viewMode, setViewMode] = useState<'gantt' | 'table' | 'json'>('gantt')
  const [search, setSearch] = useState('')
  const [machineFilter, setMachineFilter] = useState<string>('all')

  const { rows, machineOptions } = useMemo(() => {
    const opInfoById = new Map<number, { opName: string; jobId: number; jobName: string }>()
    for (const job of problemData?.jobs ?? []) {
      for (const op of Object.values(job.ops || {})) {
        opInfoById.set(op.id, {
          opName: op.name,
          jobId: job.id,
          jobName: job.name || `Job #${job.id}`,
        })
      }
    }

    const machineById = new Map<number, { name: string; type: number }>()
    for (const m of problemData?.machines ?? []) {
      machineById.set(m.id, { name: m.name || `Machine #${m.id}`, type: m.type })
    }

    const list: ScheduleRow[] = []
    const machineSet = new Map<number, string>()

    for (const [rawOpId, entry] of Object.entries(solution.schedule?.operations ?? {})) {
      const opId = Number(rawOpId)
      const opInfo = opInfoById.get(opId)
      const mInfo = machineById.get(entry.machine_id)
      const machineLabel = mInfo ? `${mInfo.name} (#${entry.machine_id})` : `Machine #${entry.machine_id}`
      machineSet.set(entry.machine_id, machineLabel)

      list.push({
        opId,
        opName: opInfo?.opName || `Op #${opId}`,
        jobId: opInfo?.jobId,
        jobName: opInfo?.jobName || '—',
        machineId: entry.machine_id,
        machineName: machineLabel,
        machineType: mInfo?.type,
        offsetSec: entry.offset_seconds,
        durationSec: entry.duration_seconds,
        endSec: entry.offset_seconds + entry.duration_seconds,
      })
    }

    list.sort((a, b) => a.offsetSec - b.offsetSec || a.machineId - b.machineId || a.opId - b.opId)

    const machines = Array.from(machineSet.entries()).sort((a, b) => a[0] - b[0])
    return { rows: list, machineOptions: machines }
  }, [solution, problemData])

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase()
    return rows.filter((r) => {
      if (machineFilter !== 'all' && String(r.machineId) !== machineFilter) return false
      if (!q) return true
      return (
        r.opName.toLowerCase().includes(q) ||
        r.jobName.toLowerCase().includes(q) ||
        r.machineName.toLowerCase().includes(q) ||
        String(r.opId).includes(q)
      )
    })
  }, [rows, search, machineFilter])

  const rawJson = useMemo(() => JSON.stringify(solution, null, 2), [solution])
  const utilizationPct = `${(solution.objectives.utilization * 100).toFixed(1)}%`

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {/* Metric Cards */}
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' },
          gap: '14px',
        }}
      >
        <MetricCard label="Makespan" value={solution.objectives.makespan_display || formatSecondsDisplay(solution.objectives.makespan_seconds)} color="#2e7d32" />
        <MetricCard label="Machine Utilization" value={utilizationPct} color="#1a73e8" />
        <MetricCard label="Scheduling Runtime" value={formatRuntimeMs(runtimeMs)} color="#7627bb" />
        <MetricCard label="Scheduled Ops" value={rows.length} color="#b06000" />
      </Box>

      {/* Toolbar */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
        <Typography sx={{ fontSize: '15px', fontWeight: 600, color: '#202124' }}>
          {viewMode === 'table'
            ? `Schedule (${filteredRows.length} / ${rows.length} operations)`
            : `Schedule (${rows.length} operations)`}
        </Typography>

        <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <CopyButton text={rawJson} label="Copy solution JSON" toastMessage="Solution JSON copied" />
          <ToggleButtonGroup
            size="small"
            exclusive
            value={viewMode}
            onChange={(_, val) => val && setViewMode(val)}
          >
            <ToggleButton value="gantt" sx={{ textTransform: 'none', px: '10px', py: '4px', fontSize: '12px', gap: '4px' }}>
              <ViewTimelineIcon sx={{ fontSize: '15px' }} />
              Gantt Chart
            </ToggleButton>
            <ToggleButton value="table" sx={{ textTransform: 'none', px: '10px', py: '4px', fontSize: '12px', gap: '4px' }}>
              <TableRowsIcon sx={{ fontSize: '15px' }} />
              Schedule Table
            </ToggleButton>
            <ToggleButton value="json" sx={{ textTransform: 'none', px: '10px', py: '4px', fontSize: '12px', gap: '4px' }}>
              <CodeIcon sx={{ fontSize: '15px' }} />
              Raw JSON
            </ToggleButton>
          </ToggleButtonGroup>
        </Box>
      </Box>

      {viewMode === 'gantt' ? (
        <GanttChart
          key={solution.id}
          solution={solution}
          problemData={problemData}
          title={chartTitle}
          fileNameBase={chartFileNameBase}
        />
      ) : viewMode === 'json' ? (
        <Box
          component="pre"
          sx={{
            m: 0,
            p: '16px',
            borderRadius: '8px',
            backgroundColor: '#202124',
            color: '#e8eaed',
            fontSize: '12px',
            fontFamily: 'monospace',
            overflow: 'auto',
            maxHeight: '520px',
          }}
        >
          {rawJson}
        </Box>
      ) : (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <Box sx={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <TextField
              size="small"
              placeholder="Filter by operation, job, or machine..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              sx={{ flex: 1, minWidth: '220px', backgroundColor: '#fff' }}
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
              value={machineFilter}
              onChange={(e) => setMachineFilter(e.target.value)}
              sx={{ minWidth: '200px', backgroundColor: '#fff', fontSize: '13px' }}
            >
              <MenuItem value="all">All Machines ({machineOptions.length})</MenuItem>
              {machineOptions.map(([id, label]) => (
                <MenuItem key={id} value={String(id)}>
                  {label}
                </MenuItem>
              ))}
            </Select>
          </Box>

          <TableContainer sx={{ border: '1px solid #e0e0e0', borderRadius: '8px', maxHeight: '520px' }}>
            <Table size="small" stickyHeader>
              <TableHead>
                <TableRow>
                  <TableCell sx={{ fontWeight: 600, fontSize: '12px', backgroundColor: '#f8f9fa' }}>Op</TableCell>
                  <TableCell sx={{ fontWeight: 600, fontSize: '12px', backgroundColor: '#f8f9fa' }}>Job</TableCell>
                  <TableCell sx={{ fontWeight: 600, fontSize: '12px', backgroundColor: '#f8f9fa' }}>Machine</TableCell>
                  <TableCell sx={{ fontWeight: 600, fontSize: '12px', backgroundColor: '#f8f9fa' }}>Start</TableCell>
                  <TableCell sx={{ fontWeight: 600, fontSize: '12px', backgroundColor: '#f8f9fa' }}>Duration</TableCell>
                  <TableCell sx={{ fontWeight: 600, fontSize: '12px', backgroundColor: '#f8f9fa' }}>End</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {filteredRows.map((row) => (
                  <TableRow key={row.opId} hover>
                    <TableCell>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Typography sx={{ fontSize: '13px', fontWeight: 600, color: '#202124' }}>
                          {row.opName}
                        </Typography>
                        <Typography sx={{ fontSize: '11px', fontFamily: 'monospace', color: '#80868b' }}>
                          #{row.opId}
                        </Typography>
                      </Box>
                    </TableCell>
                    <TableCell sx={{ fontSize: '13px', color: '#3c4043' }}>
                      {row.jobName}
                      {row.jobId !== undefined && (
                        <Typography component="span" sx={{ ml: '6px', fontSize: '11px', fontFamily: 'monospace', color: '#80868b' }}>
                          #{row.jobId}
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell>
                      <Chip
                        size="small"
                        label={row.machineName}
                        sx={{
                          height: '22px',
                          fontSize: '11px',
                          fontWeight: 600,
                          borderRadius: '4px',
                          backgroundColor:
                            row.machineType !== undefined
                              ? getMachineBackgroundColor(row.machineType)
                              : '#f1f3f4',
                          color:
                            row.machineType !== undefined
                              ? getMachineColor(row.machineType)
                              : '#3c4043',
                        }}
                      />
                    </TableCell>
                    <TableCell sx={{ fontFamily: 'monospace', fontSize: '12px', color: '#3c4043' }}>
                      {formatSecondsDisplay(row.offsetSec)}
                    </TableCell>
                    <TableCell sx={{ fontFamily: 'monospace', fontSize: '12px', color: '#2e7d32', fontWeight: 600 }}>
                      {formatSecondsDisplay(row.durationSec)}
                    </TableCell>
                    <TableCell sx={{ fontFamily: 'monospace', fontSize: '12px', color: '#3c4043' }}>
                      {formatSecondsDisplay(row.endSec)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Box>
      )}
    </Box>
  )
}
