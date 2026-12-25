import type { ProblemData, SolutionItem } from '../../../types'
import { getMachineColor } from '../../../utils/colorUtils'

export interface JobColorPalette {
  fill: string
  border: string
  softBg: string
  text: string
}

export interface GanttOpBlock {
  opId: number
  opName: string
  jobId: number
  jobName: string
  machineId: number
  machineName: string
  machineType?: number
  offsetSec: number
  durationSec: number
  endSec: number
  predecessors: number[]
  successors: number[]
  color: JobColorPalette
}

export interface GanttDowntimeBlock {
  machineId: number
  machineName: string
  offsetSec: number
  durationSec: number
  endSec: number
}

export interface GanttMachineRow {
  machineId: number
  machineName: string
  machineType?: number
  machineTypeColor: string
  ops: GanttOpBlock[]
  downtimes: GanttDowntimeBlock[]
  busySec: number
  utilizationPct: number
  isIdle: boolean
}

export interface GanttJobLegendItem {
  jobId: number
  jobName: string
  color: JobColorPalette
  opsCount: number
  totalDurationSec: number
  startSec: number
  endSec: number
}

export interface GanttDependencyEdge {
  fromOpId: number
  toOpId: number
  jobId: number
}

export interface GanttTimeTick {
  seconds: number
  label: string
}

export interface GanttTimeAxis {
  major: GanttTimeTick[]
  minor: number[]
  stepSec: number
}

export interface GanttData {
  machines: GanttMachineRow[]
  jobs: GanttJobLegendItem[]
  opsById: Map<number, GanttOpBlock>
  edgesByJobId: Map<number, GanttDependencyEdge[]>
  makespanSec: number
  totalOps: number
  maxOpsPerMachine: number
  totalDowntimeWindows: number
}

const GOLDEN_ANGLE = 137.50776405003785

// Balanced, modern palette: clear visual separation per job, fresh without neon,
// and consistent white-text contrast across all hues.
export function getJobColorPalette(jobIndex: number): JobColorPalette {
  const hue = (210 + jobIndex * GOLDEN_ANGLE) % 360
  const tier = jobIndex % 3
  const sat = tier === 0 ? 58 : tier === 1 ? 62 : 52
  const isWarmBrightHue = hue >= 42 && hue <= 165
  const baseLight = tier === 0 ? 47 : tier === 1 ? 43 : 51
  const light = isWarmBrightHue ? Math.min(baseLight, 41) : baseLight

  return {
    fill: `hsl(${hue.toFixed(1)}, ${sat}%, ${light}%)`,
    border: `hsl(${hue.toFixed(1)}, ${Math.min(sat + 6, 74)}%, ${Math.max(light - 10, 24)}%)`,
    softBg: `hsl(${hue.toFixed(1)}, 42%, 95%)`,
    text: '#ffffff',
  }
}

export function formatOffsetTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0h'
  const rounded = Math.round(seconds)
  const h = Math.floor(rounded / 3600)
  const m = Math.floor((rounded % 3600) / 60)
  const s = rounded % 60

  if (h > 0) {
    if (m > 0 && s > 0) return `${h}h ${m}m ${s}s`
    if (m > 0) return `${h}h ${m}m`
    if (s > 0) return `${h}h ${s}s`
    return `${h}h`
  }
  if (m > 0) {
    if (s > 0) return `${m}m ${s}s`
    return `${m}m`
  }
  return `${s}s`
}

export function formatHoursDecimal(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0.00h'
  return `${(seconds / 3600).toFixed(2)}h`
}

