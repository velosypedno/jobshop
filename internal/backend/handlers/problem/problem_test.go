package problem

import (
	"bytes"
	"context"
	"database/sql"
	"encoding/json"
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
	probservice "github.com/velosypedno/jobshop/internal/backend/services/problem"
	"github.com/velosypedno/jobshop/pkg/dag/core"
	"go.uber.org/zap"
)

type mockFactoryConfigRepo struct {
	record domain.FactoryConfig
	err    error
}

func (m *mockFactoryConfigRepo) GetByID(_ context.Context, _ uuid.UUID) (domain.FactoryConfig, error) {
	if m.err != nil {
		return domain.FactoryConfig{}, m.err
	}
	return m.record, nil
}

type mockProblemRepo struct {
	createCalled   bool
	createdName    *string
	createdProblem core.Problem
	createID       uuid.UUID
	createErr      error
	record         domain.Problem
	getErr         error
	listRecords    []domain.Problem
	listErr        error
	updatedName    *string
	updateErr      error
	deletedID      uuid.UUID
	deleteErr      error
}

func (m *mockProblemRepo) Create(_ context.Context, _ uuid.UUID, name *string, _ core.Order, prob core.Problem) (uuid.UUID, error) {
	m.createCalled = true
	m.createdName = name
	m.createdProblem = prob
	if m.createErr != nil {
		return uuid.Nil, m.createErr
	}
	return m.createID, nil
}

func (m *mockProblemRepo) UpdateName(_ context.Context, _ uuid.UUID, name *string) error {
	m.updatedName = name
	return m.updateErr
}

func (m *mockProblemRepo) GetByID(_ context.Context, _ uuid.UUID) (domain.Problem, error) {
	if m.getErr != nil {
		return domain.Problem{}, m.getErr
	}
	return m.record, nil
}

func (m *mockProblemRepo) List(_ context.Context, _ domain.ProblemFilter) ([]domain.Problem, int, error) {
	if m.listErr != nil {
		return nil, 0, m.listErr
	}
	return m.listRecords, len(m.listRecords), nil
}

func (m *mockProblemRepo) ListByFactoryConfigID(_ context.Context, _ uuid.UUID) ([]domain.Problem, error) {
	if m.listErr != nil {
		return nil, m.listErr
	}
	return m.listRecords, nil
}

func (m *mockProblemRepo) Delete(_ context.Context, id uuid.UUID) error {
	m.deletedID = id
	return m.deleteErr
}

func validFactoryConfigRecord(id uuid.UUID) domain.FactoryConfig {
	return domain.FactoryConfig{
		ID:        id,
		CreatedAt: time.Now(),
		Version:   "dag-v1",
		IsValid:   true,
		Config: core.FactoryConfig{
			MachineConfigs: []core.MachineConfigEntry{
				{Type: 1, Name: "CNC", Count: 2},
			},
			JobTemplates: []core.JobGraphTemplate{
				{
					ID:   101,
					Name: "Bracket",
					Ops: map[core.OpTemplateID]core.OpTemplate{
						1: {ID: 1, Name: "Cut", Modes: []core.ProcessingOption{{MachineType: 1, ProcessingTime: 5 * time.Minute}}},
					},
				},
			},
		},
	}
}

