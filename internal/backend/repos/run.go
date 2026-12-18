package repos

import (
	"context"
	"database/sql"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
)

type RunStatus string

const (
	RunStatusPending   RunStatus = "pending"
	RunStatusRunning   RunStatus = "running"
	RunStatusCompleted RunStatus = "completed"
	RunStatusFailed    RunStatus = "failed"
)

func (s RunStatus) IsValid() bool {
	switch s {
	case RunStatusPending, RunStatusRunning, RunStatusCompleted, RunStatusFailed:
		return true
	default:
		return false
	}
}

type RunRecord struct {
	ID           uuid.UUID
	BatchID      *uuid.UUID
	ProblemID    uuid.UUID
	SolverID     uuid.UUID
	Status       RunStatus
	CreatedAt    time.Time
	StartedAt    *time.Time
	FinishedAt   *time.Time
	RuntimeMs    *int64
	ErrorMessage *string
}

type CreateRunSpec struct {
	BatchID   *uuid.UUID
	ProblemID uuid.UUID
	SolverID  uuid.UUID
}

type RunFilter struct {
	BatchID   *uuid.UUID
	ProblemID *uuid.UUID
	SolverID  *uuid.UUID
	Status    string
	Limit     int
	Offset    int
}

type RunRepo struct {
	db *sql.DB
}

func NewRunRepo(db *sql.DB) *RunRepo {
	return &RunRepo{db: db}
}

func (r *RunRepo) Create(ctx context.Context, spec CreateRunSpec) (uuid.UUID, error) {
	ids, err := r.CreateMany(ctx, []CreateRunSpec{spec})
	if err != nil {
		return uuid.Nil, err
	}
	return ids[0], nil
}

func (r *RunRepo) CreateMany(ctx context.Context, specs []CreateRunSpec) ([]uuid.UUID, error) {
	if len(specs) == 0 {
		return []uuid.UUID{}, nil
	}

	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()

	stmt, err := tx.PrepareContext(ctx, `
		INSERT INTO runs (id, batch_id, problem_id, solver_id, status, created_at)
		VALUES ($1, $2, $3, $4, $5, $6)
	`)
	if err != nil {
		return nil, err
	}
	defer stmt.Close()

	ids := make([]uuid.UUID, 0, len(specs))
	now := time.Now()
	for _, spec := range specs {
		id := uuid.New()
		var batchVal any
		if spec.BatchID != nil {
			batchVal = *spec.BatchID
		}
		if _, err := stmt.ExecContext(ctx, id, batchVal, spec.ProblemID, spec.SolverID, string(RunStatusPending), now); err != nil {
			return nil, err
		}
		ids = append(ids, id)
	}

	if err := tx.Commit(); err != nil {
		return nil, err
	}
	return ids, nil
}

func scanRun(scanner interface{ Scan(dest ...any) error }) (RunRecord, error) {
	var rec RunRecord
	var batchNull uuid.NullUUID
	var statusStr string
	var startedNull sql.NullTime
	var finishedNull sql.NullTime
	var runtimeNull sql.NullInt64
	var errMsgNull sql.NullString

	if err := scanner.Scan(
		&rec.ID,
		&batchNull,
		&rec.ProblemID,
		&rec.SolverID,
		&statusStr,
		&rec.CreatedAt,
		&startedNull,
		&finishedNull,
		&runtimeNull,
		&errMsgNull,
	); err != nil {
		return RunRecord{}, err
	}

	if batchNull.Valid {
		bid := batchNull.UUID
		rec.BatchID = &bid
	}
	rec.Status = RunStatus(statusStr)
	if startedNull.Valid {
		t := startedNull.Time
		rec.StartedAt = &t
	}
	if finishedNull.Valid {
		t := finishedNull.Time
		rec.FinishedAt = &t
	}
	if runtimeNull.Valid {
		ms := runtimeNull.Int64
		rec.RuntimeMs = &ms
	}
	if errMsgNull.Valid {
		msg := errMsgNull.String
		rec.ErrorMessage = &msg
	}

	return rec, nil
}

func (r *RunRepo) GetByID(ctx context.Context, id uuid.UUID) (RunRecord, error) {
	query := `
		SELECT id, batch_id, problem_id, solver_id, status, created_at, started_at, finished_at, runtime_ms, error_message
		FROM runs
		WHERE id = $1
	`
	return scanRun(r.db.QueryRowContext(ctx, query, id))
}

