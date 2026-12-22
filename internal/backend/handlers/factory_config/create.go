package factoryconfig

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/codec"
	"github.com/velosypedno/jobshop/internal/backend/domain"
	"github.com/velosypedno/jobshop/internal/backend/handlers"
	fcservice "github.com/velosypedno/jobshop/internal/backend/services/factory_config"
	"go.uber.org/zap"
)

type factoryConfigCreator interface {
	CreateFromReader(ctx context.Context, name *string, parentID *uuid.UUID, r io.Reader) (fcservice.CreateResult, error)
}

type createFactoryConfigRequestBody struct {
	Name     *string         `json:"name"`
	ParentID *string         `json:"parent_id"`
	Config   json.RawMessage `json:"config"`
}

func NewCreateHandler(svc factoryConfigCreator, logger *zap.Logger) gin.HandlerFunc {
	return func(c *gin.Context) {
		var req createFactoryConfigRequestBody
		if err := c.ShouldBindJSON(&req); err != nil {
			err = fmt.Errorf("create factory config handler: failed to decode request body: %w", err)
			logger.Warn("failed to decode request body", zap.Error(err))
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidRequestBody, "invalid request body", nil)
			return
		}

		if len(bytes.TrimSpace(req.Config)) == 0 {
			logger.Warn("missing config field in request body")
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidRequestBody, "config field is required", nil)
			return
		}

		var parentID *uuid.UUID
		if req.ParentID != nil && *req.ParentID != "" {
			parsed, err := uuid.Parse(*req.ParentID)
			if err != nil {
				logger.Warn("invalid parent_id uuid format", zap.Error(err))
				handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidUUID, "invalid parent_id uuid format", nil)
				return
			}
			parentID = &parsed
		}

		res, err := svc.CreateFromReader(c.Request.Context(), req.Name, parentID, bytes.NewReader(req.Config))
		if errors.Is(err, domain.ErrInvalidInput) {
			logger.Warn("failed to parse config json", zap.Error(err))
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidJSON, err.Error(), nil)
			return
		}
		if errors.Is(err, domain.ErrParentFactoryConfigNotFound) {
			logger.Warn("parent factory config not found", zap.Any("parent_id", parentID))
			handlers.RespondError(c, http.StatusNotFound, handlers.ErrCodeNotFound, "parent factory config not found", nil)
			return
		}
		if err != nil {
			logger.Error("failed to create factory config", zap.Error(err))
			handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to create factory config", nil)
			return
		}

		c.JSON(http.StatusCreated, createFactoryConfigResponse{
			ID:              res.ID,
			ParentID:        res.ParentID,
			IsValid:         res.IsValid,
			ValidationError: codec.ToFactoryConfigErrorDTO(res.ValidationError),
		})
	}
}
