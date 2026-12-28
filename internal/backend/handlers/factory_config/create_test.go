package factoryconfig

import (
	"bytes"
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
	fcservice "github.com/velosypedno/jobshop/internal/backend/services/factory_config"
	"github.com/velosypedno/jobshop/pkg/dag/core"
	"go.uber.org/zap"
)

func TestCreateFactoryConfigHandler(t *testing.T) {
	gin.SetMode(gin.TestMode)
	logger := zap.NewNop()

	t.Run("CreatesValidDerivedConfigWithParentID", func(t *testing.T) {
		expectedID := uuid.New()
		parentID := uuid.New()
		repo := &mockCreateFactoryConfigRepo{id: expectedID}

		router := gin.New()
		router.POST("/api/v1/factory-configs", NewCreateHandler(fcservice.New(repo), logger))

		body := `{
			"name": "Derived v2",
			"parent_id": "` + parentID.String() + `",
			"config": {
				"machines": [
					{"type_id": 1, "type_name": "CNC", "count": 2}
				],
				"job_templates": [
					{
						"id": 1,
						"name": "Widget",
						"operations": [
							{"id": 1, "name": "Cut", "processing_options": [{"machine_type": 1, "processing_time": "5m"}]}
						],
						"edges": []
					}
				]
			}
		}`

		req := httptest.NewRequest(http.MethodPost, "/api/v1/factory-configs", bytes.NewBufferString(body))
		req.Header.Set("Content-Type", "application/json")
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)

		assert.Equal(t, http.StatusCreated, rec.Code)
		assert.True(t, repo.called)
		assert.True(t, repo.lastParams.IsValid)
		assert.Nil(t, repo.lastParams.ValidationError)
		require.NotNil(t, repo.lastParams.ParentID)
		assert.Equal(t, parentID, *repo.lastParams.ParentID)
		require.NotNil(t, repo.lastParams.Name)
		assert.Equal(t, "Derived v2", *repo.lastParams.Name)

		var resp createFactoryConfigResponse
		require.NoError(t, json.Unmarshal(rec.Body.Bytes(), &resp))
		assert.Equal(t, expectedID, resp.ID)
		assert.True(t, resp.IsValid)
		assert.Nil(t, resp.ValidationError)
	})

	t.Run("SavesInvalidConfigDraftAndReturns201", func(t *testing.T) {
		expectedID := uuid.New()
		repo := &mockCreateFactoryConfigRepo{id: expectedID}

		router := gin.New()
		router.POST("/api/v1/factory-configs", NewCreateHandler(fcservice.New(repo), logger))

		body := `{
			"name": "WIP Draft",
			"config": {
				"machines": [
					{"type_id": 1, "type_name": "CNC", "count": 1}
				],
				"job_templates": [
					{
						"id": 1,
						"name": "Cyclic",
						"operations": [
							{"id": 1, "name": "A", "processing_options": [{"machine_type": 1, "processing_time": "5m"}]},
							{"id": 2, "name": "B", "processing_options": [{"machine_type": 1, "processing_time": "5m"}]}
						],
						"edges": [
							{"from_op_id": 1, "to_op_id": 2},
							{"from_op_id": 2, "to_op_id": 1}
						]
					}
				]
			}
		}`

		req := httptest.NewRequest(http.MethodPost, "/api/v1/factory-configs", bytes.NewBufferString(body))
		req.Header.Set("Content-Type", "application/json")
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)

		assert.Equal(t, http.StatusCreated, rec.Code)
		assert.True(t, repo.called)
		assert.False(t, repo.lastParams.IsValid)
		require.NotNil(t, repo.lastParams.ValidationError)

		var resp createFactoryConfigResponse
		require.NoError(t, json.Unmarshal(rec.Body.Bytes(), &resp))
		assert.False(t, resp.IsValid)
		require.NotNil(t, resp.ValidationError)
		require.Len(t, resp.ValidationError.JobTemplateErrors, 1)
		assert.Equal(t, [][]core.OpTemplateID{{1, 2}}, resp.ValidationError.JobTemplateErrors[0].Cycles)
	})

	t.Run("MissingConfigFieldReturns400", func(t *testing.T) {
		repo := &mockCreateFactoryConfigRepo{}
		router := gin.New()
		router.POST("/api/v1/factory-configs", NewCreateHandler(fcservice.New(repo), logger))

		req := httptest.NewRequest(http.MethodPost, "/api/v1/factory-configs", bytes.NewBufferString(`{"name":"NoConfig"}`))
		req.Header.Set("Content-Type", "application/json")
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)

		assert.Equal(t, http.StatusBadRequest, rec.Code)
		assert.False(t, repo.called)

		var resp handlers.ErrorResponse
		require.NoError(t, json.Unmarshal(rec.Body.Bytes(), &resp))
		assert.Equal(t, handlers.ErrCodeInvalidRequestBody, resp.Error)
	})

	t.Run("UnknownParentIDReturns404", func(t *testing.T) {
		repo := &mockCreateFactoryConfigRepo{err: domain.ErrParentFactoryConfigNotFound}
		router := gin.New()
		router.POST("/api/v1/factory-configs", NewCreateHandler(fcservice.New(repo), logger))

		body := `{"parent_id":"` + uuid.New().String() + `","config":{"machines":[],"job_templates":[]}}`
		req := httptest.NewRequest(http.MethodPost, "/api/v1/factory-configs", bytes.NewBufferString(body))
		req.Header.Set("Content-Type", "application/json")
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)

		assert.Equal(t, http.StatusNotFound, rec.Code)
		var resp handlers.ErrorResponse
		require.NoError(t, json.Unmarshal(rec.Body.Bytes(), &resp))
		assert.Equal(t, handlers.ErrCodeNotFound, resp.Error)
	})

	t.Run("LegacyV1FormatRejectedForNewConfig", func(t *testing.T) {
		repo := &mockCreateFactoryConfigRepo{}
		router := gin.New()
		router.POST("/api/v1/factory-configs", NewCreateHandler(fcservice.New(repo), logger))

		body := `{
			"name": "Legacy v1",
			"config": {
				"machines": [{"type_id": 1, "type_name": "CNC", "count": 1}],
				"job_templates": [{
					"id": 1,
					"name": "Widget",
					"operations": [{"id": 1, "name": "Cut", "machine_type": 1, "processing_time": "5m"}],
					"edges": []
				}]
			}
		}`

		req := httptest.NewRequest(http.MethodPost, "/api/v1/factory-configs", bytes.NewBufferString(body))
		req.Header.Set("Content-Type", "application/json")
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)

		assert.Equal(t, http.StatusBadRequest, rec.Code)
		assert.False(t, repo.called)
		var resp handlers.ErrorResponse
		require.NoError(t, json.Unmarshal(rec.Body.Bytes(), &resp))
		assert.Equal(t, handlers.ErrCodeInvalidJSON, resp.Error)
	})
}
