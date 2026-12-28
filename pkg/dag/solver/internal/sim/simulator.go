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
	ops              []*core.Operation
	problem          *core.Problem
	initialInDegrees []int
	inDegreesBuf     []int
	readyListBuf     []core.OpID
	session          *Session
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

	initialInDegrees := make([]int, opsAmount)
	for i, op := range ops {
		initialInDegrees[i] = len(op.Predecessors)
	}

	return &FactorySimulator{
		ops:              ops,
		problem:          problem,
		initialInDegrees: initialInDegrees,
		inDegreesBuf:     make([]int, opsAmount),
		readyListBuf:     make([]core.OpID, 0, opsAmount),
		session:          NewSession(problem.Machines, problem.Constraints.Hard.MachineDowntime),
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

	copy(s.inDegreesBuf, s.initialInDegrees)

	readyList := s.readyListBuf[:0]
	for index, deg := range s.inDegreesBuf {
		if deg == 0 {
			readyList = append(readyList, core.OpID(index))
		}
	}

	s.session.Reset()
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

		opSolution := s.session.findOpSolution(op)

		if opSolution.Period.End() > finishOffset {
			finishOffset = opSolution.Period.End()
		}

		for _, successorOpID := range op.Successors {
			s.inDegreesBuf[successorOpID]--
			if s.inDegreesBuf[successorOpID] == 0 {
				readyList = append(readyList, successorOpID)
			}
		}
	}

	return &SimulationResult{
		Cost:     finishOffset.Seconds(),
		Solution: s.session.solution,
	}
}
