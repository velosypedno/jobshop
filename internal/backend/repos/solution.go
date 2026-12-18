package repos

import (
	"context"
	"database/sql"
	"encoding/json"
	"time"

	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/pkg/dag/core"
)

type SolutionObjectives struct {
	MakespanSeconds float64 `json:"makespan_seconds"`
	MakespanDisplay string  `json:"makespan_display"`
	Utilization     float64 `json:"utilization"`
}

type SolutionRecord struct {
	ID         uuid.UUID
	RunID      uuid.UUID
	CreatedAt  time.Time
	Objectives SolutionObjectives
	Schedule   json.RawMessage
}

type SolutionRepo struct {
	db *sql.DB
}

func NewSolutionRepo(db *sql.DB) *SolutionRepo {
	return &SolutionRepo{db: db}
}

func (r *SolutionRepo) Create(
	ctx context.Context,
	runID uuid.UUID,
	objectives SolutionObjectives,
	solution core.Solution,
) (uuid.UUID, error) {
	id := uuid.New()
	createdAt := time.Now()

	objBytes, err := json.Marshal(objectives)
	if err != nil {
		return uuid.Nil, err
	}
	scheduleBytes, err := solution.ToJSON()
	if err != nil {
		return uuid.Nil, err
	}

	query := `
		INSERT INTO solutions (id, run_id, created_at, objectives, schedule)
		VALUES ($1, $2, $3, $4, $5)
	`
	if _, err := r.db.ExecContext(ctx, query, id, runID, createdAt, objBytes, scheduleBytes); err != nil {
		return uuid.Nil, err
	}
	return id, nil
}

func scanSolution(scanner interface{ Scan(dest ...any) error }) (SolutionRecord, error) {
	var rec SolutionRecord
	var objBytes []byte
	var scheduleBytes []byte

	if err := scanner.Scan(&rec.ID, &rec.RunID, &rec.CreatedAt, &objBytes, &scheduleBytes); err != nil {
		return SolutionRecord{}, err
	}
	if err := json.Unmarshal(objBytes, &rec.Objectives); err != nil {
		return SolutionRecord{}, err
	}
	rec.Schedule = json.RawMessage(scheduleBytes)
	return rec, nil
}

func (r *SolutionRepo) GetByID(ctx context.Context, id uuid.UUID) (SolutionRecord, error) {
	query := `
		SELECT id, run_id, created_at, objectives, schedule
		FROM solutions
		WHERE id = $1
	`
	return scanSolution(r.db.QueryRowContext(ctx, query, id))
}

func (r *SolutionRepo) ListByRunID(ctx context.Context, runID uuid.UUID) ([]SolutionRecord, error) {
	query := `
		SELECT id, run_id, created_at, objectives, schedule
		FROM solutions
		WHERE run_id = $1
		ORDER BY created_at ASC
	`
	rows, err := r.db.QueryContext(ctx, query, runID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var records []SolutionRecord
	for rows.Next() {
		rec, err := scanSolution(rows)
		if err != nil {
			return nil, err
		}
		records = append(records, rec)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return records, nil
}
