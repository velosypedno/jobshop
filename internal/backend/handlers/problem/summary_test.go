package problem

import (
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/velosypedno/jobshop/pkg/dag/core"
)

func TestComputeProblemSummary(t *testing.T) {
	p := core.Problem{
		Machines: []*core.Machine{
			{ID: 1, Type: 10, Name: "CNC"},
			{ID: 2, Type: 10, Name: "CNC"},
			{ID: 3, Type: 20, Name: "Assembler"},
		},
		Jobs: []*core.Job{
			{
				ID:   1,
				Name: "Widget A",
				Ops: map[core.OpID]*core.Operation{
					0: {ID: 0, Name: "Cut", MachineType: 10, ProcessingTime: 30 * time.Minute},
					1: {ID: 1, Name: "Pack", MachineType: 20, ProcessingTime: 15 * time.Minute},
				},
			},
			{
				ID:   2,
				Name: "Widget A",
				Ops: map[core.OpID]*core.Operation{
					2: {ID: 2, Name: "Cut", MachineType: 10, ProcessingTime: 30 * time.Minute},
					3: {ID: 3, Name: "Pack", MachineType: 20, ProcessingTime: 15 * time.Minute},
				},
			},
		},
	}

	s := computeProblemSummary(p)
	assert.Equal(t, 2, s.JobsCount)
	assert.Equal(t, 4, s.OperationsCount)
	assert.Equal(t, 3, s.MachinesCount)
	assert.Equal(t, 2, s.MachineTypesCount)
	assert.Equal(t, float64(90*60), s.TotalProcessingTimeSeconds)
	assert.Equal(t, "1h 30m", s.TotalProcessingTimeDisplay)

	require.Len(t, s.ByMachineType, 2)
	assert.Equal(t, core.MachineType(10), s.ByMachineType[0].MachineType)
	assert.Equal(t, "CNC", s.ByMachineType[0].MachineName)
	assert.Equal(t, 2, s.ByMachineType[0].MachinesCount)
	assert.Equal(t, 2, s.ByMachineType[0].OperationsCount)
	assert.Equal(t, "1h", s.ByMachineType[0].TotalProcessingTimeDisplay)

	require.Len(t, s.ByJobName, 1)
	assert.Equal(t, "Widget A", s.ByJobName[0].Name)
	assert.Equal(t, 2, s.ByJobName[0].JobsCount)
	assert.Equal(t, 2, s.ByJobName[0].OperationsPerJob)
	assert.Equal(t, 4, s.ByJobName[0].TotalOperations)
}
