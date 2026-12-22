package runset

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

func (r *Repo) Create(ctx context.Context, spec domain.CreateRunSetSpec) (uuid.UUID, error) {
	ids, err := r.CreateMany(ctx, []domain.CreateRunSetSpec{spec})
	if err != nil {
		return uuid.Nil, err
	}
	return ids[0], nil
}

func (r *Repo) CreateMany(ctx context.Context, specs []domain.CreateRunSetSpec) ([]uuid.UUID, error) {
	if len(specs) == 0 {
		return []uuid.UUID{}, nil
	}

	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()

	stmt, err := tx.PrepareContext(ctx, `
		INSERT INTO run_sets (id, batch_id, problem_id, solver_id, created_at, name, description, planned_runs)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
	`)
	if err != nil {
		return nil, err
	}
	defer stmt.Close()

	ids := make([]uuid.UUID, 0, len(specs))
	now := time.Now()
	for _, spec := range specs {
		id := uuid.New()
		planned := spec.PlannedRuns
		if planned < 1 {
			planned = 1
		}
		var batchVal, nameVal, descVal any
		if spec.BatchID != nil {
			batchVal = *spec.BatchID
		}
		if spec.Name != nil {
			nameVal = *spec.Name
		}
		if spec.Description != nil {
			descVal = *spec.Description
		}
		if _, err := stmt.ExecContext(ctx, id, batchVal, spec.ProblemID, spec.SolverID, now, nameVal, descVal, planned); err != nil {
			return nil, err
		}
		ids = append(ids, id)
	}

	if err := tx.Commit(); err != nil {
		return nil, err
	}
	return ids, nil
}

const summarySelectColumns = `
	rs.id,
	rs.batch_id,
	rs.problem_id,
	rs.solver_id,
	rs.created_at,
	rs.name,
	rs.description,
	rs.planned_runs,
	COUNT(r.id) AS total_runs,
	COUNT(r.id) FILTER (WHERE r.status = 'pending') AS pending_runs,
	COUNT(r.id) FILTER (WHERE r.status = 'running') AS running_runs,
	COUNT(r.id) FILTER (WHERE r.status = 'completed') AS completed_runs,
	COUNT(r.id) FILTER (WHERE r.status = 'failed') AS failed_runs,
	MIN(s.makespan_seconds) AS best_makespan_seconds,
	PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY s.makespan_seconds) AS median_makespan_seconds,
	AVG(s.makespan_seconds) AS mean_makespan_seconds,
	MAX(s.makespan_seconds) AS worst_makespan_seconds,
	AVG(s.utilization) AS mean_utilization,
	AVG(r.runtime_ms) FILTER (WHERE r.status = 'completed') AS mean_runtime_ms,
	(ARRAY_AGG(r.id ORDER BY s.makespan_seconds ASC, r.run_index ASC) FILTER (WHERE s.id IS NOT NULL))[1] AS best_run_id
`

func (r *Repo) GetByID(ctx context.Context, id uuid.UUID) (domain.RunSetSummary, error) {
	query := fmt.Sprintf(`
		SELECT %s
		FROM run_sets rs
		LEFT JOIN runs r ON r.run_set_id = rs.id
		LEFT JOIN solutions s ON s.run_id = r.id
		WHERE rs.id = $1
		GROUP BY rs.id
	`, summarySelectColumns)

	row, err := scanRow(r.db.QueryRowContext(ctx, query, id))
	if err != nil {
		return domain.RunSetSummary{}, err
	}
	return row.toDomain(), nil
}

