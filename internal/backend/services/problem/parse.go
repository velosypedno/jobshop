package problem

import (
	"encoding/json"
	"fmt"
	"io"

	"github.com/velosypedno/jobshop/pkg/dag/core"
)

type ordersFilePayload struct {
	Orders []orderEntryDTO `json:"orders"`
}

type orderEntryDTO struct {
	JobTemplateID int `json:"job_template_id"`
	Amount        int `json:"amount"`
}

func parseOrdersFile(r io.Reader) (core.Order, error) {
	data, err := io.ReadAll(r)
	if err != nil {
		return nil, fmt.Errorf("failed to read orders file: %w", err)
	}

	var payload ordersFilePayload
	if err := json.Unmarshal(data, &payload); err != nil {
		return nil, fmt.Errorf("failed to unmarshal orders json: %w", err)
	}

	entries := make([]core.OrderEntry, 0, len(payload.Orders))
	for _, dto := range payload.Orders {
		entries = append(entries, core.OrderEntry{
			JobTemplateID: core.JobTemplateID(dto.JobTemplateID),
			Amount:        dto.Amount,
		})
	}
	return entries, nil
}
