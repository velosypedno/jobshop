package solution

import (
	"encoding/json"
	"time"

	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/domain"
	"github.com/velosypedno/jobshop/pkg/dag/core"
)

type dbRow struct {
	id              uuid.UUID
	runID           uuid.UUID
	createdAt       time.Time
	makespanSeconds float64
	utilization     float64
	schedule        []byte
	telemetry       []byte
	solverFamily    string
	solverSubtype   string
	solverVersion   string
}

func scanRow(scanner interface{ Scan(dest ...any) error }) (dbRow, error) {
	var r dbRow
	err := scanner.Scan(
		&r.id,
		&r.runID,
		&r.createdAt,
		&r.makespanSeconds,
		&r.utilization,
		&r.schedule,
		&r.telemetry,
		&r.solverFamily,
		&r.solverSubtype,
		&r.solverVersion,
	)
	return r, err
}

func (r dbRow) toDomain() (domain.Solution, error) {
	meta := core.SolverMeta{
		Family:  core.SolverFamily(r.solverFamily),
		Subtype: r.solverSubtype,
		Version: r.solverVersion,
	}
	tel, err := decodeTelemetry(meta, r.telemetry)
	if err != nil {
		return domain.Solution{}, err
	}

	return domain.Solution{
		ID:        r.id,
		RunID:     r.runID,
		CreatedAt: r.createdAt,
		Objectives: domain.SolutionObjectives{
			MakespanSeconds: r.makespanSeconds,
			Utilization:     r.utilization,
		},
		Schedule:  json.RawMessage(r.schedule),
		Telemetry: tel,
	}, nil
}
