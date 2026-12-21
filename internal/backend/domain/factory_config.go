package domain

import (
	"time"

	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/pkg/dag/core"
)

type FactoryConfig struct {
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

type FactoryConfigFilter struct {
	Query   string
	IsValid *bool
	Limit   int
	Offset  int
}
