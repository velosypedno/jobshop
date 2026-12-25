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
					0: {ID: 0, Name: "Op0", MachineType: 1, ProcessingTime: 20 * time.Minute},
					1: {ID: 1, Name: "Op1", MachineType: 1, ProcessingTime: 20 * time.Minute},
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
					0: {ID: 0, Name: "Op0", MachineType: 1, ProcessingTime: 15 * time.Minute},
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
