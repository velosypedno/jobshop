package core

import (
	"errors"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestNewMachineDowntimeNormalization(t *testing.T) {
	t.Run("EmptyAndNilInput", func(t *testing.T) {
		dt, err := NewMachineDowntime(nil)
		require.NoError(t, err)
		assert.True(t, dt.IsEmpty())
		assert.Nil(t, dt.ForMachine(1))
		assert.Nil(t, dt.All())

		dt2, err := NewMachineDowntime(map[MachineID][]Period{
			1: {},
			2: nil,
		})
		require.NoError(t, err)
		assert.True(t, dt2.IsEmpty())
	})

	t.Run("MergesDuplicatesNestedOverlappingAndTouching", func(t *testing.T) {
		dt, err := NewMachineDowntime(map[MachineID][]Period{
			1: {
				// Out of order, overlapping, nested, duplicate, and touching:
				{Offset: 5 * time.Hour, Duration: 2 * time.Hour},  // [5h, 7h] - touches [3h, 5h]
				{Offset: 1 * time.Hour, Duration: 3 * time.Hour},  // [1h, 4h]
				{Offset: 2 * time.Hour, Duration: 1 * time.Hour},  // [2h, 3h] - nested inside [1h, 4h]
				{Offset: 1 * time.Hour, Duration: 3 * time.Hour},  // [1h, 4h] - exact duplicate
				{Offset: 3 * time.Hour, Duration: 2 * time.Hour},  // [3h, 5h] - overlaps [1h, 4h]
				{Offset: 10 * time.Hour, Duration: 1 * time.Hour}, // [10h, 11h] - separate
				{Offset: 0, Duration: 30 * time.Minute},           // [0, 30m] - starts at 0
			},
		})
		require.NoError(t, err)
		assert.False(t, dt.IsEmpty())

		assert.Equal(t, []Period{
			{Offset: 0, Duration: 30 * time.Minute},
			{Offset: 1 * time.Hour, Duration: 6 * time.Hour},
			{Offset: 10 * time.Hour, Duration: 1 * time.Hour},
		}, dt.ForMachine(1))

		// Defensive copy check: mutating returned slice must not mutate MachineDowntime.
		got := dt.ForMachine(1)
		got[0].Duration = 99 * time.Hour
		assert.Equal(t, 30*time.Minute, dt.ForMachine(1)[0].Duration)
	})

	t.Run("CollectsAllInvalidPeriodsInDeterministicOrder", func(t *testing.T) {
		_, err := NewMachineDowntime(map[MachineID][]Period{
			3: {
				{Offset: -10 * time.Minute, Duration: 0},
			},
			1: {
				{Offset: 1 * time.Hour, Duration: 1 * time.Hour}, // valid
				{Offset: 2 * time.Hour, Duration: -5 * time.Minute},
				{Offset: -1 * time.Second, Duration: 10 * time.Minute},
			},
		})
		require.Error(t, err)

		var cErr *ConstraintsError
		require.True(t, errors.As(err, &cErr))
		assert.Equal(t, []DowntimePeriodError{
			{MachineID: 1, Index: 1, Offset: 2 * time.Hour, Duration: -5 * time.Minute, InvalidDuration: true},
			{MachineID: 1, Index: 2, Offset: -1 * time.Second, Duration: 10 * time.Minute, InvalidOffset: true},
			{MachineID: 3, Index: 0, Offset: -10 * time.Minute, Duration: 0, InvalidOffset: true, InvalidDuration: true},
		}, cErr.DowntimePeriodErrors)
		assert.NotEmpty(t, cErr.Error())
	})
}

func TestProblemWithConstraints(t *testing.T) {
	m, err := NewManufactory(validFactoryConfig())
	require.NoError(t, err)
	prob, err := m.NewProblem(Order{{JobTemplateID: 10, Amount: 1}})
	require.NoError(t, err)

	t.Run("ValidMachineIDs", func(t *testing.T) {
		dt, err := NewMachineDowntime(map[MachineID][]Period{
			1: {{Offset: 3 * time.Hour, Duration: 4 * time.Hour}},
		})
		require.NoError(t, err)

		enriched, err := prob.WithConstraints(Constraints{
			Hard: HardConstraints{MachineDowntime: dt},
		})
		require.NoError(t, err)
		assert.Equal(t, []Period{{Offset: 3 * time.Hour, Duration: 4 * time.Hour}}, enriched.Constraints.Hard.MachineDowntime.ForMachine(1))
		// Original problem remains unmodified.
		assert.True(t, prob.Constraints.IsEmpty())
	})

	t.Run("UnknownMachineIDsRejected", func(t *testing.T) {
		dt, err := NewMachineDowntime(map[MachineID][]Period{
			1:  {{Offset: 1 * time.Hour, Duration: 1 * time.Hour}},
			99: {{Offset: 2 * time.Hour, Duration: 1 * time.Hour}},
			42: {{Offset: 3 * time.Hour, Duration: 1 * time.Hour}},
		})
		require.NoError(t, err)

		enriched, err := prob.WithConstraints(Constraints{
			Hard: HardConstraints{MachineDowntime: dt},
		})
		assert.Nil(t, enriched)
		var cErr *ConstraintsError
		require.ErrorAs(t, err, &cErr)
		assert.Equal(t, []MachineID{42, 99}, cErr.UnknownMachineIDs)
		assert.NotEmpty(t, cErr.Error())
	})
}
