package core

import (
	"cmp"
	"slices"
)

type Constraints struct {
	Hard HardConstraints
	Soft SoftConstraints
}

func (c Constraints) IsEmpty() bool {
	return c.Hard.IsEmpty()
}

type HardConstraints struct {
	MachineDowntime MachineDowntime
}

func (h HardConstraints) IsEmpty() bool {
	return h.MachineDowntime.IsEmpty()
}

type SoftConstraints struct{}

// MachineDowntime holds normalized, non-overlapping, non-adjacent downtime
// windows indexed by MachineID.
//
// Invariants enforced by NewMachineDowntime:
//   - Every Period has Offset >= 0 and Duration > 0.
//   - Periods for each machine are sorted by Offset ascending.
//   - Duplicate, nested, overlapping, and touching (a.End() == b.Offset) windows are merged.
//   - Machines with no downtime windows are omitted.
type MachineDowntime struct {
	windows map[MachineID][]Period
}

func NewMachineDowntime(raw map[MachineID][]Period) (MachineDowntime, error) {
	if len(raw) == 0 {
		return MachineDowntime{}, nil
	}

	machineIDs := make([]MachineID, 0, len(raw))
	for id := range raw {
		machineIDs = append(machineIDs, id)
	}
	slices.Sort(machineIDs)

	var cErr ConstraintsError
	normalized := make(map[MachineID][]Period)

	for _, id := range machineIDs {
		periods := raw[id]
		if len(periods) == 0 {
			continue
		}

		valid := make([]Period, 0, len(periods))
		for idx, p := range periods {
			pErr := DowntimePeriodError{
				MachineID: id,
				Index:     idx,
				Offset:    p.Offset,
				Duration:  p.Duration,
			}
			if p.Offset < 0 {
				pErr.InvalidOffset = true
			}
			if p.Duration <= 0 {
				pErr.InvalidDuration = true
			}
			if pErr.HasErrors() {
				cErr.DowntimePeriodErrors = append(cErr.DowntimePeriodErrors, pErr)
				continue
			}
			valid = append(valid, p)
		}

		if len(valid) == 0 {
			continue
		}

		normalized[id] = mergePeriods(valid)
	}

	if cErr.HasErrors() {
		return MachineDowntime{}, &cErr
	}

	if len(normalized) == 0 {
		return MachineDowntime{}, nil
	}

	return MachineDowntime{windows: normalized}, nil
}

func mergePeriods(periods []Period) []Period {
	sorted := slices.Clone(periods)
	slices.SortFunc(sorted, func(a, b Period) int {
		if c := cmp.Compare(a.Offset, b.Offset); c != 0 {
			return c
		}
		return cmp.Compare(a.End(), b.End())
	})

	merged := make([]Period, 0, len(sorted))
	for _, p := range sorted {
		if len(merged) == 0 {
			merged = append(merged, p)
			continue
		}
		last := &merged[len(merged)-1]
		if p.Offset <= last.End() {
			if p.End() > last.End() {
				last.Duration = p.End() - last.Offset
			}
			continue
		}
		merged = append(merged, p)
	}

	return merged
}

func (d MachineDowntime) IsEmpty() bool {
	return len(d.windows) == 0
}

func (d MachineDowntime) MachineIDs() []MachineID {
	if len(d.windows) == 0 {
		return nil
	}
	ids := make([]MachineID, 0, len(d.windows))
	for id := range d.windows {
		ids = append(ids, id)
	}
	slices.Sort(ids)
	return ids
}

func (d MachineDowntime) ForMachine(id MachineID) []Period {
	if len(d.windows) == 0 {
		return nil
	}
	periods := d.windows[id]
	if len(periods) == 0 {
		return nil
	}
	return slices.Clone(periods)
}

func (d MachineDowntime) All() map[MachineID][]Period {
	if len(d.windows) == 0 {
		return nil
	}
	out := make(map[MachineID][]Period, len(d.windows))
	for id, periods := range d.windows {
		out[id] = slices.Clone(periods)
	}
	return out
}

func (p *Problem) WithConstraints(c Constraints) (*Problem, error) {
	if !c.Hard.MachineDowntime.IsEmpty() {
		knownMachines := make(map[MachineID]struct{}, len(p.Machines))
		for _, m := range p.Machines {
			knownMachines[m.ID] = struct{}{}
		}

		var unknown []MachineID
		for _, id := range c.Hard.MachineDowntime.MachineIDs() {
			if _, ok := knownMachines[id]; !ok {
				unknown = append(unknown, id)
			}
		}
		if len(unknown) > 0 {
			return nil, &ConstraintsError{UnknownMachineIDs: unknown}
		}
	}

	cp := *p
	cp.Constraints = c
	return &cp, nil
}
