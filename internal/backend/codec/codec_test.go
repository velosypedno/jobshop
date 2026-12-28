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
			{Type: 1, Name: "Assembler", Count: 2},
			{Type: 2, Name: "Industrial Assembler", Count: 1},
		},
		JobTemplates: []core.JobGraphTemplate{
			{
				ID:   10,
				Name: "Widget",
				Ops: map[core.OpTemplateID]core.OpTemplate{
					1: {
						ID:   1,
						Name: "Assemble",
						Modes: []core.ProcessingOption{
							{MachineType: 1, ProcessingTime: 1 * time.Hour},
							{MachineType: 2, ProcessingTime: 35 * time.Minute},
						},
					},
				},
				Edges: []core.OpTemplateDependencyEdge{},
			},
		},
	}

	raw, err := EncodeFactoryConfig(orig)
	require.NoError(t, err)
	assert.Contains(t, string(raw), `"processing_options"`)

	decoded, err := DecodeFactoryConfig(raw)
	require.NoError(t, err)
	assert.Equal(t, orig, decoded)

	decodedStrict, err := DecodeNewFactoryConfig(raw)
	require.NoError(t, err)
	assert.Equal(t, orig, decodedStrict)
}

func TestFactoryConfigLegacyV1UpcastAndStrictV2Rejection(t *testing.T) {
	legacyJSON := []byte(`{
		"machines": [{"type_id": 1, "type_name": "CNC", "count": 2}],
		"job_templates": [{
			"id": 10,
			"name": "Widget",
			"operations": [{"id": 1, "name": "Cut", "machine_type": 1, "processing_time": "5m"}],
			"edges": []
		}]
	}`)

	decoded, err := DecodeFactoryConfig(legacyJSON)
	require.NoError(t, err)
	require.Len(t, decoded.JobTemplates, 1)
	assert.Equal(t, []core.ProcessingOption{{MachineType: 1, ProcessingTime: 5 * time.Minute}}, decoded.JobTemplates[0].Ops[1].Modes)

	_, err = DecodeNewFactoryConfig(legacyJSON)
	require.Error(t, err)
	assert.Contains(t, err.Error(), "processing_options")

	mixedJSON := []byte(`{
		"machines": [{"type_id": 1, "type_name": "CNC", "count": 1}],
		"job_templates": [{
			"id": 10,
			"name": "Widget",
			"operations": [{
				"id": 1,
				"name": "Cut",
				"machine_type": 1,
				"processing_time": "5m",
				"processing_options": [{"machine_type": 1, "processing_time": "5m"}]
			}],
			"edges": []
		}]
	}`)
	_, err = DecodeFactoryConfig(mixedJSON)
	require.Error(t, err)
	assert.Contains(t, err.Error(), "cannot mix")
}

func TestOrderProblemSolutionRoundTrip(t *testing.T) {
	order := core.Order{{JobTemplateID: 10, Amount: 2}}
	rawOrder, err := EncodeOrder(order)
	require.NoError(t, err)
	decOrder, err := DecodeOrder(rawOrder)
	require.NoError(t, err)
	assert.Equal(t, order, decOrder)

	prob := core.Problem{
		Machines: []*core.Machine{
			{ID: 1, Type: 1, Name: "Assembler"},
			{ID: 2, Type: 2, Name: "Industrial Assembler"},
		},
		Jobs: []*core.Job{
			{
				ID:   1,
				Name: "Widget",
				Ops: map[core.OpID]*core.Operation{
					0: {
						ID:   0,
						Name: "Assemble",
						Modes: []core.ProcessingOption{
							{MachineType: 1, ProcessingTime: 1 * time.Hour},
							{MachineType: 2, ProcessingTime: 35 * time.Minute},
						},
						Predecessors: []core.OpID{},
						Successors:   []core.OpID{},
					},
				},
			},
		},
	}
	rawProb, err := EncodeProblem(prob)
	require.NoError(t, err)
	assert.Contains(t, string(rawProb), `"processing_options"`)

	decProb, err := DecodeProblem(rawProb)
	require.NoError(t, err)
	assert.Equal(t, prob, decProb)

	legacyProbJSON := []byte(`{
		"machines": [{"id": 1, "type": 1, "name": "CNC"}],
		"jobs": [{
			"id": 1,
			"name": "Legacy",
			"ops": {
				"0": {"id": 0, "name": "Cut", "machine_type": 1, "processing_time": "5m", "predecessors": [], "successors": []}
			}
		}]
	}`)
	decLegacyProb, err := DecodeProblem(legacyProbJSON)
	require.NoError(t, err)
	require.Len(t, decLegacyProb.Jobs, 1)
	assert.Equal(t, []core.ProcessingOption{{MachineType: 1, ProcessingTime: 5 * time.Minute}}, decLegacyProb.Jobs[0].Ops[0].Modes)

	sol := core.Solution{
		OperationMap: map[core.OpID]core.OpSolution{
			0: {MachineID: 1, Period: core.Period{Offset: 10 * time.Second, Duration: 5 * time.Minute}},
		},
	}
	rawSol, err := EncodeSolution(sol)
	require.NoError(t, err)
	decSol, err := DecodeSolution(rawSol)
	require.NoError(t, err)
	assert.Equal(t, sol, decSol)
}

