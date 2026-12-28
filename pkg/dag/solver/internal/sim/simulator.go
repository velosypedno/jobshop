package sim

import (
	"time"

	"github.com/velosypedno/jobshop/pkg/dag/core"
)

type EvaluationResult struct {
	Cost float64
}

type SimulationResult struct {
	Cost     float64
	Solution core.Solution
}

type compiledMode struct {
	duration       time.Duration
	machineIndices []int
}

type FactorySimulator struct {
	ops              []*core.Operation
	opModes          [][]compiledMode
	initialInDegrees []int
	initialReady     []core.OpID
	inDegreesBuf     []int
	readyListBuf     []core.OpID
	session          *session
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

	sess := newSession(problem.Machines, problem.Constraints.Hard.MachineDowntime, opsAmount)

	initialInDegrees := make([]int, opsAmount)
	initialReady := make([]core.OpID, 0, opsAmount)
	opModes := make([][]compiledMode, opsAmount)

	for i, op := range ops {
		deg := len(op.Predecessors)
		initialInDegrees[i] = deg
		if deg == 0 {
			initialReady = append(initialReady, core.OpID(i))
		}
		modes := make([]compiledMode, len(op.Modes))
		for mIdx, mode := range op.Modes {
			modes[mIdx] = compiledMode{
				duration:       mode.ProcessingTime,
				machineIndices: sess.typeToMachineIdx[mode.MachineType],
			}
		}
		opModes[i] = modes
	}

	return &FactorySimulator{
		ops:              ops,
		opModes:          opModes,
		initialInDegrees: initialInDegrees,
		initialReady:     initialReady,
		inDegreesBuf:     make([]int, opsAmount),
		readyListBuf:     make([]core.OpID, 0, opsAmount),
		session:          sess,
	}
}

func (s *FactorySimulator) TotalOperations() int {
	return len(s.ops)
}

func (s *FactorySimulator) Evaluate(weights []float64) EvaluationResult {
	total := len(s.ops)
	if total == 0 {
		return EvaluationResult{}
	}

	copy(s.inDegreesBuf, s.initialInDegrees)
	readyList := append(s.readyListBuf[:0], s.initialReady...)

	s.session.reset()
	var finishOffset time.Duration

	for len(readyList) > 0 {
		mostPrioritized := 0
		bestWeight := weights[readyList[0]]
		for i := 1; i < len(readyList); i++ {
			if w := weights[readyList[i]]; w < bestWeight {
				bestWeight = w
				mostPrioritized = i
			}
		}
		opIdx := readyList[mostPrioritized]
		op := s.ops[opIdx]

		last := len(readyList) - 1
		readyList[mostPrioritized] = readyList[last]
		readyList = readyList[:last]

		period, _ := s.session.scheduleOp(op, s.opModes[opIdx])
		if end := period.Offset + period.Duration; end > finishOffset {
			finishOffset = end
		}

		for _, successorOpID := range op.Successors {
			s.inDegreesBuf[successorOpID]--
			if s.inDegreesBuf[successorOpID] == 0 {
				readyList = append(readyList, successorOpID)
			}
		}
	}

	return EvaluationResult{
		Cost: finishOffset.Seconds(),
	}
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
	readyList := append(s.readyListBuf[:0], s.initialReady...)

	s.session.reset()
	opMap := make(map[core.OpID]core.OpSolution, total)
	var finishOffset time.Duration

	for len(readyList) > 0 {
		mostPrioritized := 0
		bestWeight := weights[readyList[0]]
		for i := 1; i < len(readyList); i++ {
			if w := weights[readyList[i]]; w < bestWeight {
				bestWeight = w
				mostPrioritized = i
			}
		}
		opIdx := readyList[mostPrioritized]
		op := s.ops[opIdx]

		last := len(readyList) - 1
		readyList[mostPrioritized] = readyList[last]
		readyList = readyList[:last]

		period, machineID := s.session.scheduleOp(op, s.opModes[opIdx])
		opMap[op.ID] = core.OpSolution{
			Period:    period,
			MachineID: machineID,
		}
		if end := period.Offset + period.Duration; end > finishOffset {
			finishOffset = end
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
		Solution: core.Solution{OperationMap: opMap},
	}
}
