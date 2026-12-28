package codec

import (
	"encoding/json"
	"time"

	"github.com/velosypedno/jobshop/pkg/dag/core"
)

type FactoryConfigErrorDTO struct {
	EmptyMachineConfigs     bool                             `json:"empty_machine_configs,omitempty"`
	EmptyJobTemplates       bool                             `json:"empty_job_templates,omitempty"`
	MachineConfigErrors     []MachineConfigErrorDTO          `json:"machine_config_errors,omitempty"`
	DuplicateJobTemplateIDs []DuplicateJobTemplateIDErrorDTO `json:"duplicate_job_template_ids,omitempty"`
	JobTemplateErrors       []JobTemplateErrorDTO            `json:"job_template_errors,omitempty"`
}

type MachineConfigErrorDTO struct {
	Index        int              `json:"index"`
	MachineType  core.MachineType `json:"machine_type"`
	Name         string           `json:"name"`
	Count        int              `json:"count"`
	EmptyName    bool             `json:"empty_name,omitempty"`
	InvalidCount bool             `json:"invalid_count,omitempty"`
}

type DuplicateJobTemplateIDErrorDTO struct {
	JobTemplateID core.JobTemplateID `json:"job_template_id"`
	Indices       []int              `json:"indices"`
}

type JobTemplateErrorDTO struct {
	Index          int                     `json:"index"`
	JobTemplateID  core.JobTemplateID      `json:"job_template_id"`
	Name           string                  `json:"name"`
	EmptyName      bool                    `json:"empty_name,omitempty"`
	EmptyOps       bool                    `json:"empty_ops,omitempty"`
	OpErrors       []OpTemplateErrorDTO    `json:"op_errors,omitempty"`
	UnknownEdgeOps []UnknownEdgeOpErrorDTO `json:"unknown_edge_ops,omitempty"`
	DuplicateEdges []DuplicateEdgeErrorDTO `json:"duplicate_edges,omitempty"`
	Cycles         [][]core.OpTemplateID   `json:"cycles,omitempty"`
}

type DuplicateMachineTypeErrorDTO struct {
	MachineType core.MachineType `json:"machine_type"`
	Indices     []int            `json:"indices"`
}

type OpModeErrorDTO struct {
	Index                 int              `json:"index"`
	MachineType           core.MachineType `json:"machine_type"`
	ProcessingTime        time.Duration    `json:"processing_time"`
	InvalidProcessingTime bool             `json:"invalid_processing_time,omitempty"`
	MissingMachineType    bool             `json:"missing_machine_type,omitempty"`
}

type OpTemplateErrorDTO struct {
	MapKey                core.OpTemplateID              `json:"map_key"`
	OpID                  core.OpTemplateID              `json:"op_id"`
	Name                  string                         `json:"name"`
	IDMismatch            bool                           `json:"id_mismatch,omitempty"`
	EmptyName             bool                           `json:"empty_name,omitempty"`
	EmptyModes            bool                           `json:"empty_modes,omitempty"`
	DuplicateMachineTypes []DuplicateMachineTypeErrorDTO `json:"duplicate_machine_types,omitempty"`
	ModeErrors            []OpModeErrorDTO               `json:"mode_errors,omitempty"`

	// Legacy dag-v1 error fields (read-only upcast for previously stored invalid configs).
	InvalidProcessingTime bool              `json:"invalid_processing_time,omitempty"`
	ProcessingTime        time.Duration     `json:"processing_time,omitempty"`
	MissingMachineType    *core.MachineType `json:"missing_machine_type,omitempty"`
}

type UnknownEdgeOpErrorDTO struct {
	EdgeIndex   int               `json:"edge_index"`
	From        core.OpTemplateID `json:"from"`
	To          core.OpTemplateID `json:"to"`
	MissingFrom bool              `json:"missing_from,omitempty"`
	MissingTo   bool              `json:"missing_to,omitempty"`
}

type DuplicateEdgeErrorDTO struct {
	From        core.OpTemplateID `json:"from"`
	To          core.OpTemplateID `json:"to"`
	EdgeIndices []int             `json:"edge_indices"`
}

type OrderErrorDTO struct {
	EmptyOrder              bool                                `json:"empty_order,omitempty"`
	DuplicateJobTemplateIDs []DuplicateOrderJobTemplateErrorDTO `json:"duplicate_job_template_ids,omitempty"`
	EntryErrors             []OrderEntryErrorDTO                `json:"entry_errors,omitempty"`
}

