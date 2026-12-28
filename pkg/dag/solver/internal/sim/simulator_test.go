package sim

import (
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/velosypedno/jobshop/pkg/dag/core"
)

func TestFactorySimulatorRespectsMachineDowntime(t *testing.T) {
	// Machine 1 is down [0, 30m) and [1h, 2h).
	// Op 0 takes 20m -> fits in gap [30m, 50m).
	// Op 1 takes 20m -> doesn't fit in [50m, 1h), so must start at 2h -> [2h, 2h20m).
	dt, err := core.NewMachineDowntime(map[core.MachineID][]core.Period{
		1: {
			{Offset: 0, Duration: 30 * time.Minute},
			{Offset: 1 * time.Hour, Duration: 1 * time.Hour},
		},
	})
	require.NoError(t, err)

	base := &core.Problem{
		Machines: []*core.Machine{{ID: 1, Type: 1, Name: "CNC-1"}},
		Jobs: []*core.Job{
			{
				ID: 1,
				Ops: map[core.OpID]*core.Operation{
					0: {ID: 0, Name: "Op0", Modes: []core.ProcessingOption{{MachineType: 1, ProcessingTime: 20 * time.Minute}}},
					1: {ID: 1, Name: "Op1", Modes: []core.ProcessingOption{{MachineType: 1, ProcessingTime: 20 * time.Minute}}},
				},
			},
		},
	}
	problem, err := base.WithConstraints(core.Constraints{
		Hard: core.HardConstraints{MachineDowntime: dt},
	})
	require.NoError(t, err)

	simulator := NewFactorySimulator(problem)
	res := simulator.Simulate([]float64{0.1, 0.2})

	require.Len(t, res.Solution.OperationMap, 2)
	assert.Equal(t, 30*time.Minute, res.Solution.OperationMap[0].Period.Offset)
	assert.Equal(t, 50*time.Minute, res.Solution.OperationMap[0].Period.End())
	assert.Equal(t, 2*time.Hour, res.Solution.OperationMap[1].Period.Offset)
	assert.Equal(t, 2*time.Hour+20*time.Minute, res.Solution.OperationMap[1].Period.End())
	assert.Equal(t, (2*time.Hour + 20*time.Minute).Seconds(), res.Cost)
}

func TestFactorySimulatorPrefersAvailableParallelMachineOverDownMachine(t *testing.T) {
	// Machine 1 is down [0, 2h), Machine 2 has no downtime.
	dt, err := core.NewMachineDowntime(map[core.MachineID][]core.Period{
		1: {{Offset: 0, Duration: 2 * time.Hour}},
	})
	require.NoError(t, err)

	base := &core.Problem{
		Machines: []*core.Machine{
			{ID: 1, Type: 1, Name: "CNC-1"},
			{ID: 2, Type: 1, Name: "CNC-2"},
		},
		Jobs: []*core.Job{
			{
				ID: 1,
				Ops: map[core.OpID]*core.Operation{
					0: {ID: 0, Name: "Op0", Modes: []core.ProcessingOption{{MachineType: 1, ProcessingTime: 15 * time.Minute}}},
				},
			},
		},
	}
	problem, err := base.WithConstraints(core.Constraints{
		Hard: core.HardConstraints{MachineDowntime: dt},
	})
	require.NoError(t, err)

	res := NewFactorySimulator(problem).Simulate([]float64{0.1})
	opSol := res.Solution.OperationMap[0]
	assert.Equal(t, core.MachineID(2), opSol.MachineID)
	assert.Equal(t, time.Duration(0), opSol.Period.Offset)
	assert.Equal(t, 15*time.Minute, opSol.Period.End())
}

