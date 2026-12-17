import { useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Box,
  Chip,
  ClickAwayListener,
  InputAdornment,
  Paper,
  TextField,
  Typography,
} from '@mui/material'
import SearchIcon from '@mui/icons-material/Search'
import PrecisionManufacturingIcon from '@mui/icons-material/PrecisionManufacturing'
import AssignmentIcon from '@mui/icons-material/Assignment'
import TuneIcon from '@mui/icons-material/Tune'
import LibraryBooksIcon from '@mui/icons-material/LibraryBooks'
import type {
  FactoryConfigItem,
  ProblemItem,
  SolverBuilderInfo,
  SolverItem,
} from '../../types'
import { getFamilyStyle } from '../solver/familyMeta'

interface SearchHit {
  id: string
  kind: 'config' | 'problem' | 'solver' | 'builder'
  title: string
  subtitle: string
  to: string
  badgeLabel?: string
  badgeBg?: string
  badgeColor?: string
}

interface WorkspaceSearchBarProps {
  configs: FactoryConfigItem[]
  problems: ProblemItem[]
  solvers: SolverItem[]
  builders: SolverBuilderInfo[]
}

export function WorkspaceSearchBar({
  configs,
  problems,
  solvers,
  builders,
}: WorkspaceSearchBarProps) {
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const hits = useMemo<SearchHit[]>(() => {
    const q = query.trim().toLowerCase()
    if (!q) return []

    const results: SearchHit[] = []

    for (const c of configs) {
      const name = c.name || 'Unnamed Configuration'
      if (name.toLowerCase().includes(q) || c.id.toLowerCase().includes(q)) {
        results.push({
          id: `cfg-${c.id}`,
          kind: 'config',
          title: name,
          subtitle: `Factory Config · ${c.id.slice(0, 8)}…`,
          to: `/configs/${c.id}`,
          badgeLabel: c.is_valid ? 'Valid' : 'Invalid',
          badgeBg: c.is_valid ? '#e8f5e9' : '#fce8e6',
          badgeColor: c.is_valid ? '#2e7d32' : '#c5221f',
        })
      }
    }

    for (const p of problems) {
      const name = p.name || `Problem ${p.id.slice(0, 8)}…`
      if (name.toLowerCase().includes(q) || p.id.toLowerCase().includes(q)) {
        results.push({
          id: `prob-${p.id}`,
          kind: 'problem',
          title: name,
          subtitle: `Problem · ${p.problem?.jobs?.length ?? 0} jobs`,
          to: `/problems/${p.id}`,
          badgeLabel: 'Problem',
          badgeBg: '#e8f0fe',
          badgeColor: '#1967d2',
        })
      }
    }

    for (const s of solvers) {
      if (
        s.name.toLowerCase().includes(q) ||
        s.family.toLowerCase().includes(q) ||
        s.subtype.toLowerCase().includes(q) ||
        (s.description || '').toLowerCase().includes(q)
      ) {
        const fam = getFamilyStyle(s.family)
        results.push({
          id: `sol-${s.id}`,
          kind: 'solver',
          title: s.name,
          subtitle: `${s.family} / ${s.subtype} · v${s.version}`,
          to: `/solvers/${s.id}`,
          badgeLabel: fam.label,
          badgeBg: fam.bg,
          badgeColor: fam.color,
        })
      }
    }

    for (const b of builders) {
      if (
        b.display_name.toLowerCase().includes(q) ||
        b.family.toLowerCase().includes(q) ||
        b.subtype.toLowerCase().includes(q)
      ) {
        const fam = getFamilyStyle(b.family)
        const params = new URLSearchParams({
          family: b.family,
          subtype: b.subtype,
          version: b.version,
        })
        results.push({
          id: `bld-${b.family}-${b.subtype}-${b.version}`,
          kind: 'builder',
          title: b.display_name,
          subtitle: `Registry Builder · ${b.subtype} · v${b.version}`,
          to: b.deprecated ? '/solvers?tab=registry' : `/solvers/new?${params.toString()}`,
          badgeLabel: b.deprecated ? 'Deprecated' : fam.label,
          badgeBg: b.deprecated ? '#fce8e6' : fam.bg,
          badgeColor: b.deprecated ? '#c5221f' : fam.color,
        })
      }
    }

    return results.slice(0, 8)
  }, [query, configs, problems, solvers, builders])

  const renderIcon = (kind: SearchHit['kind']) => {
    switch (kind) {
      case 'config':
        return <PrecisionManufacturingIcon sx={{ fontSize: '16px', color: '#2e7d32' }} />
      case 'problem':
        return <AssignmentIcon sx={{ fontSize: '16px', color: '#1a73e8' }} />
      case 'solver':
        return <TuneIcon sx={{ fontSize: '16px', color: '#7627bb' }} />
      case 'builder':
        return <LibraryBooksIcon sx={{ fontSize: '16px', color: '#5f6368' }} />
    }
  }

  const handleSelect = (hit: SearchHit) => {
    setOpen(false)
    setQuery('')
    navigate(hit.to)
  }

  return (
    <ClickAwayListener onClickAway={() => setOpen(false)}>
      <Box sx={{ position: 'relative', width: { xs: '100%', sm: '340px', md: '380px' } }}>
        <TextField
          inputRef={inputRef}
          size="small"
          fullWidth
          placeholder="Quick jump: configs, problems, solvers, builders..."
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value)
            setOpen(true)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setOpen(false)
              inputRef.current?.blur()
            } else if (e.key === 'Enter' && hits.length > 0) {
              handleSelect(hits[0])
            }
          }}
          sx={{
            '& .MuiOutlinedInput-root': {
              backgroundColor: '#ffffff',
              borderRadius: '10px',
              fontSize: '13px',
              '& fieldset': { borderColor: '#dadce0' },
              '&:hover fieldset': { borderColor: '#bdc1c6' },
              '&.Mui-focused fieldset': { borderColor: '#2e7d32', borderWidth: '1.5px' },
            },
          }}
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

        {open && query.trim().length > 0 && (
          <Paper
            elevation={4}
            sx={{
              position: 'absolute',
              top: 'calc(100% + 6px)',
              left: 0,
              right: 0,
              zIndex: 30,
              borderRadius: '10px',
              border: '1px solid #e0e0e0',
              overflow: 'hidden',
              maxHeight: '360px',
              overflowY: 'auto',
            }}
          >
            {hits.length === 0 ? (
              <Box sx={{ p: '16px', textAlign: 'center', fontSize: '13px', color: '#5f6368' }}>
                No matching items found for “{query.trim()}”.
              </Box>
            ) : (
              hits.map((hit, idx) => (
                <Box
                  key={hit.id}
                  onClick={() => handleSelect(hit)}
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                    px: '14px',
                    py: '10px',
                    cursor: 'pointer',
                    borderBottom: idx < hits.length - 1 ? '1px solid #f1f3f4' : 'none',
                    '&:hover': { backgroundColor: '#f8f9fa' },
                  }}
                >
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                    {renderIcon(hit.kind)}
                    <Box sx={{ minWidth: 0 }}>
                      <Typography
                        sx={{
                          fontSize: '13px',
                          fontWeight: 600,
                          color: '#202124',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {hit.title}
                      </Typography>
                      <Typography
                        sx={{
                          fontSize: '11px',
                          color: '#5f6368',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {hit.subtitle}
                      </Typography>
                    </Box>
                  </Box>

                  {hit.badgeLabel && (
                    <Chip
                      label={hit.badgeLabel}
                      size="small"
                      sx={{
                        height: '20px',
                        fontSize: '10px',
                        fontWeight: 600,
                        backgroundColor: hit.badgeBg,
                        color: hit.badgeColor,
                        borderRadius: '4px',
                        flexShrink: 0,
                      }}
                    />
                  )}
                </Box>
              ))
            )}
          </Paper>
        )}
      </Box>
    </ClickAwayListener>
  )
}
