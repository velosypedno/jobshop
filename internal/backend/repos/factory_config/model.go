package factoryconfig

import (
	"errors"
	"time"

	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/pkg/dag/core"
)

var ErrParentNotFound = errors.New("parent factory config not found")

type Record struct {
	ID              uuid.UUID
	ParentID        *uuid.UUID
	CreatedAt       time.Time
	Version         string
	Name            *string
	IsValid         bool
	ValidationError *core.FactoryConfigError
	Config          core.FactoryConfig
}

type CreateParams struct {
	Name            *string
	ParentID        *uuid.UUID
	Config          core.FactoryConfig
	IsValid         bool
	ValidationError *core.FactoryConfigError
}

type Filter struct {
	Query   string
	IsValid *bool
	Limit   int
	Offset  int
}