func (r *Repo) List(ctx context.Context, filter domain.RunSetFilter) ([]domain.RunSetSummary, int, error) {
	limit, offset := domain.NormalizePagination(filter.Limit, filter.Offset)

	var conditions []string
	var args []any
	argIdx := 1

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
	if filter.Standalone != nil {
		if *filter.Standalone {
			conditions = append(conditions, "rs.batch_id IS NULL")
		} else {
			conditions = append(conditions, "rs.batch_id IS NOT NULL")
		}
	}
	if q := strings.TrimSpace(filter.Query); q != "" {
		conditions = append(conditions, fmt.Sprintf(`(
			COALESCE(rs.name, '') ILIKE $%d OR
			COALESCE(rs.description, '') ILIKE $%d OR
			rs.id::text ILIKE $%d
		)`, argIdx, argIdx, argIdx))
		args = append(args, "%"+q+"%")
		argIdx++
	}

	whereClause := ""
	if len(conditions) > 0 {
		whereClause = "WHERE " + strings.Join(conditions, " AND ")
	}

	var total int
	countQuery := fmt.Sprintf("SELECT COUNT(*) FROM run_sets rs %s", whereClause)
	if err := r.db.QueryRowContext(ctx, countQuery, args...).Scan(&total); err != nil {
		return nil, 0, err
	}

	query := fmt.Sprintf(`
		WITH paged AS (
			SELECT rs.id, rs.batch_id, rs.problem_id, rs.solver_id, rs.created_at, rs.name, rs.description, rs.planned_runs
			FROM run_sets rs
			%s
			ORDER BY rs.created_at DESC, rs.id ASC
			LIMIT $%d OFFSET $%d
		)
		SELECT %s
		FROM paged rs
		LEFT JOIN runs r ON r.run_set_id = rs.id
		LEFT JOIN solutions s ON s.run_id = r.id
		GROUP BY rs.id, rs.batch_id, rs.problem_id, rs.solver_id, rs.created_at, rs.name, rs.description, rs.planned_runs
		ORDER BY rs.created_at DESC, rs.id ASC
	`, whereClause, argIdx, argIdx+1, summarySelectColumns)
	args = append(args, limit, offset)

	rows, err := r.db.QueryContext(ctx, query, args...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	var summaries []domain.RunSetSummary
	for rows.Next() {
		row, err := scanRow(rows)
		if err != nil {
			return nil, 0, err
		}
		summaries = append(summaries, row.toDomain())
	}
	if err := rows.Err(); err != nil {
		return nil, 0, err
	}

	return summaries, total, nil
}

func (r *Repo) UpdateMetadata(ctx context.Context, id uuid.UUID, name *string, description *string) error {
	query := `UPDATE run_sets SET name = $1, description = $2 WHERE id = $3`
	var nameVal, descVal any
	if name != nil {
		nameVal = *name
	}
	if description != nil {
		descVal = *description
	}
	res, err := r.db.ExecContext(ctx, query, nameVal, descVal, id)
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

func (r *Repo) Delete(ctx context.Context, id uuid.UUID) error {
	_, err := r.db.ExecContext(ctx, `DELETE FROM run_sets WHERE id = $1`, id)
	return err
}

func (r *Repo) ListMetrics(ctx context.Context, runSetID uuid.UUID) ([]domain.RunMetricPoint, error) {
	var exists bool
	if err := r.db.QueryRowContext(ctx, `SELECT EXISTS(SELECT 1 FROM run_sets WHERE id = $1)`, runSetID).Scan(&exists); err != nil {
		return nil, err
	}
	if !exists {
		return nil, sql.ErrNoRows
	}

	rows, err := r.db.QueryContext(ctx, `
		SELECT
			r.id,
			r.run_index,
			s.makespan_seconds,
			s.utilization,
			COALESCE(r.runtime_ms, 0)
		FROM runs r
		INNER JOIN solutions s ON s.run_id = r.id
		WHERE r.run_set_id = $1 AND r.status = 'completed'
		ORDER BY r.run_index ASC
	`, runSetID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	points := make([]domain.RunMetricPoint, 0)
	for rows.Next() {
		var pt domain.RunMetricPoint
		if err := rows.Scan(&pt.RunID, &pt.RunIndex, &pt.MakespanSeconds, &pt.Utilization, &pt.RuntimeMs); err != nil {
			return nil, err
		}
		points = append(points, pt)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return points, nil
}

func (r *Repo) ListBatchMembers(ctx context.Context, batchID uuid.UUID) ([]domain.BatchRunSetMember, error) {
	rows, err := r.db.QueryContext(ctx, `
		SELECT problem_id, solver_id, planned_runs
		FROM run_sets
		WHERE batch_id = $1
		ORDER BY created_at ASC, id ASC
	`, batchID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	members := make([]domain.BatchRunSetMember, 0)
	for rows.Next() {
		var m domain.BatchRunSetMember
		if err := rows.Scan(&m.ProblemID, &m.SolverID, &m.PlannedRuns); err != nil {
			return nil, err
		}
		members = append(members, m)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return members, nil
}
