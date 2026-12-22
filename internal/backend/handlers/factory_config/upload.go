package factoryconfig

import (
	"encoding/json"
	"errors"
	"fmt"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/codec"
	"github.com/velosypedno/jobshop/internal/backend/domain"
	"github.com/velosypedno/jobshop/internal/backend/handlers"
	"go.uber.org/zap"
)

type jsonRaw = json.RawMessage

type createFactoryConfigResponse struct {
	ID              uuid.UUID                    `json:"id"`
	ParentID        *uuid.UUID                   `json:"parent_id"`
	IsValid         bool                         `json:"is_valid"`
	ValidationError *codec.FactoryConfigErrorDTO `json:"validation_error"`
}

func NewUploadHandler(svc factoryConfigCreator, logger *zap.Logger) gin.HandlerFunc {
	return func(c *gin.Context) {
		file, _, err := c.Request.FormFile("file")
		if err != nil {
			err = fmt.Errorf("upload factory config handler: failed to get file from form: %w", err)
			logger.Warn("failed to get file from form", zap.Error(err))
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeMissingFile, "failed to get file from form", nil)
			return
		}
		defer file.Close()

		var parentID *uuid.UUID
		if parentIDParam := c.PostForm("parent_id"); parentIDParam != "" {
			parsed, err := uuid.Parse(parentIDParam)
			if err != nil {
				logger.Warn("invalid parent_id uuid format", zap.Error(err))
				handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidUUID, "invalid parent_id uuid format", nil)
				return
			}
			parentID = &parsed
		}

		var name *string
		if nameParam := c.PostForm("name"); nameParam != "" {
			name = &nameParam
		}

		res, err := svc.CreateFromReader(c.Request.Context(), name, parentID, file)
		if errors.Is(err, domain.ErrInvalidInput) {
			logger.Warn("failed to parse json", zap.Error(err))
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
