package factoryconfig

import (
	"context"
	"fmt"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/velosypedno/jobshop/internal/backend/handlers"
	"github.com/velosypedno/jobshop/internal/backend/repos"
	"go.uber.org/zap"
)

type listFactoryConfigsRepo interface {
	List(ctx context.Context) ([]repos.FactoryConfigRecord, error)
}

type listFactoryConfigsResponse struct {
	Items []getFactoryConfigResponse `json:"items"`
}

func NewListHandler(repo listFactoryConfigsRepo, logger *zap.Logger) gin.HandlerFunc {
	return func(c *gin.Context) {
		records, err := repo.List(c.Request.Context())
		if err != nil {
			err = fmt.Errorf("list factory configs handler: failed to list: %w", err)
			logger.Error("failed to list factory configs", zap.Error(err))
			handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to list factory configs", nil)
			return
		}

		items := make([]getFactoryConfigResponse, len(records))
		for i, record := range records {
			configJSON, err := record.Config.ToJSON()
			if err != nil {
				err = fmt.Errorf("list factory configs handler: failed to marshal config: %w", err)
				logger.Error("failed to marshal config", zap.Error(err))
				handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to marshal config", nil)
				return
			}

			items[i] = getFactoryConfigResponse{
				ID:              record.ID,
				ParentID:        record.ParentID,
				CreatedAt:       record.CreatedAt.Format(time.RFC3339),
				Version:         record.Version,
				Name:            record.Name,
				IsValid:         record.IsValid,
				ValidationError: record.ValidationError,
				Config:          configJSON,
			}
		}

		c.JSON(http.StatusOK, listFactoryConfigsResponse{Items: items})
	}
}
