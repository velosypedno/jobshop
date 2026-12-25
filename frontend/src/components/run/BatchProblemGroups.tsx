import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Box,
  Button,
  Chip,
  Collapse,
  IconButton,
  LinearProgress,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from '@mui/material'
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined'
import EmojiEventsOutlinedIcon from '@mui/icons-material/EmojiEventsOutlined'
import ExpandLessIcon from '@mui/icons-material/ExpandLess'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import OpenInNewIcon from '@mui/icons-material/OpenInNew'
import type { RunSetItem, SolverItem } from '../../types'
import { getFamilyStyle } from '../solver/familyMeta'
import { SolverParamsChips } from '../solver/SolverParamsChips'
import { AggregateStatusChip, formatRuntimeMs } from './StatusChips'

export type BatchRankMetric = 'mean' | 'median' | 'best' | 'runtime'
export type BatchTableView = 'detailed' | 'compact'

interface BatchProblemGroupsProps {
  runSets: RunSetItem[]
  problemNameById: Record<string, string>
  solverById: Record<string, SolverItem>
  onDelete?: (runSet: RunSetItem) => void
}

interface RankedRunSet {
  runSet: RunSetItem
  rank: number | null
  metricValue: number | null
  gapPct: number | null
}

interface ProblemGroup {
  problemId: string
  problemLabel: string
  rows: RankedRunSet[]
  winner: RankedRunSet | null
  completedSets: number
}

interface SolverLeaderboardEntry {
  solverId: string
  solverName: string
  family: string | null
  wins: number
  rankedProblems: number
  avgRank: number
}

function extractMetricValue(rs: RunSetItem, metric: BatchRankMetric): number | null {
  if (!rs.stats) return null
  switch (metric) {
    case 'median':
      return rs.stats.median_makespan_seconds
    case 'best':
      return rs.stats.best_makespan_seconds
    case 'mean':
      return rs.stats.mean_makespan_seconds
    case 'runtime':
      return rs.stats.mean_runtime_ms
  }
}

function formatWinnerMetric(rs: RunSetItem, metric: BatchRankMetric): string {
  if (!rs.stats) return '—'
  switch (metric) {
    case 'median':
      return rs.stats.median_makespan_display
    case 'best':
      return rs.stats.best_makespan_display
    case 'mean':
      return rs.stats.mean_makespan_display
    case 'runtime':
      return formatRuntimeMs(Math.round(rs.stats.mean_runtime_ms))
  }
}

const METRIC_LABELS: Record<BatchRankMetric, string> = {
  median: 'Median',
  best: 'Best',
  mean: 'Mean',
  runtime: 'Runtime',
}

