package factoryconfig

import (
	"context"
	"fmt"
	"net/http"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/velosypedno/jobshop/internal/backend/codec"
	"github.com/velosypedno/jobshop/internal/backend/domain"
	"github.com/velosypedno/jobshop/internal/backend/handlers"
	"go.uber.org/zap"
)

type listFactoryConfigsRepo interface {
	List(ctx context.Context, filter domain.FactoryConfigFilter) ([]domain.FactoryConfig, int, error)
}

type listFactoryConfigsResponse struct {
	Items  []getFactoryConfigResponse `json:"items"`
	Total  int                        `json:"total"`
	Limit  int                        `json:"limit"`
	Offset int                        `json:"offset"`
}

func NewListHandler(repo listFactoryConfigsRepo, logger *zap.Logger) gin.HandlerFunc {
	return func(c *gin.Context) {
		limit, offset := handlers.ParsePagination(c)
		filter := domain.FactoryConfigFilter{
			Query:  c.Query("q"),
			Limit:  limit,
			Offset: offset,
		}

		if rawValid := c.Query("is_valid"); rawValid != "" {
			parsedValid, err := strconv.ParseBool(rawValid)
			if err != nil {
				handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidRequestBody, "is_valid must be true or false", nil)
				return
			}
			filter.IsValid = &parsedValid
		}

		records, total, err := repo.List(c.Request.Context(), filter)
		if err != nil {
			err = fmt.Errorf("list factory configs handler: failed to list: %w", err)
			logger.Error("failed to list factory configs", zap.Error(err))
			handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to list factory configs", nil)
			return
		}

		items := make([]getFactoryConfigResponse, len(records))
		for i, record := range records {
			configJSON, err := codec.EncodeFactoryConfig(record.Config)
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
				ValidationError: codec.ToFactoryConfigErrorDTO(record.ValidationError),
				Config:          configJSON,
			}
		}

		c.JSON(http.StatusOK, listFactoryConfigsResponse{
			Items:  items,
			Total:  total,
			Limit:  limit,
			Offset: offset,
		})
	}
}
