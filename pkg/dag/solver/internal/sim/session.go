package sim

import (
	"slices"
	"time"

	"github.com/velosypedno/jobshop/pkg/dag/core"
)

type Session struct {
	machineIDs       []core.MachineID
	machineIdxByID   map[core.MachineID]int
	typeToMachineIdx map[core.MachineType][]int
	baseDowntime     [][]core.Period
	occupied         [][]core.Period

	expectedOps int
	solution    core.Solution
	opEndTimes  []time.Duration
}

func NewSession(machines []*core.Machine, downtime core.MachineDowntime) *Session {
	return newSessionWithOps(machines, downtime, 0)
}

func newSessionWithOps(machines []*core.Machine, downtime core.MachineDowntime, expectedOps int) *Session {
	mCount := len(machines)
	machineIDs := make([]core.MachineID, mCount)
	machineIdxByID := make(map[core.MachineID]int, mCount)
	typeToMachineIdx := make(map[core.MachineType][]int)
	baseDowntime := make([][]core.Period, mCount)
	occupied := make([][]core.Period, mCount)

	initialCap := 16
	if expectedOps > 0 && mCount > 0 {
		if est := (expectedOps/mCount)*2 + 8; est > initialCap {
			initialCap = est
		}
	}

	for i, machine := range machines {
		machineIDs[i] = machine.ID
		machineIdxByID[machine.ID] = i
		typeToMachineIdx[machine.Type] = append(typeToMachineIdx[machine.Type], i)

		dt := downtime.ForMachine(machine.ID)
		if len(dt) > 0 {
			baseDowntime[i] = slices.Clone(dt)
		}
		capSize := initialCap
		if len(dt)+8 > capSize {
			capSize = len(dt) + 8
		}
		buf := make([]core.Period, len(dt), capSize)
		copy(buf, dt)
		occupied[i] = buf
	}

	var opEndTimes []time.Duration
	if expectedOps > 0 {
		opEndTimes = make([]time.Duration, expectedOps)
	}

	return &Session{
		machineIDs:       machineIDs,
		machineIdxByID:   machineIdxByID,
		typeToMachineIdx: typeToMachineIdx,
		baseDowntime:     baseDowntime,
		occupied:         occupied,
		expectedOps:      expectedOps,
		solution:         core.Solution{OperationMap: make(map[core.OpID]core.OpSolution, expectedOps)},
		opEndTimes:       opEndTimes,
	}
}

func (s *Session) Reset() {
	for i := range s.occupied {
		s.occupied[i] = append(s.occupied[i][:0], s.baseDowntime[i]...)
	}
	s.solution = core.Solution{
		OperationMap: make(map[core.OpID]core.OpSolution, s.expectedOps),
	}
}

func (s *Session) Solution() core.Solution {
	return s.solution
}

func (s *Session) PreviewOpSolution(op *core.Operation) core.OpSolution {
	startOffset := s.getReadyOffset(op)

	var bestMachineIdx int
	var bestPeriod core.Period
	firstFound := false

	for _, mode := range op.Modes {
		targetIndices := s.typeToMachineIdx[mode.MachineType]
		for _, mIdx := range targetIndices {
			currentPeriod := findEarliestGap(startOffset, mode.ProcessingTime, s.occupied[mIdx])

			if !firstFound || isBetterPeriod(currentPeriod, bestPeriod) {
				bestPeriod = currentPeriod
				bestMachineIdx = mIdx
				firstFound = true
			}
		}
	}

	var bestMachineID core.MachineID
	if firstFound {
		bestMachineID = s.machineIDs[bestMachineIdx]
	}

	return core.OpSolution{
		Period:    bestPeriod,
		MachineID: bestMachineID,
	}
}

func (s *Session) CommitOpSolution(opID core.OpID, opSolution core.OpSolution) {
	s.solution.OperationMap[opID] = opSolution
	if mIdx, ok := s.machineIdxByID[opSolution.MachineID]; ok {
		s.occupied[mIdx] = insertSortedPeriod(s.occupied[mIdx], opSolution.Period)
	}
}

// scheduleOp places op using pre-resolved modes and flat opEndTimes/occupied slices,
// and records the resulting OpSolution into s.solution.OperationMap.
func (s *Session) scheduleOp(op *core.Operation, modes []compiledMode) core.Period {
	var startOffset time.Duration
	for _, predID := range op.Predecessors {
		if end := s.opEndTimes[predID]; end > startOffset {
			startOffset = end
		}
	}

	var bestMachineIdx int
	var bestPeriod core.Period
	firstFound := false

	for i := range modes {
		mode := &modes[i]
		for _, mIdx := range mode.machineIndices {
			currentPeriod := findEarliestGap(startOffset, mode.duration, s.occupied[mIdx])
			if !firstFound || isBetterPeriod(currentPeriod, bestPeriod) {
				bestPeriod = currentPeriod
				bestMachineIdx = mIdx
				firstFound = true
			}
		}
	}

	var bestMachineID core.MachineID
	if firstFound {
		bestMachineID = s.machineIDs[bestMachineIdx]
		s.occupied[bestMachineIdx] = insertSortedPeriod(s.occupied[bestMachineIdx], bestPeriod)
	}
	s.opEndTimes[op.ID] = bestPeriod.End()
	s.solution.OperationMap[op.ID] = core.OpSolution{
		Period:    bestPeriod,
		MachineID: bestMachineID,
	}
	return bestPeriod
}

// isBetterPeriod prefers the earliest completion time (End); on ties, prefers shorter
// processing time (Duration) so machine capacity is conserved.
func isBetterPeriod(cand, best core.Period) bool {
	if cand.End() != best.End() {
		return cand.End() < best.End()
	}
	return cand.Duration < best.Duration
}

func insertSortedPeriod(slice []core.Period, p core.Period) []core.Period {
	n := len(slice)
	slice = append(slice, p)
	i := n
	for i > 0 && slice[i-1].Offset > p.Offset {
		slice[i] = slice[i-1]
		i--
	}
	slice[i] = p
	return slice
}

func findEarliestGap(startOffset time.Duration, duration time.Duration, occupied []core.Period) core.Period {
	candidateOffset := startOffset

	for i := range occupied {
		slot := occupied[i]
		slotEnd := slot.Offset + slot.Duration
		if slotEnd <= candidateOffset {
			continue
		}

		if slot.Offset-candidateOffset >= duration {
			return core.Period{
				Offset:   candidateOffset,
				Duration: duration,
			}
		}

		if slotEnd > candidateOffset {
			candidateOffset = slotEnd
		}
	}

	return core.Period{
		Offset:   candidateOffset,
		Duration: duration,
	}
}

func (s *Session) getReadyOffset(op *core.Operation) time.Duration {
	var readyOffset time.Duration

	for _, predecessorID := range op.Predecessors {
		if predecessorOpSolution, ok := s.solution.OperationMap[predecessorID]; ok {
			if predecessorOpSolution.Period.End() > readyOffset {
				readyOffset = predecessorOpSolution.Period.End()
			}
		}
	}
	return readyOffset
}
