package core

import "fmt"

type SolverFamily string

const (
	SolverFamilyRandom             SolverFamily = "random"
	SolverFamilySimulatedAnnealing SolverFamily = "simulated_annealing"
	SolverFamilyTabuSearch         SolverFamily = "tabu_search"
	SolverFamilyGeneticAlgorithm   SolverFamily = "genetic_algorithm"
	SolverFamilyGreedy             SolverFamily = "greedy"
)

var allSolverFamilies = []SolverFamily{
	SolverFamilyRandom,
	SolverFamilySimulatedAnnealing,
	SolverFamilyTabuSearch,
	SolverFamilyGeneticAlgorithm,
	SolverFamilyGreedy,
}

func AllSolverFamilies() []SolverFamily {
	out := make([]SolverFamily, len(allSolverFamilies))
	copy(out, allSolverFamilies)
	return out
}

func (f SolverFamily) IsValid() bool {
	switch f {
	case SolverFamilyRandom,
		SolverFamilySimulatedAnnealing,
		SolverFamilyTabuSearch,
		SolverFamilyGeneticAlgorithm,
		SolverFamilyGreedy:
		return true
	default:
		return false
	}
}

// solverMeta uniquely identifies a solver implementation by (Family, Subtype, Version).
//
// IMMUTABILITY RULE:
// Once a solver version is released and referenced by persisted records in the database,
// NEVER change its Family, Subtype, or Version. Introduce a new version instead.
type SolverMeta struct {
	Family  SolverFamily `json:"family"`
	Subtype string       `json:"subtype"`
	Version string       `json:"version"`
}

func (m SolverMeta) String() string {
	return fmt.Sprintf("%s/%s/%s", m.Family, m.Subtype, m.Version)
}

// SolveResult wraps the produced schedule along with optional solver-specific telemetry.
// The concrete structure of Telemetry is determined by the solver's (Family, Subtype, Version).
type SolveResult struct {
	Solution  Solution
	Telemetry any
}

type Solver interface {
	Solve(*Problem) SolveResult
	Meta() SolverMeta
	Type() string
	Name() string
	Description() string
}
