package engine

import (
	"errors"
	"time"

	"github.com/velosypedno/jobshop/pkg/dag/core"
)

type Report struct {
	Solution        *core.Solution
	Telemetry       core.Telemetry
	SolverMetrics   SolverMetrics
	SolutionMetrics SolutionMetrics
}

type SolverMetrics struct {
	SolverType        string
	SolverName        string
	SolverDescription string
	SchedulingTime    time.Duration
}

type SolutionMetrics struct {
	MakeSpan         time.Duration
	UtilizationLevel float64
}

var ErrNoSolverSet = errors.New("no solver set")

type Engine struct {
	solver core.Solver
}

func New(solver core.Solver) *Engine {
	return &Engine{
		solver: solver,
	}
}

func (e *Engine) Solve(p *core.Problem) (Report, error) {
	if e.solver == nil {
		return Report{}, ErrNoSolverSet
	}

	startPlanning := time.Now()
	solveRes := e.solver.Solve(p)
	solution := solveRes.Solution

	metaInfo := SolverMetrics{
		SolverName:        e.solver.Name(),
		SolverType:        e.solver.Type(),
		SolverDescription: e.solver.Description(),
		SchedulingTime:    time.Since(startPlanning),
	}

	workflowPeriod := solution.GetPeriod()
	makeSpan := workflowPeriod.Duration
	utilization := 0.0
	if makeSpan > 0 {
		utilization = solution.GerUtilizationLevel()
	}

	report := Report{
		Solution:  &solution,
		Telemetry: solveRes.Telemetry,
		SolutionMetrics: SolutionMetrics{
			MakeSpan:         makeSpan,
			UtilizationLevel: utilization,
		},
		SolverMetrics: metaInfo,
	}

	return report, nil
}
