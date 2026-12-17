package registry

import "errors"

var (
	ErrBuilderNotFound          = errors.New("solver builder not found")
	ErrBuilderDeprecated        = errors.New("solver builder is deprecated and cannot be used to create new solvers")
	ErrDuplicateBuilder         = errors.New("duplicate solver builder key")
	ErrInvalidBuilderDefinition = errors.New("invalid solver builder definition")
)
