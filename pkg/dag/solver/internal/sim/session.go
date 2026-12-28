package sim

import (
	"slices"
	"time"

	"github.com/velosypedno/jobshop/pkg/dag/core"
)

type session struct {
	machineIDs       []core.MachineID
	typeToMachineIdx map[core.MachineType][]int
	baseDowntime     [][]core.Period
	occupied         [][]core.Period
	opEndTimes       []time.Duration
}

func newSession(machines []*core.Machine, downtime core.MachineDowntime, totalOps int) *session {
	mCount := len(machines)
	machineIDs := make([]core.MachineID, mCount)
	typeToMachineIdx := make(map[core.MachineType][]int)
	baseDowntime := make([][]core.Period, mCount)
	occupied := make([][]core.Period, mCount)

	initialCap := 16
	if totalOps > 0 && mCount > 0 {
		if est := (totalOps/mCount)*2 + 8; est > initialCap {
			initialCap = est
		}
	}

	for i, machine := range machines {
		machineIDs[i] = machine.ID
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

	return &session{
		machineIDs:       machineIDs,
		typeToMachineIdx: typeToMachineIdx,
		baseDowntime:     baseDowntime,
		occupied:         occupied,
		opEndTimes:       make([]time.Duration, totalOps),
	}
}

// reset restores occupied slots back to the initial downtime windows without
// reallocating internal slice backing arrays.
func (s *session) reset() {
	for i := range s.occupied {
		s.occupied[i] = append(s.occupied[i][:0], s.baseDowntime[i]...)
	}
}

// scheduleOp places op using pre-resolved modes and flat opEndTimes/occupied slices.
func (s *session) scheduleOp(op *core.Operation, modes []compiledMode) (core.Period, core.MachineID) {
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
	return bestPeriod, bestMachineID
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
