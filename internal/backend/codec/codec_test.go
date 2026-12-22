package codec

import (
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/velosypedno/jobshop/pkg/dag/core"
)

func TestFactoryConfigRoundTrip(t *testing.T) {
	orig := core.FactoryConfig{
		MachineConfigs: []core.MachineConfigEntry{
			{Type: 1, Name: "CNC", Count: 2},
		},
		JobTemplates: []core.JobGraphTemplate{
			{
				ID:   10,
				Name: "Widget",
				Ops: map[core.OpTemplateID]core.OpTemplate{
					1: {ID: 1, Name: "Cut", MachineType: 1, ProcessingTime: 5 * time.Minute},
				},
				Edges: []core.OpTemplateDependencyEdge{},
			},
		},
	}

	raw, err := EncodeFactoryConfig(orig)
	require.NoError(t, err)
	decoded, err := DecodeFactoryConfig(raw)
	require.NoError(t, err)
	assert.Equal(t, orig, decoded)
}

func TestOrderProblemSolutionRoundTrip(t *testing.T) {
	order := core.Order{{JobTemplateID: 10, Amount: 2}}
	rawOrder, err := EncodeOrder(order)
	require.NoError(t, err)
	decOrder, err := DecodeOrder(rawOrder)
	require.NoError(t, err)
	assert.Equal(t, order, decOrder)

	prob := core.Problem{
		Machines: []*core.Machine{{ID: 0, Type: 1, Name: "CNC-0"}},
		Jobs: []*core.Job{
			{
				ID:   0,
				Name: "Widget",
				Ops: map[core.OpID]*core.Operation{
					0: {ID: 0, Name: "Cut", MachineType: 1, ProcessingTime: 5 * time.Minute, Predecessors: []core.OpID{}, Successors: []core.OpID{}},
				},
			},
		},
	}
	rawProb, err := EncodeProblem(prob)
	require.NoError(t, err)
	decProb, err := DecodeProblem(rawProb)
	require.NoError(t, err)
	assert.Equal(t, prob, decProb)

	sol := core.Solution{
		OperationMap: map[core.OpID]core.OpSolution{
			0: {MachineID: 0, Period: core.Period{Offset: 10 * time.Second, Duration: 5 * time.Minute}},
		},
	}
	rawSol, err := EncodeSolution(sol)
	require.NoError(t, err)
	decSol, err := DecodeSolution(rawSol)
	require.NoError(t, err)
	assert.Equal(t, sol, decSol)
}

func TestFactoryConfigErrorRoundTrip(t *testing.T) {
	mt := core.MachineType(99)
	orig := &core.FactoryConfigError{
		EmptyMachineConfigs: true,
		JobTemplateErrors: []core.JobTemplateError{
			{
				Index:         0,
				JobTemplateID: 10,
				Name:          "Broken",
				OpErrors: []core.OpTemplateError{
					{MapKey: 1, OpID: 1, Name: "Op1", InvalidProcessingTime: true, ProcessingTime: -5 * time.Second, MissingMachineType: &mt},
				},
				Cycles: [][]core.OpTemplateID{{1, 2}},
			},
		},
	}

	raw, err := EncodeFactoryConfigError(orig)
	require.NoError(t, err)
	decoded, err := DecodeFactoryConfigError(raw)
	require.NoError(t, err)
	assert.Equal(t, orig, decoded)
}
