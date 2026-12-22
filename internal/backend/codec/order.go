package codec

import (
	"encoding/json"
	"fmt"
	"io"

	"github.com/velosypedno/jobshop/pkg/dag/core"
)

type orderEntryDTO struct {
	JobTemplateID int `json:"job_template_id"`
	Amount        int `json:"amount"`
}

type ordersFileDTO struct {
	Orders []orderEntryDTO `json:"orders"`
}

func EncodeOrder(o core.Order) ([]byte, error) {
	dtos := make([]orderEntryDTO, len(o))
	for i, entry := range o {
		dtos[i] = orderEntryDTO{
			JobTemplateID: int(entry.JobTemplateID),
			Amount:        entry.Amount,
		}
	}
	return json.Marshal(dtos)
}

func DecodeOrder(data []byte) (core.Order, error) {
	var dtos []orderEntryDTO
	if err := json.Unmarshal(data, &dtos); err != nil {
		return nil, err
	}
	order := make(core.Order, len(dtos))
	for i, dto := range dtos {
		order[i] = core.OrderEntry{
			JobTemplateID: core.JobTemplateID(dto.JobTemplateID),
			Amount:        dto.Amount,
		}
	}
	return order, nil
}

func DecodeOrdersFileReader(r io.Reader) (core.Order, error) {
	data, err := io.ReadAll(r)
	if err != nil {
		return nil, fmt.Errorf("failed to read orders file: %w", err)
	}

	var payload ordersFileDTO
	if err := json.Unmarshal(data, &payload); err != nil {
		return nil, fmt.Errorf("failed to unmarshal orders json: %w", err)
	}

	order := make(core.Order, len(payload.Orders))
	for i, dto := range payload.Orders {
		order[i] = core.OrderEntry{
			JobTemplateID: core.JobTemplateID(dto.JobTemplateID),
			Amount:        dto.Amount,
		}
	}
	return order, nil
}
