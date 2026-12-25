import type { FactoryConfigData } from '../factory-config/FactoryConfigViewer'
import type { FactoryConfigItem, ProblemConstraints } from '../../types'

export interface DerivedMachine {
  id: number
  typeId: number
  typeName: string
}

export interface DowntimeDraftRow {
  rowKey: string
  machineId: number
  offset: string
  duration: string
}

export interface DowntimeWindowSec {
  rowKey: string
  machineId: number
  offsetSec: number
  durationSec: number
}

let nextRowCounter = 1

export function makeDowntimeRowKey(): string {
  nextRowCounter += 1
  return `dt-${nextRowCounter}`
}

/**
 * Mirrors `core.NewManufactory` deterministic machine numbering:
 * iterates `machines` in config order and assigns IDs 1..N.
 */
export function deriveMachinesFromConfig(cfg: FactoryConfigItem | null): DerivedMachine[] {
  if (!cfg) return []
  const data = cfg.config as FactoryConfigData | null
  if (!data?.machines) return []

  const out: DerivedMachine[] = []
  let nextId = 1
  for (const m of data.machines) {
    const count = Math.max(0, Number(m.count) || 0)
    for (let i = 0; i < count; i += 1) {
      out.push({
        id: nextId,
        typeId: m.type_id,
        typeName: m.type_name || `Type ${m.type_id}`,
      })
      nextId += 1
    }
  }
  return out
}

export function parseGoDurationToSeconds(raw: string): number | null {
  const s = raw.trim()
  if (!s) return null
  if (s === '0') return 0
  if (s.startsWith('-')) return null

  const tokenRe = /([0-9]+(?:\.[0-9]+)?)(ns|us|µs|μs|ms|s|m|h)/g
  let total = 0
  let lastIndex = 0
  let m: RegExpExecArray | null

  while ((m = tokenRe.exec(s)) !== null) {
    if (m.index !== lastIndex) return null
    lastIndex = tokenRe.lastIndex
    const val = Number(m[1])
    if (!Number.isFinite(val)) return null
    switch (m[2]) {
      case 'h':
        total += val * 3600
        break
      case 'm':
        total += val * 60
        break
      case 's':
        total += val
        break
      case 'ms':
        total += val / 1000
        break
      case 'us':
      case 'µs':
      case 'μs':
        total += val / 1e6
        break
      case 'ns':
        total += val / 1e9
        break
    }
  }

  if (lastIndex !== s.length || lastIndex === 0) return null
  return total
}

export function formatSecondsToGoDuration(seconds: number): string {
  const rounded = Math.max(0, Math.round(seconds))
  if (rounded === 0) return '0s'
  const h = Math.floor(rounded / 3600)
  const m = Math.floor((rounded % 3600) / 60)
  const s = rounded % 60
  let out = ''
  if (h > 0) out += `${h}h`
  if (m > 0) out += `${m}m`
  if (s > 0) out += `${s}s`
  return out || '0s'
}

export function downtimeRowsFromConstraints(
  constraints?: ProblemConstraints | null,
): DowntimeDraftRow[] {
  const dtMap = constraints?.hard?.machine_downtime
  if (!dtMap) return []

  const rows: DowntimeDraftRow[] = []
  const sortedIds = Object.keys(dtMap)
    .map((k) => Number(k))
    .filter((n) => Number.isFinite(n))
    .sort((a, b) => a - b)

  for (const machineId of sortedIds) {
    const periods = dtMap[String(machineId)] ?? []
    for (const p of periods) {
      const offStr =
        p.offset_seconds !== undefined
          ? formatSecondsToGoDuration(p.offset_seconds)
          : p.offset || '0s'
      const durStr =
        p.duration_seconds !== undefined
          ? formatSecondsToGoDuration(p.duration_seconds)
          : p.duration || '1h'
      rows.push({
        rowKey: makeDowntimeRowKey(),
        machineId,
        offset: offStr,
        duration: durStr,
      })
    }
  }
  return rows
}

export function constraintsFromDowntimeRows(
  rows: DowntimeDraftRow[],
): ProblemConstraints | undefined {
  if (rows.length === 0) return undefined

  const dtMap: Record<string, Array<{ offset: string; duration: string }>> = {}
  for (const row of rows) {
    const key = String(row.machineId)
    if (!dtMap[key]) dtMap[key] = []
    dtMap[key].push({
      offset: row.offset.trim() || '0s',
      duration: row.duration.trim(),
    })
  }
  return {
    hard: {
      machine_downtime: dtMap,
    },
  }
}

