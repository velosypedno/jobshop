package sim

import (
	"slices"
	"sort"
	"time"

	"github.com/velosypedno/jobshop/pkg/dag/core"
)

type machineTimeSlots map[core.MachineID][]core.Period
type machineTypeIndex map[core.MachineType][]core.MachineID

type Session struct {
	occupiedMap      machineTimeSlots
	baseDowntime     machineTimeSlots
	machineTypeIndex machineTypeIndex
	solution         core.Solution
}

func NewSession(machines []*core.Machine, downtime core.MachineDowntime) *Session {
	timeSlotsMap := make(map[core.MachineID][]core.Period, len(machines))
	baseDowntime := make(map[core.MachineID][]core.Period, len(machines))
	typeIdx := make(map[core.MachineType][]core.MachineID)

	for _, machine := range machines {
		if dt := downtime.ForMachine(machine.ID); len(dt) > 0 {
			baseDowntime[machine.ID] = slices.Clone(dt)
			timeSlotsMap[machine.ID] = dt
		} else {
			timeSlotsMap[machine.ID] = []core.Period{}
		}
		typeIdx[machine.Type] = append(typeIdx[machine.Type], machine.ID)
	}

	return &Session{
		occupiedMap:      timeSlotsMap,
		baseDowntime:     baseDowntime,
		machineTypeIndex: typeIdx,
		solution:         core.NewSolution(),
	}
}

func (s *Session) Reset() {
	for mID, slots := range s.occupiedMap {
		s.occupiedMap[mID] = append(slots[:0], s.baseDowntime[mID]...)
	}
	s.solution = core.NewSolution()
}

func (s *Session) Solution() core.Solution {
	return s.solution
}

func (s *Session) PreviewOpSolution(op *core.Operation) core.OpSolution {
	startOffset := s.getReadyOffset(op)

	var bestMachineID core.MachineID
	var bestPeriod core.Period
	firstFound := false

	for _, mode := range op.Modes {
		targetMachineIDs := s.machineTypeIndex[mode.MachineType]
		for _, mID := range targetMachineIDs {
			currentPeriod := s.findEarliestGap(startOffset, mode.ProcessingTime, s.occupiedMap[mID])

			if !firstFound || isBetterPeriod(currentPeriod, bestPeriod) {
				bestPeriod = currentPeriod
				bestMachineID = mID
				firstFound = true
			}
		}
	}

	return core.OpSolution{
		Period:    bestPeriod,
		MachineID: bestMachineID,
	}
}

// isBetterPeriod prefers the earliest completion time (End); on ties, prefers shorter
// processing time (Duration) so machine capacity is conserved.
func isBetterPeriod(cand, best core.Period) bool {
	if cand.End() != best.End() {
		return cand.End() < best.End()
	}
	return cand.Duration < best.Duration
}

func (s *Session) CommitOpSolution(opID core.OpID, opSolution core.OpSolution) {
	s.solution.OperationMap[opID] = opSolution
	s.occupiedMap[opSolution.MachineID] = append(s.occupiedMap[opSolution.MachineID], opSolution.Period)
}

func (s *Session) findOpSolution(op *core.Operation) core.OpSolution {
	opSolution := s.PreviewOpSolution(op)
	s.CommitOpSolution(op.ID, opSolution)
	return opSolution
}

func (s *Session) findEarliestGap(startOffset time.Duration, duration time.Duration, occupied []core.Period) core.Period {
	sort.Slice(occupied, func(i, j int) bool {
		return occupied[i].Offset < occupied[j].Offset
	})

	candidateOffset := startOffset

	for _, slot := range occupied {
		if slot.End() <= candidateOffset {
			continue
		}

		if slot.Offset-candidateOffset >= duration {
			return core.Period{
				Offset:   candidateOffset,
				Duration: duration,
			}
		}

		if slot.End() > candidateOffset {
			candidateOffset = slot.End()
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
