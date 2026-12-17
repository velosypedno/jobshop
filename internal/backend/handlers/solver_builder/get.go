package solverbuilder

import (
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/velosypedno/jobshop/internal/backend/handlers"
	"github.com/velosypedno/jobshop/internal/backend/registry"
)

type builderGetter interface {
	Get(key registry.BuilderKey) (registry.Builder, bool)
}

func NewGetHandler(reg builderGetter) gin.HandlerFunc {
	return func(c *gin.Context) {
		key := registry.BuilderKey{
			Family:  registry.Family(c.Param("family")),
			Subtype: c.Param("subtype"),
			Version: c.Param("version"),
		}

		b, ok := reg.Get(key)
		if !ok {
			handlers.RespondError(c, http.StatusNotFound, handlers.ErrCodeBuilderNotFound, "solver builder not found", nil)
			return
		}

		c.JSON(http.StatusOK, b.Info())
	}
}
