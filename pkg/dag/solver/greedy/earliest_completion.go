package greedy

import (
	"github.com/velosypedno/jobshop/pkg/dag/core"
	"github.com/velosypedno/jobshop/pkg/dag/solver/internal/sim"
)

// EarliestCompletionMeta is the immutable identity of the greedy Earliest Completion Time solver.
// IMMUTABILITY RULE: Never change Family, Subtype, or Version once published.
var EarliestCompletionMeta = core.SolverMeta{
	Family:  core.SolverFamilyGreedy,
	Subtype: "earliest_completion",
	Version: "2026.12.25.1",
}

type EarliestCompletionSolver struct{}

func NewEarliestCompletion() *EarliestCompletionSolver {
	return &EarliestCompletionSolver{}
}

func (s *EarliestCompletionSolver) Meta() core.SolverMeta {
	return EarliestCompletionMeta
}

func (s *EarliestCompletionSolver) Type() string {
	return "Greedy Solver"
}

func (s *EarliestCompletionSolver) Name() string {
	return "Greedy Earliest Completion"
}

func (s *EarliestCompletionSolver) Description() string {
	return "At each step, evaluates all currently ready operations across all jobs and schedules the one with the minimum earliest completion time."
}

func (s *EarliestCompletionSolver) Solve(problem *core.Problem) core.SolveResult {
	if problem == nil {
		return core.SolveResult{Solution: core.NewSolution()}
	}

	totalOps := 0
	for _, job := range problem.Jobs {
		totalOps += len(job.Ops)
	}
	if totalOps == 0 {
		return core.SolveResult{Solution: core.NewSolution()}
	}

	opsByID := make(map[core.OpID]*core.Operation, totalOps)
	inDegrees := make(map[core.OpID]int, totalOps)
	readyList := make([]core.OpID, 0, totalOps)

	for _, job := range problem.Jobs {
		for _, op := range job.Ops {
			opsByID[op.ID] = op
			deg := len(op.Predecessors)
			inDegrees[op.ID] = deg
			if deg == 0 {
				readyList = append(readyList, op.ID)
			}
		}
	}

	sess := sim.NewSession(problem.Machines)

	for len(readyList) > 0 {
		bestIdx := 0
		bestOp := opsByID[readyList[0]]
		bestSol := sess.PreviewOpSolution(bestOp)

		for i := 1; i < len(readyList); i++ {
			candOp := opsByID[readyList[i]]
			candSol := sess.PreviewOpSolution(candOp)
			if isBetterPlacement(candSol, candOp.ID, bestSol, bestOp.ID) {
				bestIdx = i
				bestOp = candOp
				bestSol = candSol
			}
		}

		readyList[bestIdx] = readyList[len(readyList)-1]
		readyList = readyList[:len(readyList)-1]

		sess.CommitOpSolution(bestOp.ID, bestSol)

		for _, succID := range bestOp.Successors {
			inDegrees[succID]--
			if inDegrees[succID] == 0 {
				readyList = append(readyList, succID)
			}
		}
	}

	return core.SolveResult{
		Solution:  sess.Solution(),
		Telemetry: nil,
	}
}

func isBetterPlacement(cand core.OpSolution, candID core.OpID, best core.OpSolution, bestID core.OpID) bool {
	if cand.Period.End() != best.Period.End() {
		return cand.Period.End() < best.Period.End()
	}
	if cand.Period.Offset != best.Period.Offset {
		return cand.Period.Offset < best.Period.Offset
	}
	return candID < bestID
}
