export const STARTER_CONFIG_JSON = JSON.stringify(
  {
    machines: [{ type_id: 1, type_name: 'CNC', count: 2 }],
    job_templates: [
      {
        id: 1,
        name: 'Example Job',
        operations: [
          { id: 1, name: 'Cut', machine_type: 1, processing_time: '10m' },
          { id: 2, name: 'Finish', machine_type: 1, processing_time: '5m' },
        ],
        edges: [{ from_op_id: 1, to_op_id: 2 }],
      },
    ],
  },
  null,
  2,
)
