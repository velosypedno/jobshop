package run

import (
	"context"
	"database/sql"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/domain"
)

type Repo struct {
	db *sql.DB
}

func New(db *sql.DB) *Repo {
	return &Repo{db: db}
}

func (r *Repo) Create(ctx context.Context, spec domain.CreateRunSpec) (uuid.UUID, error) {
	ids, err := r.CreateMany(ctx, []domain.CreateRunSpec{spec})
	if err != nil {
		return uuid.Nil, err
	}
	return ids[0], nil
}

func (r *Repo) CreateMany(ctx context.Context, specs []domain.CreateRunSpec) ([]uuid.UUID, error) {
	if len(specs) == 0 {
		return []uuid.UUID{}, nil
	}

	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()

	stmt, err := tx.PrepareContext(ctx, `
		INSERT INTO runs (id, run_set_id, run_index, status, created_at)
		VALUES ($1, $2, $3, $4, $5)
	`)
	if err != nil {
		return nil, err
	}
	defer stmt.Close()

	ids := make([]uuid.UUID, 0, len(specs))
	now := time.Now()
	for _, spec := range specs {
		id := uuid.New()
		runIdx := spec.RunIndex
		if runIdx < 1 {
			runIdx = 1
		}
		if _, err := stmt.ExecContext(ctx, id, spec.RunSetID, runIdx, string(domain.RunStatusPending), now); err != nil {
			return nil, err
		}
		ids = append(ids, id)
	}

	if err := tx.Commit(); err != nil {
		return nil, err
	}
	return ids, nil
}

const runSelectColumns = `
	r.id,
	r.run_set_id,
	r.run_index,
	rs.batch_id,
	rs.problem_id,
	rs.solver_id,
	r.status,
	r.created_at,
	r.started_at,
	r.finished_at,
	r.runtime_ms,
	r.error_message,
	s.id AS solution_id,
	s.makespan_seconds,
	s.utilization
`

func (r *Repo) GetByID(ctx context.Context, id uuid.UUID) (domain.Run, error) {
	query := fmt.Sprintf(`
		SELECT %s
		FROM runs r
		JOIN run_sets rs ON rs.id = r.run_set_id
		LEFT JOIN solutions s ON s.run_id = r.id
		WHERE r.id = $1
	`, runSelectColumns)

	row, err := scanRow(r.db.QueryRowContext(ctx, query, id))
	if err != nil {
		return domain.Run{}, err
	}
	return row.toDomain(), nil
}

func (r *Repo) List(ctx context.Context, filter domain.RunFilter) ([]domain.Run, int, error) {
	limit, offset := domain.NormalizePagination(filter.Limit, filter.Offset)

	var conditions []string
	var args []any
	argIdx := 1

	if filter.RunSetID != nil {
		conditions = append(conditions, fmt.Sprintf("r.run_set_id = $%d", argIdx))
		args = append(args, *filter.RunSetID)
		argIdx++
	}
	if filter.BatchID != nil {
		conditions = append(conditions, fmt.Sprintf("rs.batch_id = $%d", argIdx))
		args = append(args, *filter.BatchID)
		argIdx++
	}
	if filter.ProblemID != nil {
		conditions = append(conditions, fmt.Sprintf("rs.problem_id = $%d", argIdx))
		args = append(args, *filter.ProblemID)
		argIdx++
	}
	if filter.SolverID != nil {
		conditions = append(conditions, fmt.Sprintf("rs.solver_id = $%d", argIdx))
		args = append(args, *filter.SolverID)
		argIdx++
	}
	if s := strings.TrimSpace(filter.Status); s != "" {
		conditions = append(conditions, fmt.Sprintf("r.status = $%d", argIdx))
		args = append(args, s)
		argIdx++
	}

	whereClause := ""
	if len(conditions) > 0 {
		whereClause = "WHERE " + strings.Join(conditions, " AND ")
	}

	var total int
	countQuery := fmt.Sprintf(`
		SELECT COUNT(*)
		FROM runs r
		JOIN run_sets rs ON rs.id = r.run_set_id
		%s
	`, whereClause)
	if err := r.db.QueryRowContext(ctx, countQuery, args...).Scan(&total); err != nil {
		return nil, 0, err
	}

	orderBy := "r.created_at DESC, r.id ASC"
	if filter.RunSetID != nil {
		orderBy = "r.run_index ASC, r.created_at ASC"
	}

	query := fmt.Sprintf(`
		SELECT %s
		FROM runs r
		JOIN run_sets rs ON rs.id = r.run_set_id
		LEFT JOIN solutions s ON s.run_id = r.id
		%s
		ORDER BY %s
		LIMIT $%d OFFSET $%d
	`, runSelectColumns, whereClause, orderBy, argIdx, argIdx+1)
	args = append(args, limit, offset)

	rows, err := r.db.QueryContext(ctx, query, args...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	var records []domain.Run
	for rows.Next() {
		row, err := scanRow(rows)
		if err != nil {
			return nil, 0, err
		}
		records = append(records, row.toDomain())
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
		string(domain.RunStatusRunning),
		startedAt,
		id,
		string(domain.RunStatusPending),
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
		string(domain.RunStatusCompleted),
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
		string(domain.RunStatusFailed),
		finishedAt,
		errMsg,
		id,
	)
	return err
}

func (r *Repo) FailByStatus(ctx context.Context, status domain.RunStatus, finishedAt time.Time, reason string) (int64, error) {
	res, err := r.db.ExecContext(
		ctx,
		`UPDATE runs SET status = $1, finished_at = $2, error_message = $3 WHERE status = $4`,
		string(domain.RunStatusFailed),
		finishedAt,
		reason,
		string(status),
	)
	if err != nil {
		return 0, err
	}
	return res.RowsAffected()
}

func (r *Repo) ListIDsByStatus(ctx context.Context, status domain.RunStatus) ([]uuid.UUID, error) {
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
