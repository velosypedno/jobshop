package greedy

import (
	"time"

	"github.com/velosypedno/jobshop/pkg/dag/core"
)

type greedySession struct {
	occupiedMap      map[core.MachineID][]core.Period
	machineTypeIndex map[core.MachineType][]core.MachineID
	solution         core.Solution
}

func newGreedySession(machines []*core.Machine, downtime core.MachineDowntime) *greedySession {
	occupiedMap := make(map[core.MachineID][]core.Period, len(machines))
	typeIdx := make(map[core.MachineType][]core.MachineID)

	for _, machine := range machines {
		if dt := downtime.ForMachine(machine.ID); len(dt) > 0 {
			occupiedMap[machine.ID] = dt
		} else {
			occupiedMap[machine.ID] = []core.Period{}
		}
		typeIdx[machine.Type] = append(typeIdx[machine.Type], machine.ID)
	}

	return &greedySession{
		occupiedMap:      occupiedMap,
		machineTypeIndex: typeIdx,
		solution:         core.NewSolution(),
	}
}

func (s *greedySession) previewOpSolution(op *core.Operation) core.OpSolution {
	startOffset := s.getReadyOffset(op)

	var bestMachineID core.MachineID
	var bestPeriod core.Period
	firstFound := false

	for _, mode := range op.Modes {
		for _, mID := range s.machineTypeIndex[mode.MachineType] {
			currentPeriod := findEarliestGap(startOffset, mode.ProcessingTime, s.occupiedMap[mID])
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

func (s *greedySession) commitOpSolution(opID core.OpID, opSolution core.OpSolution) {
	s.solution.OperationMap[opID] = opSolution
	s.occupiedMap[opSolution.MachineID] = insertSortedPeriod(s.occupiedMap[opSolution.MachineID], opSolution.Period)
}

func (s *greedySession) getReadyOffset(op *core.Operation) time.Duration {
	var readyOffset time.Duration
	for _, predecessorID := range op.Predecessors {
		if predSol, ok := s.solution.OperationMap[predecessorID]; ok {
			if predSol.Period.End() > readyOffset {
				readyOffset = predSol.Period.End()
			}
		}
	}
	return readyOffset
}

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
