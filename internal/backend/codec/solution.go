package codec

import (
	"encoding/json"
	"fmt"
	"strconv"
	"time"

	"github.com/velosypedno/jobshop/pkg/dag/core"
)

type opSolutionDTO struct {
	MachineID       int     `json:"machine_id"`
	OffsetSeconds   float64 `json:"offset_seconds"`
	DurationSeconds float64 `json:"duration_seconds"`
}

type solutionDTO struct {
	Operations map[string]opSolutionDTO `json:"operations"`
}

func EncodeSolution(s core.Solution) ([]byte, error) {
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

func DecodeSolution(data []byte) (core.Solution, error) {
	var dto solutionDTO
	if err := json.Unmarshal(data, &dto); err != nil {
		return core.Solution{}, err
	}
	opMap := make(map[core.OpID]core.OpSolution, len(dto.Operations))
	for rawID, opDTO := range dto.Operations {
		idInt, err := strconv.Atoi(rawID)
		if err != nil {
			return core.Solution{}, fmt.Errorf("invalid operation id %q in solution: %w", rawID, err)
		}
		opMap[core.OpID(idInt)] = core.OpSolution{
			MachineID: core.MachineID(opDTO.MachineID),
			Period: core.Period{
				Offset:   time.Duration(opDTO.OffsetSeconds * float64(time.Second)),
				Duration: time.Duration(opDTO.DurationSeconds * float64(time.Second)),
			},
		}
	}
	return core.Solution{OperationMap: opMap}, nil
}
