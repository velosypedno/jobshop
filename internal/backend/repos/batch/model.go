package batch

import (
	"time"

	"github.com/google/uuid"
)

type Record struct {
	ID          uuid.UUID
	CreatedAt   time.Time
	Name        string
	Description *string
	RunsPerPair int
}

type RunCounts struct {
	Total     int `json:"total"`
	Pending   int `json:"pending"`
	Running   int `json:"running"`
	Completed int `json:"completed"`
	Failed    int `json:"failed"`
}

type Summary struct {
	Record
	Counts RunCounts
}

type Filter struct {
	Query  string
	Limit  int
	Offset int
}
