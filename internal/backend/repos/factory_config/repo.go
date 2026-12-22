package factoryconfig

import (
	"context"
	"database/sql"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/codec"
	"github.com/velosypedno/jobshop/internal/backend/domain"
	"github.com/velosypedno/jobshop/internal/backend/repos"
)

type Repo struct {
	db *sql.DB
}

func New(db *sql.DB) *Repo {
	return &Repo{db: db}
}

func (r *Repo) Create(ctx context.Context, params domain.CreateFactoryConfigParams) (uuid.UUID, error) {
	id := uuid.New()
	createdAt := time.Now()
	const version = "dag-v1"

	jsonData, err := codec.EncodeFactoryConfig(params.Config)
	if err != nil {
		return uuid.Nil, err
	}

	var validationErrVal any
	if params.ValidationError != nil {
		validationErrJSON, err := codec.EncodeFactoryConfigError(params.ValidationError)
		if err != nil {
			return uuid.Nil, err
		}
		validationErrVal = validationErrJSON
	}

	var nameVal any
	if params.Name != nil {
		nameVal = *params.Name
	}

	var parentIDVal any
	if params.ParentID != nil {
		parentIDVal = *params.ParentID
	}

	query := `
		INSERT INTO factory_configurations (id, parent_id, created_at, version, name, is_valid, validation_error, config)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
	`

	_, err = r.db.ExecContext(ctx, query, id, parentIDVal, createdAt, version, nameVal, params.IsValid, validationErrVal, jsonData)
	if err != nil {
		if repos.IsForeignKeyViolation(err) {
			return uuid.Nil, domain.ErrParentFactoryConfigNotFound
		}
		return uuid.Nil, err
	}

	return id, nil
}

func (r *Repo) GetByID(ctx context.Context, id uuid.UUID) (domain.FactoryConfig, error) {
	query := `
		SELECT id, parent_id, created_at, version, name, is_valid, validation_error, config
		FROM factory_configurations
		WHERE id = $1
	`

	row, err := scanRow(r.db.QueryRowContext(ctx, query, id))
	if err != nil {
		return domain.FactoryConfig{}, err
	}
	return row.toDomain()
}

func (r *Repo) List(ctx context.Context, filter domain.FactoryConfigFilter) ([]domain.FactoryConfig, int, error) {
	limit, offset := domain.NormalizePagination(filter.Limit, filter.Offset)

	var conditions []string
	var args []any
	argIdx := 1

	if q := strings.TrimSpace(filter.Query); q != "" {
		conditions = append(conditions, fmt.Sprintf("(COALESCE(name, '') ILIKE $%d OR id::text ILIKE $%d)", argIdx, argIdx))
		args = append(args, "%"+q+"%")
		argIdx++
	}
	if filter.IsValid != nil {
		conditions = append(conditions, fmt.Sprintf("is_valid = $%d", argIdx))
		args = append(args, *filter.IsValid)
		argIdx++
	}

	whereClause := ""
	if len(conditions) > 0 {
		whereClause = "WHERE " + strings.Join(conditions, " AND ")
	}

	var total int
	countQuery := fmt.Sprintf("SELECT COUNT(*) FROM factory_configurations %s", whereClause)
	if err := r.db.QueryRowContext(ctx, countQuery, args...).Scan(&total); err != nil {
		return nil, 0, err
	}

	query := fmt.Sprintf(`
		SELECT id, parent_id, created_at, version, name, is_valid, validation_error, config
		FROM factory_configurations
		%s
		ORDER BY created_at DESC
		LIMIT $%d OFFSET $%d
	`, whereClause, argIdx, argIdx+1)
	args = append(args, limit, offset)

	rows, err := r.db.QueryContext(ctx, query, args...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	var records []domain.FactoryConfig
	for rows.Next() {
		row, err := scanRow(rows)
		if err != nil {
			return nil, 0, err
		}
		rec, err := row.toDomain()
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

func (r *Repo) UpdateName(ctx context.Context, id uuid.UUID, name *string) error {
	query := `
		UPDATE factory_configurations
		SET name = $1
		WHERE id = $2
	`

	var nameVal any
	if name != nil {
		nameVal = *name
	}

	result, err := r.db.ExecContext(ctx, query, nameVal, id)
	if err != nil {
		return err
	}

	rowsAffected, err := result.RowsAffected()
	if err != nil {
		return err
	}
	if rowsAffected == 0 {
		return sql.ErrNoRows
	}

	return nil
}

func (r *Repo) Delete(ctx context.Context, id uuid.UUID) error {
	_, err := r.db.ExecContext(ctx, `DELETE FROM factory_configurations WHERE id = $1`, id)
	return err
}
