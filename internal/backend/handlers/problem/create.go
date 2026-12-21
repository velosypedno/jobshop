package problem

import (
	"bytes"
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/domain"
	"github.com/velosypedno/jobshop/internal/backend/handlers"
	"github.com/velosypedno/jobshop/pkg/dag/core"
	"go.uber.org/zap"
)

type factoryConfigReader interface {
	GetByID(ctx context.Context, id uuid.UUID) (domain.FactoryConfig, error)
}

type problemCreator interface {
	Create(ctx context.Context, factoryConfigID uuid.UUID, name *string, order core.Order, problem core.Problem) (uuid.UUID, error)
}

type createProblemRequestBody struct {
	FactoryConfigID string          `json:"factory_config_id"`
	Name            *string         `json:"name"`
	Order           json.RawMessage `json:"order"`
}

type createProblemResponse struct {
	ID uuid.UUID `json:"id"`
}

func createAndPersistProblem(
	c *gin.Context,
	factoryConfigID uuid.UUID,
	name *string,
	order core.Order,
	factoryConfigRepo factoryConfigReader,
	problemRepo problemCreator,
	logger *zap.Logger,
) {
	cfgRecord, err := factoryConfigRepo.GetByID(c.Request.Context(), factoryConfigID)
	if errors.Is(err, sql.ErrNoRows) {
		logger.Warn("factory config not found for problem creation", zap.String("factory_config_id", factoryConfigID.String()))
		handlers.RespondError(c, http.StatusNotFound, handlers.ErrCodeNotFound, "factory config not found", nil)
		return
	}
	if err != nil {
		logger.Error("failed to get factory config", zap.Error(err))
		handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to load factory config", nil)
		return
	}

	if !cfgRecord.IsValid {
		logger.Warn("cannot create problem from invalid factory config", zap.String("factory_config_id", factoryConfigID.String()))
		msg := "cannot create problem from invalid factory configuration"
		if cfgRecord.ValidationError != nil {
			msg = cfgRecord.ValidationError.Error()
		}
		handlers.RespondError(c, http.StatusUnprocessableEntity, handlers.ErrCodeInvalidFactoryConfig, msg, cfgRecord.ValidationError)
		return
	}

	manufactory, err := core.NewManufactory(cfgRecord.Config)
	if err != nil {
		var cfgErr *core.FactoryConfigError
		if errors.As(err, &cfgErr) {
			logger.Warn("factory config failed manufactory initialization", zap.Error(cfgErr))
			handlers.RespondError(c, http.StatusUnprocessableEntity, handlers.ErrCodeInvalidFactoryConfig, cfgErr.Error(), cfgErr)
			return
		}
		logger.Error("failed to initialize manufactory", zap.Error(err))
		handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to initialize manufactory", nil)
		return
	}

	prob, err := manufactory.NewProblem(order)
	if err != nil {
		var orderErr *core.OrderError
		if errors.As(err, &orderErr) {
			logger.Warn("invalid order for problem creation", zap.Error(orderErr))
			handlers.RespondError(c, http.StatusUnprocessableEntity, handlers.ErrCodeInvalidOrder, orderErr.Error(), orderErr)
			return
		}
		logger.Error("failed to create problem", zap.Error(err))
		handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to create problem", nil)
		return
	}

	id, err := problemRepo.Create(c.Request.Context(), factoryConfigID, name, order, *prob)
	if err != nil {
		logger.Error("failed to save problem", zap.Error(err))
		handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to save problem", nil)
		return
	}

	c.JSON(http.StatusCreated, createProblemResponse{ID: id})
}

func NewCreateHandler(
	factoryConfigRepo factoryConfigReader,
	problemRepo problemCreator,
	logger *zap.Logger,
) gin.HandlerFunc {
	return func(c *gin.Context) {
		var req createProblemRequestBody
		if err := c.ShouldBindJSON(&req); err != nil {
			err = fmt.Errorf("create problem handler: failed to decode request body: %w", err)
			logger.Warn("failed to decode request body", zap.Error(err))
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidRequestBody, "invalid request body", nil)
			return
		}

		factoryConfigID, err := uuid.Parse(req.FactoryConfigID)
		if err != nil {
			logger.Warn("invalid factory_config_id uuid format", zap.Error(err))
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidUUID, "invalid factory_config_id uuid format", nil)
			return
		}

		if len(bytes.TrimSpace(req.Order)) == 0 {
			logger.Warn("missing order field in request body")
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidRequestBody, "order field is required", nil)
			return
		}

		order, err := core.OrderFromJSON(req.Order)
		if err != nil {
			err = fmt.Errorf("create problem handler: failed to parse order json: %w", err)
			logger.Warn("failed to parse order json", zap.Error(err))
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidJSON, err.Error(), nil)
			return
		}

		var name *string
		if req.Name != nil && *req.Name != "" {
			name = req.Name
		}

		createAndPersistProblem(c, factoryConfigID, name, order, factoryConfigRepo, problemRepo, logger)
	}
}
