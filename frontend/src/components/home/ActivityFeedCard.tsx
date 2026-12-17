import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Box, Chip, Typography } from '@mui/material'
import PrecisionManufacturingIcon from '@mui/icons-material/PrecisionManufacturing'
import AssignmentIcon from '@mui/icons-material/Assignment'
import TuneIcon from '@mui/icons-material/Tune'
import type { FactoryConfigItem, ProblemItem, SolverItem } from '../../types'
import { getFamilyStyle } from '../solver/familyMeta'

type ActivityFilter = 'all' | 'config' | 'problem' | 'solver'

interface ActivityEntry {
  id: string
  kind: 'config' | 'problem' | 'solver'
  title: string
  subtitle: string
  createdAt: string
  timestamp: number
  to: string
  badgeLabel: string
  badgeBg: string
  badgeColor: string
  badgeBorder?: string
}

interface ActivityFeedCardProps {
  configs: FactoryConfigItem[]
  problems: ProblemItem[]
  solvers: SolverItem[]
}

function formatRelativeTime(isoDate: string): string {
  const diffMs = Date.now() - new Date(isoDate).getTime()
  const sec = Math.max(0, Math.floor(diffMs / 1000))
  if (sec < 60) return 'just now'
  const min = Math.floor(sec / 60)
  if (min < 60) return `${min}m ago`
  const hrs = Math.floor(min / 60)
  if (hrs < 24) return `${hrs}h ago`
  const days = Math.floor(hrs / 24)
  if (days < 14) return `${days}d ago`
  return new Date(isoDate).toLocaleDateString()
}

