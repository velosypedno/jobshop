package factoryconfig

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/velosypedno/jobshop/internal/backend/domain"
	"github.com/velosypedno/jobshop/internal/backend/handlers"
	"go.uber.org/zap"
)

type mockNameUpdaterRepo struct {
	updatedID   uuid.UUID
	updatedName *string
	err         error
}

func (m *mockNameUpdaterRepo) UpdateName(_ context.Context, id uuid.UUID, name *string) error {
	m.updatedID = id
	m.updatedName = name
	return m.err
}

func TestUpdateFactoryConfigNameHandler(t *testing.T) {
	gin.SetMode(gin.TestMode)
	logger := zap.NewNop()

	t.Run("ValidUpdateReturns204", func(t *testing.T) {
		id := uuid.New()
		repo := &mockNameUpdaterRepo{}
		router := gin.New()
		router.PATCH("/api/v1/factory-configs/:id", NewUpdateNameHandler(repo, logger))

		req := httptest.NewRequest(http.MethodPatch, "/api/v1/factory-configs/"+id.String(), bytes.NewBufferString(`{"name":"Renamed Factory"}`))
		req.Header.Set("Content-Type", "application/json")
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)

		assert.Equal(t, http.StatusNoContent, rec.Code)
		assert.Equal(t, id, repo.updatedID)
		require.NotNil(t, repo.updatedName)
		assert.Equal(t, "Renamed Factory", *repo.updatedName)
	})

	t.Run("InvalidUUIDReturns400", func(t *testing.T) {
		repo := &mockNameUpdaterRepo{}
		router := gin.New()
		router.PATCH("/api/v1/factory-configs/:id", NewUpdateNameHandler(repo, logger))

		req := httptest.NewRequest(http.MethodPatch, "/api/v1/factory-configs/not-a-uuid", bytes.NewBufferString(`{"name":"X"}`))
		req.Header.Set("Content-Type", "application/json")
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)

		assert.Equal(t, http.StatusBadRequest, rec.Code)
		var resp handlers.ErrorResponse
		require.NoError(t, json.Unmarshal(rec.Body.Bytes(), &resp))
		assert.Equal(t, handlers.ErrCodeInvalidUUID, resp.Error)
	})

	t.Run("NotFoundReturns404", func(t *testing.T) {
		repo := &mockNameUpdaterRepo{err: domain.ErrNotFound}
		router := gin.New()
		router.PATCH("/api/v1/factory-configs/:id", NewUpdateNameHandler(repo, logger))

		req := httptest.NewRequest(http.MethodPatch, "/api/v1/factory-configs/"+uuid.New().String(), bytes.NewBufferString(`{"name":"X"}`))
		req.Header.Set("Content-Type", "application/json")
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)

		assert.Equal(t, http.StatusNotFound, rec.Code)
		var resp handlers.ErrorResponse
		require.NoError(t, json.Unmarshal(rec.Body.Bytes(), &resp))
		assert.Equal(t, handlers.ErrCodeNotFound, resp.Error)
	})
}
