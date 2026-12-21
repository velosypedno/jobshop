package solverbuilder

import (
	"net/http"

	"github.com/gin-gonic/gin"
	solverservice "github.com/velosypedno/jobshop/internal/backend/services/solver"
)

type builderLister interface {
	ListBuilders() []solverservice.BuilderInfo
}

type listBuildersResponse struct {
	Builders []solverservice.BuilderInfo `json:"builders"`
}

func NewListHandler(svc builderLister) gin.HandlerFunc {
	return func(c *gin.Context) {
		items := svc.ListBuilders()
		if items == nil {
			items = []solverservice.BuilderInfo{}
		}
		c.JSON(http.StatusOK, listBuildersResponse{
			Builders: items,
		})
	}
}
