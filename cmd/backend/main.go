package main

import (
	"context"
	"os"
	"os/signal"
	"syscall"

	"github.com/velosypedno/jobshop/internal/backend"
	"go.uber.org/zap"
)

func main() {
	os.Exit(run())
}

func run() int {
	l := backend.NewLogger()
	defer func() { _ = l.Sync() }()

	ctx, cancel := signal.NotifyContext(context.Background(), syscall.SIGTERM, syscall.SIGINT)
	defer cancel()

	cfg, err := backend.Load()
	if err != nil {
		l.Error("Failed to load config", zap.Error(err))
		return 1
	}

	l.Info("Creating app...")
	app := backend.New(cfg, l)
	l.Info("App created")

	l.Info("Running app...")
	if err := app.Run(ctx); err != nil {
		l.Error("Failed to run app", zap.Error(err))
		return 1
	}

	l.Info("App stopped successfully")
	return 0
}
