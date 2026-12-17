package registry

import (
	"encoding/json"
	"fmt"
	"regexp"
	"strings"
	"time"

	"github.com/velosypedno/jobshop/pkg/dag/core"
)

type Family string

const (
	FamilyRandom             Family = "random"
	FamilySimulatedAnnealing Family = "simulated_annealing"
	FamilyTabuSearch         Family = "tabu_search"
	FamilyGeneticAlgorithm   Family = "genetic_algorithm"
	FamilyGreedy             Family = "greedy"
)

var allFamilies = []Family{
	FamilyRandom,
	FamilySimulatedAnnealing,
	FamilyTabuSearch,
	FamilyGeneticAlgorithm,
	FamilyGreedy,
}

func AllFamilies() []Family {
	out := make([]Family, len(allFamilies))
	copy(out, allFamilies)
	return out
}

func (f Family) IsValid() bool {
	switch f {
	case FamilyRandom,
		FamilySimulatedAnnealing,
		FamilyTabuSearch,
		FamilyGeneticAlgorithm,
		FamilyGreedy:
		return true
	default:
		return false
	}
}

// IMMUTABILITY RULE:
// Once a builder is released and referenced by persisted solvers in the database,
// NEVER change its Family, Subtype, or Version, and NEVER delete it from the registry.
// To retire an old builder, mark Deprecated: true and register a new version instead.
type BuilderKey struct {
	Family  Family `json:"family"`
	Subtype string `json:"subtype"`
	Version string `json:"version"`
}

func (k BuilderKey) String() string {
	return fmt.Sprintf("%s/%s/%s", k.Family, k.Subtype, k.Version)
}

var (
	subtypePattern = regexp.MustCompile(`^[a-z][a-z0-9_]*$`)
	versionPattern = regexp.MustCompile(`^(\d{4})\.(\d{2})\.(\d{2})\.([1-9]\d*)$`)
)

func ValidateSubtype(subtype string) error {
	if !subtypePattern.MatchString(subtype) {
		return fmt.Errorf("%w: subtype %q must be non-empty lowercase snake_case", ErrInvalidBuilderDefinition, subtype)
	}
	return nil
}

func ValidateVersion(version string) error {
	matches := versionPattern.FindStringSubmatch(version)
	if matches == nil {
		return fmt.Errorf("%w: version %q must match YYYY.MM.DD.N (e.g. 2026.12.17.1)", ErrInvalidBuilderDefinition, version)
	}
	dateStr := strings.Join(matches[1:4], "-")
	if _, err := time.Parse("2006-01-02", dateStr); err != nil {
		return fmt.Errorf("%w: version %q contains invalid calendar date: %v", ErrInvalidBuilderDefinition, version, err)
	}
	return nil
}

const JSONSchemaDraft202012 = "https://json-schema.org/draft/2020-12/schema"

type JSONSchema struct {
	Schema               string                    `json:"$schema"`
	Type                 string                    `json:"type"`
	Title                string                    `json:"title,omitempty"`
	Description          string                    `json:"description,omitempty"`
	Properties           map[string]PropertySchema `json:"properties"`
	Required             []string                  `json:"required,omitempty"`
	AdditionalProperties *bool                     `json:"additionalProperties,omitempty"`
}

type PropertySchema struct {
	Type             string   `json:"type"`
	Title            string   `json:"title,omitempty"`
	Description      string   `json:"description,omitempty"`
	Default          any      `json:"default,omitempty"`
	Minimum          *float64 `json:"minimum,omitempty"`
	Maximum          *float64 `json:"maximum,omitempty"`
	ExclusiveMinimum *float64 `json:"exclusiveMinimum,omitempty"`
	ExclusiveMaximum *float64 `json:"exclusiveMaximum,omitempty"`
	Enum             []any    `json:"enum,omitempty"`
}

func boolPtr(v bool) *bool        { return &v }
func floatPtr(v float64) *float64 { return &v }

type BuilderInfo struct {
	Family      Family     `json:"family"`
	Subtype     string     `json:"subtype"`
	Version     string     `json:"version"`
	DisplayName string     `json:"display_name"`
	Description string     `json:"description"`
	Deprecated  bool       `json:"deprecated"`
	ParamSchema JSONSchema `json:"param_schema"`
}

func (b BuilderInfo) Key() BuilderKey {
	return BuilderKey{
		Family:  b.Family,
		Subtype: b.Subtype,
		Version: b.Version,
	}
}

type Builder interface {
	Info() BuilderInfo
	Validate(rawParams json.RawMessage) error
	Build(name string, rawParams json.RawMessage) (core.Solver, error)
}
