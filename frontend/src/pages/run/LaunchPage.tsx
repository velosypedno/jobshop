import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  CircularProgress,
  Divider,
  InputAdornment,
  MenuItem,
  Select,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material'
import AssessmentOutlinedIcon from '@mui/icons-material/AssessmentOutlined'
import LayersIcon from '@mui/icons-material/Layers'
import PlayArrowIcon from '@mui/icons-material/PlayArrow'
import SearchIcon from '@mui/icons-material/Search'
import { PageHeader, PageShell, SectionCard } from '../../components/common/CommonComponents'
import { ApiErrorAlert } from '../../components/common/ApiErrorAlert'
import { useToast } from '../../components/common/ToastContext'
import { getFamilyStyle } from '../../components/solver/familyMeta'
import { fetchProblems } from '../../api/problems'
import { fetchSolvers } from '../../api/solvers'
import { createRunSet } from '../../api/runSets'
import { createBatch } from '../../api/batches'
import { ApiError, toApiError } from '../../api/errors'
import type { ProblemItem, SolverItem } from '../../types'

const MAX_RUNS = 1000
const RUNS_COUNT_PRESETS = [1, 5, 10, 30, 50]

export function LaunchPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { showToast } = useToast()

  const preselectedProblem = searchParams.get('problem') || ''
  const preselectedSolver = searchParams.get('solver') || ''
  const initialMode = searchParams.get('mode') === 'batch' ? 'batch' : 'run-set'

  const [mode, setMode] = useState<'run-set' | 'batch'>(initialMode)
  const [problems, setProblems] = useState<ProblemItem[]>([])
  const [solvers, setSolvers] = useState<SolverItem[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<ApiError | null>(null)
  const [submitError, setSubmitError] = useState<ApiError | null>(null)
  const [submitting, setSubmitting] = useState(false)

  // Run Set state
  const [singleProblemId, setSingleProblemId] = useState(preselectedProblem)
  const [singleSolverId, setSingleSolverId] = useState(preselectedSolver)
  const [runSetCount, setRunSetCount] = useState(1)
  const [runSetName, setRunSetName] = useState('')
  const [runSetDescription, setRunSetDescription] = useState('')

  // Batch Matrix state
  const [batchName, setBatchName] = useState('')
  const [batchDescription, setBatchDescription] = useState('')
  const [runsPerPair, setRunsPerPair] = useState(1)
  const [selectedProblemIds, setSelectedProblemIds] = useState<Set<string>>(
    () => new Set(preselectedProblem ? [preselectedProblem] : []),
  )
  const [selectedSolverIds, setSelectedSolverIds] = useState<Set<string>>(
    () => new Set(preselectedSolver ? [preselectedSolver] : []),
  )
  const [problemSearch, setProblemSearch] = useState('')
  const [solverSearch, setSolverSearch] = useState('')

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    Promise.all([fetchProblems(), fetchSolvers()])
      .then(([probs, sols]) => {
        if (cancelled) return
        setProblems(probs)
        setSolvers(sols)

        if (!preselectedProblem && probs.length > 0) {
          setSingleProblemId(probs[0].id)
        }
        const firstRunnableSolver = sols.find((s) => s.is_available)
        if (!preselectedSolver && firstRunnableSolver) {
          setSingleSolverId(firstRunnableSolver.id)
        }
      })
      .catch((err) => {
        if (!cancelled) setLoadError(toApiError(err, 'Failed to load problems and solvers'))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [preselectedProblem, preselectedSolver])

  const runnableSolvers = useMemo(() => solvers.filter((s) => s.is_available), [solvers])

  const filteredProblems = useMemo(() => {
    const q = problemSearch.trim().toLowerCase()
    if (!q) return problems
    return problems.filter(
      (p) => (p.name || '').toLowerCase().includes(q) || p.id.toLowerCase().includes(q),
    )
  }, [problems, problemSearch])

  const filteredSolvers = useMemo(() => {
    const q = solverSearch.trim().toLowerCase()
    if (!q) return runnableSolvers
    return runnableSolvers.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.family.toLowerCase().includes(q) ||
        s.subtype.toLowerCase().includes(q) ||
        (s.description || '').toLowerCase().includes(q),
    )
  }, [runnableSolvers, solverSearch])

  const toggleProblem = (id: string) => {
    setSelectedProblemIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const toggleSolver = (id: string) => {
    setSelectedSolverIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const totalRunSetsInBatch = selectedProblemIds.size * selectedSolverIds.size
  const totalBatchRuns = totalRunSetsInBatch * Math.max(1, runsPerPair)

  const handleLaunchRunSet = async () => {
    if (!singleProblemId || !singleSolverId) {
      setSubmitError(new ApiError(400, null, 'Select both a problem and a solver.'))
      return
    }
    const count = Math.max(1, Math.min(MAX_RUNS, runSetCount))
    setSubmitting(true)
    setSubmitError(null)
    try {
      const res = await createRunSet({
        problem_id: singleProblemId,
        solver_id: singleSolverId,
        runs_count: count,
        name: runSetName.trim() || null,
        description: runSetDescription.trim() || null,
      })
      showToast(`Run set queued (${res.runs_count} ${res.runs_count === 1 ? 'run' : 'runs'})`, 'success')
      navigate(`/run-sets/${res.id}`)
    } catch (err) {
      setSubmitError(toApiError(err, 'Failed to launch run set'))
    } finally {
      setSubmitting(false)
    }
  }

  const handleLaunchBatch = async () => {
    const trimmedName = batchName.trim()
    if (!trimmedName) {
      setSubmitError(new ApiError(400, null, 'Batch name is required.'))
      return
    }
    if (selectedProblemIds.size === 0 || selectedSolverIds.size === 0) {
      setSubmitError(new ApiError(400, null, 'Select at least one problem and one solver.'))
      return
    }
    if (totalBatchRuns > MAX_RUNS) {
      setSubmitError(new ApiError(400, null, `Batch exceeds maximum of ${MAX_RUNS} runs.`))
      return
    }

    setSubmitting(true)
    setSubmitError(null)
    try {
      const res = await createBatch({
        name: trimmedName,
        description: batchDescription.trim() || null,
        problem_ids: Array.from(selectedProblemIds),
        solver_ids: Array.from(selectedSolverIds),
        runs_per_pair: Math.max(1, runsPerPair),
      })
      showToast(`Batch queued (${res.run_sets_count} run sets, ${res.runs_count} runs)`, 'success')
      navigate(`/batches/${res.id}`)
    } catch (err) {
      setSubmitError(toApiError(err, 'Failed to launch batch'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <PageShell>
      <PageHeader
        title={mode === 'batch' ? 'Launch Experiment Batch' : 'Launch Run Set'}
        subtitle="Queue single or repeated stochastic runs asynchronously on the backend worker pool."
        onBack={() => navigate('/runs')}
        backLabel="← Back to Runs & Solutions"
        action={
          <ToggleButtonGroup
            size="small"
            exclusive
            value={mode}
            onChange={(_, val) => {
              if (val) {
                setMode(val)
                setSubmitError(null)
              }
            }}
            sx={{ backgroundColor: '#ffffff' }}
          >
            <ToggleButton value="run-set" sx={{ textTransform: 'none', px: '14px', gap: '6px', fontWeight: 600 }}>
              <AssessmentOutlinedIcon sx={{ fontSize: '17px' }} />
              Run Set (1×1 × K)
            </ToggleButton>
            <ToggleButton value="batch" sx={{ textTransform: 'none', px: '14px', gap: '6px', fontWeight: 600 }}>
              <LayersIcon sx={{ fontSize: '17px' }} />
              Batch Matrix (N×M)
            </ToggleButton>
          </ToggleButtonGroup>
        }
      />

      {loadError && <ApiErrorAlert error={loadError} onClose={() => setLoadError(null)} />}
      {submitError && <ApiErrorAlert error={submitError} onClose={() => setSubmitError(null)} />}

      {loading ? (
        <SectionCard>
          <Box sx={{ display: 'flex', justifyContent: 'center', py: '48px' }}>
            <CircularProgress size={32} sx={{ color: '#2e7d32' }} />
          </Box>
        </SectionCard>
      ) : problems.length === 0 || runnableSolvers.length === 0 ? (
        <Alert severity="warning" sx={{ borderRadius: '10px' }}>
          You need at least one <strong>Problem</strong> and one available <strong>Solver</strong> before launching runs.
        </Alert>
      ) : mode === 'run-set' ? (
        <SectionCard
          title="Run Set Configuration"
          subtitle="Run one solver on one problem 1 or more times to collect statistical makespan metrics (best, median, mean, worst)."
        >
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)' },
              gap: '16px',
            }}
          >
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <Typography sx={{ fontSize: '13px', fontWeight: 600, color: '#3c4043' }}>
                Problem
              </Typography>
              <Select
                size="small"
                fullWidth
                value={singleProblemId}
                onChange={(e) => setSingleProblemId(e.target.value)}
              >
                {problems.map((p) => (
                  <MenuItem key={p.id} value={p.id}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <Typography sx={{ fontSize: '14px', fontWeight: 500 }}>
                        {p.name || `Problem ${p.id.slice(0, 8)}…`}
                      </Typography>
                      <Typography sx={{ fontSize: '11px', color: '#80868b', fontFamily: 'monospace' }}>
                        ({p.problem?.jobs?.length ?? 0} jobs)
                      </Typography>
                    </Box>
                  </MenuItem>
                ))}
              </Select>
            </Box>

            <Box sx={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <Typography sx={{ fontSize: '13px', fontWeight: 600, color: '#3c4043' }}>
                Solver
              </Typography>
              <Select
                size="small"
                fullWidth
                value={singleSolverId}
                onChange={(e) => setSingleSolverId(e.target.value)}
              >
                {runnableSolvers.map((s) => {
                  const fam = getFamilyStyle(s.family)
                  return (
                    <MenuItem key={s.id} value={s.id}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Typography sx={{ fontSize: '14px', fontWeight: 500 }}>{s.name}</Typography>
                        <Chip
                          label={fam.label}
                          size="small"
                          sx={{
                            height: '18px',
                            fontSize: '10px',
                            fontWeight: 600,
                            backgroundColor: fam.bg,
                            color: fam.color,
                            borderRadius: '4px',
                          }}
                        />
                        <Typography sx={{ fontSize: '11px', color: '#80868b', fontFamily: 'monospace' }}>
                          v{s.version}
                        </Typography>
                      </Box>
                    </MenuItem>
                  )
                })}
              </Select>
            </Box>
          </Box>

          {/* Repetitions & optional metadata */}
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', md: '220px 1fr 1.2fr' },
              gap: '14px',
              alignItems: 'start',
            }}
          >
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <TextField
                size="small"
                type="number"
                label="Runs Count"
                value={runSetCount}
                onChange={(e) => {
                  const v = parseInt(e.target.value, 10)
                  setRunSetCount(Number.isNaN(v) ? 1 : Math.max(1, Math.min(MAX_RUNS, v)))
                }}
                slotProps={{ htmlInput: { min: 1, max: MAX_RUNS } }}
              />
              <Box sx={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                {RUNS_COUNT_PRESETS.map((preset) => (
                  <Chip
                    key={preset}
                    label={`×${preset}`}
                    size="small"
                    clickable
                    onClick={() => setRunSetCount(preset)}
                    sx={{
                      height: '20px',
                      fontSize: '11px',
                      fontFamily: 'monospace',
                      fontWeight: 600,
                      borderRadius: '4px',
                      backgroundColor: runSetCount === preset ? '#e8f5e9' : '#f1f3f4',
                      color: runSetCount === preset ? '#2e7d32' : '#5f6368',
                      border: runSetCount === preset ? '1px solid #a8dab5' : '1px solid transparent',
                    }}
                  />
                ))}
              </Box>
            </Box>

            <TextField
              size="small"
              label="Name (optional)"
              placeholder="e.g. SA 30-run variance test"
              value={runSetName}
              onChange={(e) => setRunSetName(e.target.value)}
            />
            <TextField
              size="small"
              label="Description (optional)"
              placeholder="Optional notes..."
              value={runSetDescription}
              onChange={(e) => setRunSetDescription(e.target.value)}
            />
          </Box>

          <Box sx={{ display: 'flex', justifyContent: 'flex-end', pt: '8px' }}>
            <Button
              variant="contained"
              disabled={submitting || !singleProblemId || !singleSolverId}
              startIcon={submitting ? <CircularProgress size={16} color="inherit" /> : <PlayArrowIcon />}
              onClick={handleLaunchRunSet}
              sx={{
                backgroundColor: '#2e7d32',
                '&:hover': { backgroundColor: '#1b5e20' },
                textTransform: 'none',
                borderRadius: '6px',
                px: '22px',
                fontWeight: 500,
                boxShadow: 'none',
              }}
            >
              Launch Run Set ({runSetCount} {runSetCount === 1 ? 'run' : 'runs'})
            </Button>
          </Box>
        </SectionCard>
      ) : (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* Batch Metadata */}
          <SectionCard title="1. Batch Metadata" subtitle="Give this benchmark experiment a clear name and optional notes.">
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', md: '1fr 1.5fr 160px' },
                gap: '14px',
                alignItems: 'start',
              }}
            >
              <TextField
                size="small"
                required
                label="Batch Name"
                placeholder="e.g. GA vs SA on Medium DAGs"
                value={batchName}
                onChange={(e) => setBatchName(e.target.value)}
              />
              <TextField
                size="small"
                label="Description (optional)"
                placeholder="Notes about this comparison..."
                value={batchDescription}
                onChange={(e) => setBatchDescription(e.target.value)}
              />
              <TextField
                size="small"
                type="number"
                label="Runs / Pair"
                value={runsPerPair}
                onChange={(e) => {
                  const v = parseInt(e.target.value, 10)
                  setRunsPerPair(Number.isNaN(v) ? 1 : Math.max(1, Math.min(100, v)))
                }}
                slotProps={{ htmlInput: { min: 1, max: 100 } }}
              />
            </Box>
          </SectionCard>

          {/* N x M Selection Matrix */}
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', lg: 'repeat(2, 1fr)' },
              gap: '20px',
              alignItems: 'start',
            }}
          >
            {/* Problems Selector */}
            <SectionCard
              title={`2. Select Problems (${selectedProblemIds.size} / ${problems.length})`}
              action={
                <Box sx={{ display: 'flex', gap: '6px' }}>
                  <Button
                    size="small"
                    onClick={() => setSelectedProblemIds(new Set(filteredProblems.map((p) => p.id)))}
                    sx={{ textTransform: 'none', fontSize: '12px' }}
                  >
                    Select All
                  </Button>
                  <Button
                    size="small"
                    onClick={() => setSelectedProblemIds(new Set())}
                    sx={{ textTransform: 'none', fontSize: '12px', color: '#5f6368' }}
                  >
                    Clear
                  </Button>
                </Box>
              }
            >
              <TextField
                size="small"
                placeholder="Filter problems..."
                value={problemSearch}
                onChange={(e) => setProblemSearch(e.target.value)}
                slotProps={{
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <SearchIcon sx={{ fontSize: '17px', color: '#80868b' }} />
                      </InputAdornment>
                    ),
                  },
                }}
              />

              <Box
                sx={{
                  border: '1px solid #e0e0e0',
                  borderRadius: '8px',
                  maxHeight: '320px',
                  overflowY: 'auto',
                }}
              >
                {filteredProblems.map((p, idx) => {
                  const checked = selectedProblemIds.has(p.id)
                  return (
                    <Box
                      key={p.id}
                      onClick={() => toggleProblem(p.id)}
                      sx={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '8px',
                        px: '10px',
                        py: '8px',
                        cursor: 'pointer',
                        backgroundColor: checked ? '#f4fbf5' : '#ffffff',
                        borderBottom: idx < filteredProblems.length - 1 ? '1px solid #f1f3f4' : 'none',
                        '&:hover': { backgroundColor: checked ? '#e8f5e9' : '#f8f9fa' },
                      }}
                    >
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
                        <Checkbox size="small" checked={checked} color="success" sx={{ p: '4px' }} />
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
                          {p.name || `Problem ${p.id.slice(0, 8)}…`}
                        </Typography>
                      </Box>
                      <Typography sx={{ fontSize: '11px', color: '#5f6368', fontFamily: 'monospace', whiteSpace: 'nowrap' }}>
                        {p.problem?.jobs?.length ?? 0} jobs
                      </Typography>
                    </Box>
                  )
                })}
              </Box>
            </SectionCard>

            {/* Solvers Selector */}
            <SectionCard
              title={`3. Select Solvers (${selectedSolverIds.size} / ${runnableSolvers.length})`}
              action={
                <Box sx={{ display: 'flex', gap: '6px' }}>
                  <Button
                    size="small"
                    onClick={() => setSelectedSolverIds(new Set(filteredSolvers.map((s) => s.id)))}
                    sx={{ textTransform: 'none', fontSize: '12px' }}
                  >
                    Select All
                  </Button>
                  <Button
                    size="small"
                    onClick={() => setSelectedSolverIds(new Set())}
                    sx={{ textTransform: 'none', fontSize: '12px', color: '#5f6368' }}
                  >
                    Clear
                  </Button>
                </Box>
              }
            >
              <TextField
                size="small"
                placeholder="Filter solvers..."
                value={solverSearch}
                onChange={(e) => setSolverSearch(e.target.value)}
                slotProps={{
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <SearchIcon sx={{ fontSize: '17px', color: '#80868b' }} />
                      </InputAdornment>
                    ),
                  },
                }}
              />

              <Box
                sx={{
                  border: '1px solid #e0e0e0',
                  borderRadius: '8px',
                  maxHeight: '320px',
                  overflowY: 'auto',
                }}
              >
                {filteredSolvers.map((s, idx) => {
                  const checked = selectedSolverIds.has(s.id)
                  const fam = getFamilyStyle(s.family)
                  return (
                    <Box
                      key={s.id}
                      onClick={() => toggleSolver(s.id)}
                      sx={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '8px',
                        px: '10px',
                        py: '8px',
                        cursor: 'pointer',
                        backgroundColor: checked ? '#f4fbf5' : '#ffffff',
                        borderBottom: idx < filteredSolvers.length - 1 ? '1px solid #f1f3f4' : 'none',
                        '&:hover': { backgroundColor: checked ? '#e8f5e9' : '#f8f9fa' },
                      }}
                    >
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
                        <Checkbox size="small" checked={checked} color="success" sx={{ p: '4px' }} />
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
                          {s.name}
                        </Typography>
                      </Box>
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
                    </Box>
                  )
                })}
              </Box>
            </SectionCard>
          </Box>

          {/* Live Matrix Preview & Launch Bar */}
          <SectionCard>
            <Box
              sx={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '14px',
              }}
            >
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <Typography sx={{ fontSize: '14px', fontWeight: 600, color: '#202124' }}>
                  Cartesian Matrix Preview
                </Typography>
                <Typography sx={{ fontSize: '13px', color: '#5f6368', fontFamily: 'monospace' }}>
                  {selectedProblemIds.size} problems × {selectedSolverIds.size} solvers ={' '}
                  <strong>{totalRunSetsInBatch} run sets</strong> × {runsPerPair}{' '}
                  {runsPerPair === 1 ? 'run' : 'runs'} ={' '}
                  <strong style={{ color: totalBatchRuns > MAX_RUNS ? '#d93025' : '#2e7d32' }}>
                    {totalBatchRuns} total runs
                  </strong>
                </Typography>
              </Box>

              <Divider orientation="vertical" flexItem sx={{ display: { xs: 'none', sm: 'block' } }} />

              <Button
                variant="contained"
                disabled={
                  submitting ||
                  !batchName.trim() ||
                  totalBatchRuns === 0 ||
                  totalBatchRuns > MAX_RUNS
                }
                startIcon={submitting ? <CircularProgress size={16} color="inherit" /> : <PlayArrowIcon />}
                onClick={handleLaunchBatch}
                sx={{
                  backgroundColor: '#2e7d32',
                  '&:hover': { backgroundColor: '#1b5e20' },
                  textTransform: 'none',
                  borderRadius: '6px',
                  px: '24px',
                  py: '10px',
                  fontWeight: 600,
                  boxShadow: 'none',
                }}
              >
                Launch Batch ({totalRunSetsInBatch} sets / {totalBatchRuns} runs)
              </Button>
            </Box>
          </SectionCard>
        </Box>
      )}
    </PageShell>
  )
}
