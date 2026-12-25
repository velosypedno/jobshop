package codec

import (
	"bytes"
	"encoding/json"
	"fmt"
	"strconv"
	"strings"
	"time"

	"github.com/velosypedno/jobshop/pkg/dag/core"
)

type constraintsDTO struct {
	Hard *hardConstraintsDTO `json:"hard,omitempty"`
	Soft *softConstraintsDTO `json:"soft,omitempty"`
}

type hardConstraintsDTO struct {
	MachineDowntime map[string][]downtimePeriodDTO `json:"machine_downtime,omitempty"`
}

type softConstraintsDTO struct{}

type downtimePeriodDTO struct {
	Offset          string   `json:"offset"`
	Duration        string   `json:"duration"`
	OffsetSeconds   *float64 `json:"offset_seconds,omitempty"`
	DurationSeconds *float64 `json:"duration_seconds,omitempty"`
}

func toConstraintsDTO(c core.Constraints) *constraintsDTO {
	if c.IsEmpty() {
		return nil
	}
	dto := &constraintsDTO{}
	if !c.Hard.MachineDowntime.IsEmpty() {
		all := c.Hard.MachineDowntime.All()
		dtMap := make(map[string][]downtimePeriodDTO, len(all))
		for _, id := range c.Hard.MachineDowntime.MachineIDs() {
			periods := all[id]
			list := make([]downtimePeriodDTO, len(periods))
			for i, p := range periods {
				offSec := p.Offset.Seconds()
				durSec := p.Duration.Seconds()
				list[i] = downtimePeriodDTO{
					Offset:          p.Offset.String(),
					Duration:        p.Duration.String(),
					OffsetSeconds:   &offSec,
					DurationSeconds: &durSec,
				}
			}
			dtMap[strconv.Itoa(int(id))] = list
		}
		dto.Hard = &hardConstraintsDTO{
			MachineDowntime: dtMap,
		}
	}
	return dto
}

func fromConstraintsDTO(dto *constraintsDTO) (core.Constraints, error) {
	if dto == nil {
		return core.Constraints{}, nil
	}

	var hard core.HardConstraints
	if dto.Hard != nil && len(dto.Hard.MachineDowntime) > 0 {
		raw := make(map[core.MachineID][]core.Period, len(dto.Hard.MachineDowntime))
		for rawID, periodDTOs := range dto.Hard.MachineDowntime {
			idInt, err := strconv.Atoi(strings.TrimSpace(rawID))
			if err != nil {
				return core.Constraints{}, fmt.Errorf("invalid machine_id %q in machine_downtime: %w", rawID, err)
			}
			periods := make([]core.Period, len(periodDTOs))
			for i, pDTO := range periodDTOs {
				offset, err := parseDurationOrSeconds(pDTO.Offset, pDTO.OffsetSeconds, "offset")
				if err != nil {
					return core.Constraints{}, fmt.Errorf("machine %d downtime[%d]: %w", idInt, i, err)
				}
				duration, err := parseDurationOrSeconds(pDTO.Duration, pDTO.DurationSeconds, "duration")
				if err != nil {
					return core.Constraints{}, fmt.Errorf("machine %d downtime[%d]: %w", idInt, i, err)
				}
				periods[i] = core.Period{
					Offset:   offset,
					Duration: duration,
				}
			}
			raw[core.MachineID(idInt)] = periods
		}

		dt, err := core.NewMachineDowntime(raw)
		if err != nil {
			return core.Constraints{}, err
		}
		hard.MachineDowntime = dt
	}

	return core.Constraints{
		Hard: hard,
		Soft: core.SoftConstraints{},
	}, nil
}

func parseDurationOrSeconds(rawStr string, rawSec *float64, field string) (time.Duration, error) {
	trimmed := strings.TrimSpace(rawStr)
	if trimmed != "" {
		d, err := time.ParseDuration(trimmed)
		if err != nil {
			return 0, fmt.Errorf("invalid %s %q: %w", field, trimmed, err)
		}
		return d, nil
	}
	if rawSec != nil {
		return time.Duration(*rawSec * float64(time.Second)), nil
	}
	return 0, nil
}

func EncodeConstraints(c core.Constraints) ([]byte, error) {
	dto := toConstraintsDTO(c)
	if dto == nil {
		return []byte("{}"), nil
	}
	return json.Marshal(dto)
}

func DecodeConstraints(data []byte) (core.Constraints, error) {
	trimmed := bytes.TrimSpace(data)
	if len(trimmed) == 0 || bytes.Equal(trimmed, []byte("null")) {
		return core.Constraints{}, nil
	}
	var dto constraintsDTO
	if err := json.Unmarshal(trimmed, &dto); err != nil {
		return core.Constraints{}, err
	}
	return fromConstraintsDTO(&dto)
}
