package backend

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"net/http"
	"os"
	"time"

	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
	"github.com/kelseyhightower/envconfig"
	_ "github.com/lib/pq"
	batchhandlers "github.com/velosypedno/jobshop/internal/backend/handlers/batch"
	factoryconfig "github.com/velosypedno/jobshop/internal/backend/handlers/factory_config"
	problemhandlers "github.com/velosypedno/jobshop/internal/backend/handlers/problem"
	runhandlers "github.com/velosypedno/jobshop/internal/backend/handlers/run"
	runsethandlers "github.com/velosypedno/jobshop/internal/backend/handlers/run_set"
	searchhandlers "github.com/velosypedno/jobshop/internal/backend/handlers/search"
	solutionhandlers "github.com/velosypedno/jobshop/internal/backend/handlers/solution"
	solverhandlers "github.com/velosypedno/jobshop/internal/backend/handlers/solver"
	solverbuilderhandlers "github.com/velosypedno/jobshop/internal/backend/handlers/solver_builder"
	"github.com/velosypedno/jobshop/internal/backend/registry"
	batchrepo "github.com/velosypedno/jobshop/internal/backend/repos/batch"
	factoryconfigrepo "github.com/velosypedno/jobshop/internal/backend/repos/factory_config"
	problemrepo "github.com/velosypedno/jobshop/internal/backend/repos/problem"
	runrepo "github.com/velosypedno/jobshop/internal/backend/repos/run"
	runsetrepo "github.com/velosypedno/jobshop/internal/backend/repos/run_set"
	solutionrepo "github.com/velosypedno/jobshop/internal/backend/repos/solution"
	solverrepo "github.com/velosypedno/jobshop/internal/backend/repos/solver"
	batchservice "github.com/velosypedno/jobshop/internal/backend/services/batch"
	executorservice "github.com/velosypedno/jobshop/internal/backend/services/executor"
	fcservice "github.com/velosypedno/jobshop/internal/backend/services/factory_config"
	probservice "github.com/velosypedno/jobshop/internal/backend/services/problem"
	runservice "github.com/velosypedno/jobshop/internal/backend/services/run"
	runsetservice "github.com/velosypedno/jobshop/internal/backend/services/run_set"
	searchservice "github.com/velosypedno/jobshop/internal/backend/services/search"
	solverservice "github.com/velosypedno/jobshop/internal/backend/services/solver"
	"go.uber.org/zap"
	"go.uber.org/zap/zapcore"
)

func NewLogger() *zap.Logger {
	encoderCfg := zap.NewProductionEncoderConfig()
	encoderCfg.EncodeTime = zapcore.ISO8601TimeEncoder
	consoleEncoder := zapcore.NewConsoleEncoder(encoderCfg)
	consoleWriter := zapcore.Lock(os.Stdout)

	level := zapcore.InfoLevel
	consoleCore := zapcore.NewCore(consoleEncoder, consoleWriter, level)
	core := zapcore.NewTee(consoleCore)
	logger := zap.New(core, zap.AddCaller())
	return logger
}

type DBConfig struct {
	Driver string `envconfig:"DB_DRIVER" required:"true"`
	Host   string `envconfig:"DB_HOST" required:"true"`
	Port   string `envconfig:"DB_PORT" required:"true"`
	User   string `envconfig:"DB_USER" required:"true"`
	Pass   string `envconfig:"DB_PASSWORD" required:"true"`
	Name   string `envconfig:"DB_NAME" required:"true"`
}

func (c DBConfig) DSN() string {
	return fmt.Sprintf(
		"host=%s port=%s user=%s password=%s dbname=%s sslmode=disable",
		c.Host, c.Port, c.User, c.Pass, c.Name,
	)
}

type SrvConfig struct {
	Port string `envconfig:"API_PORT" required:"true"`
}

type CORSConfig struct {
	AllowOrigins     []string `envconfig:"CORS_ALLOW_ORIGINS" required:"true"`
	AllowMethods     []string `envconfig:"CORS_ALLOW_METHODS" required:"true"`
	AllowHeaders     []string `envconfig:"CORS_ALLOW_HEADERS" required:"true"`
	ExposeHeaders    []string `envconfig:"CORS_EXPOSE_HEADERS" required:"true"`
	AllowCredentials bool     `envconfig:"CORS_ALLOW_CREDENTIALS" required:"true"`
	MaxAge           int      `envconfig:"CORS_MAX_AGE" required:"true"`
}

type RunnerConfig struct {
	Workers int `envconfig:"RUNNER_WORKERS" default:"0"`
}

type Config struct {
	DB     DBConfig
	Srv    SrvConfig
	CORS   CORSConfig
	Runner RunnerConfig
}

func Load() (*Config, error) {
	var cfg Config
	if err := envconfig.Process("", &cfg); err != nil {
		return nil, err
	}

	return &cfg, nil
}

const (
	shutdownTimeout = 20 * time.Second
	readTimeout     = 15 * time.Second
)

