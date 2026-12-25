package domain

import "errors"

var (
	ErrNotFound                    = errors.New("resource not found")
	ErrInvalidInput                = errors.New("invalid input")
	ErrResourceInUse               = errors.New("resource is referenced by existing records")
	ErrParentFactoryConfigNotFound = errors.New("parent factory config not found")
	ErrFactoryConfigNotFound       = errors.New("factory config not found")
	ErrFactoryConfigInvalid        = errors.New("factory config is not valid")
	ErrInvalidOrder                = errors.New("invalid problem order")
	ErrInvalidConstraints          = errors.New("invalid problem constraints")
	ErrProblemNotFound             = errors.New("problem not found")
	ErrSolverNotFound              = errors.New("solver not found")
	ErrBuilderNotFound             = errors.New("solver builder not found")
	ErrBuilderDeprecated           = errors.New("solver builder is deprecated")
	ErrInvalidSolverParams         = errors.New("invalid solver parameters")
)

type ValidationError struct {
	Err     error
	Message string
	Details any
}

func (e *ValidationError) Error() string {
	if e.Message != "" {
		return e.Message
	}
	if e.Err != nil {
		return e.Err.Error()
	}
	return "validation failed"
}

func (e *ValidationError) Unwrap() error {
	return e.Err
}
