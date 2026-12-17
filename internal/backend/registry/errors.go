package registry

import (
	"errors"
	"fmt"
	"strings"
)

var (
	ErrBuilderNotFound          = errors.New("solver builder not found")
	ErrBuilderDeprecated        = errors.New("solver builder is deprecated and cannot be used to create new solvers")
	ErrDuplicateBuilder         = errors.New("duplicate solver builder key")
	ErrInvalidBuilderDefinition = errors.New("invalid solver builder definition")
)

type ParamErrorCode string

const (
	ParamErrInvalidJSON          ParamErrorCode = "INVALID_JSON"
	ParamErrUnknownField         ParamErrorCode = "UNKNOWN_FIELD"
	ParamErrRequired             ParamErrorCode = "REQUIRED"
	ParamErrInvalidType          ParamErrorCode = "INVALID_TYPE"
	ParamErrOutOfRange           ParamErrorCode = "OUT_OF_RANGE"
	ParamErrCrossFieldConstraint ParamErrorCode = "CROSS_FIELD_CONSTRAINT"
)

type ParamValidationError struct {
	Field   string         `json:"field,omitempty"`
	Code    ParamErrorCode `json:"code"`
	Message string         `json:"message"`
}

type SolverParamsError struct {
	Errors []ParamValidationError `json:"errors"`
}

func (e *SolverParamsError) Error() string {
	if len(e.Errors) == 0 {
		return "invalid solver parameters"
	}
	parts := make([]string, 0, len(e.Errors))
	for _, pe := range e.Errors {
		if pe.Field != "" {
			parts = append(parts, fmt.Sprintf("%s: %s", pe.Field, pe.Message))
		} else {
			parts = append(parts, pe.Message)
		}
	}
	return fmt.Sprintf("invalid solver parameters: %s", strings.Join(parts, "; "))
}
