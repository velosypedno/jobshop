package domain

import (
	"encoding/json"
	"time"

	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/pkg/dag/core"
)

type Solver struct {
	ID          uuid.UUID
	CreatedAt   time.Time
	Name        string
	Description *string
	Family      string
	Subtype     string
	Version     string
	Params      json.RawMessage
}

func (s Solver) Meta() core.SolverMeta {
	return core.SolverMeta{
		Family:  core.SolverFamily(s.Family),
		Subtype: s.Subtype,
		Version: s.Version,
	}
}

type SolverFilter struct {
	Query  string
	Family string
	Limit  int
	Offset int
}
