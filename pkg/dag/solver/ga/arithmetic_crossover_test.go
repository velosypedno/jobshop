package ga

import (
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/velosypedno/jobshop/pkg/dag/core"
)

func TestArithmeticMeanCrossover(t *testing.T) {
	p1 := &gaIndividual{weights: []float64{0.2, 0.8, 0.0, 1.0}, fitness: 0.5}
	p2 := &gaIndividual{weights: []float64{0.6, 0.4, 1.0, 0.5}, fitness: 0.3}

	child := arithmeticMeanCrossover(p1, p2, 1.0)
	require.Len(t, child, 4)
	assert.InDeltaSlice(t, []float64{0.4, 0.6, 0.5, 0.75}, child, 1e-9)

	noCross := arithmeticMeanCrossover(p1, p2, 0.0)
	assert.Equal(t, p1.weights, noCross)
}

func TestArithmeticCrossoverSolverSolveAndTelemetry(t *testing.T) {
	prob := &core.Problem{
		Machines: []*core.Machine{
			{ID: 0, Type: 1, Name: "CNC-1"},
		},
		Jobs: []*core.Job{
			{
				ID:   0,
				Name: "Part A",
				Ops: map[core.OpID]*core.Operation{
					0: {ID: 0, Name: "Cut", Modes: []core.ProcessingOption{{MachineType: 1, ProcessingTime: 5 * time.Minute}}, Successors: []core.OpID{1}},
					1: {ID: 1, Name: "Polish", Modes: []core.ProcessingOption{{MachineType: 1, ProcessingTime: 3 * time.Minute}}, Predecessors: []core.OpID{0}},
				},
			},
		},
	}

	s := NewArithmeticCrossover(10, 5, 0.1, 0.9, 0.2, "GA Mean Test")
	assert.Equal(t, ArithmeticCrossoverMeta, s.Meta())

	res := s.Solve(prob)
	assert.Equal(t, 8*time.Minute, res.Solution.GetPeriod().Duration)

	tel, ok := res.Telemetry.(Telemetry)
	require.True(t, ok)
	assert.Equal(t, ArithmeticCrossoverMeta, tel.TelemetryMeta())
	assert.Equal(t, 5, tel.TotalGenerations)
	assert.Len(t, tel.Generations, 6)
}
