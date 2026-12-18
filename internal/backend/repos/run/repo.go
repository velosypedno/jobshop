package run

import (
	"context"
	"database/sql"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/repos"
)

type Repo struct {
	db *sql.DB
}

func New(db *sql.DB) *Repo {
	return &Repo{db: db}
}

func (r *Repo) Create(ctx context.Context, spec CreateSpec) (uuid.UUID, error) {
	ids, err := r.CreateMany(ctx, []CreateSpec{spec})
	if err != nil {
		return uuid.Nil, err
	}
	return ids[0], nil
}

func (r *Repo) CreateMany(ctx context.Context, specs []CreateSpec) ([]uuid.UUID, error) {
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
		if _, err := stmt.ExecContext(ctx, id, batchVal, spec.ProblemID, spec.SolverID, string(StatusPending), now); err != nil {
			return nil, err
		}
		ids = append(ids, id)
	}

	if err := tx.Commit(); err != nil {
		return nil, err
	}
	return ids, nil
}

func (r *Repo) GetByID(ctx context.Context, id uuid.UUID) (Record, error) {
	query := `
		SELECT id, batch_id, problem_id, solver_id, status, created_at, started_at, finished_at, runtime_ms, error_message
		FROM runs
		WHERE id = $1
	`
	row, err := scanRow(r.db.QueryRowContext(ctx, query, id))
	if err != nil {
		return Record{}, err
	}
	return row.toRecord(), nil
}

func (r *Repo) List(ctx context.Context, filter Filter) ([]Record, int, error) {
	limit, offset := repos.NormalizePagination(filter.Limit, filter.Offset)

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

	var records []Record
	for rows.Next() {
		row, err := scanRow(rows)
		if err != nil {
			return nil, 0, err
		}
		records = append(records, row.toRecord())
	}
	if err := rows.Err(); err != nil {
		return nil, 0, err
	}
	return records, total, nil
}

// MarkRunning atomically transitions a run from pending -> running.
// Returns true if this caller claimed the run, or false if it was already claimed or deleted.
func (r *Repo) MarkRunning(ctx context.Context, id uuid.UUID, startedAt time.Time) (bool, error) {
	res, err := r.db.ExecContext(
		ctx,
		`UPDATE runs SET status = $1, started_at = $2, error_message = NULL WHERE id = $3 AND status = $4`,
		string(StatusRunning),
		startedAt,
		id,
		string(StatusPending),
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

func (r *Repo) MarkCompleted(ctx context.Context, id uuid.UUID, finishedAt time.Time, runtimeMs int64) error {
	_, err := r.db.ExecContext(
		ctx,
		`UPDATE runs SET status = $1, finished_at = $2, runtime_ms = $3 WHERE id = $4`,
		string(StatusCompleted),
		finishedAt,
		runtimeMs,
		id,
	)
	return err
}

func (r *Repo) MarkFailed(ctx context.Context, id uuid.UUID, finishedAt time.Time, errMsg string) error {
	_, err := r.db.ExecContext(
		ctx,
		`UPDATE runs SET status = $1, finished_at = $2, error_message = $3 WHERE id = $4`,
		string(StatusFailed),
		finishedAt,
		errMsg,
		id,
	)
	return err
}

func (r *Repo) FailByStatus(ctx context.Context, status Status, finishedAt time.Time, reason string) (int64, error) {
	res, err := r.db.ExecContext(
		ctx,
		`UPDATE runs SET status = $1, finished_at = $2, error_message = $3 WHERE status = $4`,
		string(StatusFailed),
		finishedAt,
		reason,
		string(status),
	)
	if err != nil {
		return 0, err
	}
	return res.RowsAffected()
}

func (r *Repo) ListIDsByStatus(ctx context.Context, status Status) ([]uuid.UUID, error) {
	rows, err := r.db.QueryContext(
		ctx,
		`SELECT id FROM runs WHERE status = $1 ORDER BY created_at ASC`,
		string(status),
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var ids []uuid.UUID
	for rows.Next() {
		var id uuid.UUID
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		ids = append(ids, id)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return ids, nil
}

func (r *Repo) Delete(ctx context.Context, id uuid.UUID) error {
	_, err := r.db.ExecContext(ctx, `DELETE FROM runs WHERE id = $1`, id)
	return err
}
