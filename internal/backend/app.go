package backend

import (
	"context"
	"database/sql"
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
	runservice "github.com/velosypedno/jobshop/internal/backend/services/run"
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
	cfg        *Config
	DB         *sql.DB
	API        *http.Server
	RunService *runservice.Service
	l          *zap.Logger
}

func New(cfg *Config, l *zap.Logger) *App {
	return &App{
		cfg: cfg,
		l:   l,
	}
}

func (a *App) Run(ctx context.Context) error {
	var err error

	// db
	a.DB, err = sql.Open(a.cfg.DB.Driver, a.cfg.DB.DSN())
	if err != nil {
		return err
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

	// background run coordinator & worker pool
	a.RunService = runservice.New(
		a.cfg.Runner.Workers,
		runRepo,
		problemRepo,
		solverRepo,
		solutionRepo,
		solverRegistry,
		a.l,
	)
	if err := a.RunService.Start(ctx); err != nil {
		return fmt.Errorf("start run service: %w", err)
	}

	// api
	router := a.setupRouter(
		solverRegistry,
		factoryConfigRepo,
		problemRepo,
		solverRepo,
		batchRepo,
		runSetRepo,
		runRepo,
		solutionRepo,
	)
	a.API = &http.Server{
		Addr:        ":" + a.cfg.Srv.Port,
		Handler:     router,
		ReadTimeout: readTimeout,
	}
	go func() {
		if err := a.API.ListenAndServe(); err != nil {
			a.l.Error("API server error", zap.Error(err))
		}
	}()
	a.l.Info("API server started", zap.String("port", a.cfg.Srv.Port))

	// wait for shutdown signal
	<-ctx.Done()
	a.l.Info("Shutdown signal received")

	// graceful shutdown
	timeoutCtx, cancel := context.WithTimeout(context.Background(), shutdownTimeout)
	defer cancel()
	a.l.Info("Shutting down...")
	err = a.shutdown(timeoutCtx)
	if err != nil {
		a.l.Error("Shutdown error", zap.Error(err))
	}
	return err
}

func (a *App) shutdown(timeoutCtx context.Context) error {
	var shutdownErr error

	// api
	if a.API != nil {
		if err := a.API.Shutdown(timeoutCtx); err != nil {
			wrapped := fmt.Errorf("shutdown api server: %w", err)
			a.l.Error("Shutdown API server error", zap.Error(wrapped))
			shutdownErr = wrapped
		} else {
			a.l.Info("API server shutdown successfully")
		}
	}

	// run service (wait for in-flight workers before closing DB)
	if a.RunService != nil {
		a.RunService.Wait()
		a.l.Info("Run service shutdown successfully")
	}

	// db
	if a.DB != nil {
		if err := a.DB.Close(); err != nil {
			wrapped := fmt.Errorf("shutdown db: %w", err)
			a.l.Error("Shutdown DB error", zap.Error(wrapped))
			if shutdownErr == nil {
				shutdownErr = wrapped
			}
		} else {
			a.l.Info("DB shutdown successfully")
		}
	}
	return shutdownErr
}

func (a *App) setupRouter(
	solverRegistry *registry.Registry,
	factoryConfigRepo *factoryconfigrepo.Repo,
	problemRepo *problemrepo.Repo,
	solverRepo *solverrepo.Repo,
	batchRepo *batchrepo.Repo,
	runSetRepo *runsetrepo.Repo,
	runRepo *runrepo.Repo,
	solutionRepo *solutionrepo.Repo,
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
			factoryConfigs.POST("", factoryconfig.NewCreateHandler(factoryConfigRepo, a.l))
			factoryConfigs.POST("/upload", factoryconfig.NewUploadHandler(factoryConfigRepo, a.l))
			factoryConfigs.POST("/validate", factoryconfig.NewValidateHandler(a.l))
			factoryConfigs.GET("", factoryconfig.NewListHandler(factoryConfigRepo, a.l))
			factoryConfigs.GET("/:id", factoryconfig.NewGetHandler(factoryConfigRepo, a.l))
			factoryConfigs.PATCH("/:id", factoryconfig.NewUpdateNameHandler(factoryConfigRepo, a.l))
			factoryConfigs.GET("/:id/problems", problemhandlers.NewListByFactoryConfigHandler(problemRepo, a.l))
			factoryConfigs.DELETE("/:id", factoryconfig.NewDeleteHandler(factoryConfigRepo, a.l))
		}

		problems := v1.Group("/problems")
		{
			problems.POST("", problemhandlers.NewCreateHandler(factoryConfigRepo, problemRepo, a.l))
			problems.POST("/upload", problemhandlers.NewUploadHandler(factoryConfigRepo, problemRepo, a.l))
			problems.GET("", problemhandlers.NewListHandler(problemRepo, a.l))
			problems.GET("/:id", problemhandlers.NewGetHandler(problemRepo, a.l))
			problems.PATCH("/:id", problemhandlers.NewUpdateNameHandler(problemRepo, a.l))
			problems.DELETE("/:id", problemhandlers.NewDeleteHandler(problemRepo, a.l))
		}

		solverBuilders := v1.Group("/solver-builders")
		{
			solverBuilders.GET("", solverbuilderhandlers.NewListHandler(solverRegistry))
			solverBuilders.GET("/:family/:subtype/:version", solverbuilderhandlers.NewGetHandler(solverRegistry))
		}

		solvers := v1.Group("/solvers")
		{
			solvers.POST("", solverhandlers.NewCreateHandler(solverRegistry, solverRepo, a.l))
			solvers.POST("/validate", solverhandlers.NewValidateHandler(solverRegistry, a.l))
			solvers.GET("", solverhandlers.NewListHandler(solverRegistry, solverRepo, a.l))
			solvers.GET("/:id", solverhandlers.NewGetHandler(solverRegistry, solverRepo, a.l))
			solvers.PATCH("/:id", solverhandlers.NewUpdateMetadataHandler(solverRegistry, solverRepo, a.l))
			solvers.DELETE("/:id", solverhandlers.NewDeleteHandler(solverRepo, a.l))
		}

		batches := v1.Group("/batches")
		{
			batches.POST("", batchhandlers.NewCreateHandler(problemRepo, solverRepo, batchRepo, runSetRepo, runRepo, solverRegistry, a.RunService, a.l))
			batches.GET("", batchhandlers.NewListHandler(batchRepo, a.l))
			batches.GET("/:id", batchhandlers.NewGetHandler(batchRepo, a.l))
			batches.PATCH("/:id", batchhandlers.NewUpdateMetadataHandler(batchRepo, a.l))
			batches.DELETE("/:id", batchhandlers.NewDeleteHandler(batchRepo, a.l))
		}

		runSets := v1.Group("/run-sets")
		{
			runSets.POST("", runsethandlers.NewCreateHandler(problemRepo, solverRepo, runSetRepo, runRepo, solverRegistry, a.RunService, a.l))
			runSets.GET("", runsethandlers.NewListHandler(runSetRepo, a.l))
			runSets.GET("/:id", runsethandlers.NewGetHandler(runSetRepo, a.l))
			runSets.GET("/:id/metrics", runsethandlers.NewMetricsHandler(runSetRepo, a.l))
			runSets.PATCH("/:id", runsethandlers.NewUpdateMetadataHandler(runSetRepo, a.l))
			runSets.DELETE("/:id", runsethandlers.NewDeleteHandler(runSetRepo, a.l))
		}

		runs := v1.Group("/runs")
		{
			runs.GET("", runhandlers.NewListHandler(runRepo, a.l))
			runs.GET("/:id", runhandlers.NewGetHandler(runRepo, solutionRepo, a.l))
			runs.DELETE("/:id", runhandlers.NewDeleteHandler(runRepo, a.l))
		}

		solutions := v1.Group("/solutions")
		{
			solutions.GET("/:id", solutionhandlers.NewGetHandler(solutionRepo, a.l))
		}

		v1.GET("/search", searchhandlers.NewSearchHandler(factoryConfigRepo, problemRepo, solverRepo, solverRegistry, a.l))
	}
	return router
}
