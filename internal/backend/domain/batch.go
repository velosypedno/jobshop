package domain

import (
	"time"

	"github.com/google/uuid"
)

type Batch struct {
	ID          uuid.UUID
	CreatedAt   time.Time
	Name        string
	Description *string
}

type BatchSummary struct {
	Batch
	RunSetsCount int
	Counts       RunCounts
}

type BatchFilter struct {
	Query  string
	Limit  int
	Offset int
}
