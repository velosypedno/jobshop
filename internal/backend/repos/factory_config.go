package repos

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/lib/pq"

	"github.com/velosypedno/jobshop/pkg/dag/core"
)

var ErrParentFactoryConfigNotFound = errors.New("parent factory config not found")

const pqForeignKeyViolationCode = "23503"

type FactoryConfigRecord struct {
	ID              uuid.UUID
	ParentID        *uuid.UUID
	CreatedAt       time.Time
	Version         string
	Name            *string
	IsValid         bool
	ValidationError *core.FactoryConfigError
	Config          core.FactoryConfig
}

type CreateFactoryConfigParams struct {
	Name            *string
	ParentID        *uuid.UUID
	Config          core.FactoryConfig
	IsValid         bool
	ValidationError *core.FactoryConfigError
}

type FactoryConfigRepo struct {
	db *sql.DB
}

func NewFactoryConfigRepo(db *sql.DB) *FactoryConfigRepo {
	return &FactoryConfigRepo{
		db: db,
	}
}

func (r *FactoryConfigRepo) Create(ctx context.Context, params CreateFactoryConfigParams) (uuid.UUID, error) {
	id := uuid.New()
	createdAt := time.Now()
	const version string = "dag-v1"

	jsonData, err := params.Config.ToJSON()
	if err != nil {
		return uuid.Nil, err
	}

	var validationErrVal any
	if params.ValidationError != nil {
		validationErrJSON, err := json.Marshal(params.ValidationError)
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
		var pqErr *pq.Error
		if errors.As(err, &pqErr) && pqErr.Code == pqForeignKeyViolationCode {
			return uuid.Nil, ErrParentFactoryConfigNotFound
		}
		return uuid.Nil, err
	}

	return id, nil
}

func (r *FactoryConfigRepo) GetByID(ctx context.Context, id uuid.UUID) (FactoryConfigRecord, error) {
	query := `
		SELECT id, parent_id, created_at, version, name, is_valid, validation_error, config
		FROM factory_configurations
		WHERE id = $1
	`

	var rec FactoryConfigRecord
	var parentIDNull uuid.NullUUID
	var nameNull sql.NullString
	var validationErrBytes []byte
	var jsonData []byte

	err := r.db.QueryRowContext(ctx, query, id).Scan(
		&rec.ID,
		&parentIDNull,
		&rec.CreatedAt,
		&rec.Version,
		&nameNull,
		&rec.IsValid,
		&validationErrBytes,
		&jsonData,
	)
	if err != nil {
		return FactoryConfigRecord{}, err
	}

	if parentIDNull.Valid {
		pid := parentIDNull.UUID
		rec.ParentID = &pid
	}

	if nameNull.Valid {
		rec.Name = &nameNull.String
	}

	if len(validationErrBytes) > 0 {
		var cfgErr core.FactoryConfigError
		if err := json.Unmarshal(validationErrBytes, &cfgErr); err != nil {
			return FactoryConfigRecord{}, err
		}
		rec.ValidationError = &cfgErr
	}

	cfg, err := core.FromJSON(jsonData)
	if err != nil {
		return FactoryConfigRecord{}, err
	}
	rec.Config = cfg

	return rec, nil
}

func (r *FactoryConfigRepo) UpdateName(ctx context.Context, id uuid.UUID, name *string) error {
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

func (r *FactoryConfigRepo) Delete(ctx context.Context, id uuid.UUID) error {
	query := `DELETE FROM factory_configurations WHERE id = $1`
	_, err := r.db.ExecContext(ctx, query, id)
	return err
}

type FactoryConfigFilter struct {
	Query   string
	IsValid *bool
	Limit   int
	Offset  int
}

func (r *FactoryConfigRepo) List(ctx context.Context, filter FactoryConfigFilter) ([]FactoryConfigRecord, int, error) {
	limit, offset := NormalizePagination(filter.Limit, filter.Offset)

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

	var records []FactoryConfigRecord
	for rows.Next() {
		var rec FactoryConfigRecord
		var parentIDNull uuid.NullUUID
		var nameNull sql.NullString
		var validationErrBytes []byte
		var jsonData []byte

		if err := rows.Scan(
			&rec.ID,
			&parentIDNull,
			&rec.CreatedAt,
			&rec.Version,
			&nameNull,
			&rec.IsValid,
			&validationErrBytes,
			&jsonData,
		); err != nil {
			return nil, 0, err
		}

		if parentIDNull.Valid {
			pid := parentIDNull.UUID
			rec.ParentID = &pid
		}

		if nameNull.Valid {
			rec.Name = &nameNull.String
		}

		if len(validationErrBytes) > 0 {
			var cfgErr core.FactoryConfigError
			if err := json.Unmarshal(validationErrBytes, &cfgErr); err != nil {
				return nil, 0, err
			}
			rec.ValidationError = &cfgErr
		}

		cfg, err := core.FromJSON(jsonData)
		if err != nil {
			return nil, 0, err
		}
		rec.Config = cfg

		records = append(records, rec)
	}

	if err := rows.Err(); err != nil {
		return nil, 0, err
	}

	return records, total, nil
}
