package domain

import (
	"time"

	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/pkg/dag/core"
)

type Problem struct {
	ID              uuid.UUID
	FactoryConfigID uuid.UUID
	CreatedAt       time.Time
	Name            *string
	Order           core.Order
	Problem         core.Problem
}

type ProblemFilter struct {
	Query  string
	Limit  int
	Offset int
}
