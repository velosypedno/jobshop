package core

import (
	"fmt"
	"strings"
	"time"
)

type FactoryConfigError struct {
	EmptyMachineConfigs     bool
	EmptyJobTemplates       bool
	MachineConfigErrors     []MachineConfigError
	DuplicateJobTemplateIDs []DuplicateJobTemplateIDError
	JobTemplateErrors       []JobTemplateError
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
			if op.EmptyModes {
				opReasons = append(opReasons, "no processing options")
			}
			for _, dup := range op.DuplicateMachineTypes {
				opReasons = append(opReasons, fmt.Sprintf("duplicate machine type %d at mode indices %v", dup.MachineType, dup.Indices))
			}
			for _, me := range op.ModeErrors {
				var mReasons []string
				if me.InvalidProcessingTime {
					mReasons = append(mReasons, fmt.Sprintf("invalid processing time %s", me.ProcessingTime))
				}
				if me.MissingMachineType {
					mReasons = append(mReasons, fmt.Sprintf("missing machine type %d", me.MachineType))
				}
				opReasons = append(opReasons, fmt.Sprintf("mode[%d]: %s", me.Index, strings.Join(mReasons, ", ")))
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
	Index        int
	MachineType  MachineType
	Name         string
	Count        int
	EmptyName    bool
	InvalidCount bool
}

func (e MachineConfigError) HasErrors() bool {
	return e.EmptyName || e.InvalidCount
}

type DuplicateJobTemplateIDError struct {
	JobTemplateID JobTemplateID
	Indices       []int
}

type JobTemplateError struct {
	Index          int
	JobTemplateID  JobTemplateID
	Name           string
	EmptyName      bool
	EmptyOps       bool
	OpErrors       []OpTemplateError
	UnknownEdgeOps []UnknownEdgeOpError
	DuplicateEdges []DuplicateEdgeError
	Cycles         [][]OpTemplateID
}

func (e JobTemplateError) HasErrors() bool {
	return e.EmptyName ||
		e.EmptyOps ||
		len(e.OpErrors) > 0 ||
		len(e.UnknownEdgeOps) > 0 ||
		len(e.DuplicateEdges) > 0 ||
		len(e.Cycles) > 0
}

type DuplicateMachineTypeError struct {
	MachineType MachineType
	Indices     []int
}

type OpModeError struct {
	Index                 int
	MachineType           MachineType
	ProcessingTime        time.Duration
	InvalidProcessingTime bool
	MissingMachineType    bool
}

func (e OpModeError) HasErrors() bool {
	return e.InvalidProcessingTime || e.MissingMachineType
}

type OpTemplateError struct {
	MapKey                OpTemplateID
	OpID                  OpTemplateID
	Name                  string
	IDMismatch            bool
	EmptyName             bool
	EmptyModes            bool
	DuplicateMachineTypes []DuplicateMachineTypeError
	ModeErrors            []OpModeError
}

func (e OpTemplateError) HasErrors() bool {
	return e.IDMismatch ||
		e.EmptyName ||
		e.EmptyModes ||
		len(e.DuplicateMachineTypes) > 0 ||
		len(e.ModeErrors) > 0
}

type UnknownEdgeOpError struct {
	EdgeIndex   int
	From        OpTemplateID
	To          OpTemplateID
	MissingFrom bool
	MissingTo   bool
}

type DuplicateEdgeError struct {
	From        OpTemplateID
	To          OpTemplateID
	EdgeIndices []int
}

type OrderError struct {
	EmptyOrder              bool
	DuplicateJobTemplateIDs []DuplicateOrderJobTemplateError
	EntryErrors             []OrderEntryError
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
	JobTemplateID JobTemplateID
	Indices       []int
}

type OrderEntryError struct {
	Index              int
	JobTemplateID      JobTemplateID
	Amount             int
	UnknownJobTemplate bool
	InvalidAmount      bool
}

func (e OrderEntryError) HasErrors() bool {
	return e.UnknownJobTemplate || e.InvalidAmount
}

type DowntimePeriodError struct {
	MachineID       MachineID
	Index           int
	Offset          time.Duration
	Duration        time.Duration
	InvalidOffset   bool
	InvalidDuration bool
}

func (e DowntimePeriodError) HasErrors() bool {
	return e.InvalidOffset || e.InvalidDuration
}

type ConstraintsError struct {
	DowntimePeriodErrors []DowntimePeriodError
	UnknownMachineIDs    []MachineID
}

func (e *ConstraintsError) HasErrors() bool {
	return len(e.DowntimePeriodErrors) > 0 || len(e.UnknownMachineIDs) > 0
}

func (e *ConstraintsError) Error() string {
	var parts []string

	for _, pe := range e.DowntimePeriodErrors {
		var reasons []string
		if pe.InvalidOffset {
			reasons = append(reasons, fmt.Sprintf("invalid offset %s (must be >= 0)", pe.Offset))
		}
		if pe.InvalidDuration {
			reasons = append(reasons, fmt.Sprintf("invalid duration %s (must be > 0)", pe.Duration))
		}
		parts = append(parts, fmt.Sprintf("downtime[machine=%d, index=%d]: %s", pe.MachineID, pe.Index, strings.Join(reasons, ", ")))
	}

	if len(e.UnknownMachineIDs) > 0 {
		parts = append(parts, fmt.Sprintf("unknown machine ids %v", e.UnknownMachineIDs))
	}

	return fmt.Sprintf("constraints errors: %s", strings.Join(parts, "; "))
}
