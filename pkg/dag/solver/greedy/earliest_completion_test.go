package greedy

import (
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/velosypedno/jobshop/pkg/dag/core"
)

func TestEarliestCompletionPicksMinimumCompletionAcrossJobs(t *testing.T) {
	problem := &core.Problem{
		Machines: []*core.Machine{
			{ID: 1, Type: 1, Name: "CNC-1"},
		},
		Jobs: []*core.Job{
			{
				ID:   1,
				Name: "LongJob",
				Ops: map[core.OpID]*core.Operation{
					1: {ID: 1, Name: "Long", Modes: []core.ProcessingOption{{MachineType: 1, ProcessingTime: 30 * time.Minute}}},
				},
			},
			{
				ID:   2,
				Name: "ShortJob",
				Ops: map[core.OpID]*core.Operation{
					2: {ID: 2, Name: "Short", Modes: []core.ProcessingOption{{MachineType: 1, ProcessingTime: 10 * time.Minute}}},
				},
			},
		},
	}

	solver := NewEarliestCompletion()
	res := solver.Solve(problem)

	assert.Nil(t, res.Telemetry)
	require.Len(t, res.Solution.OperationMap, 2)

	op2 := res.Solution.OperationMap[2]
	op1 := res.Solution.OperationMap[1]
	assert.Equal(t, time.Duration(0), op2.Period.Offset)
	assert.Equal(t, 10*time.Minute, op2.Period.End())
	assert.Equal(t, 10*time.Minute, op1.Period.Offset)
	assert.Equal(t, 40*time.Minute, op1.Period.End())
}

func TestEarliestCompletionRespectsDAGPrecedenceAndParallelMachines(t *testing.T) {
	problem := &core.Problem{
		Machines: []*core.Machine{
			{ID: 1, Type: 1, Name: "M1"},
			{ID: 2, Type: 2, Name: "M2-A"},
			{ID: 3, Type: 2, Name: "M2-B"},
		},
		Jobs: []*core.Job{
			{
				ID:   1,
				Name: "Diamond",
				Ops: map[core.OpID]*core.Operation{
					1: {ID: 1, Name: "Start", Modes: []core.ProcessingOption{{MachineType: 1, ProcessingTime: 5 * time.Minute}}, Successors: []core.OpID{2, 3}},
					2: {ID: 2, Name: "BranchA", Modes: []core.ProcessingOption{{MachineType: 2, ProcessingTime: 20 * time.Minute}}, Predecessors: []core.OpID{1}, Successors: []core.OpID{4}},
					3: {ID: 3, Name: "BranchB", Modes: []core.ProcessingOption{{MachineType: 2, ProcessingTime: 10 * time.Minute}}, Predecessors: []core.OpID{1}, Successors: []core.OpID{4}},
					4: {ID: 4, Name: "Finish", Modes: []core.ProcessingOption{{MachineType: 1, ProcessingTime: 5 * time.Minute}}, Predecessors: []core.OpID{2, 3}},
				},
			},
		},
	}

	solver := NewEarliestCompletion()
	res := solver.Solve(problem)

	require.Len(t, res.Solution.OperationMap, 4)
	assert.Equal(t, 30*time.Minute, res.Solution.GetPeriod().Duration)

	sol := res.Solution.OperationMap
	assert.Equal(t, time.Duration(0), sol[1].Period.Offset)
	assert.Equal(t, 5*time.Minute, sol[2].Period.Offset)
	assert.Equal(t, 5*time.Minute, sol[3].Period.Offset)
	assert.NotEqual(t, sol[2].MachineID, sol[3].MachineID)
	assert.Equal(t, 25*time.Minute, sol[4].Period.Offset)
}

func TestEarliestCompletionIsDeterministicAndHandlesEmpty(t *testing.T) {
	solver := NewEarliestCompletion()
	assert.Empty(t, solver.Solve(nil).Solution.OperationMap)
	assert.Empty(t, solver.Solve(&core.Problem{}).Solution.OperationMap)

	problem := &core.Problem{
		Machines: []*core.Machine{{ID: 1, Type: 1, Name: "M1"}},
		Jobs: []*core.Job{
			{
				ID: 1,
				Ops: map[core.OpID]*core.Operation{
					10: {ID: 10, Modes: []core.ProcessingOption{{MachineType: 1, ProcessingTime: 5 * time.Minute}}},
					20: {ID: 20, Modes: []core.ProcessingOption{{MachineType: 1, ProcessingTime: 5 * time.Minute}}},
					30: {ID: 30, Modes: []core.ProcessingOption{{MachineType: 1, ProcessingTime: 5 * time.Minute}}},
				},
			},
		},
	}

	first := solver.Solve(problem).Solution.OperationMap
	for i := 0; i < 10; i++ {
		assert.Equal(t, first, solver.Solve(problem).Solution.OperationMap)
	}
}

func TestEarliestCompletionRespectsMachineDowntime(t *testing.T) {
	// Machine 1 is down [0, 1h). Machine 2 is available at 0.
	// Op 1 (MachineType 1, 10m) must go to [1h, 1h10m) on Machine 1.
	// Op 2 (MachineType 2, 20m) finishes at 20m on Machine 2 (chosen first).
	dt, err := core.NewMachineDowntime(map[core.MachineID][]core.Period{
		1: {{Offset: 0, Duration: 1 * time.Hour}},
	})
	require.NoError(t, err)

	base := &core.Problem{
		Machines: []*core.Machine{
			{ID: 1, Type: 1, Name: "M1"},
			{ID: 2, Type: 2, Name: "M2"},
		},
		Jobs: []*core.Job{
			{
				ID: 1,
				Ops: map[core.OpID]*core.Operation{
					1: {ID: 1, Modes: []core.ProcessingOption{{MachineType: 1, ProcessingTime: 10 * time.Minute}}},
					2: {ID: 2, Modes: []core.ProcessingOption{{MachineType: 2, ProcessingTime: 20 * time.Minute}}},
				},
			},
		},
	}
	problem, err := base.WithConstraints(core.Constraints{
		Hard: core.HardConstraints{MachineDowntime: dt},
	})
	require.NoError(t, err)

	res := NewEarliestCompletion().Solve(problem)
	require.Len(t, res.Solution.OperationMap, 2)
	assert.Equal(t, 1*time.Hour, res.Solution.OperationMap[1].Period.Offset)
	assert.Equal(t, 1*time.Hour+10*time.Minute, res.Solution.OperationMap[1].Period.End())
	assert.Equal(t, time.Duration(0), res.Solution.OperationMap[2].Period.Offset)
	assert.Equal(t, 20*time.Minute, res.Solution.OperationMap[2].Period.End())
}
