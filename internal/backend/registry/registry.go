package registry

import (
	"encoding/json"
	"fmt"
	"sort"

	"github.com/velosypedno/jobshop/pkg/dag/core"
)

// IMMUTABILITY RULE:
// Never mutate the Family, Subtype, or Version of an already-published builder,
// and never remove a builder that may be referenced by existing solvers in the database.
// Mark obsolete builders as Deprecated: true instead so old solvers remain runnable
// while preventing new solvers from being created with them.
type Registry struct {
	builders map[BuilderKey]Builder
}

func New() *Registry {
	return &Registry{
		builders: make(map[BuilderKey]Builder),
	}
}

func Default() (*Registry, error) {
	r := New()
	builtins := []Builder{
		newRandomPriorityBuilder(),
		newAnnealingPrioritySwapBuilder(),
		newTabuPrioritySwapBuilder(),
		newGAPrioritySinglePointBuilder(),
	}
	for _, b := range builtins {
		if err := r.Register(b); err != nil {
			return nil, err
		}
	}
	return r, nil
}

func (r *Registry) Register(b Builder) error {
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
		return fmt.Errorf("%w: display_name is required for %s", ErrInvalidBuilderDefinition, info.Key())
	}

	key := info.Key()
	if _, exists := r.builders[key]; exists {
		return fmt.Errorf("%w: %s", ErrDuplicateBuilder, key)
	}
	r.builders[key] = b
	return nil
}

func (r *Registry) List() []BuilderInfo {
	out := make([]BuilderInfo, 0, len(r.builders))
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
		return out[i].Version > out[j].Version
	})
	return out
}

func (r *Registry) Get(key BuilderKey) (Builder, bool) {
	b, ok := r.builders[key]
	return b, ok
}

func (r *Registry) ValidateForCreation(key BuilderKey, rawParams json.RawMessage) error {
	b, ok := r.builders[key]
	if !ok {
		return fmt.Errorf("%w: %s", ErrBuilderNotFound, key)
	}
	if b.Info().Deprecated {
		return fmt.Errorf("%w: %s", ErrBuilderDeprecated, key)
	}
	return b.Validate(rawParams)
}

func (r *Registry) Build(key BuilderKey, name string, rawParams json.RawMessage) (core.Solver, error) {
	b, ok := r.builders[key]
	if !ok {
		return nil, fmt.Errorf("%w: %s", ErrBuilderNotFound, key)
	}
	return b.Build(name, rawParams)
}
