package sim

import (
	"time"

	"github.com/velosypedno/jobshop/pkg/dag/core"
)

type SimulationResult struct {
	Cost     float64
	Solution core.Solution
}

type FactorySimulator struct {
	ops     []*core.Operation
	problem *core.Problem
}

func NewFactorySimulator(problem *core.Problem) *FactorySimulator {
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

	return &FactorySimulator{
		ops:     ops,
		problem: problem,
	}
}

func (s *FactorySimulator) TotalOperations() int {
	return len(s.ops)
}

// Simulate constructs a schedule using the provided priority weights for each operation.
// Lower weight values represent higher priority.
// Expects len(weights) == TotalOperations().
func (s *FactorySimulator) Simulate(weights []float64) *SimulationResult {
	total := len(s.ops)
	if total == 0 {
		return &SimulationResult{Solution: core.NewSolution()}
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

	sess := NewSession(s.problem.Machines, s.problem.Constraints.Hard.MachineDowntime)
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

	return &SimulationResult{
		Cost:     finishOffset.Seconds(),
		Solution: sess.solution,
	}
}
