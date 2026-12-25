import type { JSONSchema, PropertySchema, SolverBuilderInfo } from '../../types'

export interface FamilyStyle {
  label: string
  bg: string
  color: string
  border: string
  accent: string
  rowBg: string
  rowHoverBg: string
}

function hashString(input: string): number {
  let hash = 2166136261
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

function formatFamilyLabel(family: string): string {
  return family
    .split('_')
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
}

export function getFamilyStyle(family: string): FamilyStyle {
  // Deterministic hue from family name using golden-angle distribution.
  const hue = (hashString(family) * 137.508) % 360
  return {
    label: formatFamilyLabel(family),
    bg: `hsl(${hue.toFixed(1)}, 70%, 94%)`,
    color: `hsl(${hue.toFixed(1)}, 65%, 32%)`,
    border: `hsl(${hue.toFixed(1)}, 55%, 80%)`,
    accent: `hsl(${hue.toFixed(1)}, 65%, 48%)`,
    rowBg: `hsla(${hue.toFixed(1)}, 70%, 50%, 0.06)`,
    rowHoverBg: `hsla(${hue.toFixed(1)}, 70%, 50%, 0.12)`,
  }
}

export function getBuilderKey(b: { family: string; subtype: string; version: string }): string {
  return `${b.family}/${b.subtype}/${b.version}`
}

export function buildDefaultParamsFromSchema(schema: JSONSchema): Record<string, unknown> {
  const result: Record<string, unknown> = {}
  const props = schema.properties || {}
  for (const [key, prop] of Object.entries(props)) {
    if (prop.default !== undefined) {
      result[key] = prop.default
    } else if (prop.type === 'boolean') {
      result[key] = false
    } else if (prop.type === 'integer' || prop.type === 'number') {
      result[key] = prop.minimum ?? 0
    } else if (prop.enum && prop.enum.length > 0) {
      result[key] = prop.enum[0]
    } else {
      result[key] = ''
    }
  }
  return result
}

export function formatConstraintHint(prop: PropertySchema): string {
  const parts: string[] = []
  if (prop.minimum !== undefined) parts.push(`≥ ${prop.minimum}`)
  if (prop.exclusiveMinimum !== undefined) parts.push(`> ${prop.exclusiveMinimum}`)
  if (prop.maximum !== undefined) parts.push(`≤ ${prop.maximum}`)
  if (prop.exclusiveMaximum !== undefined) parts.push(`< ${prop.exclusiveMaximum}`)
  if (prop.default !== undefined) parts.push(`default: ${String(prop.default)}`)
  return parts.join(' · ')
}

export function getOrderedSchemaEntries(schema: JSONSchema): [string, PropertySchema][] {
  const props = schema.properties || {}
  const requiredOrder = schema.required || []
  const keys = Object.keys(props)
  keys.sort((a, b) => {
    const ia = requiredOrder.indexOf(a)
    const ib = requiredOrder.indexOf(b)
    if (ia !== -1 && ib !== -1) return ia - ib
    if (ia !== -1) return -1
    if (ib !== -1) return 1
    return a.localeCompare(b)
  })
  return keys.map((k) => [k, props[k]])
}

export function findBuilderByIdentity(
  builders: SolverBuilderInfo[],
  identity: { family: string; subtype: string; version: string },
): SolverBuilderInfo | undefined {
  return builders.find(
    (b) =>
      b.family === identity.family &&
      b.subtype === identity.subtype &&
      b.version === identity.version,
  )
}
