package solution

import (
	"encoding/json"
	"time"

	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/domain"
)

type objectivesJSON struct {
	MakespanSeconds float64 `json:"makespan_seconds"`
	Utilization     float64 `json:"utilization"`
}

func marshalObjectives(obj domain.SolutionObjectives) ([]byte, error) {
	return json.Marshal(objectivesJSON{
		MakespanSeconds: obj.MakespanSeconds,
		Utilization:     obj.Utilization,
	})
}

type dbRow struct {
	id         uuid.UUID
	runID      uuid.UUID
	createdAt  time.Time
	objectives []byte
	schedule   []byte
}

func scanRow(scanner interface{ Scan(dest ...any) error }) (dbRow, error) {
	var r dbRow
	err := scanner.Scan(&r.id, &r.runID, &r.createdAt, &r.objectives, &r.schedule)
	return r, err
}

func (r dbRow) toDomain() (domain.Solution, error) {
	var obj objectivesJSON
	if err := json.Unmarshal(r.objectives, &obj); err != nil {
		return domain.Solution{}, err
	}
	return domain.Solution{
		ID:        r.id,
		RunID:     r.runID,
		CreatedAt: r.createdAt,
		Objectives: domain.SolutionObjectives{
			MakespanSeconds: obj.MakespanSeconds,
			Utilization:     obj.Utilization,
		},
		Schedule: json.RawMessage(r.schedule),
	}, nil
}
