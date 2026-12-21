package handlers

import (
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/velosypedno/jobshop/internal/backend/domain"
)

func ParsePagination(c *gin.Context) (int, int) {
	limit := domain.DefaultListLimit
	if rawLimit := c.Query("limit"); rawLimit != "" {
		if v, err := strconv.Atoi(rawLimit); err == nil {
			limit = v
		}
	}

	offset := 0
	if rawOffset := c.Query("offset"); rawOffset != "" {
		if v, err := strconv.Atoi(rawOffset); err == nil {
			offset = v
		}
	}

	return domain.NormalizePagination(limit, offset)
}
