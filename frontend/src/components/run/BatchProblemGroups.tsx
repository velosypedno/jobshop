import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Box,
  Button,
  Chip,
  Collapse,
  IconButton,
  Typography,
} from '@mui/material'
import EmojiEventsOutlinedIcon from '@mui/icons-material/EmojiEventsOutlined'
import ExpandLessIcon from '@mui/icons-material/ExpandLess'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import OpenInNewIcon from '@mui/icons-material/OpenInNew'
import type { RunSetItem, SolverItem } from '../../types'
import { getFamilyStyle } from '../solver/familyMeta'
import {
  METRIC_LABELS,
  ProblemRankedSolversTable,
  RankControlsBar,
  formatWinnerMetric,
  rankProblemRunSets,
  type BatchRankMetric,
  type BatchTableView,
  type RankedRunSet,
} from './ProblemRankedSolversTable'

export type { BatchRankMetric, BatchTableView }

interface BatchProblemGroupsProps {
  batchId?: string
  runSets: RunSetItem[]
  problemNameById: Record<string, string>
  solverById: Record<string, SolverItem>
  onDelete?: (runSet: RunSetItem) => void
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

export function BatchProblemGroups({
  batchId,
  runSets,
  problemNameById,
  solverById,
  onDelete,
}: BatchProblemGroupsProps) {
  const [metric, setMetric] = useState<BatchRankMetric>('mean')
  const [viewMode, setViewMode] = useState<BatchTableView>('detailed')
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})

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
      const rankedRows = rankProblemRunSets(items, metric)

      for (const row of rankedRows) {
        if (row.rank === null) continue
        const entry = solverStats.get(row.runSet.solver_id) || {
          wins: 0,
          rankedProblems: 0,
          rankSum: 0,
        }
        entry.rankedProblems += 1
        entry.rankSum += row.rank
        if (row.rank === 1) entry.wins += 1
        solverStats.set(row.runSet.solver_id, entry)
      }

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
      <RankControlsBar
        metric={metric}
        onMetricChange={setMetric}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        rightExtra={
          groups.length > 1 ? (
            <Button
              size="small"
              variant="text"
              onClick={handleToggleAll}
              sx={{ textTransform: 'none', fontSize: '12.5px', color: '#5f6368' }}
            >
              {allCollapsed ? 'Expand All Problems' : 'Collapse All Problems'}
            </Button>
          ) : null
        }
      />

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

              <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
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
                {batchId && (
                  <Button
                    component={Link}
                    to={`/batches/${batchId}/problems/${group.problemId}`}
                    onClick={(e) => e.stopPropagation()}
                    size="small"
                    variant="outlined"
                    endIcon={<OpenInNewIcon sx={{ fontSize: '14px !important' }} />}
                    sx={{
                      textTransform: 'none',
                      fontSize: '12px',
                      fontWeight: 600,
                      py: '2px',
                      px: '10px',
                      borderRadius: '6px',
                      borderColor: '#dadce0',
                      color: '#3c4043',
                      backgroundColor: '#ffffff',
                      '&:hover': {
                        borderColor: '#2e7d32',
                        color: '#2e7d32',
                        backgroundColor: '#f1f8e9',
                      },
                    }}
                  >
                    Open Problem View
                  </Button>
                )}
              </Box>
            </Box>

            {/* Ranked Solvers Table */}
            <Collapse in={!isCollapsed}>
              <ProblemRankedSolversTable
                rows={group.rows}
                metric={metric}
                viewMode={viewMode}
                solverById={solverById}
                onDelete={onDelete}
              />
            </Collapse>
          </Box>
        )
      })}
    </Box>
  )
}