func TestCreateProblemHandler(t *testing.T) {
	gin.SetMode(gin.TestMode)
	logger := zap.NewNop()

	t.Run("ValidOrderReturns201", func(t *testing.T) {
		cfgID := uuid.New()
		probID := uuid.New()
		cfgRepo := &mockFactoryConfigRepo{record: validFactoryConfigRecord(cfgID)}
		probRepo := &mockProblemRepo{createID: probID}

		router := gin.New()
		router.POST("/api/v1/problems", NewCreateHandler(probservice.New(cfgRepo, probRepo), logger))

		body := `{"factory_config_id":"` + cfgID.String() + `","name":"Morning Shift","order":[{"job_template_id":101,"amount":2}]}`
		req := httptest.NewRequest(http.MethodPost, "/api/v1/problems", bytes.NewBufferString(body))
		req.Header.Set("Content-Type", "application/json")
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)

		assert.Equal(t, http.StatusCreated, rec.Code)
		assert.True(t, probRepo.createCalled)
		require.NotNil(t, probRepo.createdName)
		assert.Equal(t, "Morning Shift", *probRepo.createdName)
		var resp map[string]string
		require.NoError(t, json.Unmarshal(rec.Body.Bytes(), &resp))
		assert.Equal(t, probID.String(), resp["id"])
	})

	t.Run("FactoryConfigNotFoundReturns404", func(t *testing.T) {
		cfgRepo := &mockFactoryConfigRepo{err: sql.ErrNoRows}
		probRepo := &mockProblemRepo{}

		router := gin.New()
		router.POST("/api/v1/problems", NewCreateHandler(probservice.New(cfgRepo, probRepo), logger))

		body := `{"factory_config_id":"` + uuid.New().String() + `","order":[{"job_template_id":101,"amount":1}]}`
		req := httptest.NewRequest(http.MethodPost, "/api/v1/problems", bytes.NewBufferString(body))
		req.Header.Set("Content-Type", "application/json")
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)

		assert.Equal(t, http.StatusNotFound, rec.Code)
		assert.False(t, probRepo.createCalled)
		var resp handlers.ErrorResponse
		require.NoError(t, json.Unmarshal(rec.Body.Bytes(), &resp))
		assert.Equal(t, handlers.ErrCodeNotFound, resp.Error)
	})

	t.Run("InvalidFactoryConfigReturns422", func(t *testing.T) {
		cfgID := uuid.New()
		cfgErr := &core.FactoryConfigError{EmptyMachineConfigs: true}
		cfgRepo := &mockFactoryConfigRepo{
			record: domain.FactoryConfig{
				ID:              cfgID,
				IsValid:         false,
				ValidationError: cfgErr,
			},
		}
		probRepo := &mockProblemRepo{}

		router := gin.New()
		router.POST("/api/v1/problems", NewCreateHandler(probservice.New(cfgRepo, probRepo), logger))

		body := `{"factory_config_id":"` + cfgID.String() + `","order":[{"job_template_id":101,"amount":1}]}`
		req := httptest.NewRequest(http.MethodPost, "/api/v1/problems", bytes.NewBufferString(body))
		req.Header.Set("Content-Type", "application/json")
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)

		assert.Equal(t, http.StatusUnprocessableEntity, rec.Code)
		assert.False(t, probRepo.createCalled)
		var resp struct {
			Error   handlers.ErrorCode          `json:"error"`
			Details codec.FactoryConfigErrorDTO `json:"details"`
		}
		require.NoError(t, json.Unmarshal(rec.Body.Bytes(), &resp))
		assert.Equal(t, handlers.ErrCodeInvalidFactoryConfig, resp.Error)
		assert.True(t, resp.Details.EmptyMachineConfigs)
	})

	t.Run("InvalidOrderReturns422WithFullOrderError", func(t *testing.T) {
		cfgID := uuid.New()
		cfgRepo := &mockFactoryConfigRepo{record: validFactoryConfigRecord(cfgID)}
		probRepo := &mockProblemRepo{}

		router := gin.New()
		router.POST("/api/v1/problems", NewCreateHandler(probservice.New(cfgRepo, probRepo), logger))

		body := `{
			"factory_config_id":"` + cfgID.String() + `",
			"order":[
				{"job_template_id":101,"amount":0},
				{"job_template_id":999,"amount":-1},
				{"job_template_id":101,"amount":2}
			]
		}`
		req := httptest.NewRequest(http.MethodPost, "/api/v1/problems", bytes.NewBufferString(body))
		req.Header.Set("Content-Type", "application/json")
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)

		assert.Equal(t, http.StatusUnprocessableEntity, rec.Code)
		assert.False(t, probRepo.createCalled)

		var resp struct {
			Error   handlers.ErrorCode `json:"error"`
			Message string             `json:"message"`
			Details codec.OrderErrorDTO `json:"details"`
		}
		require.NoError(t, json.Unmarshal(rec.Body.Bytes(), &resp))
		assert.Equal(t, handlers.ErrCodeInvalidOrder, resp.Error)
		assert.Equal(t, []codec.DuplicateOrderJobTemplateErrorDTO{
			{JobTemplateID: 101, Indices: []int{0, 2}},
		}, resp.Details.DuplicateJobTemplateIDs)
		assert.Equal(t, []codec.OrderEntryErrorDTO{
			{Index: 0, JobTemplateID: 101, Amount: 0, InvalidAmount: true},
			{Index: 1, JobTemplateID: 999, Amount: -1, UnknownJobTemplate: true, InvalidAmount: true},
		}, resp.Details.EntryErrors)
	})

	t.Run("ValidConstraintsNormalizedAndSaved", func(t *testing.T) {
		cfgID := uuid.New()
		probID := uuid.New()
		cfgRepo := &mockFactoryConfigRepo{record: validFactoryConfigRecord(cfgID)}
		probRepo := &mockProblemRepo{createID: probID}

		router := gin.New()
		router.POST("/api/v1/problems", NewCreateHandler(probservice.New(cfgRepo, probRepo), logger))

		body := `{
			"factory_config_id":"` + cfgID.String() + `",
			"name":"With Maintenance",
			"order":[{"job_template_id":101,"amount":1}],
			"constraints":{
				"hard":{
					"machine_downtime":{
						"1":[
							{"offset":"3h","duration":"2h"},
							{"offset":"5h","duration":"2h"}
						]
					}
				}
			}
		}`
		req := httptest.NewRequest(http.MethodPost, "/api/v1/problems", bytes.NewBufferString(body))
		req.Header.Set("Content-Type", "application/json")
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)

		require.Equal(t, http.StatusCreated, rec.Code)
		require.True(t, probRepo.createCalled)
		assert.Equal(t, []core.Period{{Offset: 3 * time.Hour, Duration: 4 * time.Hour}}, probRepo.createdProblem.Constraints.Hard.MachineDowntime.ForMachine(1))
	})

	t.Run("UnknownMachineIDInConstraintsReturns422", func(t *testing.T) {
		cfgID := uuid.New()
		cfgRepo := &mockFactoryConfigRepo{record: validFactoryConfigRecord(cfgID)}
		probRepo := &mockProblemRepo{}

		router := gin.New()
		router.POST("/api/v1/problems", NewCreateHandler(probservice.New(cfgRepo, probRepo), logger))

		body := `{
			"factory_config_id":"` + cfgID.String() + `",
			"order":[{"job_template_id":101,"amount":1}],
			"constraints":{
				"hard":{
					"machine_downtime":{
						"99":[{"offset":"1h","duration":"1h"}]
					}
				}
			}
		}`
		req := httptest.NewRequest(http.MethodPost, "/api/v1/problems", bytes.NewBufferString(body))
		req.Header.Set("Content-Type", "application/json")
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)

		require.Equal(t, http.StatusUnprocessableEntity, rec.Code)
		assert.False(t, probRepo.createCalled)
		var resp struct {
			Error   handlers.ErrorCode        `json:"error"`
			Details codec.ConstraintsErrorDTO `json:"details"`
		}
		require.NoError(t, json.Unmarshal(rec.Body.Bytes(), &resp))
		assert.Equal(t, handlers.ErrCodeInvalidConstraints, resp.Error)
		assert.Equal(t, []core.MachineID{99}, resp.Details.UnknownMachineIDs)
	})
}

