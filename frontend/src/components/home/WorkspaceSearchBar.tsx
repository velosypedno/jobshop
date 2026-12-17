import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Box,
  Chip,
  CircularProgress,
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
import { searchWorkspace } from '../../api/search'
import type { SearchResultItem } from '../../types'
import { getFamilyStyle } from '../solver/familyMeta'

function resolveTargetRoute(hit: SearchResultItem): string {
  switch (hit.kind) {
    case 'config':
      return `/configs/${hit.id}`
    case 'problem':
      return `/problems/${hit.id}`
    case 'solver':
      return `/solvers/${hit.id}`
    case 'builder': {
      if (hit.deprecated || !hit.family || !hit.subtype || !hit.version) {
        return '/solvers?tab=registry'
      }
      const params = new URLSearchParams({
        family: hit.family,
        subtype: hit.subtype,
        version: hit.version,
      })
      return `/solvers/new?${params.toString()}`
    }
  }
}

export function WorkspaceSearchBar() {
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [hits, setHits] = useState<SearchResultItem[]>([])
  const [searching, setSearching] = useState(false)
  const [open, setOpen] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const trimmed = query.trim()
    if (!trimmed) {
      setHits([])
      setSearching(false)
      return
    }

    const controller = new AbortController()
    setSearching(true)
    const timer = window.setTimeout(() => {
      searchWorkspace(trimmed, 8, controller.signal)
        .then((items) => setHits(items))
        .catch((err) => {
          if (err?.name !== 'AbortError') {
            setHits([])
          }
        })
        .finally(() => setSearching(false))
    }, 250)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [query])

  const renderIcon = (kind: SearchResultItem['kind']) => {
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

  const renderBadge = (hit: SearchResultItem) => {
    if (hit.kind === 'config') {
      return (
        <Chip
          label={hit.is_valid ? 'Valid' : 'Invalid'}
          size="small"
          sx={{
            height: '20px',
            fontSize: '10px',
            fontWeight: 600,
            backgroundColor: hit.is_valid ? '#e8f5e9' : '#fce8e6',
            color: hit.is_valid ? '#2e7d32' : '#c5221f',
            borderRadius: '4px',
            flexShrink: 0,
          }}
        />
      )
    }
    if (hit.kind === 'problem') {
      return (
        <Chip
          label="Problem"
          size="small"
          sx={{
            height: '20px',
            fontSize: '10px',
            fontWeight: 600,
            backgroundColor: '#e8f0fe',
            color: '#1967d2',
            borderRadius: '4px',
            flexShrink: 0,
          }}
        />
      )
    }
    if (hit.kind === 'builder' && hit.deprecated) {
      return (
        <Chip
          label="Deprecated"
          size="small"
          sx={{
            height: '20px',
            fontSize: '10px',
            fontWeight: 600,
            backgroundColor: '#fce8e6',
            color: '#c5221f',
            borderRadius: '4px',
            flexShrink: 0,
          }}
        />
      )
    }
    if (hit.family) {
      const fam = getFamilyStyle(hit.family)
      return (
        <Chip
          label={fam.label}
          size="small"
          sx={{
            height: '20px',
            fontSize: '10px',
            fontWeight: 600,
            backgroundColor: fam.bg,
            color: fam.color,
            borderRadius: '4px',
            flexShrink: 0,
          }}
        />
      )
    }
    return null
  }

  const handleSelect = (hit: SearchResultItem) => {
    setOpen(false)
    setQuery('')
    navigate(resolveTargetRoute(hit))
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
              endAdornment: searching ? (
                <InputAdornment position="end">
                  <CircularProgress size={14} sx={{ color: '#2e7d32' }} />
                </InputAdornment>
              ) : null,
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
            {searching && hits.length === 0 ? (
              <Box sx={{ p: '16px', textAlign: 'center', fontSize: '13px', color: '#5f6368' }}>
                Searching…
              </Box>
            ) : hits.length === 0 ? (
              <Box sx={{ p: '16px', textAlign: 'center', fontSize: '13px', color: '#5f6368' }}>
                No matching items found for “{query.trim()}”.
              </Box>
            ) : (
              hits.map((hit, idx) => (
                <Box
                  key={`${hit.kind}-${hit.id}`}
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

                  {renderBadge(hit)}
                </Box>
              ))
            )}
          </Paper>
        )}
      </Box>
    </ClickAwayListener>
  )
}