type DuplicateOrderJobTemplateErrorDTO struct {
	JobTemplateID core.JobTemplateID `json:"job_template_id"`
	Indices       []int              `json:"indices"`
}

type OrderEntryErrorDTO struct {
	Index              int                `json:"index"`
	JobTemplateID      core.JobTemplateID `json:"job_template_id"`
	Amount             int                `json:"amount"`
	UnknownJobTemplate bool               `json:"unknown_job_template,omitempty"`
	InvalidAmount      bool               `json:"invalid_amount,omitempty"`
}

type DowntimePeriodErrorDTO struct {
	MachineID       core.MachineID `json:"machine_id"`
	Index           int            `json:"index"`
	Offset          string         `json:"offset"`
	Duration        string         `json:"duration"`
	InvalidOffset   bool           `json:"invalid_offset,omitempty"`
	InvalidDuration bool           `json:"invalid_duration,omitempty"`
}

type ConstraintsErrorDTO struct {
	DowntimePeriodErrors []DowntimePeriodErrorDTO `json:"downtime_period_errors,omitempty"`
	UnknownMachineIDs    []core.MachineID         `json:"unknown_machine_ids,omitempty"`
}

func ToFactoryConfigErrorDTO(err *core.FactoryConfigError) *FactoryConfigErrorDTO {
	if err == nil {
		return nil
	}
	dto := &FactoryConfigErrorDTO{
		EmptyMachineConfigs: err.EmptyMachineConfigs,
		EmptyJobTemplates:   err.EmptyJobTemplates,
	}
	if len(err.MachineConfigErrors) > 0 {
		dto.MachineConfigErrors = make([]MachineConfigErrorDTO, len(err.MachineConfigErrors))
		for i, m := range err.MachineConfigErrors {
			dto.MachineConfigErrors[i] = MachineConfigErrorDTO{
				Index:        m.Index,
				MachineType:  m.MachineType,
				Name:         m.Name,
				Count:        m.Count,
				EmptyName:    m.EmptyName,
				InvalidCount: m.InvalidCount,
			}
		}
	}
	if len(err.DuplicateJobTemplateIDs) > 0 {
		dto.DuplicateJobTemplateIDs = make([]DuplicateJobTemplateIDErrorDTO, len(err.DuplicateJobTemplateIDs))
		for i, d := range err.DuplicateJobTemplateIDs {
			dto.DuplicateJobTemplateIDs[i] = DuplicateJobTemplateIDErrorDTO{
				JobTemplateID: d.JobTemplateID,
				Indices:       d.Indices,
			}
		}
	}
	if len(err.JobTemplateErrors) > 0 {
		dto.JobTemplateErrors = make([]JobTemplateErrorDTO, len(err.JobTemplateErrors))
		for i, jt := range err.JobTemplateErrors {
			jtDTO := JobTemplateErrorDTO{
				Index:         jt.Index,
				JobTemplateID: jt.JobTemplateID,
				Name:          jt.Name,
				EmptyName:     jt.EmptyName,
				EmptyOps:      jt.EmptyOps,
				Cycles:        jt.Cycles,
			}
			if len(jt.OpErrors) > 0 {
				jtDTO.OpErrors = make([]OpTemplateErrorDTO, len(jt.OpErrors))
				for j, op := range jt.OpErrors {
					opDTO := OpTemplateErrorDTO{
						MapKey:     op.MapKey,
						OpID:       op.OpID,
						Name:       op.Name,
						IDMismatch: op.IDMismatch,
						EmptyName:  op.EmptyName,
						EmptyModes: op.EmptyModes,
					}
					if len(op.DuplicateMachineTypes) > 0 {
						opDTO.DuplicateMachineTypes = make([]DuplicateMachineTypeErrorDTO, len(op.DuplicateMachineTypes))
						for k, dup := range op.DuplicateMachineTypes {
							opDTO.DuplicateMachineTypes[k] = DuplicateMachineTypeErrorDTO{
								MachineType: dup.MachineType,
								Indices:     dup.Indices,
							}
						}
					}
					if len(op.ModeErrors) > 0 {
						opDTO.ModeErrors = make([]OpModeErrorDTO, len(op.ModeErrors))
						for k, me := range op.ModeErrors {
							opDTO.ModeErrors[k] = OpModeErrorDTO{
								Index:                 me.Index,
								MachineType:           me.MachineType,
								ProcessingTime:        me.ProcessingTime,
								InvalidProcessingTime: me.InvalidProcessingTime,
								MissingMachineType:    me.MissingMachineType,
							}
						}
					}
					jtDTO.OpErrors[j] = opDTO
				}
			}
			if len(jt.UnknownEdgeOps) > 0 {
				jtDTO.UnknownEdgeOps = make([]UnknownEdgeOpErrorDTO, len(jt.UnknownEdgeOps))
				for j, ue := range jt.UnknownEdgeOps {
					jtDTO.UnknownEdgeOps[j] = UnknownEdgeOpErrorDTO{
						EdgeIndex:   ue.EdgeIndex,
						From:        ue.From,
						To:          ue.To,
						MissingFrom: ue.MissingFrom,
						MissingTo:   ue.MissingTo,
					}
				}
			}
			if len(jt.DuplicateEdges) > 0 {
				jtDTO.DuplicateEdges = make([]DuplicateEdgeErrorDTO, len(jt.DuplicateEdges))
				for j, de := range jt.DuplicateEdges {
					jtDTO.DuplicateEdges[j] = DuplicateEdgeErrorDTO{
						From:        de.From,
						To:          de.To,
						EdgeIndices: de.EdgeIndices,
					}
				}
			}
			dto.JobTemplateErrors[i] = jtDTO
		}
	}
	return dto
}