func TestFactorySimulatorSelectsBestAlternativeModeAndBreaksTiesByDuration(t *testing.T) {
	// Type 1 (Assembler, ID=1): Op0 takes 1h, Op1 takes 1h.
	// Type 2 (Industrial Assembler, ID=2): Op0 takes 30m, Op1 takes 30m.
	// Op0 runs first -> chooses Industrial Assembler [0, 30m).
	// Op1 runs next:
	//   - On Assembler (ID=1): [0, 1h) -> End = 1h, Duration = 1h
	//   - On Industrial Assembler (ID=2): [30m, 1h) -> End = 1h, Duration = 30m
	// Equal End (1h) -> tie-breaker prefers shorter Duration (30m) on Industrial Assembler (ID=2)!
	// Op2 runs third (60m on Type 1, 50m on Type 2):
	//   - On Type 1 (ID=1): [0, 1h) -> End = 1h
	//   - On Type 2 (ID=2): [1h, 1h50m) -> End = 1h50m
	// Chooses Assembler (ID=1) [0, 1h) for earliest completion!
	problem := &core.Problem{
		Machines: []*core.Machine{
			{ID: 1, Type: 1, Name: "Assembler"},
			{ID: 2, Type: 2, Name: "Industrial Assembler"},
		},
		Jobs: []*core.Job{
			{
				ID: 1,
				Ops: map[core.OpID]*core.Operation{
					0: {ID: 0, Name: "Op0", Modes: []core.ProcessingOption{
						{MachineType: 1, ProcessingTime: 1 * time.Hour},
						{MachineType: 2, ProcessingTime: 30 * time.Minute},
					}},
					1: {ID: 1, Name: "Op1", Modes: []core.ProcessingOption{
						{MachineType: 1, ProcessingTime: 1 * time.Hour},
						{MachineType: 2, ProcessingTime: 30 * time.Minute},
					}},
					2: {ID: 2, Name: "Op2", Modes: []core.ProcessingOption{
						{MachineType: 1, ProcessingTime: 1 * time.Hour},
						{MachineType: 2, ProcessingTime: 50 * time.Minute},
					}},
				},
			},
		},
	}

	res := NewFactorySimulator(problem).Simulate([]float64{0.1, 0.2, 0.3})
	require.Len(t, res.Solution.OperationMap, 3)

	assert.Equal(t, core.MachineID(2), res.Solution.OperationMap[0].MachineID)
	assert.Equal(t, core.Period{Offset: 0, Duration: 30 * time.Minute}, res.Solution.OperationMap[0].Period)

	assert.Equal(t, core.MachineID(2), res.Solution.OperationMap[1].MachineID)
	assert.Equal(t, core.Period{Offset: 30 * time.Minute, Duration: 30 * time.Minute}, res.Solution.OperationMap[1].Period)

	assert.Equal(t, core.MachineID(1), res.Solution.OperationMap[2].MachineID)
	assert.Equal(t, core.Period{Offset: 0, Duration: 1 * time.Hour}, res.Solution.OperationMap[2].Period)

	assert.Equal(t, (1 * time.Hour).Seconds(), res.Cost)
}

func TestFactorySimulatorResetProducesIndependentConsistentSolutions(t *testing.T) {
	dt, err := core.NewMachineDowntime(map[core.MachineID][]core.Period{
		1: {{Offset: 30 * time.Minute, Duration: 1 * time.Hour}},
		2: {{Offset: 0, Duration: 20 * time.Minute}},
	})
	require.NoError(t, err)

	base := &core.Problem{
		Machines: []*core.Machine{
			{ID: 1, Type: 1, Name: "Assembler"},
			{ID: 2, Type: 2, Name: "Industrial"},
		},
		Jobs: []*core.Job{
			{
				ID: 1,
				Ops: map[core.OpID]*core.Operation{
					0: {ID: 0, Name: "Op0", Modes: []core.ProcessingOption{
						{MachineType: 1, ProcessingTime: 40 * time.Minute},
						{MachineType: 2, ProcessingTime: 25 * time.Minute},
					}, Successors: []core.OpID{2}},
					1: {ID: 1, Name: "Op1", Modes: []core.ProcessingOption{
						{MachineType: 1, ProcessingTime: 35 * time.Minute},
						{MachineType: 2, ProcessingTime: 15 * time.Minute},
					}},
					2: {ID: 2, Name: "Op2", Modes: []core.ProcessingOption{
						{MachineType: 1, ProcessingTime: 30 * time.Minute},
						{MachineType: 2, ProcessingTime: 20 * time.Minute},
					}, Predecessors: []core.OpID{0}},
				},
			},
		},
	}
	prob, err := base.WithConstraints(core.Constraints{
		Hard: core.HardConstraints{MachineDowntime: dt},
	})
	require.NoError(t, err)

	sim := NewFactorySimulator(prob)
	w1 := []float64{0.1, 0.5, 0.9}
	w2 := []float64{0.9, 0.1, 0.5}

	eval1 := sim.Evaluate(w1)
	res1 := sim.Simulate(w1)
	eval2 := sim.Evaluate(w2)
	res2 := sim.Simulate(w2)
	res3 := sim.Simulate(w1)

	assert.Equal(t, res1.Cost, eval1.Cost)
	assert.Equal(t, res2.Cost, eval2.Cost)
	assert.Equal(t, res1.Cost, res3.Cost)
	assert.Equal(t, res1.Solution, res3.Solution)
	assert.NotEqual(t, res1.Solution, res2.Solution)
}
