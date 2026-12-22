package problem

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/codec"
	"github.com/velosypedno/jobshop/internal/backend/domain"
	"github.com/velosypedno/jobshop/internal/backend/handlers"
	"go.uber.org/zap"
)

type problemGetter interface {
	GetByID(ctx context.Context, id uuid.UUID) (domain.Problem, error)
}

type problemResponse struct {
	ID              uuid.UUID       `json:"id"`
	FactoryConfigID uuid.UUID       `json:"factory_config_id"`
	CreatedAt       string          `json:"created_at"`
	Name            *string         `json:"name"`
	Order           json.RawMessage `json:"order"`
	Problem         json.RawMessage `json:"problem"`
	Summary         problemSummary  `json:"summary"`
}

func toProblemResponse(record domain.Problem) (problemResponse, error) {
	orderJSON, err := codec.EncodeOrder(record.Order)
	if err != nil {
		return problemResponse{}, fmt.Errorf("failed to marshal order: %w", err)
	}
	problemJSON, err := codec.EncodeProblem(record.Problem)
	if err != nil {
		return problemResponse{}, fmt.Errorf("failed to marshal problem: %w", err)
	}
	return problemResponse{
		ID:              record.ID,
		FactoryConfigID: record.FactoryConfigID,
		CreatedAt:       record.CreatedAt.Format(time.RFC3339),
		Name:            record.Name,
		Order:           orderJSON,
		Problem:         problemJSON,
		Summary:         computeProblemSummary(record.Problem),
	}, nil
}

func NewGetHandler(svc problemGetter, logger *zap.Logger) gin.HandlerFunc {
	return func(c *gin.Context) {
		idParam := c.Param("id")
		id, err := uuid.Parse(idParam)
		if err != nil {
			err = fmt.Errorf("get problem handler: invalid uuid format: %w", err)
			logger.Warn("invalid uuid format", zap.Error(err))
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidUUID, "invalid uuid format", nil)
			return
		}

		record, err := svc.GetByID(c.Request.Context(), id)
		if errors.Is(err, domain.ErrNotFound) {
			logger.Warn("problem not found", zap.String("id", idParam))
			handlers.RespondError(c, http.StatusNotFound, handlers.ErrCodeNotFound, "problem not found", nil)
			return
		}
		if err != nil {
			err = fmt.Errorf("get problem handler: failed to get by id: %w", err)
			logger.Error("failed to get problem", zap.Error(err))
			handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to get problem", nil)
			return
		}

		resp, err := toProblemResponse(record)
		if err != nil {
			logger.Error("failed to marshal problem response", zap.Error(err))
			handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to marshal problem", nil)
			return
		}

		c.JSON(http.StatusOK, resp)
	}
}