export function BatchProblemGroups({
  runSets,
  problemNameById,
  solverById,
  onDelete,
}: BatchProblemGroupsProps) {
  const [metric, setMetric] = useState<BatchRankMetric>('mean')
  const [viewMode, setViewMode] = useState<BatchTableView>('detailed')
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  const isCompact = viewMode === 'compact'

  const { groups, leaderboard, scoredProblemsCount } = useMemo(() => {
    const byProblem = new Map<string, RunSetItem[]>()
    for (const rs of runSets) {
      const list = byProblem.get(rs.problem_id)
      if (list) list.push(rs)
      else byProblem.set(rs.problem_id, [rs])
    }

    const problemGroups: ProblemGroup[] = []
    const solverStats = new Map<
      string,
      { wins: number; rankedProblems: number; rankSum: number }
    >()
    let scoredProblems = 0

    for (const [problemId, items] of byProblem.entries()) {
      const problemLabel = problemNameById[problemId] || `Problem ${problemId.slice(0, 8)}…`

      const sorted = [...items].sort((a, b) => {
        const va = extractMetricValue(a, metric)
        const vb = extractMetricValue(b, metric)
        if (va === null && vb === null) return a.id.localeCompare(b.id)
        if (va === null) return 1
        if (vb === null) return -1
        if (va !== vb) return va - vb
        // Tie-breaker: best makespan, then runtime
        const ba = a.stats?.best_makespan_seconds ?? Infinity
        const bb = b.stats?.best_makespan_seconds ?? Infinity
        if (ba !== bb) return ba - bb
        return (a.stats?.mean_runtime_ms ?? Infinity) - (b.stats?.mean_runtime_ms ?? Infinity)
      })

      const leaderVal = extractMetricValue(sorted[0], metric)
      const rankedRows: RankedRunSet[] = sorted.map((rs, idx) => {
        const val = extractMetricValue(rs, metric)
        if (val === null) {
          return { runSet: rs, rank: null, metricValue: null, gapPct: null }
        }
        const rank = idx + 1
        const gapPct =
          leaderVal !== null && leaderVal > 0 ? ((val - leaderVal) / leaderVal) * 100 : 0

        const entry = solverStats.get(rs.solver_id) || {
          wins: 0,
          rankedProblems: 0,
          rankSum: 0,
        }
        entry.rankedProblems += 1
        entry.rankSum += rank
        if (rank === 1) entry.wins += 1
        solverStats.set(rs.solver_id, entry)

        return { runSet: rs, rank, metricValue: val, gapPct }
      })

      const winner = rankedRows[0]?.rank === 1 ? rankedRows[0] : null
      if (winner) scoredProblems += 1

      const completedSets = items.filter((rs) => rs.counts.completed > 0).length
      problemGroups.push({
        problemId,
        problemLabel,
        rows: rankedRows,
        winner,
        completedSets,
      })
    }

    problemGroups.sort((a, b) => a.problemLabel.localeCompare(b.problemLabel))

    const board: SolverLeaderboardEntry[] = Array.from(solverStats.entries())
      .map(([solverId, st]) => {
        const solverObj = solverById[solverId]
        return {
          solverId,
          solverName: solverObj?.name || `Solver ${solverId.slice(0, 8)}…`,
          family: solverObj?.family ?? null,
          wins: st.wins,
          rankedProblems: st.rankedProblems,
          avgRank: st.rankedProblems > 0 ? st.rankSum / st.rankedProblems : 0,
        }
      })
      .sort((a, b) => b.wins - a.wins || a.avgRank - b.avgRank || a.solverName.localeCompare(b.solverName))

    return { groups: problemGroups, leaderboard: board, scoredProblemsCount: scoredProblems }
  }, [runSets, problemNameById, solverById, metric])

  if (runSets.length === 0) {
    return (
      <Box
        sx={{
          p: '32px 24px',
          borderRadius: '8px',
          border: '1px dashed #dadce0',
          backgroundColor: '#f8f9fa',
          textAlign: 'center',
          color: '#5f6368',
          fontSize: '14px',
        }}
      >
        No run sets in this batch.
      </Box>
    )
  }

  const allCollapsed = groups.length > 0 && groups.every((g) => Boolean(collapsed[g.problemId]))

  const handleToggleAll = () => {
    if (allCollapsed) {
      setCollapsed({})
    } else {
      const next: Record<string, boolean> = {}
      for (const g of groups) next[g.problemId] = true
      setCollapsed(next)
    }
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {/* Top Controls: Rank By Metric + Expand/Collapse All */}
      <Box
        sx={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px',
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <Typography sx={{ fontSize: '13px', fontWeight: 600, color: '#3c4043' }}>
            Rank Solvers By:
          </Typography>
          <ToggleButtonGroup
            size="small"
            exclusive
            value={metric}
            onChange={(_, next: BatchRankMetric | null) => {
              if (next) setMetric(next)
            }}
            sx={{
              '& .MuiToggleButton-root': {
                textTransform: 'none',
                px: '12px',
                py: '4px',
                fontSize: '12.5px',
                fontWeight: 500,
                color: '#5f6368',
                '&.Mui-selected': {
                  backgroundColor: '#e8f5e9',
                  color: '#2e7d32',
                  fontWeight: 600,
                  '&:hover': { backgroundColor: '#dcf0dd' },
                },
              },
            }}
          >
            <ToggleButton value="mean">Mean Makespan</ToggleButton>
            <ToggleButton value="median">Median Makespan</ToggleButton>
            <ToggleButton value="best">Best Makespan</ToggleButton>
            <ToggleButton value="runtime">Mean Runtime</ToggleButton>
          </ToggleButtonGroup>
        </Box>

        <Box sx={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <ToggleButtonGroup
            size="small"
            exclusive
            value={viewMode}
            onChange={(_, next: BatchTableView | null) => {
              if (next) setViewMode(next)
            }}
            sx={{
              '& .MuiToggleButton-root': {
                textTransform: 'none',
                px: '10px',
                py: '4px',
                fontSize: '12px',
                fontWeight: 500,
                color: '#5f6368',
                '&.Mui-selected': {
                  backgroundColor: '#e8f0fe',
                  color: '#1a73e8',
                  fontWeight: 600,
                  '&:hover': { backgroundColor: '#d2e3fc' },
                },
              },
            }}
          >
            <ToggleButton value="detailed">Detailed</ToggleButton>
            <ToggleButton value="compact">Compact</ToggleButton>
          </ToggleButtonGroup>

          {groups.length > 1 && (
            <Button
              size="small"
              variant="text"
              onClick={handleToggleAll}
              sx={{ textTransform: 'none', fontSize: '12.5px', color: '#5f6368' }}
            >
              {allCollapsed ? 'Expand All Problems' : 'Collapse All Problems'}
            </Button>
          )}
        </Box>
      </Box>

      {/* Overall Solver Leaderboard */}
      {leaderboard.length > 0 && (
        <Box
          sx={{
            p: '14px 16px',
            borderRadius: '8px',
            border: '1px solid #e0e0e0',
            backgroundColor: '#fafbfc',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
          }}
        >
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <EmojiEventsOutlinedIcon sx={{ fontSize: '18px', color: '#2e7d32' }} />
              <Typography sx={{ fontSize: '13px', fontWeight: 700, color: '#202124' }}>
                Solver Leaderboard ({METRIC_LABELS[metric]})
              </Typography>
            </Box>
            <Typography sx={{ fontSize: '11.5px', color: '#5f6368' }}>
              Ranked across {scoredProblemsCount} of {groups.length}{' '}
              {groups.length === 1 ? 'problem' : 'problems'}
            </Typography>
          </Box>

          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: {
                xs: '1fr',
                sm: 'repeat(2, minmax(0, 1fr))',
                md: 'repeat(3, minmax(0, 1fr))',
                lg: 'repeat(4, minmax(0, 1fr))',
              },
              gap: '10px',
            }}
          >
            {leaderboard.map((entry, idx) => {
              const fam = entry.family ? getFamilyStyle(entry.family) : null
              const isLeader = idx === 0 && entry.wins > 0
              return (
                <Box
                  key={entry.solverId}
                  component={Link}
                  to={`/solvers/${entry.solverId}`}
                  sx={{
                    p: '10px 12px',
                    borderRadius: '8px',
                    border: isLeader ? '1px solid #2e7d3255' : '1px solid #e0e0e0',
                    backgroundColor: isLeader ? '#f1f8e9' : '#ffffff',
                    textDecoration: 'none',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '6px',
                    transition: 'border-color 0.15s ease',
                    '&:hover': { borderColor: '#2e7d32' },
                  }}
                >
                  <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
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
                      #{idx + 1} {entry.solverName}
                    </Typography>
                    {fam && (
                      <Chip
                        size="small"
                        label={fam.label}
                        sx={{
                          height: '18px',
                          fontSize: '10px',
                          fontWeight: 600,
                          backgroundColor: fam.bg,
                          color: fam.color,
                          borderRadius: '4px',
                          flexShrink: 0,
                        }}
                      />
                    )}
                  </Box>

                  <Box sx={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '11.5px', fontFamily: 'monospace', color: '#5f6368' }}>
                    <span style={{ color: isLeader ? '#2e7d32' : '#202124', fontWeight: 700 }}>
                      {entry.wins}/{entry.rankedProblems} wins
                    </span>
                    <span>avg rank #{entry.avgRank.toFixed(2)}</span>
                  </Box>
                </Box>
              )
            })}
          </Box>
        </Box>
      )}

      {/* Problem Groups */}
      {groups.map((group) => {
        const isCollapsed = Boolean(collapsed[group.problemId])
        const winnerSolver = group.winner ? solverById[group.winner.runSet.solver_id] : null
        const winnerName = group.winner
          ? winnerSolver?.name || `Solver ${group.winner.runSet.solver_id.slice(0, 8)}…`
          : null

        return (
          <Box
            key={group.problemId}
            sx={{
              border: '1px solid #dadce0',
              borderRadius: '10px',
              backgroundColor: '#ffffff',
              overflow: 'hidden',
            }}
          >
            {/* Group Header */}
            <Box
              onClick={() =>
                setCollapsed((prev) => ({ ...prev, [group.problemId]: !prev[group.problemId] }))
              }
              sx={{
                px: '16px',
                py: '12px',
                backgroundColor: '#f8f9fa',
                borderBottom: isCollapsed ? 'none' : '1px solid #e0e0e0',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
                flexWrap: 'wrap',
                cursor: 'pointer',
                userSelect: 'none',
                '&:hover': { backgroundColor: '#f1f3f4' },
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <IconButton size="small" sx={{ p: '2px', color: '#5f6368' }}>
                  {isCollapsed ? <ExpandMoreIcon fontSize="small" /> : <ExpandLessIcon fontSize="small" />}
                </IconButton>
                <Typography
                  component={Link}
                  to={`/problems/${group.problemId}`}
                  onClick={(e) => e.stopPropagation()}
                  sx={{
                    fontSize: '15px',
                    fontWeight: 700,
                    color: '#1a73e8',
                    textDecoration: 'none',
                    '&:hover': { textDecoration: 'underline' },
                  }}
                >
                  {group.problemLabel}
                </Typography>
                <Chip
                  size="small"
                  label={`${group.rows.length} ${group.rows.length === 1 ? 'solver' : 'solvers'}`}
                  sx={{
                    height: '22px',
                    fontSize: '11.5px',
                    fontFamily: 'monospace',
                    backgroundColor: '#ffffff',
                    border: '1px solid #dadce0',
                    color: '#3c4043',
                  }}
                />
              </Box>

              {group.winner && winnerName && (
                <Chip
                  size="small"
                  icon={<EmojiEventsOutlinedIcon sx={{ fontSize: '15px !important', color: '#2e7d32 !important' }} />}
                  label={`#1 ${winnerName} · ${formatWinnerMetric(group.winner.runSet, metric)}`}
                  sx={{
                    height: '24px',
                    fontSize: '12px',
                    fontWeight: 600,
                    fontFamily: 'monospace',
                    backgroundColor: '#e8f5e9',
                    color: '#1b5e20',
                    border: '1px solid #2e7d3240',
                    borderRadius: '6px',
                  }}
                />
              )}
            </Box>

            {/* Ranked Solvers Table */}
            <Collapse in={!isCollapsed}>
              <TableContainer sx={{ overflowX: 'auto' }}>
                <Table size="small">
                  <TableHead>
                    <TableRow sx={{ backgroundColor: '#fafbfc' }}>
                      <TableCell sx={{ fontWeight: 600, fontSize: '12px', color: '#3c4043', width: '64px' }}>
                        Rank
                      </TableCell>
                      <TableCell sx={{ fontWeight: 600, fontSize: '12px', color: '#3c4043' }}>
                        Solver
                      </TableCell>
                      {!isCompact && (
                        <>
                          <TableCell sx={{ fontWeight: 600, fontSize: '12px', color: '#3c4043' }}>
                            Status
                          </TableCell>
                          <TableCell sx={{ fontWeight: 600, fontSize: '12px', color: '#3c4043', minWidth: '130px' }}>
                            Progress
                          </TableCell>
                        </>
                      )}
                      {(!isCompact || metric === 'best') && (
                        <TableCell
                          sx={{
                            fontWeight: 600,
                            fontSize: '12px',
                            color: metric === 'best' ? '#2e7d32' : '#3c4043',
                          }}
                        >
                          Best
                        </TableCell>
                      )}
                      {(!isCompact || metric === 'median') && (
                        <TableCell
                          sx={{
                            fontWeight: 600,
                            fontSize: '12px',
                            color: metric === 'median' ? '#2e7d32' : '#3c4043',
                          }}
                        >
                          Median
                        </TableCell>
                      )}
                      {(!isCompact || metric === 'mean' || metric === 'runtime') && (
                        <TableCell
                          sx={{
                            fontWeight: 600,
                            fontSize: '12px',
                            color: metric === 'mean' ? '#2e7d32' : '#3c4043',
                          }}
                        >
                          Mean
                        </TableCell>
                      )}
                      <TableCell sx={{ fontWeight: 600, fontSize: '12px', color: '#3c4043' }}>
                        Δ vs #1
                      </TableCell>
                      {!isCompact && (
                        <TableCell sx={{ fontWeight: 600, fontSize: '12px', color: '#3c4043' }}>
                          Util
                        </TableCell>
                      )}
                      <TableCell
                        sx={{
                          fontWeight: 600,
                          fontSize: '12px',
                          color: metric === 'runtime' ? '#2e7d32' : '#3c4043',
                        }}
                      >
                        Runtime
                      </TableCell>
                      <TableCell align="right" sx={{ fontWeight: 600, fontSize: '12px', color: '#3c4043' }}>
                        Actions
                      </TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {group.rows.map(({ runSet: rs, rank, gapPct }) => {
                      const solverObj = solverById[rs.solver_id]
                      const solverLabel = solverObj?.name || `Solver ${rs.solver_id.slice(0, 8)}…`
                      const famStyle = solverObj ? getFamilyStyle(solverObj.family) : null
                      const done = rs.counts.completed + rs.counts.failed
                      const denom = Math.max(rs.counts.total, rs.planned_runs, 1)
                      const pct = Math.min(100, Math.round((done / denom) * 100))
                      const isWinner = rank === 1

                      return (
                        <TableRow
                          key={rs.id}
                          hover
                          sx={{
                            backgroundColor: famStyle ? famStyle.rowBg : isWinner ? '#f4fbf4' : 'inherit',
                            '&:hover': famStyle ? { backgroundColor: `${famStyle.rowHoverBg} !important` } : undefined,
                            '&:last-child td': { borderBottom: 0 },
                          }}
                        >
                          <TableCell
                            sx={
                              famStyle
                                ? { boxShadow: `inset 4px 0 0 ${famStyle.accent}` }
                                : undefined
                            }
                          >
                            {rank !== null ? (
                              <Chip
                                size="small"
                                label={`#${rank}`}
                                sx={{
                                  height: '22px',
                                  minWidth: '34px',
                                  fontFamily: 'monospace',
                                  fontSize: '11.5px',
                                  fontWeight: 700,
                                  borderRadius: '4px',
                                  backgroundColor:
                                    rank === 1
                                      ? '#2e7d32'
                                      : rank === 2
                                        ? '#e8f0fe'
                                        : '#f1f3f4',
                                  color:
                                    rank === 1
                                      ? '#ffffff'
                                      : rank === 2
                                        ? '#1a73e8'
                                        : '#5f6368',
                                }}
                              />
                            ) : (
                              <Typography sx={{ fontSize: '12px', color: '#9aa0a6', fontFamily: 'monospace' }}>
                                —
                              </Typography>
                            )}
                          </TableCell>

                          <TableCell sx={{ maxWidth: isCompact ? 'none' : '420px' }}>
                            <Box sx={{ display: 'flex', flexDirection: 'column' }}>
                              <Box sx={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                <Typography
                                  component={Link}
                                  to={`/run-sets/${rs.id}`}
                                  sx={{
                                    fontSize: '13px',
                                    fontWeight: isWinner ? 700 : 600,
                                    color: '#202124',
                                    textDecoration: 'none',
                                    '&:hover': { color: '#2e7d32', textDecoration: 'underline' },
                                  }}
                                >
                                  {solverLabel}
                                </Typography>
                                {famStyle && (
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
                                )}
                                {solverObj?.subtype && (
                                  <Chip
                                    size="small"
                                    label={solverObj.subtype}
                                    sx={{
                                      height: '18px',
                                      fontSize: '10px',
                                      fontFamily: 'monospace',
                                      backgroundColor: '#f1f3f4',
                                      color: '#5f6368',
                                      borderRadius: '4px',
                                    }}
                                  />
                                )}
                              </Box>
                              {solverObj && <SolverParamsChips params={solverObj.params} />}
                            </Box>
                          </TableCell>

                          {!isCompact && (
                            <>
                              <TableCell>
                                <AggregateStatusChip status={rs.status} />
                              </TableCell>

                              <TableCell>
                                <Box sx={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                  <Box sx={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', fontFamily: 'monospace', color: '#3c4043' }}>
                                    <span>
                                      {rs.counts.completed}/{rs.planned_runs}
                                      {rs.counts.failed > 0 ? ` (${rs.counts.failed} err)` : ''}
                                    </span>
                                    <span>{pct}%</span>
                                  </Box>
                                  <LinearProgress
                                    variant="determinate"
                                    value={pct}
                                    sx={{
                                      height: '5px',
                                      borderRadius: '999px',
                                      backgroundColor: '#e8eaed',
                                      '& .MuiLinearProgress-bar': {
                                        backgroundColor: rs.counts.failed > 0 ? '#f29900' : '#2e7d32',
                                        borderRadius: '999px',
                                      },
                                    }}
                                  />
                                </Box>
                              </TableCell>
                            </>
                          )}

                          {(!isCompact || metric === 'best') && (
                            <TableCell sx={{ fontFamily: 'monospace', fontSize: '12.5px', fontWeight: metric === 'best' ? 700 : 500, color: '#2e7d32' }}>
                              {rs.stats ? rs.stats.best_makespan_display : '—'}
                            </TableCell>
                          )}

                          {(!isCompact || metric === 'median') && (
                            <TableCell sx={{ fontFamily: 'monospace', fontSize: '12.5px', fontWeight: metric === 'median' ? 700 : 500, color: '#202124' }}>
                              {rs.stats ? rs.stats.median_makespan_display : '—'}
                            </TableCell>
                          )}

                          {(!isCompact || metric === 'mean' || metric === 'runtime') && (
                            <TableCell sx={{ fontFamily: 'monospace', fontSize: '12.5px', fontWeight: metric === 'mean' ? 700 : 400, color: metric === 'mean' ? '#202124' : '#5f6368' }}>
                              {rs.stats ? rs.stats.mean_makespan_display : '—'}
                            </TableCell>
                          )}

                          <TableCell sx={{ fontFamily: 'monospace', fontSize: '12px' }}>
                            {gapPct === null ? (
                              <span style={{ color: '#9aa0a6' }}>—</span>
                            ) : isWinner || gapPct <= 0.005 ? (
                              <Chip
                                size="small"
                                label="Best"
                                sx={{
                                  height: '20px',
                                  fontSize: '10.5px',
                                  fontWeight: 700,
                                  backgroundColor: '#e8f5e9',
                                  color: '#2e7d32',
                                  borderRadius: '4px',
                                }}
                              />
                            ) : (
                              <span style={{ color: gapPct > 10 ? '#c5221f' : '#b06000', fontWeight: 600 }}>
                                +{gapPct.toFixed(1)}%
                              </span>
                            )}
                          </TableCell>

                          {!isCompact && (
                            <TableCell sx={{ fontFamily: 'monospace', fontSize: '12px', color: '#5f6368' }}>
                              {rs.stats ? `${(rs.stats.mean_utilization * 100).toFixed(1)}%` : '—'}
                            </TableCell>
                          )}

                          <TableCell sx={{ fontFamily: 'monospace', fontSize: '12px', fontWeight: metric === 'runtime' ? 700 : 400, color: '#5f6368' }}>
                            {rs.stats ? formatRuntimeMs(Math.round(rs.stats.mean_runtime_ms)) : '—'}
                          </TableCell>

                          <TableCell align="right">
                            <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: '2px' }}>
                              <Tooltip title="Open Run Set details">
                                <IconButton
                                  component={Link}
                                  to={`/run-sets/${rs.id}`}
                                  size="small"
                                  sx={{ color: '#5f6368', '&:hover': { color: '#2e7d32' } }}
                                >
                                  <OpenInNewIcon sx={{ fontSize: '16px' }} />
                                </IconButton>
                              </Tooltip>
                              {onDelete && (
                                <Tooltip title="Delete Run Set">
                                  <IconButton
                                    size="small"
                                    onClick={() => onDelete(rs)}
                                    sx={{ color: '#5f6368', '&:hover': { color: '#d93025' } }}
                                  >
                                    <DeleteOutlineIcon sx={{ fontSize: '16px' }} />
                                  </IconButton>
                                </Tooltip>
                              )}
                            </Box>
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
            </Collapse>
          </Box>
        )
      })}
    </Box>
  )
}
