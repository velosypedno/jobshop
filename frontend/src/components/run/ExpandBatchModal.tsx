import { useEffect, useMemo, useState } from 'react'
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  InputAdornment,
  TextField,
  Typography,
} from '@mui/material'
import CloseIcon from '@mui/icons-material/Close'
import SearchIcon from '@mui/icons-material/Search'
import PlayArrowIcon from '@mui/icons-material/PlayArrow'
import { ApiErrorAlert } from '../common/ApiErrorAlert'
import { getFamilyStyle } from '../solver/familyMeta'
import { SolverParamsChips } from '../solver/SolverParamsChips'
import { expandBatch, type ExpandBatchResponse } from '../../api/batches'
import { ApiError, toApiError } from '../../api/errors'
import type { ProblemItem, RunSetItem, SolverItem } from '../../types'

const MAX_RUNS_PER_EXPAND = 1000

interface ExpandBatchModalProps {
  open: boolean
  batchId: string
  batchName: string
  runSets: RunSetItem[]
  problems: ProblemItem[]
  solvers: SolverItem[]
  onClose: () => void
  onExpanded: (res: ExpandBatchResponse) => void
}

function computeDefaultRunsPerPair(runSets: RunSetItem[]): number {
  if (runSets.length === 0) return 1
  const counts = new Map<number, number>()
  const order: number[] = []
  for (const rs of runSets) {
    if (rs.planned_runs > 0) {
      if (!counts.has(rs.planned_runs)) {
        order.push(rs.planned_runs)
      }
      counts.set(rs.planned_runs, (counts.get(rs.planned_runs) ?? 0) + 1)
    }
  }
  if (order.length === 0) return 1
  let bestVal = order[0]
  let bestCount = counts.get(bestVal) ?? 0
  for (let i = 1; i < order.length; i++) {
    const val = order[i]
    const cnt = counts.get(val) ?? 0
    if (cnt > bestCount) {
      bestVal = val
      bestCount = cnt
    }
  }
  return bestVal
}

