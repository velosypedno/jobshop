package repos

import (
	"context"
	"database/sql"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
)

type BatchStatus string

const (
	BatchStatusPending             BatchStatus = "pending"
	BatchStatusRunning             BatchStatus = "running"
	BatchStatusCompleted           BatchStatus = "completed"
	BatchStatusCompletedWithErrors BatchStatus = "completed_with_errors"
	BatchStatusFailed              BatchStatus = "failed"
)

type BatchRunCounts struct {
	Total     int `json:"total"`
	Pending   int `json:"pending"`
	Running   int `json:"running"`
	Completed int `json:"completed"`
	Failed    int `json:"failed"`
}

func ComputeBatchStatus(c BatchRunCounts) BatchStatus {
	if c.Total == 0 {
		return BatchStatusCompleted
	}
	if c.Running > 0 || (c.Pending > 0 && (c.Completed > 0 || c.Failed > 0)) {
		return BatchStatusRunning
	}
	if c.Pending == c.Total {
		return BatchStatusPending
	}
	if c.Failed == c.Total {
		return BatchStatusFailed
	}
	if c.Failed > 0 {
		return BatchStatusCompletedWithErrors
	}
	return BatchStatusCompleted
}

type BatchRecord struct {
	ID          uuid.UUID
	CreatedAt   time.Time
	Name        string
	Description *string
	RunsPerPair int
	Counts      BatchRunCounts
	Status      BatchStatus
}

type BatchFilter struct {
	Query  string
	Limit  int
	Offset int
}

type BatchRepo struct {
	db *sql.DB
}

func NewBatchRepo(db *sql.DB) *BatchRepo {
	return &BatchRepo{db: db}
}

func (r *BatchRepo) Create(ctx context.Context, name string, description *string, runsPerPair int) (uuid.UUID, error) {
	id := uuid.New()
	createdAt := time.Now()
	if runsPerPair < 1 {
		runsPerPair = 1
	}

	var descVal any
	if description != nil {
		descVal = *description
	}

	query := `
		INSERT INTO batches (id, created_at, name, description, runs_per_pair)
		VALUES ($1, $2, $3, $4, $5)
	`
	if _, err := r.db.ExecContext(ctx, query, id, createdAt, name, descVal, runsPerPair); err != nil {
		return uuid.Nil, err
	}
	return id, nil
}

func (r *BatchRepo) GetByID(ctx context.Context, id uuid.UUID) (BatchRecord, error) {
	query := `
		SELECT
			b.id,
			b.created_at,
			b.name,
			b.description,
			b.runs_per_pair,
			COUNT(r.id) AS total_runs,
			COUNT(r.id) FILTER (WHERE r.status = 'pending') AS pending_runs,
			COUNT(r.id) FILTER (WHERE r.status = 'running') AS running_runs,
			COUNT(r.id) FILTER (WHERE r.status = 'completed') AS completed_runs,
			COUNT(r.id) FILTER (WHERE r.status = 'failed') AS failed_runs
		FROM batches b
		LEFT JOIN runs r ON r.batch_id = b.id
		WHERE b.id = $1
		GROUP BY b.id
	`

	var rec BatchRecord
	var descNull sql.NullString

	err := r.db.QueryRowContext(ctx, query, id).Scan(
		&rec.ID,
		&rec.CreatedAt,
		&rec.Name,
		&descNull,
		&rec.RunsPerPair,
		&rec.Counts.Total,
		&rec.Counts.Pending,
		&rec.Counts.Running,
		&rec.Counts.Completed,
		&rec.Counts.Failed,
	)
	if err != nil {
		return BatchRecord{}, err
	}
	if descNull.Valid {
		rec.Description = &descNull.String
	}
	rec.Status = ComputeBatchStatus(rec.Counts)
	return rec, nil
}

func (r *BatchRepo) List(ctx context.Context, filter BatchFilter) ([]BatchRecord, int, error) {
	limit, offset := NormalizePagination(filter.Limit, filter.Offset)

	var args []any
	whereClause := ""
	argIdx := 1

	if q := strings.TrimSpace(filter.Query); q != "" {
		whereClause = fmt.Sprintf(`
			WHERE b.name ILIKE $%d
			   OR COALESCE(b.description, '') ILIKE $%d
			   OR b.id::text ILIKE $%d
		`, argIdx, argIdx, argIdx)
		args = append(args, "%"+q+"%")
		argIdx++
	}

	var total int
	countQuery := fmt.Sprintf("SELECT COUNT(*) FROM batches b %s", whereClause)
	if err := r.db.QueryRowContext(ctx, countQuery, args...).Scan(&total); err != nil {
		return nil, 0, err
	}

	query := fmt.Sprintf(`
		SELECT
			b.id,
			b.created_at,
			b.name,
			b.description,
			b.runs_per_pair,
			COUNT(r.id) AS total_runs,
			COUNT(r.id) FILTER (WHERE r.status = 'pending') AS pending_runs,
			COUNT(r.id) FILTER (WHERE r.status = 'running') AS running_runs,
			COUNT(r.id) FILTER (WHERE r.status = 'completed') AS completed_runs,
			COUNT(r.id) FILTER (WHERE r.status = 'failed') AS failed_runs
		FROM batches b
		LEFT JOIN runs r ON r.batch_id = b.id
		%s
		GROUP BY b.id
		ORDER BY b.created_at DESC
		LIMIT $%d OFFSET $%d
	`, whereClause, argIdx, argIdx+1)
	args = append(args, limit, offset)

	rows, err := r.db.QueryContext(ctx, query, args...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	var records []BatchRecord
	for rows.Next() {
		var rec BatchRecord
		var descNull sql.NullString
		if err := rows.Scan(
			&rec.ID,
			&rec.CreatedAt,
			&rec.Name,
			&descNull,
			&rec.RunsPerPair,
			&rec.Counts.Total,
			&rec.Counts.Pending,
			&rec.Counts.Running,
			&rec.Counts.Completed,
			&rec.Counts.Failed,
		); err != nil {
			return nil, 0, err
		}
		if descNull.Valid {
			rec.Description = &descNull.String
		}
		rec.Status = ComputeBatchStatus(rec.Counts)
		records = append(records, rec)
	}
	if err := rows.Err(); err != nil {
		return nil, 0, err
	}

	return records, total, nil
}

func (r *BatchRepo) UpdateMetadata(ctx context.Context, id uuid.UUID, name string, description *string) error {
	query := `UPDATE batches SET name = $1, description = $2 WHERE id = $3`
	var descVal any
	if description != nil {
		descVal = *description
	}
	res, err := r.db.ExecContext(ctx, query, name, descVal, id)
	if err != nil {
		return err
	}
	affected, err := res.RowsAffected()
	if err != nil {
		return err
	}
	if affected == 0 {
		return sql.ErrNoRows
	}
	return nil
}

func (r *BatchRepo) Delete(ctx context.Context, id uuid.UUID) error {
	_, err := r.db.ExecContext(ctx, `DELETE FROM batches WHERE id = $1`, id)
	return err
}