func FromFactoryConfigErrorDTO(dto *FactoryConfigErrorDTO) *core.FactoryConfigError {
	if dto == nil {
		return nil
	}
	out := &core.FactoryConfigError{
		EmptyMachineConfigs: dto.EmptyMachineConfigs,
		EmptyJobTemplates:   dto.EmptyJobTemplates,
	}
	if len(dto.MachineConfigErrors) > 0 {
		out.MachineConfigErrors = make([]core.MachineConfigError, len(dto.MachineConfigErrors))
		for i, m := range dto.MachineConfigErrors {
			out.MachineConfigErrors[i] = core.MachineConfigError{
				Index:        m.Index,
				MachineType:  m.MachineType,
				Name:         m.Name,
				Count:        m.Count,
				EmptyName:    m.EmptyName,
				InvalidCount: m.InvalidCount,
			}
		}
	}
	if len(dto.DuplicateJobTemplateIDs) > 0 {
		out.DuplicateJobTemplateIDs = make([]core.DuplicateJobTemplateIDError, len(dto.DuplicateJobTemplateIDs))
		for i, d := range dto.DuplicateJobTemplateIDs {
			out.DuplicateJobTemplateIDs[i] = core.DuplicateJobTemplateIDError{
				JobTemplateID: d.JobTemplateID,
				Indices:       d.Indices,
			}
		}
	}
	if len(dto.JobTemplateErrors) > 0 {
		out.JobTemplateErrors = make([]core.JobTemplateError, len(dto.JobTemplateErrors))
		for i, jt := range dto.JobTemplateErrors {
			jtOut := core.JobTemplateError{
				Index:         jt.Index,
				JobTemplateID: jt.JobTemplateID,
				Name:          jt.Name,
				EmptyName:     jt.EmptyName,
				EmptyOps:      jt.EmptyOps,
				Cycles:        jt.Cycles,
			}
			if len(jt.OpErrors) > 0 {
				jtOut.OpErrors = make([]core.OpTemplateError, len(jt.OpErrors))
				for j, op := range jt.OpErrors {
					opOut := core.OpTemplateError{
						MapKey:     op.MapKey,
						OpID:       op.OpID,
						Name:       op.Name,
						IDMismatch: op.IDMismatch,
						EmptyName:  op.EmptyName,
						EmptyModes: op.EmptyModes,
					}
					if len(op.DuplicateMachineTypes) > 0 {
						opOut.DuplicateMachineTypes = make([]core.DuplicateMachineTypeError, len(op.DuplicateMachineTypes))
						for k, dup := range op.DuplicateMachineTypes {
							opOut.DuplicateMachineTypes[k] = core.DuplicateMachineTypeError{
								MachineType: dup.MachineType,
								Indices:     dup.Indices,
							}
						}
					}
					if len(op.ModeErrors) > 0 {
						opOut.ModeErrors = make([]core.OpModeError, len(op.ModeErrors))
						for k, me := range op.ModeErrors {
							opOut.ModeErrors[k] = core.OpModeError{
								Index:                 me.Index,
								MachineType:           me.MachineType,
								ProcessingTime:        me.ProcessingTime,
								InvalidProcessingTime: me.InvalidProcessingTime,
								MissingMachineType:    me.MissingMachineType,
							}
						}
					} else if op.InvalidProcessingTime || op.MissingMachineType != nil {
						var mt core.MachineType
						if op.MissingMachineType != nil {
							mt = *op.MissingMachineType
						}
						opOut.ModeErrors = []core.OpModeError{
							{
								Index:                 0,
								MachineType:           mt,
								ProcessingTime:        op.ProcessingTime,
								InvalidProcessingTime: op.InvalidProcessingTime,
								MissingMachineType:    op.MissingMachineType != nil,
							},
						}
					}
					jtOut.OpErrors[j] = opOut
				}
			}
			if len(jt.UnknownEdgeOps) > 0 {
				jtOut.UnknownEdgeOps = make([]core.UnknownEdgeOpError, len(jt.UnknownEdgeOps))
				for j, ue := range jt.UnknownEdgeOps {
					jtOut.UnknownEdgeOps[j] = core.UnknownEdgeOpError{
						EdgeIndex:   ue.EdgeIndex,
						From:        ue.From,
						To:          ue.To,
						MissingFrom: ue.MissingFrom,
						MissingTo:   ue.MissingTo,
					}
				}
			}
			if len(jt.DuplicateEdges) > 0 {
				jtOut.DuplicateEdges = make([]core.DuplicateEdgeError, len(jt.DuplicateEdges))
				for j, de := range jt.DuplicateEdges {
					jtOut.DuplicateEdges[j] = core.DuplicateEdgeError{
						From:        de.From,
						To:          de.To,
						EdgeIndices: de.EdgeIndices,
					}
				}
			}
			out.JobTemplateErrors[i] = jtOut
		}
	}
	return out
}

