package factoryconfig

import (
	"encoding/json"
	"fmt"
	"io"
	"time"

	"github.com/velosypedno/jobshop/pkg/dag/core"
)

type factoryConfigPayload struct {
	Machines     []machineConfigDTO `json:"machines"`
	JobTemplates []jobTemplateDTO   `json:"job_templates"`
}

type machineConfigDTO struct {
	TypeID   int    `json:"type_id"`
	TypeName string `json:"type_name"`
	Count    int    `json:"count"`
}

type jobTemplateDTO struct {
	ID         int                    `json:"id"`
	Name       string                 `json:"name"`
	Operations []operationTemplateDTO `json:"operations"`
	Edges      []edgeDTO              `json:"edges"`
}

type edgeDTO struct {
	FromOpID int `json:"from_op_id"`
	ToOpID   int `json:"to_op_id"`
}

type operationTemplateDTO struct {
	ID             int    `json:"id"`
	Name           string `json:"name"`
	MachineType    int    `json:"machine_type"`
	ProcessingTime string `json:"processing_time"`
}

func parseFactoryConfig(r io.Reader) (core.FactoryConfig, error) {
	data, err := io.ReadAll(r)
	if err != nil {
		return core.FactoryConfig{}, fmt.Errorf("failed to read config: %w", err)
	}

	var payload factoryConfigPayload
	if err := json.Unmarshal(data, &payload); err != nil {
		return core.FactoryConfig{}, fmt.Errorf("failed to parse json: %w", err)
	}

	templates := make([]core.JobGraphTemplate, 0, len(payload.JobTemplates))
	for _, j := range payload.JobTemplates {
		ops, err := convertOperationTemplates(j.Operations)
		if err != nil {
			return core.FactoryConfig{}, err
		}

		edges := make([]core.OpTemplateDependencyEdge, len(j.Edges))
		for i, e := range j.Edges {
			edges[i] = core.OpTemplateDependencyEdge{
				From: core.OpTemplateID(e.FromOpID),
				To:   core.OpTemplateID(e.ToOpID),
			}
		}

		templates = append(templates, core.JobGraphTemplate{
			ID:    core.JobTemplateID(j.ID),
			Name:  j.Name,
			Ops:   ops,
			Edges: edges,
		})
	}

	machines := make([]core.MachineConfigEntry, 0, len(payload.Machines))
	for _, m := range payload.Machines {
		machines = append(machines, core.MachineConfigEntry{
			Type:  core.MachineType(m.TypeID),
			Name:  m.TypeName,
			Count: m.Count,
		})
	}

	return core.FactoryConfig{
		MachineConfigs: machines,
		JobTemplates:   templates,
	}, nil
}

func convertOperationTemplates(dtos []operationTemplateDTO) (map[core.OpTemplateID]core.OpTemplate, error) {
	if dtos == nil {
		return nil, nil
	}

	res := make(map[core.OpTemplateID]core.OpTemplate, len(dtos))
	for _, d := range dtos {
		duration, err := time.ParseDuration(d.ProcessingTime)
		if err != nil {
			return nil, fmt.Errorf("operation '%s': invalid duration format '%s' (example: '60m', '1h5s')", d.Name, d.ProcessingTime)
		}

		res[core.OpTemplateID(d.ID)] = core.OpTemplate{
			ID:             core.OpTemplateID(d.ID),
			Name:           d.Name,
			MachineType:    core.MachineType(d.MachineType),
			ProcessingTime: duration,
		}
	}
	return res, nil
}
