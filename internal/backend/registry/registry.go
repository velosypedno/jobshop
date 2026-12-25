package registry

import (
	"encoding/json"
	"fmt"
	"sort"

	"github.com/velosypedno/jobshop/internal/backend/registry/builders"
	"github.com/velosypedno/jobshop/internal/backend/registry/builders/annealing"
	"github.com/velosypedno/jobshop/internal/backend/registry/builders/ga"
	"github.com/velosypedno/jobshop/internal/backend/registry/builders/greedy"
	"github.com/velosypedno/jobshop/internal/backend/registry/builders/random"
	"github.com/velosypedno/jobshop/internal/backend/registry/builders/tabu"
	"github.com/velosypedno/jobshop/pkg/dag/core"
)

type Registry struct {
	builders map[core.SolverMeta]builders.Builder
}

func New() *Registry {
	return &Registry{
		builders: make(map[core.SolverMeta]builders.Builder),
	}
}

func Default() (*Registry, error) {
	r := New()
	groups := [][]builders.Builder{
		greedy.All(),
		random.All(),
		annealing.All(),
		tabu.All(),
		ga.All(),
	}
	for _, group := range groups {
		for _, b := range group {
			if err := r.Register(b); err != nil {
				return nil, err
			}
		}
	}
	return r, nil
}

func (r *Registry) Register(b builders.Builder) error {
	if b == nil {
		return fmt.Errorf("%w: builder is nil", ErrInvalidBuilderDefinition)
	}
	info := b.Info()
	if !info.Family.IsValid() {
		return fmt.Errorf("%w: invalid family %q", ErrInvalidBuilderDefinition, info.Family)
	}
	if err := ValidateSubtype(info.Subtype); err != nil {
		return err
	}
	if err := ValidateVersion(info.Version); err != nil {
		return err
	}
	if info.DisplayName == "" {
		return fmt.Errorf("%w: display_name is required for %s", ErrInvalidBuilderDefinition, info.SolverMeta)
	}

	if _, exists := r.builders[info.SolverMeta]; exists {
		return fmt.Errorf("%w: %s", ErrDuplicateBuilder, info.SolverMeta)
	}
	r.builders[info.SolverMeta] = b
	return nil
}

func (r *Registry) List() []builders.BuilderInfo {
	out := make([]builders.BuilderInfo, 0, len(r.builders))
	for _, b := range r.builders {
		out = append(out, b.Info())
	}
	sort.Slice(out, func(i, j int) bool {
		if out[i].Family != out[j].Family {
			return out[i].Family < out[j].Family
		}
		if out[i].Subtype != out[j].Subtype {
			return out[i].Subtype < out[j].Subtype
		}
		return versionNewerThan(out[i].Version, out[j].Version)
	})
	return out
}

func (r *Registry) Get(key core.SolverMeta) (builders.Builder, bool) {
	b, ok := r.builders[key]
	return b, ok
}

func (r *Registry) Validate(key core.SolverMeta, rawParams json.RawMessage) error {
	b, ok := r.builders[key]
	if !ok {
		return fmt.Errorf("%w: %s", ErrBuilderNotFound, key)
	}
	if b.Info().Deprecated {
		return fmt.Errorf("%w: %s", ErrBuilderDeprecated, key)
	}
	return b.Validate(rawParams)
}
