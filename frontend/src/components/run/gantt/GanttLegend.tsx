import { useEffect, useMemo, useRef, useState } from 'react'
import { Box, Button, InputAdornment, TextField, Typography } from '@mui/material'
import PushPinIcon from '@mui/icons-material/PushPin'
import SearchIcon from '@mui/icons-material/Search'
import { formatOffsetTime, type GanttJobLegendItem } from './ganttModel'

interface GanttLegendProps {
  jobs: GanttJobLegendItem[]
  hoveredJobId: number | null
  pinnedJobId: number | null
  hoverSource: 'chart' | 'legend' | null
  onHoverJob: (jobId: number | null) => void
  onTogglePinJob: (jobId: number) => void
  onClearPin: () => void
  maxHeight?: string | number
}

export function GanttLegend({
  jobs,
  hoveredJobId,
  pinnedJobId,
  hoverSource,
  onHoverJob,
  onTogglePinJob,
  onClearPin,
  maxHeight = '76vh',
}: GanttLegendProps) {
  const [search, setSearch] = useState('')
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const itemRefs = useRef<Map<number, HTMLDivElement>>(new Map())

  const activeJobId = hoveredJobId ?? pinnedJobId

  const filteredJobs = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return jobs
    return jobs.filter(
      (j) =>
        j.jobName.toLowerCase().includes(q) ||
        String(j.jobId).includes(q) ||
        `#${j.jobId}`.includes(q),
    )
  }, [jobs, search])

  // Auto-scroll only the legend's internal scroll box when hovering a block on the chart.
  useEffect(() => {
    if (hoverSource !== 'chart' || hoveredJobId === null) return
    const container = scrollRef.current
    const el = itemRefs.current.get(hoveredJobId)
    if (!container || !el) return

    const elTop = el.offsetTop
    const elBottom = elTop + el.offsetHeight
    const viewTop = container.scrollTop
    const viewBottom = viewTop + container.clientHeight

    if (elTop < viewTop) {
      container.scrollTo({ top: Math.max(0, elTop - 6), behavior: 'smooth' })
    } else if (elBottom > viewBottom) {
      container.scrollTo({ top: elBottom - container.clientHeight + 6, behavior: 'smooth' })
    }
  }, [hoveredJobId, hoverSource])

  return (
    <Box
      sx={{
        width: { xs: '100%', lg: '276px' },
        flexShrink: 0,
        border: '1px solid #dadce0',
        borderRadius: '8px',
        backgroundColor: '#ffffff',
        display: 'flex',
        flexDirection: 'column',
        maxHeight: { xs: '280px', lg: maxHeight },
        overflow: 'hidden',
      }}
    >
      {/* Header */}
      <Box
        sx={{
          px: '14px',
          py: '10px',
          borderBottom: '1px solid #e0e0e0',
          backgroundColor: '#f8f9fa',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
        }}
      >
        <Typography sx={{ fontSize: '12.5px', fontWeight: 600, color: '#3c4043' }}>
          Jobs Legend ({jobs.length})
        </Typography>
        {pinnedJobId !== null && (
          <Button
            size="small"
            onClick={onClearPin}
            sx={{
              textTransform: 'none',
              fontSize: '11.5px',
              fontWeight: 500,
              minWidth: 0,
              px: '6px',
              py: '1px',
              borderRadius: '4px',
              color: '#1a73e8',
            }}
          >
            Clear pin
          </Button>
        )}
      </Box>

      {/* Filter input */}
      {jobs.length > 6 && (
        <Box sx={{ p: '8px 10px', borderBottom: '1px solid #eceff1', backgroundColor: '#ffffff' }}>
          <TextField
            size="small"
            fullWidth
            placeholder="Filter jobs..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            sx={{
              '& .MuiOutlinedInput-root': {
                fontSize: '12.5px',
                height: '30px',
                borderRadius: '6px',
                backgroundColor: '#fafbfc',
                '& fieldset': { borderColor: '#dadce0' },
                '&:hover fieldset': { borderColor: '#bdc1c6' },
              },
            }}
            slotProps={{
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon sx={{ fontSize: '15px', color: '#80868b' }} />
                  </InputAdornment>
                ),
              },
            }}
          />
        </Box>
      )}

      {/* Scrollable job entries */}
      <Box
        ref={scrollRef}
        sx={{
          position: 'relative',
          flex: 1,
          overflowY: 'auto',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {filteredJobs.length === 0 ? (
          <Typography
            sx={{
              fontSize: '12.5px',
              color: '#80868b',
              textAlign: 'center',
              py: '18px',
            }}
          >
            No matching jobs
          </Typography>
        ) : (
          filteredJobs.map((job, idx) => {
            const isHighlighted = activeJobId === job.jobId
            const isPinned = pinnedJobId === job.jobId
            const isDimmed = activeJobId !== null && !isHighlighted

            return (
              <Box
                key={job.jobId}
                ref={(node: HTMLDivElement | null) => {
                  if (node) itemRefs.current.set(job.jobId, node)
                  else itemRefs.current.delete(job.jobId)
                }}
                onMouseEnter={() => onHoverJob(job.jobId)}
                onMouseLeave={() => onHoverJob(null)}
                onClick={() => onTogglePinJob(job.jobId)}
                sx={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '9px',
                  px: '12px',
                  py: '8px',
                  cursor: 'pointer',
                  borderBottom: idx < filteredJobs.length - 1 ? '1px solid #f1f3f4' : 'none',
                  borderLeft: isHighlighted
                    ? `3px solid ${job.color.fill}`
                    : '3px solid transparent',
                  backgroundColor: isHighlighted
                    ? job.color.softBg
                    : idx % 2 === 1
                      ? '#fafbfc'
                      : '#ffffff',
                  opacity: isDimmed ? 0.5 : 1,
                  transition: 'background-color 0.1s ease, opacity 0.1s ease',
                  '&:hover': {
                    backgroundColor: job.color.softBg,
                    opacity: 1,
                  },
                }}
              >
                <Box
                  sx={{
                    width: '12px',
                    height: '12px',
                    borderRadius: '2px',
                    backgroundColor: job.color.fill,
                    border: `1px solid ${job.color.border}`,
                    mt: '3px',
                    flexShrink: 0,
                  }}
                />
                <Box sx={{ minWidth: 0, flex: 1 }}>
                  <Box
                    sx={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '6px',
                    }}
                  >
                    <Typography
                      sx={{
                        fontSize: '12.5px',
                        fontWeight: isHighlighted ? 600 : 500,
                        color: '#202124',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                      title={`${job.jobName} (#${job.jobId})`}
                    >
                      {job.jobName}
                    </Typography>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: '3px', flexShrink: 0 }}>
                      {isPinned && <PushPinIcon sx={{ fontSize: '12px', color: job.color.border }} />}
                      <Typography
                        sx={{
                          fontSize: '10.5px',
                          fontFamily: 'monospace',
                          color: '#5f6368',
                        }}
                      >
                        #{job.jobId}
                      </Typography>
                    </Box>
                  </Box>
                  <Typography
                    sx={{
                      fontSize: '11px',
                      color: '#5f6368',
                      fontFamily: 'monospace',
                      fontVariantNumeric: 'tabular-nums',
                      mt: '1px',
                    }}
                  >
                    {job.opsCount} ops · {formatOffsetTime(job.startSec)} → {formatOffsetTime(job.endSec)}
                  </Typography>
                </Box>
              </Box>
            )
          })
        )}
      </Box>
    </Box>
  )
}
