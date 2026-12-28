package problem

import (
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/velosypedno/jobshop/pkg/dag/core"
)

func TestComputeProblemSummary(t *testing.T) {
	t.Run("SingleModeOperations", func(t *testing.T) {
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
						0: {ID: 0, Name: "Cut", Modes: []core.ProcessingOption{{MachineType: 10, ProcessingTime: 30 * time.Minute}}},
						1: {ID: 1, Name: "Pack", Modes: []core.ProcessingOption{{MachineType: 20, ProcessingTime: 15 * time.Minute}}},
					},
				},
				{
					ID:   2,
					Name: "Widget A",
					Ops: map[core.OpID]*core.Operation{
						2: {ID: 2, Name: "Cut", Modes: []core.ProcessingOption{{MachineType: 10, ProcessingTime: 30 * time.Minute}}},
						3: {ID: 3, Name: "Pack", Modes: []core.ProcessingOption{{MachineType: 20, ProcessingTime: 15 * time.Minute}}},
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
		assert.Equal(t, float64(90*60), s.MaxProcessingTimeSeconds)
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
		assert.Equal(t, "1h 30m", s.ByJobName[0].TotalProcessingTimeDisplay)
	})

	t.Run("MultiModeOperationsShowRangeAndEligiblePerMachineType", func(t *testing.T) {
		p := core.Problem{
			Machines: []*core.Machine{
				{ID: 1, Type: 1, Name: "Assembler"},
				{ID: 2, Type: 2, Name: "Industrial Assembler"},
			},
			Jobs: []*core.Job{
				{
					ID:   1,
					Name: "Flexible Widget",
					Ops: map[core.OpID]*core.Operation{
						0: {ID: 0, Name: "Assemble", Modes: []core.ProcessingOption{
							{MachineType: 1, ProcessingTime: 1 * time.Hour},
							{MachineType: 2, ProcessingTime: 30 * time.Minute},
						}},
						1: {ID: 1, Name: "Inspect", Modes: []core.ProcessingOption{
							{MachineType: 1, ProcessingTime: 15 * time.Minute},
						}},
					},
				},
			},
		}

		s := computeProblemSummary(p)
		assert.Equal(t, float64(45*60), s.TotalProcessingTimeSeconds)
		assert.Equal(t, float64(75*60), s.MaxProcessingTimeSeconds)
		assert.Equal(t, "45m – 1h 15m", s.TotalProcessingTimeDisplay)
		assert.Equal(t, "45m – 1h 15m", s.ByJobName[0].TotalProcessingTimeDisplay)

		require.Len(t, s.ByMachineType, 2)
		assert.Equal(t, 2, s.ByMachineType[0].OperationsCount) // Type 1 eligible for both ops
		assert.Equal(t, "1h 15m", s.ByMachineType[0].TotalProcessingTimeDisplay)
		assert.Equal(t, 1, s.ByMachineType[1].OperationsCount) // Type 2 eligible for op 0
		assert.Equal(t, "30m", s.ByMachineType[1].TotalProcessingTimeDisplay)
	})
}
