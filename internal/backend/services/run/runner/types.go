package runner

import (
	"context"
	"encoding/json"
	"time"

	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/pkg/dag/core"
)

type SolverSpec struct {
	Meta   core.SolverMeta
	Name   string
	Params json.RawMessage
}

type Task struct {
	ID      uuid.UUID
	Problem *core.Problem
	Solver  SolverSpec
}

type Result struct {
	TaskID      uuid.UUID
	FinishedAt  time.Time
	RuntimeMs   int64
	Solution    core.Solution
	Telemetry   core.Telemetry
	Makespan    time.Duration
	Utilization float64
}

type Observer interface {
	OnStart(ctx context.Context, taskID uuid.UUID, startedAt time.Time) bool
	OnComplete(ctx context.Context, res Result)
	OnFail(ctx context.Context, taskID uuid.UUID, finishedAt time.Time, err error)
}

type NoopObserver struct{}

func (NoopObserver) OnStart(context.Context, uuid.UUID, time.Time) bool  { return true }
func (NoopObserver) OnComplete(context.Context, Result)                  {}
func (NoopObserver) OnFail(context.Context, uuid.UUID, time.Time, error) {}
