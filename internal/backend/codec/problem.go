package codec

import (
	"encoding/json"
	"fmt"

	"github.com/velosypedno/jobshop/pkg/dag/core"
)

type problemDTO struct {
	Jobs        []jobDTO        `json:"jobs"`
	Machines    []machineDTO    `json:"machines"`
	Constraints *constraintsDTO `json:"constraints,omitempty"`
}

type jobDTO struct {
	ID   int                     `json:"id"`
	Name string                  `json:"name"`
	Ops  map[string]operationDTO `json:"ops"`
}

type operationDTO struct {
	ID                int                   `json:"id"`
	Name              string                `json:"name"`
	ProcessingOptions []processingOptionDTO `json:"processing_options,omitempty"`
	Predecessors      []int                 `json:"predecessors"`
	Successors        []int                 `json:"successors"`

	// Legacy dag-v1 fields (supported only during backward-compatible reads).
	MachineType    *int    `json:"machine_type,omitempty"`
	ProcessingTime *string `json:"processing_time,omitempty"`
}

type machineDTO struct {
	ID   int    `json:"id"`
	Type uint   `json:"type"`
	Name string `json:"name"`
}

func EncodeProblem(p core.Problem) ([]byte, error) {
	dto := problemDTO{
		Jobs:        make([]jobDTO, len(p.Jobs)),
		Machines:    make([]machineDTO, len(p.Machines)),
		Constraints: toConstraintsDTO(p.Constraints),
	}

	for i, job := range p.Jobs {
		opsMap := make(map[string]operationDTO, len(job.Ops))
		for opID, op := range job.Ops {
			preds := make([]int, len(op.Predecessors))
			for j, id := range op.Predecessors {
				preds[j] = int(id)
			}
			succs := make([]int, len(op.Successors))
			for j, id := range op.Successors {
				succs[j] = int(id)
			}
			opsMap[fmt.Sprintf("%d", opID)] = operationDTO{
				ID:                int(op.ID),
				Name:              op.Name,
				ProcessingOptions: encodeProcessingOptions(op.Modes),
				Predecessors:      preds,
				Successors:        succs,
			}
		}

		dto.Jobs[i] = jobDTO{
			ID:   int(job.ID),
			Name: job.Name,
			Ops:  opsMap,
		}
	}

	for i, m := range p.Machines {
		dto.Machines[i] = machineDTO{
			ID:   int(m.ID),
			Type: uint(m.Type),
			Name: m.Name,
		}
	}

	return json.Marshal(dto)
}

func DecodeProblem(data []byte) (core.Problem, error) {
	var dto problemDTO
	if err := json.Unmarshal(data, &dto); err != nil {
		return core.Problem{}, err
	}

	jobs := make([]*core.Job, len(dto.Jobs))
	for i, jDTO := range dto.Jobs {
		ops := make(map[core.OpID]*core.Operation, len(jDTO.Ops))
		for _, opDTO := range jDTO.Ops {
			modes, err := decodeProcessingOptions(
				opDTO.Name,
				opDTO.ProcessingOptions,
				opDTO.MachineType,
				opDTO.ProcessingTime,
				false,
			)
			if err != nil {
				return core.Problem{}, err
			}

			preds := make([]core.OpID, len(opDTO.Predecessors))
			for j, id := range opDTO.Predecessors {
				preds[j] = core.OpID(id)
			}

			succs := make([]core.OpID, len(opDTO.Successors))
			for j, id := range opDTO.Successors {
				succs[j] = core.OpID(id)
			}

			opID := core.OpID(opDTO.ID)
			ops[opID] = &core.Operation{
				ID:           opID,
				Name:         opDTO.Name,
				Modes:        modes,
				Predecessors: preds,
				Successors:   succs,
			}
		}

		jobs[i] = &core.Job{
			ID:   core.JobID(jDTO.ID),
			Name: jDTO.Name,
			Ops:  ops,
		}
	}

	machines := make([]*core.Machine, len(dto.Machines))
	for i, mDTO := range dto.Machines {
		m := core.NewMachine(core.MachineID(mDTO.ID), core.MachineType(mDTO.Type), mDTO.Name)
		machines[i] = &m
	}

	constraints, err := fromConstraintsDTO(dto.Constraints)
	if err != nil {
		return core.Problem{}, err
	}

	return core.Problem{
		Jobs:        jobs,
		Machines:    machines,
		Constraints: constraints,
	}, nil
}
