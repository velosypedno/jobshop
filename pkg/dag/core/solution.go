package core

import (
	"encoding/json"
	"fmt"
	"strconv"
	"time"
)

type Period struct {
	Offset   time.Duration
	Duration time.Duration
}

func (p Period) End() time.Duration {
	return p.Offset + p.Duration
}

type OpSolution struct {
	MachineID MachineID
	Period    Period
}

type Solution struct {
	OperationMap map[OpID]OpSolution
}

func NewSolution() Solution {
	return Solution{
		OperationMap: make(map[OpID]OpSolution),
	}
}

func (s *Solution) GetPeriod() Period {
	var maxEnd time.Duration

	for _, opSol := range s.OperationMap {
		endTime := opSol.Period.Offset + opSol.Period.Duration
		if endTime > maxEnd {
			maxEnd = endTime
		}
	}

	return Period{
		Offset:   0,
		Duration: maxEnd,
	}
}

func (s *Solution) GetAllOperationsDuration() time.Duration {
	duration := time.Duration(0)
	for _, opSol := range s.OperationMap {
		duration += opSol.Period.Duration
	}
	return duration
}

func (s *Solution) GerUtilizationLevel() float64 {
	period := s.GetPeriod()
	if period.Duration <= 0 {
		return 0
	}

	machinesSet := make(map[MachineID]struct{})
	for _, opSol := range s.OperationMap {
		machinesSet[opSol.MachineID] = struct{}{}
	}
	machinesCount := len(machinesSet)
	if machinesCount == 0 {
		return 0
	}

	duration := s.GetAllOperationsDuration()
	return float64(duration) / (float64(machinesCount) * float64(period.Duration))
}

type opSolutionDTO struct {
	MachineID       int     `json:"machine_id"`
	OffsetSeconds   float64 `json:"offset_seconds"`
	DurationSeconds float64 `json:"duration_seconds"`
}

type solutionDTO struct {
	Operations map[string]opSolutionDTO `json:"operations"`
}

func (s *Solution) ToJSON() ([]byte, error) {
	ops := make(map[string]opSolutionDTO, len(s.OperationMap))
	for opID, opSol := range s.OperationMap {
		ops[strconv.Itoa(int(opID))] = opSolutionDTO{
			MachineID:       int(opSol.MachineID),
			OffsetSeconds:   opSol.Period.Offset.Seconds(),
			DurationSeconds: opSol.Period.Duration.Seconds(),
		}
	}
	return json.Marshal(solutionDTO{Operations: ops})
}

func SolutionFromJSON(data []byte) (Solution, error) {
	var dto solutionDTO
	if err := json.Unmarshal(data, &dto); err != nil {
		return Solution{}, err
	}
	opMap := make(map[OpID]OpSolution, len(dto.Operations))
	for rawID, opDTO := range dto.Operations {
		idInt, err := strconv.Atoi(rawID)
		if err != nil {
			return Solution{}, fmt.Errorf("invalid operation id %q in solution: %w", rawID, err)
		}
		opMap[OpID(idInt)] = OpSolution{
			MachineID: MachineID(opDTO.MachineID),
			Period: Period{
				Offset:   time.Duration(opDTO.OffsetSeconds * float64(time.Second)),
				Duration: time.Duration(opDTO.DurationSeconds * float64(time.Second)),
			},
		}
	}
	return Solution{OperationMap: opMap}, nil
}
