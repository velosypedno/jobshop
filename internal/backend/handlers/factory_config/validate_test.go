package factoryconfig

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/velosypedno/jobshop/internal/backend/handlers"
	fcservice "github.com/velosypedno/jobshop/internal/backend/services/factory_config"
	"github.com/velosypedno/jobshop/pkg/dag/core"
	"go.uber.org/zap"
)

func TestValidateFactoryConfigHandler(t *testing.T) {
	gin.SetMode(gin.TestMode)
	logger := zap.NewNop()

	t.Run("ValidConfigReturns200IsValidTrue", func(t *testing.T) {
		router := gin.New()
		router.POST("/api/v1/factory-configs/validate", NewValidateHandler(fcservice.New(nil), logger))

		payload := `{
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
		}`

		req := httptest.NewRequest(http.MethodPost, "/api/v1/factory-configs/validate", bytes.NewBufferString(payload))
		req.Header.Set("Content-Type", "application/json")
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)

		assert.Equal(t, http.StatusOK, rec.Code)

		var resp validateFactoryConfigResponse
		require.NoError(t, json.Unmarshal(rec.Body.Bytes(), &resp))
		assert.True(t, resp.IsValid)
		assert.Nil(t, resp.ValidationError)
	})

	t.Run("InvalidDomainConfigReturns200IsValidFalseWithDetails", func(t *testing.T) {
		router := gin.New()
		router.POST("/api/v1/factory-configs/validate", NewValidateHandler(fcservice.New(nil), logger))

		payload := `{
			"machines": [],
			"job_templates": [
				{
					"id": 1,
					"name": "SelfLoop",
					"operations": [
						{"id": 7, "name": "Op7", "processing_options": [{"machine_type": 1, "processing_time": "5m"}]}
					],
					"edges": [
						{"from_op_id": 7, "to_op_id": 7}
					]
				}
			]
		}`

		req := httptest.NewRequest(http.MethodPost, "/api/v1/factory-configs/validate", bytes.NewBufferString(payload))
		req.Header.Set("Content-Type", "application/json")
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)

		assert.Equal(t, http.StatusOK, rec.Code)

		var resp validateFactoryConfigResponse
		require.NoError(t, json.Unmarshal(rec.Body.Bytes(), &resp))
		assert.False(t, resp.IsValid)
		require.NotNil(t, resp.ValidationError)
		assert.True(t, resp.ValidationError.EmptyMachineConfigs)
		require.Len(t, resp.ValidationError.JobTemplateErrors, 1)
		assert.Equal(t, [][]core.OpTemplateID{{7}}, resp.ValidationError.JobTemplateErrors[0].Cycles)
	})

	t.Run("MalformedJSONReturns400", func(t *testing.T) {
		router := gin.New()
		router.POST("/api/v1/factory-configs/validate", NewValidateHandler(fcservice.New(nil), logger))

		req := httptest.NewRequest(http.MethodPost, "/api/v1/factory-configs/validate", bytes.NewBufferString(`{broken`))
		req.Header.Set("Content-Type", "application/json")
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)

		assert.Equal(t, http.StatusBadRequest, rec.Code)

		var resp handlers.ErrorResponse
		require.NoError(t, json.Unmarshal(rec.Body.Bytes(), &resp))
		assert.Equal(t, handlers.ErrCodeInvalidJSON, resp.Error)
	})
}