type App struct {
	cfg      *Config
	DB       *sql.DB
	API      *http.Server
	Executor *executorservice.Service
	l        *zap.Logger
}

func New(cfg *Config, l *zap.Logger) *App {
	return &App{
		cfg: cfg,
		l:   l,
	}
}

func (a *App) Run(ctx context.Context) (runErr error) {
	runCtx, runCancel := context.WithCancel(ctx)
	defer func() {
		runCancel()
		timeoutCtx, cancel := context.WithTimeout(context.Background(), shutdownTimeout)
		defer cancel()
		a.l.Info("Shutting down...")
		if err := a.shutdown(timeoutCtx); err != nil {
			a.l.Error("Shutdown error", zap.Error(err))
			runErr = errors.Join(runErr, err)
		}
	}()

	var err error

	// db
	a.DB, err = sql.Open(a.cfg.DB.Driver, a.cfg.DB.DSN())
	if err != nil {
		return fmt.Errorf("open db: %w", err)
	}
	if err := a.DB.PingContext(runCtx); err != nil {
		return fmt.Errorf("ping db: %w", err)
	}
	a.l.Info("DB connected")

	// registry
	solverRegistry, err := registry.Default()
	if err != nil {
		return fmt.Errorf("init solver registry: %w", err)
	}

	// repos
	factoryConfigRepo := factoryconfigrepo.New(a.DB)
	problemRepo := problemrepo.New(a.DB)
	solverRepo := solverrepo.New(a.DB)
	batchRepo := batchrepo.New(a.DB)
	runSetRepo := runsetrepo.New(a.DB)
	runRepo := runrepo.New(a.DB)
	solutionRepo := solutionrepo.New(a.DB)

	// services
	factoryConfigService := fcservice.New(factoryConfigRepo)
	problemService := probservice.New(factoryConfigRepo, problemRepo)
	solverService := solverservice.New(solverRegistry, solverRepo)
	runService := runservice.New(runRepo, solutionRepo)
	a.Executor = executorservice.New(
		a.cfg.Runner.Workers,
		runRepo,
		problemRepo,
		solverRepo,
		solutionRepo,
		solverRegistry,
		a.l,
	)
	if err := a.Executor.Start(runCtx); err != nil {
		return fmt.Errorf("start executor service: %w", err)
	}
	runSetService := runsetservice.New(problemRepo, solverRepo, runSetRepo, runRepo, solverRegistry, a.Executor)
	batchService := batchservice.New(problemRepo, solverRepo, batchRepo, runSetRepo, runRepo, solverRegistry, a.Executor)
	searchService := searchservice.New(factoryConfigRepo, problemRepo, solverRepo, solverRegistry)

	// api
	router := a.setupRouter(
		factoryConfigService,
		problemService,
		solverService,
		batchService,
		runSetService,
		runService,
		searchService,
	)
	a.API = &http.Server{
		Addr:        ":" + a.cfg.Srv.Port,
		Handler:     router,
		ReadTimeout: readTimeout,
	}

	serverErr := make(chan error, 1)
	go func() {
		if err := a.API.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			serverErr <- err
		}
	}()
	a.l.Info("API server started", zap.String("port", a.cfg.Srv.Port))

	select {
	case <-runCtx.Done():
		a.l.Info("Shutdown signal received")
		return nil
	case err := <-serverErr:
		a.l.Error("API server error", zap.Error(err))
		return fmt.Errorf("api server: %w", err)
	}
}

func (a *App) shutdown(timeoutCtx context.Context) error {
	var errs []error

	// api
	if a.API != nil {
		if err := a.API.Shutdown(timeoutCtx); err != nil {
			wrapped := fmt.Errorf("shutdown api server: %w", err)
			a.l.Error("Shutdown API server error", zap.Error(wrapped))
			errs = append(errs, wrapped)
		} else {
			a.l.Info("API server shutdown successfully")
		}
		a.API = nil
	}

	// executor
	if a.Executor != nil {
		a.Executor.Wait()
		a.l.Info("Executor shutdown successfully")
		a.Executor = nil
	}

	// db
	if a.DB != nil {
		if err := a.DB.Close(); err != nil {
			wrapped := fmt.Errorf("shutdown db: %w", err)
			a.l.Error("Shutdown DB error", zap.Error(wrapped))
			errs = append(errs, wrapped)
		} else {
			a.l.Info("DB shutdown successfully")
		}
		a.DB = nil
	}
	return errors.Join(errs...)
}

