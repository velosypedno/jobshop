package problem

import (
	"time"

	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/pkg/dag/core"
)

type Record struct {
	ID              uuid.UUID
	FactoryConfigID uuid.UUID
	CreatedAt       time.Time
	Name            *string
	Order           core.Order
	Problem         core.Problem
}

type Filter struct {
	Query  string
	Limit  int
	Offset int
}
