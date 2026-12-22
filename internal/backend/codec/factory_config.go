package codec

import (
	"encoding/json"
	"fmt"
	"io"
	"time"

	"github.com/velosypedno/jobshop/pkg/dag/core"
)

type factoryConfigDTO struct {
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

func EncodeFactoryConfig(fc core.FactoryConfig) ([]byte, error) {
	dto := factoryConfigDTO{
		Machines:     make([]machineConfigDTO, len(fc.MachineConfigs)),
		JobTemplates: make([]jobTemplateDTO, len(fc.JobTemplates)),
	}

	for i, m := range fc.MachineConfigs {
		dto.Machines[i] = machineConfigDTO{
			TypeID:   int(m.Type),
			TypeName: m.Name,
			Count:    m.Count,
		}
	}

	for i, jt := range fc.JobTemplates {
		ops := make([]operationTemplateDTO, 0, len(jt.Ops))
		for _, op := range jt.Ops {
			ops = append(ops, operationTemplateDTO{
				ID:             int(op.ID),
				Name:           op.Name,
				MachineType:    int(op.MachineType),
				ProcessingTime: op.ProcessingTime.String(),
			})
		}

		edges := make([]edgeDTO, len(jt.Edges))
		for j, e := range jt.Edges {
			edges[j] = edgeDTO{
				FromOpID: int(e.From),
				ToOpID:   int(e.To),
			}
		}

		dto.JobTemplates[i] = jobTemplateDTO{
			ID:         int(jt.ID),
			Name:       jt.Name,
			Operations: ops,
			Edges:      edges,
		}
	}

	return json.Marshal(dto)
}

func DecodeFactoryConfig(data []byte) (core.FactoryConfig, error) {
	var dto factoryConfigDTO
	if err := json.Unmarshal(data, &dto); err != nil {
		return core.FactoryConfig{}, fmt.Errorf("failed to parse json: %w", err)
	}

	machineConfigs := make([]core.MachineConfigEntry, len(dto.Machines))
	for i, m := range dto.Machines {
		machineConfigs[i] = core.MachineConfigEntry{
			Type:  core.MachineType(m.TypeID),
			Name:  m.TypeName,
			Count: m.Count,
		}
	}

	jobTemplates := make([]core.JobGraphTemplate, len(dto.JobTemplates))
	for i, jtDTO := range dto.JobTemplates {
		var ops map[core.OpTemplateID]core.OpTemplate
		if jtDTO.Operations != nil {
			ops = make(map[core.OpTemplateID]core.OpTemplate, len(jtDTO.Operations))
			for _, opDTO := range jtDTO.Operations {
				dur, err := time.ParseDuration(opDTO.ProcessingTime)
				if err != nil {
					return core.FactoryConfig{}, fmt.Errorf("operation '%s': invalid duration format '%s' (example: '60m', '1h5s')", opDTO.Name, opDTO.ProcessingTime)
				}
				opID := core.OpTemplateID(opDTO.ID)
				ops[opID] = core.OpTemplate{
					ID:             opID,
					Name:           opDTO.Name,
					MachineType:    core.MachineType(opDTO.MachineType),
					ProcessingTime: dur,
				}
			}
		}

		edges := make([]core.OpTemplateDependencyEdge, len(jtDTO.Edges))
		for j, eDTO := range jtDTO.Edges {
			edges[j] = core.OpTemplateDependencyEdge{
				From: core.OpTemplateID(eDTO.FromOpID),
				To:   core.OpTemplateID(eDTO.ToOpID),
			}
		}

		jobTemplates[i] = core.JobGraphTemplate{
			ID:    core.JobTemplateID(jtDTO.ID),
			Name:  jtDTO.Name,
			Ops:   ops,
			Edges: edges,
		}
	}

	return core.FactoryConfig{
		MachineConfigs: machineConfigs,
		JobTemplates:   jobTemplates,
	}, nil
}

func DecodeFactoryConfigReader(r io.Reader) (core.FactoryConfig, error) {
	data, err := io.ReadAll(r)
	if err != nil {
		return core.FactoryConfig{}, fmt.Errorf("failed to read config: %w", err)
	}
	return DecodeFactoryConfig(data)
}