export function ActivityFeedCard({ configs, problems, solvers }: ActivityFeedCardProps) {
  const navigate = useNavigate()
  const [filter, setFilter] = useState<ActivityFilter>('all')

  const configNameById = useMemo(() => {
    const map: Record<string, string> = {}
    for (const c of configs) {
      if (c.name) map[c.id] = c.name
    }
    return map
  }, [configs])

  const allEntries = useMemo<ActivityEntry[]>(() => {
    const list: ActivityEntry[] = []

    for (const c of configs) {
      list.push({
        id: `config-${c.id}`,
        kind: 'config',
        title: c.name || 'Unnamed Configuration',
        subtitle: `Factory Config · v${c.version}`,
        createdAt: c.created_at,
        timestamp: new Date(c.created_at).getTime(),
        to: `/configs/${c.id}`,
        badgeLabel: c.is_valid ? 'Valid' : 'Invalid',
        badgeBg: c.is_valid ? '#e8f5e9' : '#fce8e6',
        badgeColor: c.is_valid ? '#2e7d32' : '#c5221f',
      })
    }

    for (const p of problems) {
      const cfgName = configNameById[p.factory_config_id] || `${p.factory_config_id.slice(0, 8)}…`
      const jobsCount = p.problem?.jobs?.length ?? 0
      list.push({
        id: `problem-${p.id}`,
        kind: 'problem',
        title: p.name || `Problem ${p.id.slice(0, 8)}…`,
        subtitle: `${cfgName} · ${jobsCount} jobs`,
        createdAt: p.created_at,
        timestamp: new Date(p.created_at).getTime(),
        to: `/problems/${p.id}`,
        badgeLabel: 'Problem',
        badgeBg: '#e8f0fe',
        badgeColor: '#1967d2',
      })
    }

    for (const s of solvers) {
      const fam = getFamilyStyle(s.family)
      list.push({
        id: `solver-${s.id}`,
        kind: 'solver',
        title: s.name,
        subtitle: `${s.subtype} · v${s.version}${s.description ? ` · ${s.description}` : ''}`,
        createdAt: s.created_at,
        timestamp: new Date(s.created_at).getTime(),
        to: `/solvers/${s.id}`,
        badgeLabel: fam.label,
        badgeBg: fam.bg,
        badgeColor: fam.color,
        badgeBorder: fam.border,
      })
    }

    list.sort((a, b) => b.timestamp - a.timestamp)
    return list
  }, [configs, problems, solvers, configNameById])

  const visibleEntries = useMemo(() => {
    const filtered = filter === 'all' ? allEntries : allEntries.filter((e) => e.kind === filter)
    return filtered.slice(0, 10)
  }, [allEntries, filter])

  const filterChips: { value: ActivityFilter; label: string; count: number }[] = [
    { value: 'all', label: 'All', count: allEntries.length },
    { value: 'config', label: 'Configs', count: configs.length },
    { value: 'problem', label: 'Problems', count: problems.length },
    { value: 'solver', label: 'Solvers', count: solvers.length },
  ]

  const renderKindIcon = (kind: ActivityEntry['kind']) => {
    switch (kind) {
      case 'config':
        return (
          <Box
            sx={{
              width: '32px',
              height: '32px',
              borderRadius: '8px',
              backgroundColor: '#e8f5e9',
              color: '#2e7d32',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <PrecisionManufacturingIcon sx={{ fontSize: '17px' }} />
          </Box>
        )
      case 'problem':
        return (
          <Box
            sx={{
              width: '32px',
              height: '32px',
              borderRadius: '8px',
              backgroundColor: '#e8f0fe',
              color: '#1a73e8',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <AssignmentIcon sx={{ fontSize: '17px' }} />
          </Box>
        )
      case 'solver':
        return (
          <Box
            sx={{
              width: '32px',
              height: '32px',
              borderRadius: '8px',
              backgroundColor: '#f3e8fd',
              color: '#7627bb',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <TuneIcon sx={{ fontSize: '17px' }} />
          </Box>
        )
    }
  }

  return (
    <Box
      sx={{
        backgroundColor: '#ffffff',
        border: '1px solid #e0e0e0',
        borderRadius: '14px',
        p: { xs: '18px', md: '20px 24px' },
        boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
        display: 'flex',
        flexDirection: 'column',
        gap: '14px',
      }}
    >
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
        <Typography
          sx={{
            fontSize: '12px',
            fontWeight: 700,
            color: '#3c4043',
            textTransform: 'uppercase',
            letterSpacing: '0.7px',
          }}
        >
          Recent Activity
        </Typography>

        <Box sx={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          {filterChips.map((chip) => {
            const active = filter === chip.value
            return (
              <Chip
                key={chip.value}
                label={`${chip.label} (${chip.count})`}
                size="small"
                clickable
                onClick={() => setFilter(chip.value)}
                sx={{
                  height: '24px',
                  fontSize: '11px',
                  fontWeight: 600,
                  borderRadius: '6px',
                  backgroundColor: active ? '#202124' : '#f1f3f4',
                  color: active ? '#ffffff' : '#5f6368',
                  '&:hover': {
                    backgroundColor: active ? '#202124' : '#e8eaed',
                  },
                }}
              />
            )
          })}
        </Box>
      </Box>

      {visibleEntries.length === 0 ? (
        <Box
          sx={{
            py: '40px',
            px: '20px',
            borderRadius: '10px',
            border: '1px dashed #dadce0',
            backgroundColor: '#f8f9fa',
            textAlign: 'center',
            color: '#5f6368',
            fontSize: '13px',
          }}
        >
          No activity yet in this category. Use Quick Actions on the right to get started.
        </Box>
      ) : (
        <Box sx={{ display: 'flex', flexDirection: 'column' }}>
          {visibleEntries.map((entry, idx) => (
            <Box
              key={entry.id}
              onClick={() => navigate(entry.to)}
              sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
                py: '11px',
                px: '10px',
                mx: '-10px',
                borderRadius: '8px',
                cursor: 'pointer',
                borderBottom: idx < visibleEntries.length - 1 ? '1px solid #f1f3f4' : 'none',
                transition: 'background-color 120ms ease',
                '&:hover': { backgroundColor: '#f8f9fa' },
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                {renderKindIcon(entry.kind)}
                <Box sx={{ minWidth: 0 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <Typography
                      sx={{
                        fontSize: '14px',
                        fontWeight: 600,
                        color: '#202124',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {entry.title}
                    </Typography>
                    <Chip
                      label={entry.badgeLabel}
                      size="small"
                      sx={{
                        height: '20px',
                        fontSize: '10px',
                        fontWeight: 600,
                        backgroundColor: entry.badgeBg,
                        color: entry.badgeColor,
                        border: entry.badgeBorder ? `1px solid ${entry.badgeBorder}` : 'none',
                        borderRadius: '4px',
                      }}
                    />
                  </Box>
                  <Typography
                    sx={{
                      fontSize: '12px',
                      color: '#5f6368',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {entry.subtitle}
                  </Typography>
                </Box>
              </Box>

              <Typography sx={{ fontSize: '11px', color: '#80868b', whiteSpace: 'nowrap', flexShrink: 0 }}>
                {formatRelativeTime(entry.createdAt)}
              </Typography>
            </Box>
          ))}
        </Box>
      )}
    </Box>
  )
}
