const NS_PER_MICROSECOND = 1_000
const NS_PER_MILLISECOND = 1_000_000
const NS_PER_SECOND = 1_000_000_000
const NS_PER_MINUTE = 60 * NS_PER_SECOND
const NS_PER_HOUR = 60 * NS_PER_MINUTE

export function formatDurationNs(ns: number): string {
  if (ns === 0) return '0s'

  const sign = ns < 0 ? '-' : ''
  let rem = Math.abs(ns)

  if (rem < NS_PER_MICROSECOND) {
    return `${sign}${rem}ns`
  }
  if (rem < NS_PER_MILLISECOND) {
    const us = rem / NS_PER_MICROSECOND
    return `${sign}${Number.isInteger(us) ? us : us.toFixed(2)}µs`
  }
  if (rem < NS_PER_SECOND) {
    const ms = rem / NS_PER_MILLISECOND
    return `${sign}${Number.isInteger(ms) ? ms : ms.toFixed(2)}ms`
  }

  const parts: string[] = []
  const hours = Math.floor(rem / NS_PER_HOUR)
  if (hours > 0) {
    parts.push(`${hours}h`)
    rem %= NS_PER_HOUR
  }

  const minutes = Math.floor(rem / NS_PER_MINUTE)
  if (minutes > 0) {
    parts.push(`${minutes}m`)
    rem %= NS_PER_MINUTE
  }

  if (rem > 0 || parts.length === 0) {
    const seconds = rem / NS_PER_SECOND
    parts.push(`${Number.isInteger(seconds) ? seconds : Number(seconds.toFixed(3))}s`)
  }

  return `${sign}${parts.join('')}`
}
