package handlers

import "github.com/gin-gonic/gin"

type ErrorCode string

const (
	ErrCodeMissingFile          ErrorCode = "MISSING_FILE"
	ErrCodeInvalidJSON          ErrorCode = "INVALID_JSON"
	ErrCodeInvalidFactoryConfig ErrorCode = "INVALID_FACTORY_CONFIG"
	ErrCodeInvalidOrder         ErrorCode = "INVALID_ORDER"
	ErrCodeInvalidConstraints   ErrorCode = "INVALID_CONSTRAINTS"
	ErrCodeInvalidUUID          ErrorCode = "INVALID_UUID"
	ErrCodeInvalidRequestBody   ErrorCode = "INVALID_REQUEST_BODY"
	ErrCodeNotFound             ErrorCode = "NOT_FOUND"
	ErrCodeInternalError        ErrorCode = "INTERNAL_ERROR"
	ErrCodeBuilderNotFound      ErrorCode = "BUILDER_NOT_FOUND"
	ErrCodeBuilderDeprecated    ErrorCode = "BUILDER_DEPRECATED"
	ErrCodeInvalidSolverParams  ErrorCode = "INVALID_SOLVER_PARAMS"
	ErrCodeResourceInUse        ErrorCode = "RESOURCE_IN_USE"
)

type ErrorResponse struct {
	Error   ErrorCode `json:"error"`
	Message string    `json:"message,omitempty"`
	Details any       `json:"details,omitempty"`
}

func RespondError(c *gin.Context, status int, code ErrorCode, message string, details any) {
	c.JSON(status, ErrorResponse{
		Error:   code,
		Message: message,
		Details: details,
	})
}
