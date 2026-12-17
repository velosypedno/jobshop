package builders

const JSONSchemaDraft202012 = "https://json-schema.org/draft/2020-12/schema"

type JSONSchema struct {
	Schema               string                    `json:"$schema"`
	Type                 string                    `json:"type"`
	Title                string                    `json:"title,omitempty"`
	Description          string                    `json:"description,omitempty"`
	Properties           map[string]PropertySchema `json:"properties"`
	Required             []string                  `json:"required,omitempty"`
	AdditionalProperties *bool                     `json:"additionalProperties,omitempty"`
}

type PropertySchema struct {
	Type             string   `json:"type"`
	Title            string   `json:"title,omitempty"`
	Description      string   `json:"description,omitempty"`
	Default          any      `json:"default,omitempty"`
	Minimum          *float64 `json:"minimum,omitempty"`
	Maximum          *float64 `json:"maximum,omitempty"`
	ExclusiveMinimum *float64 `json:"exclusiveMinimum,omitempty"`
	ExclusiveMaximum *float64 `json:"exclusiveMaximum,omitempty"`
	Enum             []any    `json:"enum,omitempty"`
}

func BoolPtr(v bool) *bool        { return &v }
func FloatPtr(v float64) *float64 { return &v }
