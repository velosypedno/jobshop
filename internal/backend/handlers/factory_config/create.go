package factoryconfig

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/handlers"
	factoryconfigrepo "github.com/velosypedno/jobshop/internal/backend/repos/factory_config"
	"github.com/velosypedno/jobshop/internal/dag/parser"
	"go.uber.org/zap"
)

type createFactoryConfigRequestBody struct {
	Name     *string         `json:"name"`
	ParentID *string         `json:"parent_id"`
	Config   json.RawMessage `json:"config"`
}

func NewCreateHandler(repo createFactoryConfigRepo, logger *zap.Logger) gin.HandlerFunc {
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

		config, err := parser.ParseFactoryConfig(bytes.NewReader(req.Config))
		if err != nil {
			err = fmt.Errorf("create factory config handler: failed to parse config json: %w", err)
			logger.Warn("failed to parse config json", zap.Error(err))
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidJSON, err.Error(), nil)
			return
		}

		isValid, cfgErr, err := validateFactoryConfig(config)
		if err != nil {
			logger.Error("failed to initialize manufactory", zap.Error(err))
			handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to validate factory configuration", nil)
			return
		}

		var name *string
		if req.Name != nil && *req.Name != "" {
			name = req.Name
		}

		id, err := repo.Create(c.Request.Context(), factoryconfigrepo.CreateParams{
			Name:            name,
			ParentID:        parentID,
			Config:          config,
			IsValid:         isValid,
			ValidationError: cfgErr,
		})
		if errors.Is(err, factoryconfigrepo.ErrParentNotFound) {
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
			ID:              id,
			ParentID:        parentID,
			IsValid:         isValid,
			ValidationError: cfgErr,
		})
	}
}
