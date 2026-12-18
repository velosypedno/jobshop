package problem

import (
	"context"
	"fmt"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/handlers"
	problemrepo "github.com/velosypedno/jobshop/internal/backend/repos/problem"
	"go.uber.org/zap"
)

type problemLister interface {
	List(ctx context.Context, filter problemrepo.Filter) ([]problemrepo.Record, int, error)
}

type problemByFactoryConfigLister interface {
	ListByFactoryConfigID(ctx context.Context, factoryConfigID uuid.UUID) ([]problemrepo.Record, error)
}

type listProblemsResponse struct {
	Items  []problemResponse `json:"items"`
	Total  int               `json:"total"`
	Limit  int               `json:"limit"`
	Offset int               `json:"offset"`
}

func marshalProblemList(records []problemrepo.Record) ([]problemResponse, error) {
	items := make([]problemResponse, len(records))
	for i, record := range records {
		resp, err := toProblemResponse(record)
		if err != nil {
			return nil, err
		}
		items[i] = resp
	}
	return items, nil
}

func NewListHandler(repo problemLister, logger *zap.Logger) gin.HandlerFunc {
	return func(c *gin.Context) {
		limit, offset := handlers.ParsePagination(c)
		filter := problemrepo.Filter{
			Query:  c.Query("q"),
			Limit:  limit,
			Offset: offset,
		}

		records, total, err := repo.List(c.Request.Context(), filter)
		if err != nil {
			err = fmt.Errorf("list problems handler: failed to list: %w", err)
			logger.Error("failed to list problems", zap.Error(err))
			handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to list problems", nil)
			return
		}

		items, err := marshalProblemList(records)
		if err != nil {
			logger.Error("failed to marshal problems", zap.Error(err))
			handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to marshal problems", nil)
			return
		}

		c.JSON(http.StatusOK, listProblemsResponse{
			Items:  items,
			Total:  total,
			Limit:  limit,
			Offset: offset,
		})
	}
}

func NewListByFactoryConfigHandler(repo problemByFactoryConfigLister, logger *zap.Logger) gin.HandlerFunc {
	return func(c *gin.Context) {
		idParam := c.Param("id")
		factoryConfigID, err := uuid.Parse(idParam)
		if err != nil {
			err = fmt.Errorf("list problems by factory config handler: invalid uuid format: %w", err)
			logger.Warn("invalid uuid format", zap.Error(err))
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidUUID, "invalid uuid format", nil)
			return
		}

		records, err := repo.ListByFactoryConfigID(c.Request.Context(), factoryConfigID)
		if err != nil {
			err = fmt.Errorf("list problems by factory config handler: failed to list: %w", err)
			logger.Error("failed to list problems by factory config", zap.Error(err))
			handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to list problems", nil)
			return
		}

		items, err := marshalProblemList(records)
		if err != nil {
			logger.Error("failed to marshal problems", zap.Error(err))
			handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to marshal problems", nil)
			return
		}

		c.JSON(http.StatusOK, listProblemsResponse{
			Items:  items,
			Total:  len(items),
			Limit:  len(items),
			Offset: 0,
		})
	}
}
