import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { Box, Tooltip, Typography } from '@mui/material'
import type { RunItem, RunSetStats } from '../../types'

interface RunSetDistributionChartProps {
  stats: RunSetStats
  runs: RunItem[]
}

export function RunSetDistributionChart({ stats, runs }: RunSetDistributionChartProps) {
  const navigate = useNavigate()

  const points = useMemo(() => {
    return runs
      .filter((r) => r.solution_summary != null)
      .map((r) => ({
        runId: r.id,
        runIndex: r.run_index,
        makespanSec: r.solution_summary!.makespan_seconds,
        makespanDisplay: r.solution_summary!.makespan_display,
        utilizationPct: (r.solution_summary!.utilization * 100).toFixed(1),
        isBest: stats.best_run_id === r.id,
      }))
      .sort((a, b) => a.makespanSec - b.makespanSec || a.runIndex - b.runIndex)
  }, [runs, stats.best_run_id])

  const minSec = stats.best_makespan_seconds
  const maxSec = stats.worst_makespan_seconds
  const span = maxSec - minSec

  const toPct = (val: number) => {
    if (span <= 0) return 50
    return Math.max(0, Math.min(100, ((val - minSec) / span) * 100))
  }

  const medianPct = toPct(stats.median_makespan_seconds)
  const meanPct = toPct(stats.mean_makespan_seconds)

  return (
    <Box
      sx={{
        p: '16px 20px',
        borderRadius: '8px',
        border: '1px solid #e0e0e0',
        backgroundColor: '#fafbfc',
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
      }}
    >
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
        <Typography sx={{ fontSize: '13px', fontWeight: 600, color: '#202124' }}>
          Makespan Distribution ({points.length} completed {points.length === 1 ? 'run' : 'runs'})
        </Typography>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: '14px', fontSize: '11.5px', color: '#5f6368', flexWrap: 'wrap' }}>
          <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <Box sx={{ width: '9px', height: '9px', borderRadius: '50%', backgroundColor: '#2e7d32' }} />
            <span>Best ({stats.best_makespan_display})</span>
          </Box>
          <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <Box sx={{ width: '2px', height: '12px', backgroundColor: '#1a73e8' }} />
            <span>Median ({stats.median_makespan_display})</span>
          </Box>
          <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <Box sx={{ width: '2px', height: '12px', borderLeft: '2px dashed #b06000' }} />
            <span>Mean ({stats.mean_makespan_display})</span>
          </Box>
          <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <Box sx={{ width: '9px', height: '9px', borderRadius: '50%', backgroundColor: '#5f6368' }} />
            <span>Click any dot to inspect run</span>
          </Box>
        </Box>
      </Box>

      {/* Strip plot */}
      <Box sx={{ position: 'relative', height: '48px', mx: '10px', display: 'flex', alignItems: 'center' }}>
        {/* Range track */}
        <Box
          sx={{
            position: 'absolute',
            left: 0,
            right: 0,
            height: '4px',
            borderRadius: '2px',
            backgroundColor: '#dadce0',
          }}
        />

        {/* Median marker */}
        <Tooltip title={`Median: ${stats.median_makespan_display}`}>
          <Box
            sx={{
              position: 'absolute',
              left: `${medianPct}%`,
              top: '4px',
              bottom: '4px',
              width: '2px',
              backgroundColor: '#1a73e8',
              transform: 'translateX(-50%)',
              zIndex: 2,
            }}
          />
        </Tooltip>

        {/* Mean marker */}
        <Tooltip title={`Mean: ${stats.mean_makespan_display}`}>
          <Box
            sx={{
              position: 'absolute',
              left: `${meanPct}%`,
              top: '6px',
              bottom: '6px',
              width: 0,
              borderLeft: '2px dashed #b06000',
              transform: 'translateX(-50%)',
              zIndex: 2,
            }}
          />
        </Tooltip>

        {/* Run dots */}
        {points.map((pt, idx) => {
          const leftPct = toPct(pt.makespanSec)
          // Slight vertical jitter for overlapping identical makespans
          const jitter = ((idx % 5) - 2) * 3.5
          return (
            <Tooltip
              key={pt.runId}
              title={`Run #${pt.runIndex} · Makespan: ${pt.makespanDisplay} · Util: ${pt.utilizationPct}%`}
            >
              <Box
                onClick={() => navigate(`/runs/${pt.runId}`)}
                sx={{
                  position: 'absolute',
                  left: `${leftPct}%`,
                  top: `calc(50% + ${jitter}px)`,
                  transform: 'translate(-50%, -50%)',
                  width: pt.isBest ? '13px' : '10px',
                  height: pt.isBest ? '13px' : '10px',
                  borderRadius: '50%',
                  backgroundColor: pt.isBest ? '#2e7d32' : '#5f6368',
                  border: '2px solid #ffffff',
                  boxShadow: pt.isBest ? '0 0 0 1.5px #2e7d32' : '0 1px 2px rgba(0,0,0,0.2)',
                  cursor: 'pointer',
                  zIndex: pt.isBest ? 4 : 3,
                  transition: 'transform 0.12s ease, background-color 0.12s ease',
                  '&:hover': {
                    transform: 'translate(-50%, -50%) scale(1.35)',
                    backgroundColor: '#1a73e8',
                    zIndex: 6,
                  },
                }}
              />
            </Tooltip>
          )
        })}
      </Box>

      {/* Axis labels */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', fontFamily: 'monospace', color: '#5f6368', mx: '4px' }}>
        <span>Best: {stats.best_makespan_display}</span>
        {span > 0 && <span>Spread: {((span / Math.max(minSec, 1)) * 100).toFixed(1)}%</span>}
        <span>Worst: {stats.worst_makespan_display}</span>
      </Box>
    </Box>
  )
}