func (a *App) setupRouter(
	factoryConfigSvc *fcservice.Service,
	problemSvc *probservice.Service,
	solverSvc *solverservice.Service,
	batchSvc *batchservice.Service,
	runSetSvc *runsetservice.Service,
	runSvc *runservice.Service,
	searchSvc *searchservice.Service,
) *gin.Engine {
	router := gin.Default()
	router.Use(cors.New(cors.Config{
		AllowOrigins:     a.cfg.CORS.AllowOrigins,
		AllowMethods:     a.cfg.CORS.AllowMethods,
		AllowHeaders:     a.cfg.CORS.AllowHeaders,
		ExposeHeaders:    a.cfg.CORS.ExposeHeaders,
		AllowCredentials: a.cfg.CORS.AllowCredentials,
		MaxAge:           time.Duration(a.cfg.CORS.MaxAge) * time.Second,
	}))
	router.GET("/ping", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"message": "pong"})
	})

	api := router.Group("/api")
	v1 := api.Group("/v1")
	{
		factoryConfigs := v1.Group("/factory-configs")
		{
			factoryConfigs.POST("", factoryconfig.NewCreateHandler(factoryConfigSvc, a.l))
			factoryConfigs.POST("/upload", factoryconfig.NewUploadHandler(factoryConfigSvc, a.l))
			factoryConfigs.POST("/validate", factoryconfig.NewValidateHandler(factoryConfigSvc, a.l))
			factoryConfigs.GET("", factoryconfig.NewListHandler(factoryConfigSvc, a.l))
			factoryConfigs.GET("/:id", factoryconfig.NewGetHandler(factoryConfigSvc, a.l))
			factoryConfigs.PATCH("/:id", factoryconfig.NewUpdateNameHandler(factoryConfigSvc, a.l))
			factoryConfigs.GET("/:id/problems", problemhandlers.NewListByFactoryConfigHandler(problemSvc, a.l))
			factoryConfigs.DELETE("/:id", factoryconfig.NewDeleteHandler(factoryConfigSvc, a.l))
		}

		problems := v1.Group("/problems")
		{
			problems.POST("", problemhandlers.NewCreateHandler(problemSvc, a.l))
			problems.POST("/upload", problemhandlers.NewUploadHandler(problemSvc, a.l))
			problems.GET("", problemhandlers.NewListHandler(problemSvc, a.l))
			problems.GET("/:id", problemhandlers.NewGetHandler(problemSvc, a.l))
			problems.PATCH("/:id", problemhandlers.NewUpdateNameHandler(problemSvc, a.l))
			problems.DELETE("/:id", problemhandlers.NewDeleteHandler(problemSvc, a.l))
		}

		solverBuilders := v1.Group("/solver-builders")
		{
			solverBuilders.GET("", solverbuilderhandlers.NewListHandler(solverSvc))
			solverBuilders.GET("/:family/:subtype/:version", solverbuilderhandlers.NewGetHandler(solverSvc))
		}

		solvers := v1.Group("/solvers")
		{
			solvers.POST("", solverhandlers.NewCreateHandler(solverSvc, a.l))
			solvers.POST("/validate", solverhandlers.NewValidateHandler(solverSvc, a.l))
			solvers.GET("", solverhandlers.NewListHandler(solverSvc, a.l))
			solvers.GET("/:id", solverhandlers.NewGetHandler(solverSvc, a.l))
			solvers.PATCH("/:id", solverhandlers.NewUpdateMetadataHandler(solverSvc, a.l))
			solvers.DELETE("/:id", solverhandlers.NewDeleteHandler(solverSvc, a.l))
		}

		batches := v1.Group("/batches")
		{
			batches.POST("", batchhandlers.NewCreateHandler(batchSvc, a.l))
			batches.GET("", batchhandlers.NewListHandler(batchSvc, a.l))
			batches.GET("/:id", batchhandlers.NewGetHandler(batchSvc, a.l))
			batches.POST("/:id/expand", batchhandlers.NewExpandHandler(batchSvc, a.l))
			batches.PATCH("/:id", batchhandlers.NewUpdateMetadataHandler(batchSvc, a.l))
			batches.DELETE("/:id", batchhandlers.NewDeleteHandler(batchSvc, a.l))
		}

		runSets := v1.Group("/run-sets")
		{
			runSets.POST("", runsethandlers.NewCreateHandler(runSetSvc, a.l))
			runSets.GET("", runsethandlers.NewListHandler(runSetSvc, a.l))
			runSets.GET("/:id", runsethandlers.NewGetHandler(runSetSvc, a.l))
			runSets.GET("/:id/metrics", runsethandlers.NewMetricsHandler(runSetSvc, a.l))
			runSets.PATCH("/:id", runsethandlers.NewUpdateMetadataHandler(runSetSvc, a.l))
			runSets.DELETE("/:id", runsethandlers.NewDeleteHandler(runSetSvc, a.l))
		}

		runs := v1.Group("/runs")
		{
			runs.GET("", runhandlers.NewListHandler(runSvc, a.l))
			runs.GET("/:id", runhandlers.NewGetHandler(runSvc, a.l))
			runs.DELETE("/:id", runhandlers.NewDeleteHandler(runSvc, a.l))
		}

		solutions := v1.Group("/solutions")
		{
			solutions.GET("/:id", solutionhandlers.NewGetHandler(runSvc, a.l))
		}

		v1.GET("/search", searchhandlers.NewSearchHandler(searchSvc, a.l))
	}
	return router
}
