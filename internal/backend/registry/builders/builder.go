package builders

import (
	"encoding/json"

	"github.com/velosypedno/jobshop/pkg/dag/core"
)

type BuilderInfo struct {
	core.SolverMeta
	DisplayName string     `json:"display_name"`
	Description string     `json:"description"`
	Deprecated  bool       `json:"deprecated"`
	ParamSchema JSONSchema `json:"param_schema"`
}

type Builder interface {
	Info() BuilderInfo
	Validate(rawParams json.RawMessage) error
	Build(name string, rawParams json.RawMessage) (core.Solver, error)
}
