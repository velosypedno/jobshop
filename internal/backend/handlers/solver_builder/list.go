package solverbuilder

import (
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/velosypedno/jobshop/internal/backend/registry/builders"
)

type builderLister interface {
	List() []builders.BuilderInfo
}

type listBuildersResponse struct {
	Builders []builders.BuilderInfo `json:"builders"`
}

func NewListHandler(reg builderLister) gin.HandlerFunc {
	return func(c *gin.Context) {
		items := reg.List()
		if items == nil {
			items = []builders.BuilderInfo{}
		}
		c.JSON(http.StatusOK, listBuildersResponse{
			Builders: items,
		})
	}
}
