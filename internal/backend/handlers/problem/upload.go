package problem

import (
	"fmt"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/handlers"
	"github.com/velosypedno/jobshop/internal/dag/parser"
	"go.uber.org/zap"
)

func NewUploadHandler(
	factoryConfigRepo factoryConfigReader,
	problemRepo problemCreator,
	logger *zap.Logger,
) gin.HandlerFunc {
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

		order, err := parser.ParseOrders(file)
		if err != nil {
			err = fmt.Errorf("upload problem handler: failed to parse order json: %w", err)
			logger.Warn("failed to parse order json", zap.Error(err))
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidJSON, err.Error(), nil)
			return
		}

		var name *string
		if nameParam := c.PostForm("name"); nameParam != "" {
			name = &nameParam
		}

		createAndPersistProblem(c, factoryConfigID, name, order, factoryConfigRepo, problemRepo, logger)
	}
}