func (r *RunRepo) List(ctx context.Context, filter RunFilter) ([]RunRecord, int, error) {
	limit, offset := NormalizePagination(filter.Limit, filter.Offset)

	var conditions []string
	var args []any
	argIdx := 1

	if filter.BatchID != nil {
		conditions = append(conditions, fmt.Sprintf("batch_id = $%d", argIdx))
		args = append(args, *filter.BatchID)
		argIdx++
	}
	if filter.ProblemID != nil {
		conditions = append(conditions, fmt.Sprintf("problem_id = $%d", argIdx))
		args = append(args, *filter.ProblemID)
		argIdx++
	}
	if filter.SolverID != nil {
		conditions = append(conditions, fmt.Sprintf("solver_id = $%d", argIdx))
		args = append(args, *filter.SolverID)
		argIdx++
	}
	if s := strings.TrimSpace(filter.Status); s != "" {
		conditions = append(conditions, fmt.Sprintf("status = $%d", argIdx))
		args = append(args, s)
		argIdx++
	}

	whereClause := ""
	if len(conditions) > 0 {
		whereClause = "WHERE " + strings.Join(conditions, " AND ")
	}

	var total int
	countQuery := fmt.Sprintf("SELECT COUNT(*) FROM runs %s", whereClause)
	if err := r.db.QueryRowContext(ctx, countQuery, args...).Scan(&total); err != nil {
		return nil, 0, err
	}

	query := fmt.Sprintf(`
		SELECT id, batch_id, problem_id, solver_id, status, created_at, started_at, finished_at, runtime_ms, error_message
		FROM runs
		%s
		ORDER BY created_at DESC, id ASC
		LIMIT $%d OFFSET $%d
	`, whereClause, argIdx, argIdx+1)
	args = append(args, limit, offset)

	rows, err := r.db.QueryContext(ctx, query, args...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	var records []RunRecord
	for rows.Next() {
		rec, err := scanRun(rows)
		if err != nil {
			return nil, 0, err
		}
		records = append(records, rec)
	}
	if err := rows.Err(); err != nil {
		return nil, 0, err
	}
	return records, total, nil
}

func (r *RunRepo) MarkRunning(ctx context.Context, id uuid.UUID, startedAt time.Time) (bool, error) {
	res, err := r.db.ExecContext(
		ctx,
		`UPDATE runs SET status = $1, started_at = $2, error_message = NULL WHERE id = $3 AND status = $4`,
		string(RunStatusRunning),
		startedAt,
		id,
		string(RunStatusPending),
	)
	if err != nil {
		return false, err
	}
	affected, err := res.RowsAffected()
	if err != nil {
		return false, err
	}
	return affected == 1, nil
}

func (r *RunRepo) MarkCompleted(ctx context.Context, id uuid.UUID, finishedAt time.Time, runtimeMs int64) error {
	_, err := r.db.ExecContext(
		ctx,
		`UPDATE runs SET status = $1, finished_at = $2, runtime_ms = $3 WHERE id = $4`,
		string(RunStatusCompleted),
		finishedAt,
		runtimeMs,
		id,
	)
	return err
}

func (r *RunRepo) MarkFailed(ctx context.Context, id uuid.UUID, finishedAt time.Time, errMsg string) error {
	_, err := r.db.ExecContext(
		ctx,
		`UPDATE runs SET status = $1, finished_at = $2, error_message = $3 WHERE id = $4`,
		string(RunStatusFailed),
		finishedAt,
		errMsg,
		id,
	)
	return err
}

func (r *RunRepo) RecoverOnStartup(ctx context.Context) ([]uuid.UUID, int64, error) {
	now := time.Now()
	res, err := r.db.ExecContext(
		ctx,
		`UPDATE runs SET status = $1, finished_at = $2, error_message = $3 WHERE status = $4`,
		string(RunStatusFailed),
		now,
		"run interrupted by server restart",
		string(RunStatusRunning),
	)
	if err != nil {
		return nil, 0, err
	}
	failedCount, _ := res.RowsAffected()

	rows, err := r.db.QueryContext(
		ctx,
		`SELECT id FROM runs WHERE status = $1 ORDER BY created_at ASC`,
		string(RunStatusPending),
	)
	if err != nil {
		return nil, failedCount, err
	}
	defer rows.Close()

	var pendingIDs []uuid.UUID
	for rows.Next() {
		var id uuid.UUID
		if err := rows.Scan(&id); err != nil {
			return nil, failedCount, err
		}
		pendingIDs = append(pendingIDs, id)
	}
	if err := rows.Err(); err != nil {
		return nil, failedCount, err
	}
	return pendingIDs, failedCount, nil
}

func (r *RunRepo) Delete(ctx context.Context, id uuid.UUID) error {
	_, err := r.db.ExecContext(ctx, `DELETE FROM runs WHERE id = $1`, id)
	return err
}