func TestUploadProblemHandler(t *testing.T) {
	gin.SetMode(gin.TestMode)
	logger := zap.NewNop()

	t.Run("ValidOrderFileReturns201", func(t *testing.T) {
		cfgID := uuid.New()
		probID := uuid.New()
		cfgRepo := &mockFactoryConfigRepo{record: validFactoryConfigRecord(cfgID)}
		probRepo := &mockProblemRepo{createID: probID}

		router := gin.New()
		router.POST("/api/v1/problems/upload", NewUploadHandler(probservice.New(cfgRepo, probRepo), logger))

		var body bytes.Buffer
		writer := multipart.NewWriter(&body)
		require.NoError(t, writer.WriteField("factory_config_id", cfgID.String()))
		part, err := writer.CreateFormFile("file", "order.json")
		require.NoError(t, err)
		_, err = part.Write([]byte(`{"orders":[{"job_template_id":101,"amount":3}]}`))
		require.NoError(t, err)
		require.NoError(t, writer.Close())

		req := httptest.NewRequest(http.MethodPost, "/api/v1/problems/upload", &body)
		req.Header.Set("Content-Type", writer.FormDataContentType())
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)

		assert.Equal(t, http.StatusCreated, rec.Code)
		assert.True(t, probRepo.createCalled)
	})

	t.Run("InvalidOrderFileReturns422", func(t *testing.T) {
		cfgID := uuid.New()
		cfgRepo := &mockFactoryConfigRepo{record: validFactoryConfigRecord(cfgID)}
		probRepo := &mockProblemRepo{}

		router := gin.New()
		router.POST("/api/v1/problems/upload", NewUploadHandler(probservice.New(cfgRepo, probRepo), logger))

		var body bytes.Buffer
		writer := multipart.NewWriter(&body)
		require.NoError(t, writer.WriteField("factory_config_id", cfgID.String()))
		part, err := writer.CreateFormFile("file", "order.json")
		require.NoError(t, err)
		_, err = part.Write([]byte(`{"orders":[{"job_template_id":9999,"amount":1}]}`))
		require.NoError(t, err)
		require.NoError(t, writer.Close())

		req := httptest.NewRequest(http.MethodPost, "/api/v1/problems/upload", &body)
		req.Header.Set("Content-Type", writer.FormDataContentType())
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)

		assert.Equal(t, http.StatusUnprocessableEntity, rec.Code)
		assert.False(t, probRepo.createCalled)
	})
}

