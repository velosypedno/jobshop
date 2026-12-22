package solverbuilder

import (
	"errors"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/velosypedno/jobshop/internal/backend/domain"
	"github.com/velosypedno/jobshop/internal/backend/handlers"
	solverservice "github.com/velosypedno/jobshop/internal/backend/services/solver"
	"github.com/velosypedno/jobshop/pkg/dag/core"
)

type builderGetter interface {
	GetBuilder(key core.SolverMeta) (solverservice.BuilderInfo, error)
}

func NewGetHandler(svc builderGetter) gin.HandlerFunc {
	return func(c *gin.Context) {
		key := core.SolverMeta{
			Family:  core.SolverFamily(c.Param("family")),
			Subtype: c.Param("subtype"),
			Version: c.Param("version"),
		}

		info, err := svc.GetBuilder(key)
		if errors.Is(err, domain.ErrBuilderNotFound) {
			handlers.RespondError(c, http.StatusNotFound, handlers.ErrCodeBuilderNotFound, "solver builder not found", nil)
			return
		}
		if err != nil {
			handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to get solver builder", nil)
			return
		}

		c.JSON(http.StatusOK, toBuilderInfoResponse(info))
	}
}
