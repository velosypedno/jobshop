package core

import (
	"errors"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func validFactoryConfig() FactoryConfig {
	return FactoryConfig{
		MachineConfigs: []MachineConfigEntry{
			{Type: 1, Name: "CNC", Count: 2},
			{Type: 1, Name: "CNC-Backup", Count: 1},
			{Type: 2, Name: "Drill", Count: 1},
		},
		JobTemplates: []JobGraphTemplate{
			{
				ID:   10,
				Name: "Widget",
				Ops: map[OpTemplateID]OpTemplate{
					1: {ID: 1, Name: "Cut", Modes: []ProcessingOption{{MachineType: 1, ProcessingTime: 5 * time.Minute}}},
					2: {ID: 2, Name: "Drill", Modes: []ProcessingOption{
						{MachineType: 2, ProcessingTime: 10 * time.Minute},
						{MachineType: 1, ProcessingTime: 15 * time.Minute},
					}},
				},
				Edges: []OpTemplateDependencyEdge{
					{From: 1, To: 2},
				},
			},
		},
	}
}

func TestNewManufactory(main *testing.T) {
	main.Run("ValidConfig", func(t *testing.T) {
		m, err := NewManufactory(validFactoryConfig())

		require.NoError(t, err)
		require.NotNil(t, m)
		assert.Len(t, m.machines, 4)
		assert.Len(t, m.templates, 1)
	})

	main.Run("EmptyConfig", func(t *testing.T) {
		m, err := NewManufactory(FactoryConfig{})

		assert.Nil(t, m)
		var cfgErr *FactoryConfigError
		require.ErrorAs(t, err, &cfgErr)
		assert.True(t, cfgErr.EmptyMachineConfigs)
		assert.True(t, cfgErr.EmptyJobTemplates)
		assert.Empty(t, cfgErr.MachineConfigErrors)
		assert.Empty(t, cfgErr.DuplicateJobTemplateIDs)
		assert.Empty(t, cfgErr.JobTemplateErrors)
	})

	main.Run("MachineConfigInvalidCountDoesNotRegisterMachineType", func(t *testing.T) {
		cfg := FactoryConfig{
			MachineConfigs: []MachineConfigEntry{
				{Type: 1, Name: "BrokenCNC", Count: 0},
				{Type: 2, Name: "  ", Count: -3},
			},
			JobTemplates: []JobGraphTemplate{
				{
					ID:   1,
					Name: "Job",
					Ops: map[OpTemplateID]OpTemplate{
						1: {ID: 1, Name: "Cut", Modes: []ProcessingOption{{MachineType: 1, ProcessingTime: time.Minute}}},
					},
				},
			},
		}

		m, err := NewManufactory(cfg)

		assert.Nil(t, m)
		var cfgErr *FactoryConfigError
		require.ErrorAs(t, err, &cfgErr)

		assert.Equal(t, []MachineConfigError{
			{Index: 0, MachineType: 1, Name: "BrokenCNC", Count: 0, InvalidCount: true},
			{Index: 1, MachineType: 2, Name: "  ", Count: -3, EmptyName: true, InvalidCount: true},
		}, cfgErr.MachineConfigErrors)

		require.Len(t, cfgErr.JobTemplateErrors, 1)
		require.Len(t, cfgErr.JobTemplateErrors[0].OpErrors, 1)
		assert.Equal(t, []OpModeError{
			{Index: 0, MachineType: 1, ProcessingTime: time.Minute, MissingMachineType: true},
		}, cfgErr.JobTemplateErrors[0].OpErrors[0].ModeErrors)
	})

	main.Run("DuplicateJobTemplateIDsPreserveBothTemplateErrors", func(t *testing.T) {
		cfg := FactoryConfig{
			MachineConfigs: []MachineConfigEntry{
				{Type: 1, Name: "CNC", Count: 1},
			},
			JobTemplates: []JobGraphTemplate{
				{
					ID:   7,
					Name: "",
					Ops: map[OpTemplateID]OpTemplate{
						1: {ID: 1, Name: "Op1", Modes: []ProcessingOption{{MachineType: 1, ProcessingTime: time.Second}}},
					},
				},
				{
					ID:   7,
					Name: "SecondWithSameID",
					Ops:  map[OpTemplateID]OpTemplate{},
				},
			},
		}

		m, err := NewManufactory(cfg)

		assert.Nil(t, m)
		var cfgErr *FactoryConfigError
		require.ErrorAs(t, err, &cfgErr)

		assert.Equal(t, []DuplicateJobTemplateIDError{
			{JobTemplateID: 7, Indices: []int{0, 1}},
		}, cfgErr.DuplicateJobTemplateIDs)

		require.Len(t, cfgErr.JobTemplateErrors, 2)
		assert.Equal(t, 0, cfgErr.JobTemplateErrors[0].Index)
		assert.True(t, cfgErr.JobTemplateErrors[0].EmptyName)
		assert.Equal(t, 1, cfgErr.JobTemplateErrors[1].Index)
		assert.True(t, cfgErr.JobTemplateErrors[1].EmptyOps)
	})

	main.Run("CollectsAllErrorsAcrossEntireConfigInSinglePass", func(t *testing.T) {
		cfg := FactoryConfig{
			MachineConfigs: []MachineConfigEntry{
				{Type: 1, Name: "CNC", Count: 2},
				{Type: 2, Name: "", Count: 0},
			},
			JobTemplates: []JobGraphTemplate{
				{
					ID:   100,
					Name: "BrokenTemplate",
					Ops: map[OpTemplateID]OpTemplate{
						// key mismatch + empty name + invalid duration + missing machine type
						1: {ID: 999, Name: " ", Modes: []ProcessingOption{{MachineType: 99, ProcessingTime: -5 * time.Second}}},
						// valid op in cycle with 3
						2: {ID: 2, Name: "Op2", Modes: []ProcessingOption{{MachineType: 1, ProcessingTime: time.Minute}}},
						// op with zero duration + missing machine type (type 2 had Count=0) + duplicate machine type
						3: {ID: 3, Name: "Op3", Modes: []ProcessingOption{
							{MachineType: 2, ProcessingTime: 0},
							{MachineType: 1, ProcessingTime: time.Minute},
							{MachineType: 1, ProcessingTime: 2 * time.Minute},
						}},
						// self-loop op with empty modes
						4: {ID: 4, Name: "Op4", Modes: nil},
					},
					Edges: []OpTemplateDependencyEdge{
						{From: 2, To: 3},   // 0
						{From: 3, To: 2},   // 1
						{From: 2, To: 3},   // 2 (duplicate of 0)
						{From: 4, To: 4},   // 3 (self-loop)
						{From: 1, To: 777}, // 4 (unknown To)
						{From: 888, To: 2}, // 5 (unknown From)
					},
				},
				{
					ID:   100, // duplicate ID
					Name: "",  // empty name
					Ops:  nil, // empty ops
				},
			},
		}

		m, err := NewManufactory(cfg)

		assert.Nil(t, m)
		require.Error(t, err)

		var cfgErr *FactoryConfigError
		require.True(t, errors.As(err, &cfgErr))

		assert.False(t, cfgErr.EmptyMachineConfigs)
		assert.False(t, cfgErr.EmptyJobTemplates)

		assert.Equal(t, []MachineConfigError{
			{Index: 1, MachineType: 2, Name: "", Count: 0, EmptyName: true, InvalidCount: true},
		}, cfgErr.MachineConfigErrors)

		assert.Equal(t, []DuplicateJobTemplateIDError{
			{JobTemplateID: 100, Indices: []int{0, 1}},
		}, cfgErr.DuplicateJobTemplateIDs)

		require.Len(t, cfgErr.JobTemplateErrors, 2)

		jt0 := cfgErr.JobTemplateErrors[0]
		assert.Equal(t, 0, jt0.Index)
		assert.Equal(t, JobTemplateID(100), jt0.JobTemplateID)
		assert.False(t, jt0.EmptyName)
		assert.False(t, jt0.EmptyOps)

		assert.Equal(t, []OpTemplateError{
			{
				MapKey:     1,
				OpID:       999,
				Name:       " ",
				IDMismatch: true,
				EmptyName:  true,
				ModeErrors: []OpModeError{
					{
						Index:                 0,
						MachineType:           99,
						ProcessingTime:        -5 * time.Second,
						InvalidProcessingTime: true,
						MissingMachineType:    true,
					},
				},
			},
			{
				MapKey: 3,
				OpID:   3,
				Name:   "Op3",
				DuplicateMachineTypes: []DuplicateMachineTypeError{
					{MachineType: 1, Indices: []int{1, 2}},
				},
				ModeErrors: []OpModeError{
					{
						Index:                 0,
						MachineType:           2,
						ProcessingTime:        0,
						InvalidProcessingTime: true,
						MissingMachineType:    true,
					},
				},
			},
			{
				MapKey:     4,
				OpID:       4,
				Name:       "Op4",
				EmptyModes: true,
			},
		}, jt0.OpErrors)

		assert.Equal(t, []UnknownEdgeOpError{
			{EdgeIndex: 4, From: 1, To: 777, MissingFrom: false, MissingTo: true},
			{EdgeIndex: 5, From: 888, To: 2, MissingFrom: true, MissingTo: false},
		}, jt0.UnknownEdgeOps)

		assert.Equal(t, []DuplicateEdgeError{
			{From: 2, To: 3, EdgeIndices: []int{0, 2}},
		}, jt0.DuplicateEdges)

		assert.Equal(t, [][]OpTemplateID{
			{2, 3},
			{4},
		}, jt0.Cycles)

		jt1 := cfgErr.JobTemplateErrors[1]
		assert.Equal(t, 1, jt1.Index)
		assert.Equal(t, JobTemplateID(100), jt1.JobTemplateID)
		assert.True(t, jt1.EmptyName)
		assert.True(t, jt1.EmptyOps)

		// Verify Error() string is non-empty.
		assert.NotEmpty(t, cfgErr.Error())
	})
}

func TestManufactoryNewProblem(main *testing.T) {
	m, err := NewManufactory(validFactoryConfig())
	require.NoError(main, err)

	main.Run("ValidOrder", func(t *testing.T) {
		problem, err := m.NewProblem(Order{
			{JobTemplateID: 10, Amount: 3},
		})

		require.NoError(t, err)
		require.NotNil(t, problem)
		assert.Len(t, problem.Jobs, 3)
		assert.Len(t, problem.Machines, 4)
	})

	main.Run("EmptyOrder", func(t *testing.T) {
		problem, err := m.NewProblem(Order{})

		assert.Nil(t, problem)
		var orderErr *OrderError
		require.ErrorAs(t, err, &orderErr)
		assert.True(t, orderErr.EmptyOrder)
		assert.Empty(t, orderErr.EntryErrors)
		assert.Empty(t, orderErr.DuplicateJobTemplateIDs)
	})

	main.Run("CollectsAllOrderErrorsInSinglePass", func(t *testing.T) {
		problem, err := m.NewProblem(Order{
			{JobTemplateID: 10, Amount: 0},    // 0: invalid amount
			{JobTemplateID: 999, Amount: -2},  // 1: unknown template + invalid amount
			{JobTemplateID: 10, Amount: 2},    // 2: duplicate of 0 (valid amount)
			{JobTemplateID: 999, Amount: 1},   // 3: duplicate of 1 + unknown template
			{JobTemplateID: 888, Amount: 5},   // 4: unknown template
		})

		assert.Nil(t, problem)
		var orderErr *OrderError
		require.ErrorAs(t, err, &orderErr)

		assert.False(t, orderErr.EmptyOrder)
		assert.Equal(t, []DuplicateOrderJobTemplateError{
			{JobTemplateID: 10, Indices: []int{0, 2}},
			{JobTemplateID: 999, Indices: []int{1, 3}},
		}, orderErr.DuplicateJobTemplateIDs)

		assert.Equal(t, []OrderEntryError{
			{Index: 0, JobTemplateID: 10, Amount: 0, InvalidAmount: true},
			{Index: 1, JobTemplateID: 999, Amount: -2, UnknownJobTemplate: true, InvalidAmount: true},
			{Index: 3, JobTemplateID: 999, Amount: 1, UnknownJobTemplate: true},
			{Index: 4, JobTemplateID: 888, Amount: 5, UnknownJobTemplate: true},
		}, orderErr.EntryErrors)

		assert.NotEmpty(t, orderErr.Error())
	})
}
