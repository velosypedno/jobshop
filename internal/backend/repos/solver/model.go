package solver

import (
	"encoding/json"
	"time"

	"github.com/google/uuid"
)

type Record struct {
	ID          uuid.UUID
	CreatedAt   time.Time
	Name        string
	Description *string
	Family      string
	Subtype     string
	Version     string
	Params      json.RawMessage
}

type Filter struct {
	Query  string
	Family string
	Limit  int
	Offset int
}
