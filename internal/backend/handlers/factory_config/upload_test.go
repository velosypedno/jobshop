package factoryconfig

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/velosypedno/jobshop/internal/backend/codec"
	"github.com/velosypedno/jobshop/internal/backend/domain"
	"github.com/velosypedno/jobshop/internal/backend/handlers"
	fcservice "github.com/velosypedno/jobshop/internal/backend/services/factory_config"
	"github.com/velosypedno/jobshop/pkg/dag/core"
	"go.uber.org/zap"
)

type mockCreateFactoryConfigRepo struct {
	called     bool
	lastParams domain.CreateFactoryConfigParams
	id         uuid.UUID
	err        error
}

func (m *mockCreateFactoryConfigRepo) Create(_ context.Context, params domain.CreateFactoryConfigParams) (uuid.UUID, error) {
	m.called = true
	m.lastParams = params
	if m.err != nil {
		return uuid.Nil, m.err
	}
	return m.id, nil
}

func (m *mockCreateFactoryConfigRepo) GetByID(_ context.Context, _ uuid.UUID) (domain.FactoryConfig, error) {
	return domain.FactoryConfig{}, nil
}
func (m *mockCreateFactoryConfigRepo) List(_ context.Context, _ domain.FactoryConfigFilter) ([]domain.FactoryConfig, int, error) {
	return nil, 0, nil
}
func (m *mockCreateFactoryConfigRepo) UpdateName(_ context.Context, _ uuid.UUID, _ *string) error {
	return nil
}
func (m *mockCreateFactoryConfigRepo) Delete(_ context.Context, _ uuid.UUID) error { return nil }

func newMultipartUploadRequest(t *testing.T, filename string, content []byte, name string, parentID string) *http.Request {
	t.Helper()

	var body bytes.Buffer
	writer := multipart.NewWriter(&body)

	if filename != "" {
		part, err := writer.CreateFormFile("file", filename)
		require.NoError(t, err)
		_, err = part.Write(content)
		require.NoError(t, err)
	}

	if name != "" {
		require.NoError(t, writer.WriteField("name", name))
	}

	if parentID != "" {
		require.NoError(t, writer.WriteField("parent_id", parentID))
	}

	require.NoError(t, writer.Close())

	req := httptest.NewRequest(http.MethodPost, "/api/v1/factory-configs/upload", &body)
	req.Header.Set("Content-Type", writer.FormDataContentType())
	return req
}