func EncodeFactoryConfigError(err *core.FactoryConfigError) ([]byte, error) {
	if err == nil {
		return nil, nil
	}
	return json.Marshal(ToFactoryConfigErrorDTO(err))
}

func DecodeFactoryConfigError(data []byte) (*core.FactoryConfigError, error) {
	if len(data) == 0 {
		return nil, nil
	}
	var dto FactoryConfigErrorDTO
	if err := json.Unmarshal(data, &dto); err != nil {
		return nil, err
	}
	return FromFactoryConfigErrorDTO(&dto), nil
}

func ToOrderErrorDTO(err *core.OrderError) *OrderErrorDTO {
	if err == nil {
		return nil
	}
	dto := &OrderErrorDTO{
		EmptyOrder: err.EmptyOrder,
	}
	if len(err.DuplicateJobTemplateIDs) > 0 {
		dto.DuplicateJobTemplateIDs = make([]DuplicateOrderJobTemplateErrorDTO, len(err.DuplicateJobTemplateIDs))
		for i, d := range err.DuplicateJobTemplateIDs {
			dto.DuplicateJobTemplateIDs[i] = DuplicateOrderJobTemplateErrorDTO{
				JobTemplateID: d.JobTemplateID,
				Indices:       d.Indices,
			}
		}
	}
	if len(err.EntryErrors) > 0 {
		dto.EntryErrors = make([]OrderEntryErrorDTO, len(err.EntryErrors))
		for i, e := range err.EntryErrors {
			dto.EntryErrors[i] = OrderEntryErrorDTO{
				Index:              e.Index,
				JobTemplateID:      e.JobTemplateID,
				Amount:             e.Amount,
				UnknownJobTemplate: e.UnknownJobTemplate,
				InvalidAmount:      e.InvalidAmount,
			}
		}
	}
	return dto
}

func ToConstraintsErrorDTO(err *core.ConstraintsError) *ConstraintsErrorDTO {
	if err == nil {
		return nil
	}
	dto := &ConstraintsErrorDTO{}
	if len(err.DowntimePeriodErrors) > 0 {
		dto.DowntimePeriodErrors = make([]DowntimePeriodErrorDTO, len(err.DowntimePeriodErrors))
		for i, pe := range err.DowntimePeriodErrors {
			dto.DowntimePeriodErrors[i] = DowntimePeriodErrorDTO{
				MachineID:       pe.MachineID,
				Index:           pe.Index,
				Offset:          pe.Offset.String(),
				Duration:        pe.Duration.String(),
				InvalidOffset:   pe.InvalidOffset,
				InvalidDuration: pe.InvalidDuration,
			}
		}
	}
	if len(err.UnknownMachineIDs) > 0 {
		dto.UnknownMachineIDs = append([]core.MachineID(nil), err.UnknownMachineIDs...)
	}
	return dto
}
