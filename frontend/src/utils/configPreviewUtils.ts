export const STARTER_CONFIG_JSON = JSON.stringify(
  {
    machines: [
      { type_id: 1, type_name: 'Assembler', count: 2 },
      { type_id: 2, type_name: 'Industrial Assembler', count: 1 },
    ],
    job_templates: [
      {
        id: 1,
        name: 'Example Job',
        operations: [
          {
            id: 1,
            name: 'Assemble',
            processing_options: [
              { machine_type: 1, processing_time: '30m' },
              { machine_type: 2, processing_time: '15m' },
            ],
          },
          {
            id: 2,
            name: 'Finish',
            processing_options: [{ machine_type: 1, processing_time: '10m' }],
          },
        ],
        edges: [{ from_op_id: 1, to_op_id: 2 }],
      },
    ],
  },
  null,
  2,
)
