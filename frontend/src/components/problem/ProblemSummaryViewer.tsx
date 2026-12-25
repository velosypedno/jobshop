import { useState, useMemo } from 'react'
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
import CodeIcon from '@mui/icons-material/Code'
import VisibilityIcon from '@mui/icons-material/Visibility'
import AccountTreeIcon from '@mui/icons-material/AccountTree'
import type { OrderEntry, ProblemData, ProblemSummary } from '../../types'
import type { FactoryConfigData } from '../factory-config/FactoryConfigViewer'
import { buildMachineColorMap } from '../../utils/colorUtils'
import { CopyButton } from '../common/CommonComponents'
import { formatOffsetTime } from '../run/gantt/ganttModel'
import { TemplateGraphModal } from './TemplateGraphModal'

interface ProblemSummaryViewerProps {
  order: OrderEntry[]
  problem: ProblemData
  summary?: ProblemSummary
  factoryConfigData?: FactoryConfigData | null
}

const HEADER_CELL_SX = {
  color: '#5f6368',
  fontWeight: 600,
  fontSize: '12px',
  backgroundColor: '#f8f9fa',
  borderBottom: '1px solid #e0e0e0',
  py: '10px',
  px: '14px',
  whiteSpace: 'nowrap',
}

function StatBox({ label, value, color }: { label: string; value: number | string; color: string }) {
  return (
    <Box
      sx={{
        padding: '14px 18px',
        borderRadius: '8px',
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
      <Typography sx={{ fontSize: '24px', fontWeight: 700, color, mt: '2px' }}>
        {value}
      </Typography>
    </Box>
  )
}

export function ProblemSummaryViewer({
  order,
  problem,
  summary,
  factoryConfigData,
}: ProblemSummaryViewerProps) {
  const [showRawJson, setShowRawJson] = useState(false)
  const [selectedModalEntry, setSelectedModalEntry] = useState<{
    template: FactoryConfigData['job_templates'][number]
    amount: number
  } | null>(null)

  const jobs = useMemo(() => problem?.jobs ?? [], [problem])
  const machines = useMemo(() => problem?.machines ?? [], [problem])
  const downtimeByMachine = useMemo(
    () => problem?.constraints?.hard?.machine_downtime ?? {},
    [problem],
  )
  const totalDowntimeWindows = useMemo(
    () => Object.values(downtimeByMachine).reduce((sum, list) => sum + list.length, 0),
    [downtimeByMachine],
  )

  const machineColorMap = useMemo(
    () => buildMachineColorMap(machines.map((m) => ({ type_id: m.type }))),
    [machines],
  )

  const machineNameMap = useMemo(() => {
    const map: Record<number, string> = {}
    for (const m of factoryConfigData?.machines ?? []) {
      if (m.type_name && !map[m.type_id]) map[m.type_id] = m.type_name
    }
    for (const m of machines) {
      if (m.name && !map[m.type]) map[m.type] = m.name
    }
    return map
  }, [factoryConfigData, machines])

  const templateById = useMemo(() => {
    const map = new Map<number, FactoryConfigData['job_templates'][number]>()
    for (const t of factoryConfigData?.job_templates ?? []) {
      map.set(t.id, t)
    }
    return map
  }, [factoryConfigData])

  const jobsCount = summary?.jobs_count ?? jobs.length
  const totalOperations =
    summary?.operations_count ?? jobs.reduce((sum, job) => sum + Object.keys(job.ops || {}).length, 0)
  const machinesCount = summary?.machines_count ?? machines.length
  const totalWorkDisplay = summary?.total_processing_time_display ?? '—'

  const formattedJson = useMemo(() => JSON.stringify({ order, problem }, null, 2), [order, problem])

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Typography variant="h6" sx={{ fontSize: '18px', color: '#202124', fontWeight: 600 }}>
          Problem Breakdown
        </Typography>
        <Button
          size="small"
          variant="outlined"
          onClick={() => setShowRawJson(!showRawJson)}
          startIcon={showRawJson ? <VisibilityIcon /> : <CodeIcon />}
          sx={{
            borderColor: '#dadce0',
            color: '#3c4043',
            textTransform: 'none',
            '&:hover': { borderColor: '#2e7d32', backgroundColor: '#f8f9fa' },
          }}
        >
          {showRawJson ? 'Show Tabular View' : 'Show Raw JSON'}
        </Button>
      </Box>

      {showRawJson ? (
        <Box sx={{ position: 'relative' }}>
          <Box
            sx={{
              position: 'absolute',
              top: '12px',
              right: '14px',
              zIndex: 2,
              backgroundColor: '#2d2d2d',
              borderRadius: '6px',
              border: '1px solid #444',
              display: 'flex',
              alignItems: 'center',
              px: '4px',
              '& .MuiIconButton-root': { color: '#d4d4d4' },
              '& .MuiIconButton-root:hover': { backgroundColor: '#3c3c3c', color: '#ffffff' },
            }}
          >
            <CopyButton text={formattedJson} label="Copy Raw JSON" toastMessage="JSON copied to clipboard" />
          </Box>
          <Box
            component="pre"
            sx={{
              background: '#1e1e1e',
              color: '#d4d4d4',
              border: '1px solid #333',
              padding: '20px',
              borderRadius: '8px',
              fontSize: '13px',
              fontFamily: 'monospace',
              maxHeight: '70vh',
              overflow: 'auto',
              margin: 0,
            }}
          >
            {formattedJson}
          </Box>
        </Box>
      ) : (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          {/* Summary Stats */}
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' },
              gap: '16px',
            }}
          >
            <StatBox label="Total Jobs" value={jobsCount} color="#1a73e8" />
            <StatBox label="Total Operations" value={totalOperations} color="#2e7d32" />
            <StatBox label="Available Machines" value={machinesCount} color="#8e24aa" />
            <StatBox label="Total Work Time" value={totalWorkDisplay} color="#b06000" />
          </Box>

          {/* Unified Order & Jobs Breakdown */}
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <Typography
              sx={{
                fontSize: '12px',
                fontWeight: 600,
                color: '#5f6368',
                textTransform: 'uppercase',
                letterSpacing: '0.7px',
              }}
            >
              1. Order &amp; Jobs Breakdown ({order.length} templates · {jobs.length} total jobs)
            </Typography>
            <TableContainer sx={{ border: '1px solid #e0e0e0', borderRadius: '8px' }}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell sx={HEADER_CELL_SX}>Job Template</TableCell>
                    <TableCell sx={HEADER_CELL_SX}>Amount</TableCell>
                    <TableCell sx={HEADER_CELL_SX}>Ops / Job</TableCell>
                    <TableCell sx={HEADER_CELL_SX}>Total Ops</TableCell>
                    <TableCell sx={HEADER_CELL_SX}>Topology</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {order.map((entry, idx) => {
                    const tmpl = templateById.get(entry.job_template_id)
                    const opsPerJob = tmpl?.operations?.length ?? 0
                    const totalEntryOps = opsPerJob * entry.amount

                    return (
                      <TableRow
                        key={`${idx}-${entry.job_template_id}`}
                        sx={{ '&:last-child td': { borderBottom: 'none' } }}
                      >
                        <TableCell sx={{ borderBottom: '1px solid #f1f3f4', py: '10px', px: '14px' }}>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                            <Typography sx={{ fontSize: '14px', fontWeight: 600, color: '#202124' }}>
                              {tmpl?.name || `Template #${entry.job_template_id}`}
                            </Typography>
                            <Chip
                              label={`#${entry.job_template_id}`}
                              size="small"
                              sx={{
                                height: '20px',
                                fontFamily: 'monospace',
                                fontSize: '11px',
                                fontWeight: 600,
                                backgroundColor: '#f1f3f4',
                                color: '#5f6368',
                                borderRadius: '4px',
                              }}
                            />
                          </Box>
                        </TableCell>

                        <TableCell sx={{ borderBottom: '1px solid #f1f3f4', py: '10px', px: '14px' }}>
                          <Chip
                            label={`× ${entry.amount}`}
                            size="small"
                            sx={{
                              height: '22px',
                              fontSize: '12px',
                              fontWeight: 700,
                              backgroundColor: '#e8f5e9',
                              color: '#2e7d32',
                              borderRadius: '4px',
                            }}
                          />
                        </TableCell>

                        <TableCell sx={{ borderBottom: '1px solid #f1f3f4', py: '10px', px: '14px', color: '#5f6368' }}>
                          {tmpl ? opsPerJob : '—'}
                        </TableCell>

                        <TableCell sx={{ borderBottom: '1px solid #f1f3f4', py: '10px', px: '14px', fontWeight: 600 }}>
                          {tmpl ? totalEntryOps : '—'}
                        </TableCell>

                        <TableCell sx={{ borderBottom: '1px solid #f1f3f4', py: '8px', px: '14px' }}>
                          {tmpl ? (
                            <Button
                              size="small"
                              variant="outlined"
                              startIcon={<AccountTreeIcon sx={{ fontSize: '15px' }} />}
                              onClick={() =>
                                setSelectedModalEntry({ template: tmpl, amount: entry.amount })
                              }
                              sx={{
                                borderColor: '#dadce0',
                                color: '#1a73e8',
                                textTransform: 'none',
                                fontSize: '12px',
                                fontWeight: 500,
                                borderRadius: '6px',
                                py: '3px',
                                px: '10px',
                                '&:hover': {
                                  borderColor: '#1a73e8',
                                  backgroundColor: '#e8f0fe',
                                },
                              }}
                            >
                              View Graph
                            </Button>
                          ) : (
                            <Typography sx={{ fontSize: '12px', color: '#80868b', fontStyle: 'italic' }}>
                              Unavailable
                            </Typography>
                          )}
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          </Box>

          {/* Machines Pool */}
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <Typography
              sx={{
                fontSize: '12px',
                fontWeight: 600,
                color: '#5f6368',
                textTransform: 'uppercase',
                letterSpacing: '0.7px',
              }}
            >
              2. Machines Pool ({machines.length})
            </Typography>
            <TableContainer sx={{ border: '1px solid #e0e0e0', borderRadius: '8px' }}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell sx={HEADER_CELL_SX}>Machine ID</TableCell>
                    <TableCell sx={HEADER_CELL_SX}>Type</TableCell>
                    <TableCell sx={HEADER_CELL_SX}>Name</TableCell>
                    <TableCell sx={HEADER_CELL_SX}>
                      Downtime Windows{totalDowntimeWindows > 0 ? ` (${totalDowntimeWindows})` : ''}
                    </TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {machines.map((m) => {
                    const machineColor = machineColorMap[m.type] || '#5f6368'
                    const windows = downtimeByMachine[String(m.id)] ?? []
                    return (
                      <TableRow key={m.id} sx={{ '&:last-child td': { borderBottom: 'none' } }}>
                        <TableCell
                          sx={{
                            borderBottom: '1px solid #f1f3f4',
                            borderLeft: `4px solid ${machineColor}`,
                            py: '10px',
                            px: '14px',
                            fontFamily: 'monospace',
                          }}
                        >
                          #{m.id}
                        </TableCell>
                        <TableCell sx={{ borderBottom: '1px solid #f1f3f4', py: '10px', px: '14px' }}>
                          <Chip
                            label={`Type ${m.type}`}
                            size="small"
                            sx={{
                              height: '22px',
                              fontSize: '11px',
                              fontWeight: 600,
                              backgroundColor: `${machineColor}15`,
                              color: machineColor,
                              border: `1px solid ${machineColor}40`,
                              borderRadius: '4px',
                            }}
                          />
                        </TableCell>
                        <TableCell sx={{ borderBottom: '1px solid #f1f3f4', py: '10px', px: '14px', fontWeight: 500 }}>
                          {m.name}
                        </TableCell>
                        <TableCell sx={{ borderBottom: '1px solid #f1f3f4', py: '10px', px: '14px' }}>
                          {windows.length === 0 ? (
                            <Typography sx={{ fontSize: '12px', color: '#9aa0a6' }}>—</Typography>
                          ) : (
                            <Box sx={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                              {windows.map((w, idx) => {
                                const offSec = w.offset_seconds ?? 0
                                const durSec = w.duration_seconds ?? 0
                                const label =
                                  w.offset_seconds !== undefined && w.duration_seconds !== undefined
                                    ? `${formatOffsetTime(offSec)} → ${formatOffsetTime(offSec + durSec)} (${formatOffsetTime(durSec)})`
                                    : `${w.offset} (+${w.duration})`
                                return (
                                  <Chip
                                    key={`${m.id}-${idx}-${w.offset}-${w.duration}`}
                                    label={label}
                                    size="small"
                                    sx={{
                                      height: '22px',
                                      fontSize: '11.5px',
                                      fontFamily: 'monospace',
                                      backgroundColor: '#f1f5f9',
                                      color: '#475569',
                                      border: '1px dashed #94a3b8',
                                      borderRadius: '4px',
                                    }}
                                  />
                                )
                              })}
                            </Box>
                          )}
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          </Box>
        </Box>
      )}

      {/* Template Graph Modal */}
      <TemplateGraphModal
        open={Boolean(selectedModalEntry)}
        template={selectedModalEntry?.template ?? null}
        amount={selectedModalEntry?.amount ?? 0}
        machineColorMap={machineColorMap}
        machineNameMap={machineNameMap}
        onClose={() => setSelectedModalEntry(null)}
      />
    </Box>
  )
}
