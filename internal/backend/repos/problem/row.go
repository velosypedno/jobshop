package problem

import (
	"database/sql"
	"time"

	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/domain"
	"github.com/velosypedno/jobshop/pkg/dag/core"
)

type dbRow struct {
	id              uuid.UUID
	factoryConfigID uuid.UUID
	createdAt       time.Time
	name            sql.NullString
	order           []byte
	problem         []byte
}

func scanRow(scanner interface{ Scan(dest ...any) error }) (dbRow, error) {
	var r dbRow
	err := scanner.Scan(
		&r.id,
		&r.factoryConfigID,
		&r.createdAt,
		&r.name,
		&r.order,
		&r.problem,
	)
	return r, err
}

func (r dbRow) toDomain() (domain.Problem, error) {
	rec := domain.Problem{
		ID:              r.id,
		FactoryConfigID: r.factoryConfigID,
		CreatedAt:       r.createdAt,
	}
	if r.name.Valid {
		name := r.name.String
		rec.Name = &name
	}

	order, err := core.OrderFromJSON(r.order)
	if err != nil {
		return domain.Problem{}, err
	}
	rec.Order = order

	prob, err := core.ProblemFromJSON(r.problem)
	if err != nil {
		return domain.Problem{}, err
	}
	rec.Problem = prob

	return rec, nil
}
