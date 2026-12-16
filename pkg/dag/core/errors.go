package core

import (
	"fmt"
	"strings"
	"time"
)

type FactoryConfigError struct {
	EmptyMachineConfigs     bool                          `json:"empty_machine_configs,omitempty"`
	EmptyJobTemplates       bool                          `json:"empty_job_templates,omitempty"`
	MachineConfigErrors     []MachineConfigError          `json:"machine_config_errors,omitempty"`
	DuplicateJobTemplateIDs []DuplicateJobTemplateIDError `json:"duplicate_job_template_ids,omitempty"`
	JobTemplateErrors       []JobTemplateError            `json:"job_template_errors,omitempty"`
}

func (e *FactoryConfigError) HasErrors() bool {
	return e.EmptyMachineConfigs ||
		e.EmptyJobTemplates ||
		len(e.MachineConfigErrors) > 0 ||
		len(e.DuplicateJobTemplateIDs) > 0 ||
		len(e.JobTemplateErrors) > 0
}

func (e *FactoryConfigError) Error() string {
	var parts []string

	if e.EmptyMachineConfigs {
		parts = append(parts, "machine configs list is empty")
	}
	if e.EmptyJobTemplates {
		parts = append(parts, "job templates list is empty")
	}
	for _, mc := range e.MachineConfigErrors {
		var reasons []string
		if mc.EmptyName {
			reasons = append(reasons, "empty name")
		}
		if mc.InvalidCount {
			reasons = append(reasons, fmt.Sprintf("invalid count %d", mc.Count))
		}
		parts = append(parts, fmt.Sprintf("machine[%d] (type=%d, name=%q): %s", mc.Index, mc.MachineType, mc.Name, strings.Join(reasons, ", ")))
	}
	for _, dup := range e.DuplicateJobTemplateIDs {
		parts = append(parts, fmt.Sprintf("duplicate job template id %d at indices %v", dup.JobTemplateID, dup.Indices))
	}
	for _, jt := range e.JobTemplateErrors {
		var jtParts []string
		if jt.EmptyName {
			jtParts = append(jtParts, "empty name")
		}
		if jt.EmptyOps {
			jtParts = append(jtParts, "no operations")
		}
		for _, op := range jt.OpErrors {
			var opReasons []string
			if op.IDMismatch {
				opReasons = append(opReasons, fmt.Sprintf("map key %d != op id %d", op.MapKey, op.OpID))
			}
			if op.EmptyName {
				opReasons = append(opReasons, "empty name")
			}
			if op.InvalidProcessingTime {
				opReasons = append(opReasons, fmt.Sprintf("invalid processing time %s", op.ProcessingTime))
			}
			if op.MissingMachineType != nil {
				opReasons = append(opReasons, fmt.Sprintf("missing machine type %d", *op.MissingMachineType))
			}
			jtParts = append(jtParts, fmt.Sprintf("op[key=%d, id=%d]: %s", op.MapKey, op.OpID, strings.Join(opReasons, ", ")))
		}
		for _, ue := range jt.UnknownEdgeOps {
			var missing []string
			if ue.MissingFrom {
				missing = append(missing, fmt.Sprintf("from=%d", ue.From))
			}
			if ue.MissingTo {
				missing = append(missing, fmt.Sprintf("to=%d", ue.To))
			}
			jtParts = append(jtParts, fmt.Sprintf("edge[%d] (%d->%d) references unknown op(s): %s", ue.EdgeIndex, ue.From, ue.To, strings.Join(missing, ", ")))
		}
		for _, de := range jt.DuplicateEdges {
			jtParts = append(jtParts, fmt.Sprintf("duplicate edge (%d->%d) at indices %v", de.From, de.To, de.EdgeIndices))
		}
		if len(jt.Cycles) > 0 {
			jtParts = append(jtParts, fmt.Sprintf("cyclic SCCs: %v", jt.Cycles))
		}
		parts = append(parts, fmt.Sprintf("job_template[%d] (id=%d, name=%q): %s", jt.Index, jt.JobTemplateID, jt.Name, strings.Join(jtParts, "; ")))
	}

	return fmt.Sprintf("factory config errors: %s", strings.Join(parts, "; "))
}

type MachineConfigError struct {
	Index        int         `json:"index"`
	MachineType  MachineType `json:"machine_type"`
	Name         string      `json:"name"`
	Count        int         `json:"count"`
	EmptyName    bool        `json:"empty_name,omitempty"`
	InvalidCount bool        `json:"invalid_count,omitempty"`
}

func (e MachineConfigError) HasErrors() bool {
	return e.EmptyName || e.InvalidCount
}

