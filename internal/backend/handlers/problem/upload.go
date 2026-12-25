package problem

import (
	"encoding/json"
	"fmt"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/handlers"
	"go.uber.org/zap"
)

func NewUploadHandler(svc problemCreator, logger *zap.Logger) gin.HandlerFunc {
	return func(c *gin.Context) {
		factoryConfigIDParam := c.PostForm("factory_config_id")
		factoryConfigID, err := uuid.Parse(factoryConfigIDParam)
		if err != nil {
			logger.Warn("invalid factory_config_id uuid format", zap.Error(err))
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidUUID, "invalid factory_config_id uuid format", nil)
			return
		}

		file, _, err := c.Request.FormFile("file")
		if err != nil {
			err = fmt.Errorf("upload problem handler: failed to get file from form: %w", err)
			logger.Warn("failed to get file from form", zap.Error(err))
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeMissingFile, "failed to get file from form", nil)
			return
		}
		defer file.Close()

		var name *string
		if nameParam := c.PostForm("name"); nameParam != "" {
			name = &nameParam
		}

		var rawConstraints json.RawMessage
		if constraintsParam := c.PostForm("constraints"); constraintsParam != "" {
			rawConstraints = json.RawMessage(constraintsParam)
		}

		id, err := svc.CreateFromOrderReader(c.Request.Context(), factoryConfigID, name, file, rawConstraints)
		if err != nil {
			respondProblemCreateError(c, err, logger)
			return
		}

		c.JSON(http.StatusCreated, createProblemResponse{ID: id})
	}
}