func TestGetListDeleteProblemHandlers(t *testing.T) {
	gin.SetMode(gin.TestMode)
	logger := zap.NewNop()

	cfgID := uuid.New()
	probID := uuid.New()
	sampleRec := domain.Problem{
		ID:              probID,
		FactoryConfigID: cfgID,
		CreatedAt:       time.Now(),
		Order:           core.Order{{JobTemplateID: 101, Amount: 1}},
		Problem:         core.Problem{},
	}

	t.Run("GetByIDReturns200", func(t *testing.T) {
		repo := &mockProblemRepo{record: sampleRec}
		svc := probservice.New(nil, repo)
		router := gin.New()
		router.GET("/api/v1/problems/:id", NewGetHandler(svc, logger))

		req := httptest.NewRequest(http.MethodGet, "/api/v1/problems/"+probID.String(), nil)
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)

		assert.Equal(t, http.StatusOK, rec.Code)
		var resp problemResponse
		require.NoError(t, json.Unmarshal(rec.Body.Bytes(), &resp))
		assert.Equal(t, probID, resp.ID)
		assert.Equal(t, cfgID, resp.FactoryConfigID)
	})

	t.Run("ListByFactoryConfigReturns200", func(t *testing.T) {
		repo := &mockProblemRepo{listRecords: []domain.Problem{sampleRec}}
		svc := probservice.New(nil, repo)
		router := gin.New()
		router.GET("/api/v1/factory-configs/:id/problems", NewListByFactoryConfigHandler(svc, logger))

		req := httptest.NewRequest(http.MethodGet, "/api/v1/factory-configs/"+cfgID.String()+"/problems", nil)
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)

		assert.Equal(t, http.StatusOK, rec.Code)
		var resp listProblemsResponse
		require.NoError(t, json.Unmarshal(rec.Body.Bytes(), &resp))
		assert.Len(t, resp.Items, 1)
	})

	t.Run("DeleteReturns204", func(t *testing.T) {
		repo := &mockProblemRepo{}
		svc := probservice.New(nil, repo)
		router := gin.New()
		router.DELETE("/api/v1/problems/:id", NewDeleteHandler(svc, logger))

		req := httptest.NewRequest(http.MethodDelete, "/api/v1/problems/"+probID.String(), nil)
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)

		assert.Equal(t, http.StatusNoContent, rec.Code)
		assert.Equal(t, probID, repo.deletedID)
	})

	t.Run("PatchNameReturns204", func(t *testing.T) {
		repo := &mockProblemRepo{}
		svc := probservice.New(nil, repo)
		router := gin.New()
		router.PATCH("/api/v1/problems/:id", NewUpdateNameHandler(svc, logger))

		req := httptest.NewRequest(http.MethodPatch, "/api/v1/problems/"+probID.String(), bytes.NewBufferString(`{"name":"Renamed"}`))
		req.Header.Set("Content-Type", "application/json")
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)

		assert.Equal(t, http.StatusNoContent, rec.Code)
		require.NotNil(t, repo.updatedName)
		assert.Equal(t, "Renamed", *repo.updatedName)
	})

	t.Run("PatchNameNotFoundReturns404", func(t *testing.T) {
		repo := &mockProblemRepo{updateErr: sql.ErrNoRows}
		svc := probservice.New(nil, repo)
		router := gin.New()
		router.PATCH("/api/v1/problems/:id", NewUpdateNameHandler(svc, logger))

		req := httptest.NewRequest(http.MethodPatch, "/api/v1/problems/"+probID.String(), bytes.NewBufferString(`{"name":"Renamed"}`))
		req.Header.Set("Content-Type", "application/json")
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)

		assert.Equal(t, http.StatusNotFound, rec.Code)
	})
}