func TestUploadFactoryConfigHandler(t *testing.T) {
	gin.SetMode(gin.TestMode)
	logger := zap.NewNop()

	t.Run("ValidConfigReturns201", func(t *testing.T) {
		expectedID := uuid.New()
		parentID := uuid.New()
		repo := &mockCreateFactoryConfigRepo{id: expectedID}

		router := gin.New()
		router.POST("/api/v1/factory-configs/upload", NewUploadHandler(fcservice.New(repo), logger))

		payload := `{
			"machines": [
				{"type_id": 1, "type_name": "CNC", "count": 2}
			],
			"job_templates": [
				{
					"id": 1,
					"name": "Widget",
					"operations": [
						{"id": 1, "name": "Cut", "processing_options": [{"machine_type": 1, "processing_time": "5m"}]},
						{"id": 2, "name": "Polish", "processing_options": [{"machine_type": 1, "processing_time": "10m"}]}
					],
					"edges": [
						{"from_op_id": 1, "to_op_id": 2}
					]
				}
			]
		}`

		req := newMultipartUploadRequest(t, "config.json", []byte(payload), "My Factory", parentID.String())
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)

		assert.Equal(t, http.StatusCreated, rec.Code)
		assert.True(t, repo.called)
		assert.True(t, repo.lastParams.IsValid)
		assert.Nil(t, repo.lastParams.ValidationError)
		require.NotNil(t, repo.lastParams.ParentID)
		assert.Equal(t, parentID, *repo.lastParams.ParentID)

		var resp createFactoryConfigResponse
		require.NoError(t, json.Unmarshal(rec.Body.Bytes(), &resp))
		assert.Equal(t, expectedID, resp.ID)
		assert.True(t, resp.IsValid)
		assert.Nil(t, resp.ValidationError)
		require.NotNil(t, resp.ParentID)
		assert.Equal(t, parentID, *resp.ParentID)
	})

	t.Run("InvalidDomainConfigIsSavedAndReturns201WithValidationError", func(t *testing.T) {
		expectedID := uuid.New()
		repo := &mockCreateFactoryConfigRepo{id: expectedID}

		router := gin.New()
		router.POST("/api/v1/factory-configs/upload", NewUploadHandler(fcservice.New(repo), logger))

		payload := `{
			"machines": [
				{"type_id": 1, "type_name": "CNC", "count": 0}
			],
			"job_templates": [
				{
					"id": 10,
					"name": "CyclicJob",
					"operations": [
						{"id": 1, "name": "Op1", "processing_options": [{"machine_type": 1, "processing_time": "-5s"}]},
						{"id": 2, "name": "Op2", "processing_options": [{"machine_type": 99, "processing_time": "10s"}]}
					],
					"edges": [
						{"from_op_id": 1, "to_op_id": 2},
						{"from_op_id": 2, "to_op_id": 1},
						{"from_op_id": 2, "to_op_id": 999}
					]
				}
			]
		}`

		req := newMultipartUploadRequest(t, "invalid.json", []byte(payload), "Broken Draft", "")
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)

		assert.Equal(t, http.StatusCreated, rec.Code)
		assert.True(t, repo.called)
		assert.False(t, repo.lastParams.IsValid)
		require.NotNil(t, repo.lastParams.ValidationError)

		var resp createFactoryConfigResponse
		require.NoError(t, json.Unmarshal(rec.Body.Bytes(), &resp))
		assert.Equal(t, expectedID, resp.ID)
		assert.False(t, resp.IsValid)
		require.NotNil(t, resp.ValidationError)

		assert.Equal(t, []codec.MachineConfigErrorDTO{
			{Index: 0, MachineType: 1, Name: "CNC", Count: 0, InvalidCount: true},
		}, resp.ValidationError.MachineConfigErrors)

		require.Len(t, resp.ValidationError.JobTemplateErrors, 1)
		jtErr := resp.ValidationError.JobTemplateErrors[0]
		assert.Equal(t, core.JobTemplateID(10), jtErr.JobTemplateID)
		assert.Equal(t, [][]core.OpTemplateID{{1, 2}}, jtErr.Cycles)

		assert.Equal(t, []codec.OpTemplateErrorDTO{
			{
				MapKey: 1,
				OpID:   1,
				Name:   "Op1",
				ModeErrors: []codec.OpModeErrorDTO{
					{
						Index:                 0,
						MachineType:           1,
						ProcessingTime:        -5 * time.Second,
						InvalidProcessingTime: true,
						MissingMachineType:    true,
					},
				},
			},
			{
				MapKey: 2,
				OpID:   2,
				Name:   "Op2",
				ModeErrors: []codec.OpModeErrorDTO{
					{
						Index:              0,
						MachineType:        99,
						ProcessingTime:     10 * time.Second,
						MissingMachineType: true,
					},
				},
			},
		}, jtErr.OpErrors)
	})

	t.Run("MissingFileReturns400", func(t *testing.T) {
		repo := &mockCreateFactoryConfigRepo{}
		router := gin.New()
		router.POST("/api/v1/factory-configs/upload", NewUploadHandler(fcservice.New(repo), logger))

		req := newMultipartUploadRequest(t, "", nil, "NoFile", "")
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)

		assert.Equal(t, http.StatusBadRequest, rec.Code)
		assert.False(t, repo.called)

		var resp handlers.ErrorResponse
		require.NoError(t, json.Unmarshal(rec.Body.Bytes(), &resp))
		assert.Equal(t, handlers.ErrCodeMissingFile, resp.Error)
	})

	t.Run("InvalidParentIDReturns400", func(t *testing.T) {
		repo := &mockCreateFactoryConfigRepo{}
		router := gin.New()
		router.POST("/api/v1/factory-configs/upload", NewUploadHandler(fcservice.New(repo), logger))

		req := newMultipartUploadRequest(t, "config.json", []byte(`{}`), "", "not-a-uuid")
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)

		assert.Equal(t, http.StatusBadRequest, rec.Code)
		assert.False(t, repo.called)

		var resp handlers.ErrorResponse
		require.NoError(t, json.Unmarshal(rec.Body.Bytes(), &resp))
		assert.Equal(t, handlers.ErrCodeInvalidUUID, resp.Error)
	})

	t.Run("UnknownParentIDReturns404", func(t *testing.T) {
		repo := &mockCreateFactoryConfigRepo{err: domain.ErrParentFactoryConfigNotFound}
		router := gin.New()
		router.POST("/api/v1/factory-configs/upload", NewUploadHandler(fcservice.New(repo), logger))

		req := newMultipartUploadRequest(t, "config.json", []byte(`{"machines":[],"job_templates":[]}`), "", uuid.New().String())
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)

		assert.Equal(t, http.StatusNotFound, rec.Code)
		assert.True(t, repo.called)

		var resp handlers.ErrorResponse
		require.NoError(t, json.Unmarshal(rec.Body.Bytes(), &resp))
		assert.Equal(t, handlers.ErrCodeNotFound, resp.Error)
	})

	t.Run("MalformedJSONReturns400", func(t *testing.T) {
		repo := &mockCreateFactoryConfigRepo{}
		router := gin.New()
		router.POST("/api/v1/factory-configs/upload", NewUploadHandler(fcservice.New(repo), logger))

		req := newMultipartUploadRequest(t, "broken.json", []byte(`{not valid json`), "", "")
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)

		assert.Equal(t, http.StatusBadRequest, rec.Code)
		assert.False(t, repo.called)

		var resp handlers.ErrorResponse
		require.NoError(t, json.Unmarshal(rec.Body.Bytes(), &resp))
		assert.Equal(t, handlers.ErrCodeInvalidJSON, resp.Error)
	})

	t.Run("RepoFailureReturns500", func(t *testing.T) {
		repo := &mockCreateFactoryConfigRepo{err: errors.New("db down")}
		router := gin.New()
		router.POST("/api/v1/factory-configs/upload", NewUploadHandler(fcservice.New(repo), logger))

		req := newMultipartUploadRequest(t, "config.json", []byte(`{"machines":[],"job_templates":[]}`), "", "")
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)

		assert.Equal(t, http.StatusInternalServerError, rec.Code)
		assert.True(t, repo.called)

		var resp handlers.ErrorResponse
		require.NoError(t, json.Unmarshal(rec.Body.Bytes(), &resp))
		assert.Equal(t, handlers.ErrCodeInternalError, resp.Error)
	})
}
