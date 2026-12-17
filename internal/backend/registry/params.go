package registry

import (
	"bytes"
	"encoding/json"
	"fmt"
	"math"
	"sort"
)

// parseParamObject decodes rawParams into a map of field names to raw JSON values.
// Empty input or JSON null is treated as an empty object `{}`.
func parseParamObject(rawParams json.RawMessage) (map[string]json.RawMessage, *SolverParamsError) {
	trimmed := bytes.TrimSpace(rawParams)
	if len(trimmed) == 0 || bytes.Equal(trimmed, []byte("null")) {
		return map[string]json.RawMessage{}, nil
	}

	var obj map[string]json.RawMessage
	if err := json.Unmarshal(trimmed, &obj); err != nil {
		return nil, &SolverParamsError{
			Errors: []ParamValidationError{
				{
					Code:    ParamErrInvalidJSON,
					Message: "params must be a valid JSON object",
				},
			},
		}
	}
	if obj == nil {
		return map[string]json.RawMessage{}, nil
	}
	return obj, nil
}

func checkUnknownFields(obj map[string]json.RawMessage, allowed map[string]struct{}, errs *[]ParamValidationError) {
	unknown := make([]string, 0)
	for k := range obj {
		if _, ok := allowed[k]; !ok {
			unknown = append(unknown, k)
		}
	}
	sort.Strings(unknown)
	for _, field := range unknown {
		*errs = append(*errs, ParamValidationError{
			Field:   field,
			Code:    ParamErrUnknownField,
			Message: fmt.Sprintf("unknown parameter %q", field),
		})
	}
}

func decodeRequiredFloat(obj map[string]json.RawMessage, field string, errs *[]ParamValidationError) (float64, bool) {
	raw, exists := obj[field]
	if !exists || bytes.Equal(bytes.TrimSpace(raw), []byte("null")) {
		*errs = append(*errs, ParamValidationError{
			Field:   field,
			Code:    ParamErrRequired,
			Message: fmt.Sprintf("parameter %q is required", field),
		})
		return 0, false
	}

	var val float64
	if err := json.Unmarshal(raw, &val); err != nil || math.IsNaN(val) || math.IsInf(val, 0) {
		*errs = append(*errs, ParamValidationError{
			Field:   field,
			Code:    ParamErrInvalidType,
			Message: fmt.Sprintf("parameter %q must be a finite number", field),
		})
		return 0, false
	}
	return val, true
}

func decodeRequiredInt(obj map[string]json.RawMessage, field string, errs *[]ParamValidationError) (int, bool) {
	raw, exists := obj[field]
	if !exists || bytes.Equal(bytes.TrimSpace(raw), []byte("null")) {
		*errs = append(*errs, ParamValidationError{
			Field:   field,
			Code:    ParamErrRequired,
			Message: fmt.Sprintf("parameter %q is required", field),
		})
		return 0, false
	}

	var val int
	if err := json.Unmarshal(raw, &val); err != nil {
		*errs = append(*errs, ParamValidationError{
			Field:   field,
			Code:    ParamErrInvalidType,
			Message: fmt.Sprintf("parameter %q must be an integer", field),
		})
		return 0, false
	}
	return val, true
}
