package solverbuilder

import (
	"net/http"

	"github.com/gin-gonic/gin"
	solverservice "github.com/velosypedno/jobshop/internal/backend/services/solver"
	"github.com/velosypedno/jobshop/pkg/dag/core"
)

type builderLister interface {
	ListBuilders() []solverservice.BuilderInfo
}

type builderInfoResponse struct {
	Family      core.SolverFamily        `json:"family"`
	Subtype     string                   `json:"subtype"`
	Version     string                   `json:"version"`
	DisplayName string                   `json:"display_name"`
	Description string                   `json:"description"`
	Deprecated  bool                     `json:"deprecated"`
	ParamSchema solverservice.JSONSchema `json:"param_schema"`
}

func toBuilderInfoResponse(info solverservice.BuilderInfo) builderInfoResponse {
	return builderInfoResponse{
		Family:      info.Family,
		Subtype:     info.Subtype,
		Version:     info.Version,
		DisplayName: info.DisplayName,
		Description: info.Description,
		Deprecated:  info.Deprecated,
		ParamSchema: info.ParamSchema,
	}
}

type listBuildersResponse struct {
	Builders []builderInfoResponse `json:"builders"`
}

func NewListHandler(svc builderLister) gin.HandlerFunc {
	return func(c *gin.Context) {
		items := svc.ListBuilders()
		out := make([]builderInfoResponse, len(items))
		for i, info := range items {
			out[i] = toBuilderInfoResponse(info)
		}
		c.JSON(http.StatusOK, listBuildersResponse{
			Builders: out,
		})
	}
}
