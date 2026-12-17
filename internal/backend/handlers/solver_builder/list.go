package solverbuilder

import (
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/velosypedno/jobshop/internal/backend/registry"
)

type builderLister interface {
	List() []registry.BuilderInfo
}

type listBuildersResponse struct {
	Builders []registry.BuilderInfo `json:"builders"`
}

func NewListHandler(reg builderLister) gin.HandlerFunc {
	return func(c *gin.Context) {
		builders := reg.List()
		if builders == nil {
			builders = []registry.BuilderInfo{}
		}
		c.JSON(http.StatusOK, listBuildersResponse{
			Builders: builders,
		})
	}
}