export function ExpandBatchModal({
  open,
  batchId,
  batchName,
  runSets,
  problems,
  solvers,
  onClose,
  onExpanded,
}: ExpandBatchModalProps) {
  const defaultRunsPerPair = useMemo(() => computeDefaultRunsPerPair(runSets), [runSets])

  const [selectedProblemIds, setSelectedProblemIds] = useState<string[]>([])
  const [selectedSolverIds, setSelectedSolverIds] = useState<string[]>([])
  const [runsPerPair, setRunsPerPair] = useState<number>(defaultRunsPerPair)
  const [problemSearch, setProblemSearch] = useState('')
  const [solverSearch, setSolverSearch] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<ApiError | null>(null)

  useEffect(() => {
    if (open) {
      setSelectedProblemIds([])
      setSelectedSolverIds([])
      setRunsPerPair(defaultRunsPerPair)
      setProblemSearch('')
      setSolverSearch('')
      setError(null)
    }
  }, [open, defaultRunsPerPair])

  const { existingProblemIds, existingSolverIds, existingPairs } = useMemo(() => {
    const pSet = new Set<string>()
    const sSet = new Set<string>()
    const pairSet = new Set<string>()
    for (const rs of runSets) {
      pSet.add(rs.problem_id)
      sSet.add(rs.solver_id)
      pairSet.add(`${rs.problem_id}|${rs.solver_id}`)
    }
    return { existingProblemIds: pSet, existingSolverIds: sSet, existingPairs: pairSet }
  }, [runSets])

  const filteredProblems = useMemo(() => {
    const q = problemSearch.trim().toLowerCase()
    const list = problems.filter((p) => {
      if (!q) return true
      return (p.name || '').toLowerCase().includes(q) || p.id.toLowerCase().includes(q)
    })
    return [...list].sort((a, b) => {
      const aIn = existingProblemIds.has(a.id) ? 1 : 0
      const bIn = existingProblemIds.has(b.id) ? 1 : 0
      return aIn - bIn
    })
  }, [problems, problemSearch, existingProblemIds])

  const filteredSolvers = useMemo(() => {
    const q = solverSearch.trim().toLowerCase()
    const list = solvers.filter((s) => {
      if (!q) return true
      if (
        s.name.toLowerCase().includes(q) ||
        s.family.toLowerCase().includes(q) ||
        s.subtype.toLowerCase().includes(q) ||
        s.version.toLowerCase().includes(q) ||
        s.id.toLowerCase().includes(q)
      ) {
        return true
      }
      if (s.params) {
        return Object.entries(s.params).some(([k, v]) => {
          const valStr = v === null || v === undefined ? '' : String(v)
          return (
            k.toLowerCase().includes(q) ||
            valStr.toLowerCase().includes(q) ||
            `${k}=${valStr}`.toLowerCase().includes(q)
          )
        })
      }
      return false
    })
    return [...list].sort((a, b) => {
      const aRank = existingSolverIds.has(a.id) ? 1 : a.is_available ? 0 : 2
      const bRank = existingSolverIds.has(b.id) ? 1 : b.is_available ? 0 : 2
      return aRank - bRank
    })
  }, [solvers, solverSearch, existingSolverIds])

  const { newPairsCount, newRunsCount } = useMemo(() => {
    const allProblems = new Set<string>([...existingProblemIds, ...selectedProblemIds])
    const allSolvers = new Set<string>([...existingSolverIds, ...selectedSolverIds])
    const newPairs = new Set<string>()

    for (const pid of selectedProblemIds) {
      for (const sid of allSolvers) {
        const key = `${pid}|${sid}`
        if (!existingPairs.has(key)) newPairs.add(key)
      }
    }
    for (const pid of allProblems) {
      for (const sid of selectedSolverIds) {
        const key = `${pid}|${sid}`
        if (!existingPairs.has(key)) newPairs.add(key)
      }
    }

    const safeRuns = Number.isFinite(runsPerPair) && runsPerPair > 0 ? Math.floor(runsPerPair) : 1
    return {
      newPairsCount: newPairs.size,
      newRunsCount: newPairs.size * safeRuns,
    }
  }, [existingProblemIds, existingSolverIds, existingPairs, selectedProblemIds, selectedSolverIds, runsPerPair])

  const exceedsLimit = newRunsCount > MAX_RUNS_PER_EXPAND
  const canSubmit = newPairsCount > 0 && !exceedsLimit && !submitting && runsPerPair >= 1

  const toggleProblem = (id: string) => {
    setSelectedProblemIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    )
  }

  const toggleSolver = (id: string) => {
    setSelectedSolverIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    )
  }

  const handleSubmit = async () => {
    if (!canSubmit) return
    setSubmitting(true)
    setError(null)
    try {
      const res = await expandBatch(batchId, {
        problem_ids: selectedProblemIds,
        solver_ids: selectedSolverIds,
        runs_per_pair: Math.floor(runsPerPair),
      })
      onExpanded(res)
    } catch (err) {
      setError(toApiError(err, 'Failed to expand batch'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog
      open={open}
      onClose={submitting ? undefined : onClose}
      maxWidth="xl"
      fullWidth
      slotProps={{ paper: { sx: { borderRadius: '10px', maxWidth: '1320px' } } }}
    >
      <DialogTitle
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          pb: '10px',
          borderBottom: '1px solid #e8eaed',
        }}
      >
        <Box>
          <Typography sx={{ fontSize: '18px', fontWeight: 700, color: '#202124' }}>
            Expand Batch
          </Typography>
          <Typography sx={{ fontSize: '12px', color: '#5f6368', mt: '2px' }}>
            Add new problems and/or solvers to &ldquo;{batchName}&rdquo;. New items will run against
            all existing and newly selected counterparts.
          </Typography>
        </Box>
        <IconButton size="small" onClick={onClose} disabled={submitting}>
          <CloseIcon fontSize="small" />
        </IconButton>
      </DialogTitle>

      <DialogContent sx={{ pt: '16px !important', display: 'flex', flexDirection: 'column', gap: '16px' }}>
        {error && <ApiErrorAlert error={error} onClose={() => setError(null)} />}

        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', md: '1fr 1.65fr' },
            gap: '16px',
          }}
        >
          {/* Problems column */}
          <Box
            sx={{
              border: '1px solid #e0e3e7',
              borderRadius: '8px',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
            }}
          >
            <Box
              sx={{
                px: '12px',
                py: '10px',
                backgroundColor: '#f8f9fa',
                borderBottom: '1px solid #e0e3e7',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <Typography sx={{ fontSize: '13px', fontWeight: 700, color: '#202124' }}>
                Problems
              </Typography>
              <Chip
                size="small"
                label={`${selectedProblemIds.length} new · ${existingProblemIds.size} in batch`}
                sx={{ fontSize: '11px', height: '22px' }}
              />
            </Box>
            <Box sx={{ p: '8px', borderBottom: '1px solid #f1f3f4' }}>
              <TextField
                size="small"
                fullWidth
                placeholder="Search problems..."
                value={problemSearch}
                onChange={(e) => setProblemSearch(e.target.value)}
                slotProps={{
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <SearchIcon sx={{ fontSize: '16px', color: '#80868b' }} />
                      </InputAdornment>
                    ),
                  },
                }}
              />
            </Box>
            <Box sx={{ maxHeight: 'min(480px, 55vh)', overflowY: 'auto' }}>
              {filteredProblems.length === 0 ? (
                <Typography sx={{ fontSize: '12px', color: '#80868b', p: '16px', textAlign: 'center' }}>
                  No matching problems
                </Typography>
              ) : (
                filteredProblems.map((p) => {
                  const inBatch = existingProblemIds.has(p.id)
                  const checked = inBatch || selectedProblemIds.includes(p.id)
                  return (
                    <Box
                      key={p.id}
                      onClick={() => !inBatch && toggleProblem(p.id)}
                      sx={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        px: '10px',
                        py: '6px',
                        borderBottom: '1px solid #f1f3f4',
                        cursor: inBatch ? 'default' : 'pointer',
                        opacity: inBatch ? 0.65 : 1,
                        backgroundColor: !inBatch && checked ? '#f1f8f2' : 'transparent',
                        '&:hover': inBatch ? undefined : { backgroundColor: '#f8f9fa' },
                      }}
                    >
                      <Checkbox size="small" checked={checked} disabled={inBatch} sx={{ p: '2px' }} />
                      <Box sx={{ minWidth: 0, flex: 1 }}>
                        <Typography
                          noWrap
                          sx={{ fontSize: '13px', fontWeight: 500, color: '#202124' }}
                        >
                          {p.name || p.id.slice(0, 8)}
                        </Typography>
                        <Typography sx={{ fontSize: '11px', fontFamily: 'monospace', color: '#80868b' }}>
                          {p.summary
                            ? `${p.summary.jobs_count} jobs · ${p.summary.operations_count} ops`
                            : p.id.slice(0, 8)}
                        </Typography>
                      </Box>
                      {inBatch && (
                        <Chip
                          label="In batch"
                          size="small"
                          sx={{
                            fontSize: '10px',
                            height: '20px',
                            backgroundColor: '#e8eaed',
                            color: '#5f6368',
                          }}
                        />
                      )}
                    </Box>
                  )
                })
              )}
            </Box>
          </Box>

          {/* Solvers column */}
          <Box
            sx={{
              border: '1px solid #e0e3e7',
              borderRadius: '8px',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
            }}
          >
            <Box
              sx={{
                px: '12px',
                py: '10px',
                backgroundColor: '#f8f9fa',
                borderBottom: '1px solid #e0e3e7',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <Typography sx={{ fontSize: '13px', fontWeight: 700, color: '#202124' }}>
                Solvers
              </Typography>
              <Chip
                size="small"
                label={`${selectedSolverIds.length} new · ${existingSolverIds.size} in batch`}
                sx={{ fontSize: '11px', height: '22px' }}
              />
            </Box>
            <Box sx={{ p: '8px', borderBottom: '1px solid #f1f3f4' }}>
              <TextField
                size="small"
                fullWidth
                placeholder="Search solvers by name, family, subtype, or params..."
                value={solverSearch}
                onChange={(e) => setSolverSearch(e.target.value)}
                slotProps={{
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <SearchIcon sx={{ fontSize: '16px', color: '#80868b' }} />
                      </InputAdornment>
                    ),
                  },
                }}
              />
            </Box>
            <Box sx={{ maxHeight: 'min(480px, 55vh)', overflowY: 'auto' }}>
              {filteredSolvers.length === 0 ? (
                <Typography sx={{ fontSize: '12px', color: '#80868b', p: '16px', textAlign: 'center' }}>
                  No matching solvers
                </Typography>
              ) : (
                filteredSolvers.map((s) => {
                  const inBatch = existingSolverIds.has(s.id)
                  const disabled = inBatch || !s.is_available
                  const checked = inBatch || selectedSolverIds.includes(s.id)
                  const famStyle = getFamilyStyle(s.family)
                  return (
                    <Box
                      key={s.id}
                      onClick={() => !disabled && toggleSolver(s.id)}
                      sx={{
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: '8px',
                        px: '10px',
                        py: '9px',
                        borderBottom: '1px solid #f1f3f4',
                        borderLeft: `4px solid ${famStyle.accent}`,
                        cursor: disabled ? 'default' : 'pointer',
                        opacity: disabled ? 0.65 : 1,
                        backgroundColor: !disabled && checked ? famStyle.rowHoverBg : famStyle.rowBg,
                        '&:hover': disabled ? undefined : { backgroundColor: famStyle.rowHoverBg },
                      }}
                    >
                      <Checkbox
                        size="small"
                        checked={checked}
                        disabled={disabled}
                        sx={{ p: '2px', mt: '1px' }}
                      />
                      <Box sx={{ minWidth: 0, flex: 1 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                          <Typography sx={{ fontSize: '13px', fontWeight: 600, color: '#202124' }}>
                            {s.name}
                          </Typography>
                          <Chip
                            size="small"
                            label={famStyle.label}
                            sx={{
                              height: '18px',
                              fontSize: '10px',
                              fontWeight: 600,
                              backgroundColor: famStyle.bg,
                              color: famStyle.color,
                              borderRadius: '4px',
                            }}
                          />
                          <Chip
                            size="small"
                            label={s.subtype}
                            sx={{
                              height: '18px',
                              fontSize: '10px',
                              fontFamily: 'monospace',
                              backgroundColor: '#f1f3f4',
                              color: '#5f6368',
                              borderRadius: '4px',
                            }}
                          />
                          <Typography sx={{ fontSize: '10.5px', fontFamily: 'monospace', color: '#9aa0a6' }}>
                            {s.version}
                          </Typography>
                        </Box>
                        <SolverParamsChips params={s.params} />
                      </Box>
                      {inBatch ? (
                        <Chip
                          label="In batch"
                          size="small"
                          sx={{
                            fontSize: '10px',
                            height: '20px',
                            backgroundColor: '#e8eaed',
                            color: '#5f6368',
                          }}
                        />
                      ) : !s.is_available ? (
                        <Chip
                          label="Unavailable"
                          size="small"
                          sx={{
                            fontSize: '10px',
                            height: '20px',
                            backgroundColor: '#fce8e6',
                            color: '#c5221f',
                          }}
                        />
                      ) : null}
                    </Box>
                  )
                })
              )}
            </Box>
          </Box>
        </Box>

        {/* Runs per pair + Preview */}
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px',
            p: '12px 14px',
            borderRadius: '8px',
            backgroundColor: '#f8f9fa',
            border: '1px solid #e0e3e7',
          }}
        >
          <TextField
            size="small"
            type="number"
            label="Runs per new pair"
            value={runsPerPair}
            onChange={(e) => {
              const parsed = Number.parseInt(e.target.value, 10)
              setRunsPerPair(Number.isNaN(parsed) ? 1 : Math.max(1, parsed))
            }}
            slotProps={{ htmlInput: { min: 1, max: MAX_RUNS_PER_EXPAND } }}
            sx={{ width: '160px', backgroundColor: '#fff' }}
          />
          <Box sx={{ textAlign: { xs: 'left', sm: 'right' } }}>
            <Typography sx={{ fontSize: '13px', fontWeight: 700, color: '#202124' }}>
              {newPairsCount === 0
                ? 'Select at least one new problem or solver'
                : `Will add ${newPairsCount} new ${newPairsCount === 1 ? 'run set' : 'run sets'} (${newRunsCount} ${newRunsCount === 1 ? 'run' : 'runs'})`}
            </Typography>
            <Typography sx={{ fontSize: '11px', color: '#5f6368' }}>
              Batch default: {defaultRunsPerPair} runs/pair · Max {MAX_RUNS_PER_EXPAND} new runs per
              expansion
            </Typography>
          </Box>
        </Box>

        {exceedsLimit && (
          <Alert severity="warning" sx={{ borderRadius: '8px' }}>
            This expansion would create {newRunsCount} runs, exceeding the maximum of{' '}
            {MAX_RUNS_PER_EXPAND} runs per operation. Reduce the selection or runs per pair.
          </Alert>
        )}
      </DialogContent>

      <DialogActions sx={{ px: '24px', py: '14px', borderTop: '1px solid #e8eaed' }}>
        <Button onClick={onClose} disabled={submitting} sx={{ textTransform: 'none', color: '#5f6368' }}>
          Cancel
        </Button>
        <Button
          variant="contained"
          disabled={!canSubmit}
          startIcon={submitting ? <CircularProgress size={14} color="inherit" /> : <PlayArrowIcon />}
          onClick={handleSubmit}
          sx={{
            textTransform: 'none',
            backgroundColor: '#2e7d32',
            '&:hover': { backgroundColor: '#1b5e20' },
            borderRadius: '6px',
            boxShadow: 'none',
          }}
        >
          {submitting
            ? 'Expanding...'
            : newPairsCount > 0
              ? `Expand (+${newRunsCount} runs)`
              : 'Expand Batch'}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
