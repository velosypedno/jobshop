package solver

import (
	"time"

	"github.com/velosypedno/jobshop/pkg/dag/core"
)

type simulationResult struct {
	cost     float64
	solution core.Solution
}

type factorySimulator struct {
	ops     []*core.Operation
	problem *core.Problem
}

func newFactorySimulator(problem *core.Problem) *factorySimulator {
	opsAmount := 0
	for _, job := range problem.Jobs {
		opsAmount += len(job.Ops)
	}

	ops := make([]*core.Operation, opsAmount)
	for _, job := range problem.Jobs {
		for _, op := range job.Ops {
			ops[op.ID] = op
		}
	}

	return &factorySimulator{
		ops:     ops,
		problem: problem,
	}
}

func (s *factorySimulator) totalOperations() int {
	return len(s.ops)
}

// simulate constructs a schedule using the provided priority weights for each operation.
// Lower weight values represent higher priority.
// Expects len(weights) == totalOperations().
func (s *factorySimulator) simulate(weights []float64) *simulationResult {
	total := len(s.ops)
	if total == 0 {
		return &simulationResult{solution: core.NewSolution()}
	}

	currentInDegrees := make([]int, total)
	for i, op := range s.ops {
		currentInDegrees[i] = len(op.Predecessors)
	}

	readyList := make([]core.OpID, 0, total)
	for index, deg := range currentInDegrees {
		if deg == 0 {
			readyList = append(readyList, core.OpID(index))
		}
	}

	sess := newSession(s.problem.Machines)
	var finishOffset time.Duration

	for len(readyList) > 0 {
		mostPrioritized := 0
		for i := 1; i < len(readyList); i++ {
			if weights[readyList[i]] < weights[readyList[mostPrioritized]] {
				mostPrioritized = i
			}
		}
		opIdx := readyList[mostPrioritized]
		op := s.ops[opIdx]

		readyList[mostPrioritized] = readyList[len(readyList)-1]
		readyList = readyList[:len(readyList)-1]

		opSolution := sess.findOpSolution(op)

		if opSolution.Period.End() > finishOffset {
			finishOffset = opSolution.Period.End()
		}

		for _, successorOpID := range op.Successors {
			currentInDegrees[successorOpID]--
			if currentInDegrees[successorOpID] == 0 {
				readyList = append(readyList, successorOpID)
			}
		}
	}

	return &simulationResult{
		cost:     finishOffset.Seconds(),
		solution: sess.solution,
	}
}
