package domain

import (
	"encoding/json"
	"time"

	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/pkg/dag/core"
)

type SolutionObjectives struct {
	MakespanSeconds float64
	Utilization     float64
}

type Solution struct {
	ID         uuid.UUID
	RunID      uuid.UUID
	CreatedAt  time.Time
	Objectives SolutionObjectives
	Schedule   json.RawMessage
	Telemetry  core.Telemetry
}
