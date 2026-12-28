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
		orig := annealing.NewTelemetry(
			annealing.DefaultMeta,
			10,
			500,
			200,
			40,
			160,
			300,
			false,
			[]annealing.StepTelemetry{
				{Step: 1, Temperature: 100.0, CurrentMakespanSeconds: 600, BestMakespanSeconds: 580, AcceptanceRate: 0.75},
			},
		)
		raw, err := encodeTelemetry(orig)
		require.NoError(t, err)
		decoded, err := decodeTelemetry(annealing.DefaultMeta, raw)
		require.NoError(t, err)
		assert.Equal(t, orig, decoded)
	})

	t.Run("annealing adaptive_swaps round-trip", func(t *testing.T) {
		orig := annealing.NewTelemetry(
			annealing.AdaptiveSwapsMeta,
			12,
			600,
			220,
			55,
			165,
			380,
			false,
			[]annealing.StepTelemetry{
				{Step: 1, Temperature: 100.0, CurrentMakespanSeconds: 590, BestMakespanSeconds: 570, AcceptanceRate: 0.72},
			},
		)
		raw, err := encodeTelemetry(orig)
		require.NoError(t, err)
		decoded, err := decodeTelemetry(annealing.AdaptiveSwapsMeta, raw)
		require.NoError(t, err)
		assert.Equal(t, orig, decoded)
	})

	t.Run("ga round-trip", func(t *testing.T) {
		orig := ga.NewTelemetry(
			ga.DefaultMeta,
			20,
			1000,
			false,
			[]ga.GenerationTelemetry{
				{Generation: 0, BestMakespanSeconds: 500, MeanMakespanSeconds: 600, WorstMakespanSeconds: 700, GlobalBestMakespanSeconds: 500},
			},
		)
		raw, err := encodeTelemetry(orig)
		require.NoError(t, err)
		decoded, err := decodeTelemetry(ga.DefaultMeta, raw)
		require.NoError(t, err)
		assert.Equal(t, orig, decoded)
	})

	t.Run("ga arithmetic_crossover round-trip", func(t *testing.T) {
		orig := ga.NewTelemetry(
			ga.ArithmeticCrossoverMeta,
			15,
			750,
			false,
			[]ga.GenerationTelemetry{
				{Generation: 0, BestMakespanSeconds: 480, MeanMakespanSeconds: 560, WorstMakespanSeconds: 650, GlobalBestMakespanSeconds: 480},
			},
		)
		raw, err := encodeTelemetry(orig)
		require.NoError(t, err)
		decoded, err := decodeTelemetry(ga.ArithmeticCrossoverMeta, raw)
		require.NoError(t, err)
		assert.Equal(t, orig, decoded)
		assert.Equal(t, ga.ArithmeticCrossoverMeta, decoded.TelemetryMeta())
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