export function rowsToSecWindows(rows: DowntimeDraftRow[]): DowntimeWindowSec[] {
  const out: DowntimeWindowSec[] = []
  for (const row of rows) {
    const offsetSec = parseGoDurationToSeconds(row.offset)
    const durationSec = parseGoDurationToSeconds(row.duration)
    if (offsetSec === null || durationSec === null || offsetSec < 0 || durationSec <= 0) {
      continue
    }
    out.push({
      rowKey: row.rowKey,
      machineId: row.machineId,
      offsetSec,
      durationSec,
    })
  }
  return out
}

export function secWindowsToRows(windows: DowntimeWindowSec[]): DowntimeDraftRow[] {
  return windows.map((w) => ({
    rowKey: w.rowKey,
    machineId: w.machineId,
    offset: formatSecondsToGoDuration(w.offsetSec),
    duration: formatSecondsToGoDuration(w.durationSec),
  }))
}

/**
 * Mirrors `core.mergePeriods`: per machine, sorts by offset ascending and merges
 * overlapping, nested, duplicate, and touching (`next.offsetSec <= curEnd`) windows.
 */
export function mergeMachineWindows(windows: DowntimeWindowSec[]): DowntimeWindowSec[] {
  const byMachine = new Map<number, DowntimeWindowSec[]>()
  for (const w of windows) {
    if (w.durationSec <= 0 || w.offsetSec < 0) continue
    const list = byMachine.get(w.machineId)
    if (list) list.push(w)
    else byMachine.set(w.machineId, [w])
  }

  const machineIds = Array.from(byMachine.keys()).sort((a, b) => a - b)
  const result: DowntimeWindowSec[] = []

  for (const machineId of machineIds) {
    const sorted = [...(byMachine.get(machineId) ?? [])].sort(
      (a, b) => a.offsetSec - b.offsetSec || a.durationSec - b.durationSec,
    )
    const merged: DowntimeWindowSec[] = []
    for (const w of sorted) {
      if (merged.length === 0) {
        merged.push({ ...w })
        continue
      }
      const last = merged[merged.length - 1]
      const lastEnd = last.offsetSec + last.durationSec
      const curEnd = w.offsetSec + w.durationSec
      if (w.offsetSec <= lastEnd) {
        if (curEnd > lastEnd) {
          last.durationSec = curEnd - last.offsetSec
        }
        continue
      }
      merged.push({ ...w })
    }
    result.push(...merged)
  }

  return result
}

const HORIZON_MILESTONES_HOURS = [4, 6, 8, 12, 18, 24, 36, 48, 72, 96, 120, 168]
export const DEFAULT_HORIZON_SEC = 12 * 3600

export function nextHorizonUp(currentSec: number): number {
  const currentHours = currentSec / 3600
  for (const h of HORIZON_MILESTONES_HOURS) {
    if (h > currentHours + 0.01) return h * 3600
  }
  return (Math.floor(currentHours / 24) + 1) * 24 * 3600
}

export function prevHorizonDown(currentSec: number, minRequiredSec = 4 * 3600): number {
  const currentHours = currentSec / 3600
  const floorSec = Math.max(4 * 3600, minRequiredSec)
  if (currentHours > HORIZON_MILESTONES_HOURS[HORIZON_MILESTONES_HOURS.length - 1]) {
    const candidate = Math.max(
      HORIZON_MILESTONES_HOURS[HORIZON_MILESTONES_HOURS.length - 1] * 3600,
      (Math.ceil(currentHours / 24) - 1) * 24 * 3600,
    )
    return Math.max(floorSec, candidate)
  }
  for (let i = HORIZON_MILESTONES_HOURS.length - 1; i >= 0; i -= 1) {
    const sec = HORIZON_MILESTONES_HOURS[i] * 3600
    if (sec < currentSec - 60 && sec >= floorSec) {
      return sec
    }
  }
  return Math.max(4 * 3600, Math.min(currentSec, fitHorizonForMaxEnd(minRequiredSec)))
}

export function fitHorizonForMaxEnd(maxEndSec: number): number {
  const target = Math.max(DEFAULT_HORIZON_SEC, maxEndSec * 1.2)
  const targetHours = target / 3600
  for (const h of HORIZON_MILESTONES_HOURS) {
    if (h >= targetHours - 0.01) return h * 3600
  }
  return Math.ceil(targetHours / 24) * 24 * 3600
}

export function computeInitialHorizon(windows: DowntimeWindowSec[]): number {
  if (windows.length === 0) return DEFAULT_HORIZON_SEC
  let maxEnd = 0
  for (const w of windows) {
    const end = w.offsetSec + w.durationSec
    if (end > maxEnd) maxEnd = end
  }
  return fitHorizonForMaxEnd(maxEnd)
}
