package sim

import (
	"math/rand/v2"
	"testing"
	"time"

	"github.com/velosypedno/jobshop/pkg/dag/core"
)

func buildBenchProblem(b *testing.B) *core.Problem {
	b.Helper()

	cfg := core.FactoryConfig{
		MachineConfigs: []core.MachineConfigEntry{
			{Type: 0, Name: "Assembler", Count: 2},
			{Type: 1, Name: "Smeltery", Count: 1},
			{Type: 2, Name: "Extruder", Count: 1},
			{Type: 3, Name: "Sawmill", Count: 1},
			{Type: 4, Name: "Industrial Assembler", Count: 1},
			{Type: 5, Name: "Extruder-5000", Count: 1},
			{Type: 6, Name: "CNC Multi-Axis", Count: 1},
		},
		JobTemplates: []core.JobGraphTemplate{
			{
				ID:   1,
				Name: "Complex Product",
				Ops: map[core.OpTemplateID]core.OpTemplate{
					1: {ID: 1, Name: "Ore", Modes: []core.ProcessingOption{{MachineType: 1, ProcessingTime: 20 * time.Minute}}},
					2: {ID: 2, Name: "Cast", Modes: []core.ProcessingOption{{MachineType: 1, ProcessingTime: 30 * time.Minute}, {MachineType: 6, ProcessingTime: 25 * time.Minute}}},
					3: {ID: 3, Name: "Extrude", Modes: []core.ProcessingOption{{MachineType: 2, ProcessingTime: 35 * time.Minute}, {MachineType: 5, ProcessingTime: 18 * time.Minute}}},
					4: {ID: 4, Name: "Cut", Modes: []core.ProcessingOption{{MachineType: 3, ProcessingTime: 25 * time.Minute}, {MachineType: 6, ProcessingTime: 14 * time.Minute}}},
					5: {ID: 5, Name: "SubAsm", Modes: []core.ProcessingOption{{MachineType: 0, ProcessingTime: 40 * time.Minute}, {MachineType: 4, ProcessingTime: 24 * time.Minute}}},
					6: {ID: 6, Name: "FinalAsm", Modes: []core.ProcessingOption{{MachineType: 0, ProcessingTime: 1 * time.Hour}, {MachineType: 4, ProcessingTime: 35 * time.Minute}}},
				},
				Edges: []core.OpTemplateDependencyEdge{
					{From: 1, To: 2},
					{From: 2, To: 3},
					{From: 2, To: 4},
					{From: 3, To: 5},
					{From: 4, To: 5},
					{From: 5, To: 6},
				},
			},
		},
	}

	m, err := core.NewManufactory(cfg)
	if err != nil {
		b.Fatalf("NewManufactory: %v", err)
	}
	prob, err := m.NewProblem(core.Order{{JobTemplateID: 1, Amount: 12}}) // 72 ops
	if err != nil {
		b.Fatalf("NewProblem: %v", err)
	}
	dt, err := core.NewMachineDowntime(map[core.MachineID][]core.Period{
		1: {{Offset: 2 * time.Hour, Duration: 1 * time.Hour}},
		7: {{Offset: 1 * time.Hour, Duration: 45 * time.Minute}},
		8: {{Offset: 3 * time.Hour, Duration: 30 * time.Minute}},
	})
	if err != nil {
		b.Fatalf("NewMachineDowntime: %v", err)
	}
	prob, err = prob.WithConstraints(core.Constraints{
		Hard: core.HardConstraints{MachineDowntime: dt},
	})
	if err != nil {
		b.Fatalf("WithConstraints: %v", err)
	}
	return prob
}

func BenchmarkFactorySimulatorSimulate(b *testing.B) {
	prob := buildBenchProblem(b)
	simulator := NewFactorySimulator(prob)
	n := simulator.TotalOperations()
	rng := rand.New(rand.NewPCG(42, 99))
	weights := make([]float64, n)
	for i := range weights {
		weights[i] = rng.Float64()
	}

	b.ReportAllocs()
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		res := simulator.Simulate(weights)
		if res.Cost <= 0 {
			b.Fatal("unexpected zero cost")
		}
	}
}

func BenchmarkFactorySimulatorEvaluate(b *testing.B) {
	prob := buildBenchProblem(b)
	simulator := NewFactorySimulator(prob)
	n := simulator.TotalOperations()
	rng := rand.New(rand.NewPCG(42, 99))
	weights := make([]float64, n)
	for i := range weights {
		weights[i] = rng.Float64()
	}

	_ = simulator.Evaluate(weights)

	b.ReportAllocs()
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		eval := simulator.Evaluate(weights)
		if eval.Cost <= 0 {
			b.Fatal("unexpected zero cost")
		}
	}
}