function parseGoDurationSeconds(raw: string): number {
  const s = raw.trim()
  if (!s || s === '0') return 0
  const re = /([0-9]+(?:\.[0-9]+)?)(ns|us|µs|μs|ms|s|m|h)/g
  let total = 0
  let matched = false
  let m: RegExpExecArray | null
  while ((m = re.exec(s)) !== null) {
    matched = true
    const val = Number(m[1])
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
  return matched ? total : 0
}

interface StepSpec {
  stepSec: number
  subdivisions: number
}

const NICE_TIME_STEPS: StepSpec[] = [
  { stepSec: 1, subdivisions: 2 },
  { stepSec: 2, subdivisions: 2 },
  { stepSec: 5, subdivisions: 5 },
  { stepSec: 10, subdivisions: 2 },
  { stepSec: 15, subdivisions: 3 },
  { stepSec: 30, subdivisions: 3 },
  { stepSec: 60, subdivisions: 4 },
  { stepSec: 120, subdivisions: 4 },
  { stepSec: 300, subdivisions: 5 },
  { stepSec: 600, subdivisions: 2 },
  { stepSec: 900, subdivisions: 3 },
  { stepSec: 1200, subdivisions: 4 },
  { stepSec: 1800, subdivisions: 3 },
  { stepSec: 3600, subdivisions: 4 },
  { stepSec: 7200, subdivisions: 4 },
  { stepSec: 10800, subdivisions: 3 },
  { stepSec: 14400, subdivisions: 4 },
  { stepSec: 21600, subdivisions: 6 },
  { stepSec: 28800, subdivisions: 4 },
  { stepSec: 43200, subdivisions: 4 },
  { stepSec: 86400, subdivisions: 4 },
  { stepSec: 172800, subdivisions: 4 },
  { stepSec: 259200, subdivisions: 3 },
  { stepSec: 604800, subdivisions: 7 },
]

export function computeTimeAxis(makespanSec: number, targetMajorCount = 10): GanttTimeAxis {
  if (!Number.isFinite(makespanSec) || makespanSec <= 0) {
    return { major: [{ seconds: 0, label: '0h' }], minor: [], stepSec: 3600 }
  }

  const desiredStep = makespanSec / Math.max(targetMajorCount, 2)
  let chosen: StepSpec = NICE_TIME_STEPS[NICE_TIME_STEPS.length - 1]
  for (const candidate of NICE_TIME_STEPS) {
    if (candidate.stepSec >= desiredStep) {
      chosen = candidate
      break
    }
  }
  if (desiredStep > chosen.stepSec) {
    const days = Math.ceil(desiredStep / 86400)
    chosen = { stepSec: days * 86400, subdivisions: 4 }
  }

  const major: GanttTimeTick[] = []
  const minor: number[] = []
  const minorStep = chosen.stepSec / chosen.subdivisions

  for (let t = 0; t <= makespanSec + 1e-6; t += chosen.stepSec) {
    major.push({
      seconds: t,
      label: t === 0 ? '0h' : formatOffsetTime(t),
    })
    for (let k = 1; k < chosen.subdivisions; k++) {
      const mt = t + k * minorStep
      if (mt < makespanSec - 1e-6) {
        minor.push(mt)
      }
    }
  }

  return { major, minor, stepSec: chosen.stepSec }
}

// Compute a comfortable default zoom factor so dense schedules aren't crushed to slivers.
export function computeDefaultZoom(data: GanttData, baseTimelineWidth: number): number {
  if (baseTimelineWidth <= 0 || data.maxOpsPerMachine <= 0) return 1
  const desiredWidth = data.maxOpsPerMachine * 96
  if (desiredWidth <= baseTimelineWidth) return 1
  const raw = desiredWidth / baseTimelineWidth
  return Math.min(3.5, Math.max(1, Math.round(raw * 4) / 4))
}

export function buildGanttData(
  solution: SolutionItem,
  problemData?: ProblemData | null,
): GanttData {
  const opMetaById = new Map<
    number,
    {
      opName: string
      jobId: number
      jobName: string
      predecessors: number[]
      successors: number[]
    }
  >()

  const jobOrder: Array<{ jobId: number; jobName: string }> = []
  const seenJobs = new Set<number>()

  for (const job of problemData?.jobs ?? []) {
    if (!seenJobs.has(job.id)) {
      seenJobs.add(job.id)
      jobOrder.push({ jobId: job.id, jobName: job.name || `Job #${job.id}` })
    }
    for (const op of Object.values(job.ops || {})) {
      opMetaById.set(op.id, {
        opName: op.name || `Op #${op.id}`,
        jobId: job.id,
        jobName: job.name || `Job #${job.id}`,
        predecessors: op.predecessors ?? [],
        successors: op.successors ?? [],
      })
    }
  }

  jobOrder.sort((a, b) => a.jobId - b.jobId)

  const jobColorById = new Map<number, JobColorPalette>()
  jobOrder.forEach((j, idx) => {
    jobColorById.set(j.jobId, getJobColorPalette(idx))
  })

  const fallbackJobColor = getJobColorPalette(jobOrder.length)

  const machineMetaById = new Map<number, { name: string; type?: number }>()
  for (const m of problemData?.machines ?? []) {
    machineMetaById.set(m.id, {
      name: m.name || `Machine #${m.id}`,
      type: m.type,
    })
  }

  const opsByMachine = new Map<number, GanttOpBlock[]>()
  for (const mId of machineMetaById.keys()) {
    opsByMachine.set(mId, [])
  }

  const opsById = new Map<number, GanttOpBlock>()
  const jobStats = new Map<
    number,
    {
      jobId: number
      jobName: string
      color: JobColorPalette
      opsCount: number
      totalDurationSec: number
      startSec: number
      endSec: number
    }
  >()

  let computedMakespan = 0

  for (const [rawOpId, entry] of Object.entries(solution.schedule?.operations ?? {})) {
    const opId = Number(rawOpId)
    const meta = opMetaById.get(opId)
    const mMeta = machineMetaById.get(entry.machine_id)

    const jobId = meta?.jobId ?? -1
    const jobName = meta?.jobName ?? 'Unassigned'
    const color = jobColorById.get(jobId) ?? fallbackJobColor

    const offsetSec = Math.max(0, entry.offset_seconds)
    const durationSec = Math.max(0, entry.duration_seconds)
    const endSec = offsetSec + durationSec
    if (endSec > computedMakespan) {
      computedMakespan = endSec
    }

    const block: GanttOpBlock = {
      opId,
      opName: meta?.opName ?? `Op #${opId}`,
      jobId,
      jobName,
      machineId: entry.machine_id,
      machineName: mMeta ? `${mMeta.name} (#${entry.machine_id})` : `Machine #${entry.machine_id}`,
      machineType: mMeta?.type,
      offsetSec,
      durationSec,
      endSec,
      predecessors: meta?.predecessors ?? [],
      successors: meta?.successors ?? [],
      color,
    }

    opsById.set(opId, block)

    if (!opsByMachine.has(entry.machine_id)) {
      opsByMachine.set(entry.machine_id, [])
    }
    opsByMachine.get(entry.machine_id)!.push(block)

    const existingJob = jobStats.get(jobId)
    if (!existingJob) {
      jobStats.set(jobId, {
        jobId,
        jobName,
        color,
        opsCount: 1,
        totalDurationSec: durationSec,
        startSec: offsetSec,
        endSec,
      })
    } else {
      existingJob.opsCount += 1
      existingJob.totalDurationSec += durationSec
      if (offsetSec < existingJob.startSec) existingJob.startSec = offsetSec
      if (endSec > existingJob.endSec) existingJob.endSec = endSec
    }
  }

  const makespanSec = Math.max(computedMakespan, solution.objectives?.makespan_seconds ?? 0)
  const rawDowntimeMap = problemData?.constraints?.hard?.machine_downtime ?? {}

  const machines: GanttMachineRow[] = []
  let maxOpsPerMachine = 0
  let totalDowntimeWindows = 0
  for (const [machineId, ops] of opsByMachine.entries()) {
    ops.sort((a, b) => a.offsetSec - b.offsetSec || a.opId - b.opId)
    if (ops.length > maxOpsPerMachine) {
      maxOpsPerMachine = ops.length
    }
    const busySec = ops.reduce((sum, op) => sum + op.durationSec, 0)
    const utilizationPct = makespanSec > 0 ? Math.min(100, (busySec / makespanSec) * 100) : 0
    const mMeta = machineMetaById.get(machineId)
    const machineName = mMeta ? `${mMeta.name} (#${machineId})` : `Machine #${machineId}`

    const rawPeriods = rawDowntimeMap[String(machineId)] ?? []
    const downtimes: GanttDowntimeBlock[] = rawPeriods
      .map((p) => {
        const offsetSec = Math.max(
          0,
          p.offset_seconds !== undefined ? p.offset_seconds : parseGoDurationSeconds(p.offset),
        )
        const durationSec = Math.max(
          0,
          p.duration_seconds !== undefined
            ? p.duration_seconds
            : parseGoDurationSeconds(p.duration),
        )
        return {
          machineId,
          machineName,
          offsetSec,
          durationSec,
          endSec: offsetSec + durationSec,
        }
      })
      .filter((d) => d.durationSec > 0)
      .sort((a, b) => a.offsetSec - b.offsetSec)

    totalDowntimeWindows += downtimes.length

    machines.push({
      machineId,
      machineName,
      machineType: mMeta?.type,
      machineTypeColor: mMeta?.type !== undefined ? getMachineColor(mMeta.type) : '#64748b',
      ops,
      downtimes,
      busySec,
      utilizationPct,
      isIdle: ops.length === 0,
    })
  }

  machines.sort((a, b) => {
    const typeA = a.machineType ?? Number.MAX_SAFE_INTEGER
    const typeB = b.machineType ?? Number.MAX_SAFE_INTEGER
    if (typeA !== typeB) return typeA - typeB
    return a.machineId - b.machineId
  })

  const jobs = Array.from(jobStats.values()).sort((a, b) => a.jobId - b.jobId)

  const edgesByJobId = new Map<number, GanttDependencyEdge[]>()
  for (const op of opsById.values()) {
    for (const succId of op.successors) {
      const succ = opsById.get(succId)
      if (!succ || succ.jobId !== op.jobId) continue
      const list = edgesByJobId.get(op.jobId)
      const edge: GanttDependencyEdge = { fromOpId: op.opId, toOpId: succId, jobId: op.jobId }
      if (list) {
        list.push(edge)
      } else {
        edgesByJobId.set(op.jobId, [edge])
      }
    }
  }

  return {
    machines,
    jobs,
    opsById,
    edgesByJobId,
    makespanSec,
    totalOps: opsById.size,
    maxOpsPerMachine,
    totalDowntimeWindows,
  }
}