type DuplicateJobTemplateIDError struct {
	JobTemplateID JobTemplateID `json:"job_template_id"`
	Indices       []int         `json:"indices"`
}

type JobTemplateError struct {
	Index          int                  `json:"index"`
	JobTemplateID  JobTemplateID        `json:"job_template_id"`
	Name           string               `json:"name"`
	EmptyName      bool                 `json:"empty_name,omitempty"`
	EmptyOps       bool                 `json:"empty_ops,omitempty"`
	OpErrors       []OpTemplateError    `json:"op_errors,omitempty"`
	UnknownEdgeOps []UnknownEdgeOpError `json:"unknown_edge_ops,omitempty"`
	DuplicateEdges []DuplicateEdgeError `json:"duplicate_edges,omitempty"`
	Cycles         [][]OpTemplateID     `json:"cycles,omitempty"`
}

func (e JobTemplateError) HasErrors() bool {
	return e.EmptyName ||
		e.EmptyOps ||
		len(e.OpErrors) > 0 ||
		len(e.UnknownEdgeOps) > 0 ||
		len(e.DuplicateEdges) > 0 ||
		len(e.Cycles) > 0
}

type OpTemplateError struct {
	MapKey                OpTemplateID  `json:"map_key"`
	OpID                  OpTemplateID  `json:"op_id"`
	Name                  string        `json:"name"`
	IDMismatch            bool          `json:"id_mismatch,omitempty"`
	EmptyName             bool          `json:"empty_name,omitempty"`
	InvalidProcessingTime bool          `json:"invalid_processing_time,omitempty"`
	ProcessingTime        time.Duration `json:"processing_time,omitempty"`
	MissingMachineType    *MachineType  `json:"missing_machine_type,omitempty"`
}

func (e OpTemplateError) HasErrors() bool {
	return e.IDMismatch ||
		e.EmptyName ||
		e.InvalidProcessingTime ||
		e.MissingMachineType != nil
}

type UnknownEdgeOpError struct {
	EdgeIndex   int          `json:"edge_index"`
	From        OpTemplateID `json:"from"`
	To          OpTemplateID `json:"to"`
	MissingFrom bool         `json:"missing_from,omitempty"`
	MissingTo   bool         `json:"missing_to,omitempty"`
}

type DuplicateEdgeError struct {
	From        OpTemplateID `json:"from"`
	To          OpTemplateID `json:"to"`
	EdgeIndices []int        `json:"edge_indices"`
}

// OrderError aggregates every structural and referential error discovered
// while parsing an Order in Manufactory.NewProblem.
type OrderError struct {
	EmptyOrder              bool                             `json:"empty_order,omitempty"`
	DuplicateJobTemplateIDs []DuplicateOrderJobTemplateError `json:"duplicate_job_template_ids,omitempty"`
	EntryErrors             []OrderEntryError                `json:"entry_errors,omitempty"`
}

func (e *OrderError) HasErrors() bool {
	return e.EmptyOrder ||
		len(e.DuplicateJobTemplateIDs) > 0 ||
		len(e.EntryErrors) > 0
}

func (e *OrderError) Error() string {
	var parts []string

	if e.EmptyOrder {
		parts = append(parts, "order is empty")
	}
	for _, dup := range e.DuplicateJobTemplateIDs {
		parts = append(parts, fmt.Sprintf("duplicate job template id %d at indices %v", dup.JobTemplateID, dup.Indices))
	}
	for _, entry := range e.EntryErrors {
		var reasons []string
		if entry.UnknownJobTemplate {
			reasons = append(reasons, fmt.Sprintf("unknown job template id %d", entry.JobTemplateID))
		}
		if entry.InvalidAmount {
			reasons = append(reasons, fmt.Sprintf("invalid amount %d", entry.Amount))
		}
		parts = append(parts, fmt.Sprintf("order[%d] (job_template_id=%d): %s", entry.Index, entry.JobTemplateID, strings.Join(reasons, ", ")))
	}

	return fmt.Sprintf("order errors: %s", strings.Join(parts, "; "))
}

type DuplicateOrderJobTemplateError struct {
	JobTemplateID JobTemplateID `json:"job_template_id"`
	Indices       []int         `json:"indices"`
}

type OrderEntryError struct {
	Index              int           `json:"index"`
	JobTemplateID      JobTemplateID `json:"job_template_id"`
	Amount             int           `json:"amount"`
	UnknownJobTemplate bool          `json:"unknown_job_template,omitempty"`
	InvalidAmount      bool          `json:"invalid_amount,omitempty"`
}

func (e OrderEntryError) HasErrors() bool {
	return e.UnknownJobTemplate || e.InvalidAmount
}
