import type { FactoryConfigData } from '../components/factory-config/FactoryConfigViewer'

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

export function parseConfigForViewer(raw: string): FactoryConfigData | null {
  if (!raw.trim()) return null

  try {
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null
    }
    const obj = parsed as Record<string, unknown>
    const machines = Array.isArray(obj.machines) ? obj.machines : []
    const jobTemplates = Array.isArray(obj.job_templates) ? obj.job_templates : []

    const safeTemplates = jobTemplates
      .filter((t): t is Record<string, unknown> => Boolean(t && typeof t === 'object'))
      .map((t) => ({
        id: typeof t.id === 'number' ? t.id : 0,
        name: typeof t.name === 'string' ? t.name : '',
        operations: Array.isArray(t.operations)
          ? t.operations.filter(
              (o): o is FactoryConfigData['job_templates'][number]['operations'][number] =>
                Boolean(o && typeof o === 'object'),
            )
          : [],
        edges: Array.isArray(t.edges)
          ? t.edges.filter(
              (e): e is FactoryConfigData['job_templates'][number]['edges'][number] =>
                Boolean(e && typeof e === 'object'),
            )
          : [],
      }))

    const safeMachines = machines.filter(
      (m): m is FactoryConfigData['machines'][number] => Boolean(m && typeof m === 'object'),
    )

    return {
      machines: safeMachines,
      job_templates: safeTemplates,
    }
  } catch {
    return null
  }
}
