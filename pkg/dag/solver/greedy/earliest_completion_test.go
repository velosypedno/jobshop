package greedy

import (
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/velosypedno/jobshop/pkg/dag/core"
)

func TestEarliestCompletionPicksMinimumCompletionAcrossJobs(t *testing.T) {
	// Single machine of type 1, two independent ready ops:
	// Op 1 takes 30m, Op 2 takes 10m.
	// Greedy ECT must schedule Op 2 first (End=10m) before Op 1 (End=30m -> placed at 10m..40m).
	problem := &core.Problem{
		Machines: []*core.Machine{
			{ID: 1, Type: 1, Name: "CNC-1"},
		},
		Jobs: []*core.Job{
			{
				ID:   1,
				Name: "LongJob",
				Ops: map[core.OpID]*core.Operation{
					1: {ID: 1, Name: "Long", MachineType: 1, ProcessingTime: 30 * time.Minute},
				},
			},
			{
				ID:   2,
				Name: "ShortJob",
				Ops: map[core.OpID]*core.Operation{
					2: {ID: 2, Name: "Short", MachineType: 1, ProcessingTime: 10 * time.Minute},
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
	// Diamond DAG:
	//   Op 1 (5m, T1) -> Op 2 (20m, T2)
	//   Op 1 (5m, T1) -> Op 3 (10m, T2)
	//   Op 2, Op 3 -> Op 4 (5m, T1)
	// Two machines of type T2 allow Op 2 and Op 3 to run in parallel right at t=5m.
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
					1: {ID: 1, Name: "Start", MachineType: 1, ProcessingTime: 5 * time.Minute, Successors: []core.OpID{2, 3}},
					2: {ID: 2, Name: "BranchA", MachineType: 2, ProcessingTime: 20 * time.Minute, Predecessors: []core.OpID{1}, Successors: []core.OpID{4}},
					3: {ID: 3, Name: "BranchB", MachineType: 2, ProcessingTime: 10 * time.Minute, Predecessors: []core.OpID{1}, Successors: []core.OpID{4}},
					4: {ID: 4, Name: "Finish", MachineType: 1, ProcessingTime: 5 * time.Minute, Predecessors: []core.OpID{2, 3}},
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
					10: {ID: 10, MachineType: 1, ProcessingTime: 5 * time.Minute},
					20: {ID: 20, MachineType: 1, ProcessingTime: 5 * time.Minute},
					30: {ID: 30, MachineType: 1, ProcessingTime: 5 * time.Minute},
				},
			},
		},
	}

	first := solver.Solve(problem).Solution.OperationMap
	for i := 0; i < 10; i++ {
		assert.Equal(t, first, solver.Solve(problem).Solution.OperationMap)
	}
}
