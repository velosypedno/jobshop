package solution

import (
	"encoding/json"
	"time"

	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/domain"
)

type dbRow struct {
	id              uuid.UUID
	runID           uuid.UUID
	createdAt       time.Time
	makespanSeconds float64
	utilization     float64
	schedule        []byte
	telemetry       []byte
}

func scanRow(scanner interface{ Scan(dest ...any) error }) (dbRow, error) {
	var r dbRow
	err := scanner.Scan(&r.id, &r.runID, &r.createdAt, &r.makespanSeconds, &r.utilization, &r.schedule, &r.telemetry)
	return r, err
}

func (r dbRow) toDomain() domain.Solution {
	var tel json.RawMessage
	if len(r.telemetry) > 0 {
		tel = json.RawMessage(r.telemetry)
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
	}
}
