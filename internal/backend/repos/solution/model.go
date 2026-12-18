package solution

import (
	"encoding/json"
	"time"

	"github.com/google/uuid"
)

type Objectives struct {
	MakespanSeconds float64 `json:"makespan_seconds"`
	MakespanDisplay string  `json:"makespan_display"`
	Utilization     float64 `json:"utilization"`
}

type Record struct {
	ID         uuid.UUID
	RunID      uuid.UUID
	CreatedAt  time.Time
	Objectives Objectives
	Schedule   json.RawMessage
}
