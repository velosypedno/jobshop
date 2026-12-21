package solution

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/velosypedno/jobshop/pkg/dag/core"
	"github.com/velosypedno/jobshop/pkg/dag/solver/annealing"
	"github.com/velosypedno/jobshop/pkg/dag/solver/ga"
	"github.com/velosypedno/jobshop/pkg/dag/solver/tabu"
)

func TestTelemetryCodecRoundTrip(t *testing.T) {
	t.Run("nil telemetry", func(t *testing.T) {
		raw, err := encodeTelemetry(nil)
		require.NoError(t, err)
		assert.Nil(t, raw)

		decoded, err := decodeTelemetry(annealing.DefaultMeta, nil)
		require.NoError(t, err)
		assert.Nil(t, decoded)
	})

	t.Run("annealing round-trip", func(t *testing.T) {
		orig := annealing.Telemetry{
			TotalSteps:             10,
			TotalEvaluations:       500,
			AcceptedMoves:          200,
			ImprovingMoves:         40,
			WorseningAcceptedMoves: 160,
			RejectedMoves:          300,
			Downsampled:            false,
			Steps: []annealing.StepTelemetry{
				{Step: 1, Temperature: 100.0, CurrentMakespanSeconds: 600, BestMakespanSeconds: 580, AcceptanceRate: 0.75},
			},
		}
		raw, err := encodeTelemetry(orig)
		require.NoError(t, err)
		decoded, err := decodeTelemetry(annealing.DefaultMeta, raw)
		require.NoError(t, err)
		assert.Equal(t, orig, decoded)
	})

	t.Run("ga round-trip", func(t *testing.T) {
		orig := ga.Telemetry{
			TotalGenerations: 20,
			TotalEvaluations: 1000,
			Generations: []ga.GenerationTelemetry{
				{Generation: 0, BestMakespanSeconds: 500, MeanMakespanSeconds: 600, WorstMakespanSeconds: 700, GlobalBestMakespanSeconds: 500},
			},
		}
		raw, err := encodeTelemetry(orig)
		require.NoError(t, err)
		decoded, err := decodeTelemetry(ga.DefaultMeta, raw)
		require.NoError(t, err)
		assert.Equal(t, orig, decoded)
	})

	t.Run("tabu round-trip", func(t *testing.T) {
		orig := tabu.Telemetry{
			TotalIterations:     30,
			TotalEvaluations:    600,
			AspirationOverrides: 2,
			TabuBlockedMoves:    45,
			Iterations: []tabu.IterationTelemetry{
				{Iteration: 1, CurrentMakespanSeconds: 550, BestMakespanSeconds: 540, ActiveTabuCount: 5, AspirationUsed: true},
			},
		}
		raw, err := encodeTelemetry(orig)
		require.NoError(t, err)
		decoded, err := decodeTelemetry(tabu.DefaultMeta, raw)
		require.NoError(t, err)
		assert.Equal(t, orig, decoded)
	})

	t.Run("unknown solver meta degrades gracefully to nil", func(t *testing.T) {
		decoded, err := decodeTelemetry(core.SolverMeta{Family: core.SolverFamilyGreedy, Subtype: "old", Version: "2020.01.01.1"}, []byte(`{"x":1}`))
		require.NoError(t, err)
		assert.Nil(t, decoded)
	})
}
