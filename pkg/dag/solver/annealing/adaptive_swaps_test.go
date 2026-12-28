package annealing

import (
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/velosypedno/jobshop/pkg/dag/core"
)

func TestAdaptiveSwapsForTemp(t *testing.T) {
	// At T0 -> maxSwaps, at midpoint -> middle, near Tmin -> 1.
	assert.Equal(t, 5, adaptiveSwapsForTemp(1000, 1000, 0.1, 5))
	assert.Equal(t, 3, adaptiveSwapsForTemp(500.05, 1000, 0.1, 5))
	assert.Equal(t, 2, adaptiveSwapsForTemp(250, 1000, 0.1, 5))
	assert.Equal(t, 1, adaptiveSwapsForTemp(50, 1000, 0.1, 5))
	assert.Equal(t, 1, adaptiveSwapsForTemp(0.1, 1000, 0.1, 5))
	assert.Equal(t, 1, adaptiveSwapsForTemp(0.01, 1000, 0.1, 5))

	// maxSwaps <= 1 always returns 1.
	assert.Equal(t, 1, adaptiveSwapsForTemp(1000, 1000, 0.1, 1))
	assert.Equal(t, 1, adaptiveSwapsForTemp(1000, 1000, 0.1, 0))
}

func TestAdaptiveSwapsSolverSolveAndTelemetry(t *testing.T) {
	prob := &core.Problem{
		Machines: []*core.Machine{
			{ID: 1, Type: 1, Name: "CNC-1"},
		},
		Jobs: []*core.Job{
			{
				ID:   1,
				Name: "Part A",
				Ops: map[core.OpID]*core.Operation{
					0: {ID: 0, Name: "Cut", Modes: []core.ProcessingOption{{MachineType: 1, ProcessingTime: 5 * time.Minute}}, Successors: []core.OpID{1}},
					1: {ID: 1, Name: "Polish", Modes: []core.ProcessingOption{{MachineType: 1, ProcessingTime: 3 * time.Minute}}, Predecessors: []core.OpID{0}},
				},
			},
		},
	}

	s := NewAdaptiveSwaps(100, 1, 0.8, 10, 5, "SA Adaptive Test")
	assert.Equal(t, AdaptiveSwapsMeta, s.Meta())

	res := s.Solve(prob)
	assert.Equal(t, 8*time.Minute, res.Solution.GetPeriod().Duration)

	tel, ok := res.Telemetry.(Telemetry)
	require.True(t, ok)
	assert.Equal(t, AdaptiveSwapsMeta, tel.TelemetryMeta())
	assert.Greater(t, tel.TotalSteps, 0)
	assert.Greater(t, tel.TotalEvaluations, 1)
}
