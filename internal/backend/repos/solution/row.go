package solution

import (
	"encoding/json"
	"time"

	"github.com/google/uuid"
)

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

func (r dbRow) toRecord() (Record, error) {
	var obj Objectives
	if err := json.Unmarshal(r.objectives, &obj); err != nil {
		return Record{}, err
	}
	return Record{
		ID:         r.id,
		RunID:      r.runID,
		CreatedAt:  r.createdAt,
		Objectives: obj,
		Schedule:   json.RawMessage(r.schedule),
	}, nil
}
