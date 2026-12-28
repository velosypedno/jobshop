package codec

import (
	"cmp"
	"encoding/json"
	"fmt"
	"io"
	"slices"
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

type processingOptionDTO struct {
	MachineType    int    `json:"machine_type"`
	ProcessingTime string `json:"processing_time"`
}

type operationTemplateDTO struct {
	ID                int                   `json:"id"`
	Name              string                `json:"name"`
	ProcessingOptions []processingOptionDTO `json:"processing_options,omitempty"`

	// legacy dag-v1 fields
	MachineType    *int    `json:"machine_type,omitempty"`
	ProcessingTime *string `json:"processing_time,omitempty"`
}

func encodeProcessingOptions(modes []core.ProcessingOption) []processingOptionDTO {
	out := make([]processingOptionDTO, len(modes))
	for i, m := range modes {
		out[i] = processingOptionDTO{
			MachineType:    int(m.MachineType),
			ProcessingTime: m.ProcessingTime.String(),
		}
	}
	return out
}

func decodeProcessingOptions(
	opName string,
	options []processingOptionDTO,
	legacyMachineType *int,
	legacyProcessingTime *string,
	strictV2 bool,
) ([]core.ProcessingOption, error) {
	hasNew := options != nil
	hasLegacy := legacyMachineType != nil || legacyProcessingTime != nil

	if strictV2 && hasLegacy {
		return nil, fmt.Errorf("operation '%s': legacy fields 'machine_type'/'processing_time' are not allowed for new configurations; use 'processing_options'", opName)
	}
	if hasNew && hasLegacy {
		return nil, fmt.Errorf("operation '%s': cannot mix 'processing_options' with legacy 'machine_type'/'processing_time'", opName)
	}

	if hasNew {
		modes := make([]core.ProcessingOption, len(options))
		for i, opt := range options {
			dur, err := time.ParseDuration(opt.ProcessingTime)
			if err != nil {
				return nil, fmt.Errorf("operation '%s' processing_options[%d]: invalid duration format '%s' (example: '60m', '1h5s')", opName, i, opt.ProcessingTime)
			}
			modes[i] = core.ProcessingOption{
				MachineType:    core.MachineType(opt.MachineType),
				ProcessingTime: dur,
			}
		}
		return modes, nil
	}

	if hasLegacy {
		if legacyMachineType == nil || legacyProcessingTime == nil {
			return nil, fmt.Errorf("operation '%s': legacy format requires both 'machine_type' and 'processing_time'", opName)
		}
		dur, err := time.ParseDuration(*legacyProcessingTime)
		if err != nil {
			return nil, fmt.Errorf("operation '%s': invalid duration format '%s' (example: '60m', '1h5s')", opName, *legacyProcessingTime)
		}
		return []core.ProcessingOption{
			{
				MachineType:    core.MachineType(*legacyMachineType),
				ProcessingTime: dur,
			},
		}, nil
	}

	return nil, nil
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
		opIDs := make([]core.OpTemplateID, 0, len(jt.Ops))
		for id := range jt.Ops {
			opIDs = append(opIDs, id)
		}
		slices.SortFunc(opIDs, cmp.Compare)

		ops := make([]operationTemplateDTO, 0, len(jt.Ops))
		for _, id := range opIDs {
			op := jt.Ops[id]
			ops = append(ops, operationTemplateDTO{
				ID:                int(op.ID),
				Name:              op.Name,
				ProcessingOptions: encodeProcessingOptions(op.Modes),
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

func decodeFactoryConfig(data []byte, strictV2 bool) (core.FactoryConfig, error) {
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
				modes, err := decodeProcessingOptions(
					opDTO.Name,
					opDTO.ProcessingOptions,
					opDTO.MachineType,
					opDTO.ProcessingTime,
					strictV2,
				)
				if err != nil {
					return core.FactoryConfig{}, err
				}
				opID := core.OpTemplateID(opDTO.ID)
				ops[opID] = core.OpTemplate{
					ID:    opID,
					Name:  opDTO.Name,
					Modes: modes,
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

func DecodeFactoryConfig(data []byte) (core.FactoryConfig, error) {
	return decodeFactoryConfig(data, false)
}

func DecodeFactoryConfigReader(r io.Reader) (core.FactoryConfig, error) {
	data, err := io.ReadAll(r)
	if err != nil {
		return core.FactoryConfig{}, fmt.Errorf("failed to read config: %w", err)
	}
	return DecodeFactoryConfig(data)
}

func DecodeNewFactoryConfig(data []byte) (core.FactoryConfig, error) {
	return decodeFactoryConfig(data, true)
}

func DecodeNewFactoryConfigReader(r io.Reader) (core.FactoryConfig, error) {
	data, err := io.ReadAll(r)
	if err != nil {
		return core.FactoryConfig{}, fmt.Errorf("failed to read config: %w", err)
	}
	return DecodeNewFactoryConfig(data)
}