func TestFactoryConfigErrorRoundTripAndLegacyUpcast(t *testing.T) {
	orig := &core.FactoryConfigError{
		EmptyMachineConfigs: true,
		JobTemplateErrors: []core.JobTemplateError{
			{
				Index:         0,
				JobTemplateID: 10,
				Name:          "Broken",
				OpErrors: []core.OpTemplateError{
					{
						MapKey: 1,
						OpID:   1,
						Name:   "Op1",
						DuplicateMachineTypes: []core.DuplicateMachineTypeError{
							{MachineType: 1, Indices: []int{0, 1}},
						},
						ModeErrors: []core.OpModeError{
							{Index: 0, MachineType: 99, ProcessingTime: -5 * time.Second, InvalidProcessingTime: true, MissingMachineType: true},
						},
					},
					{
						MapKey:     2,
						OpID:       2,
						Name:       "Op2",
						EmptyModes: true,
					},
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

	legacyErrJSON := []byte(`{
		"job_template_errors": [{
			"index": 0,
			"job_template_id": 10,
			"name": "LegacyBroken",
			"op_errors": [{
				"map_key": 1,
				"op_id": 1,
				"name": "Op1",
				"invalid_processing_time": true,
				"processing_time": -5000000000,
				"missing_machine_type": 99
			}]
		}]
	}`)
	upcasted, err := DecodeFactoryConfigError(legacyErrJSON)
	require.NoError(t, err)
	require.Len(t, upcasted.JobTemplateErrors, 1)
	require.Len(t, upcasted.JobTemplateErrors[0].OpErrors, 1)
	assert.Equal(t, []core.OpModeError{
		{
			Index:                 0,
			MachineType:           99,
			ProcessingTime:        -5 * time.Second,
			InvalidProcessingTime: true,
			MissingMachineType:    true,
		},
	}, upcasted.JobTemplateErrors[0].OpErrors[0].ModeErrors)
}

func TestProblemConstraintsRoundTrip(t *testing.T) {
	dt, err := core.NewMachineDowntime(map[core.MachineID][]core.Period{
		1: {
			{Offset: 3 * time.Hour, Duration: 4 * time.Hour},
			{Offset: 10 * time.Hour, Duration: 30 * time.Minute},
		},
	})
	require.NoError(t, err)

	prob := core.Problem{
		Machines: []*core.Machine{{ID: 1, Type: 1, Name: "CNC-1"}},
		Jobs:     []*core.Job{},
		Constraints: core.Constraints{
			Hard: core.HardConstraints{MachineDowntime: dt},
		},
	}

	raw, err := EncodeProblem(prob)
	require.NoError(t, err)
	assert.Contains(t, string(raw), `"machine_downtime"`)
	assert.Contains(t, string(raw), `"offset_seconds":10800`)

	decoded, err := DecodeProblem(raw)
	require.NoError(t, err)
	assert.Equal(t, prob.Constraints.Hard.MachineDowntime.All(), decoded.Constraints.Hard.MachineDowntime.All())

	c, err := DecodeConstraints([]byte(`{"hard":{"machine_downtime":{"1":[{"offset":"1h","duration":"2h"},{"offset":"2h","duration":"2h"}]}}}`))
	require.NoError(t, err)
	assert.Equal(t, []core.Period{{Offset: 1 * time.Hour, Duration: 3 * time.Hour}}, c.Hard.MachineDowntime.ForMachine(1))
}
