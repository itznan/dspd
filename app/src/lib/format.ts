export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB']
  const exp = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  const val = bytes / 1024 ** exp
  return `${val >= 100 || exp === 0 ? val.toFixed(0) : val.toFixed(1)} ${units[exp]}`
}

export function formatDecimalGB(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 GB'
  const gb = bytes / 1_000_000_000
  return gb >= 1000 ? `${(gb / 1000).toFixed(2)} TB` : `${gb.toFixed(0)} GB`
}

export function formatLatencyUs(us: number): string {
  if (!Number.isFinite(us) || us <= 0) return '0 µs'
  if (us >= 1000) return `${(us / 1000).toFixed(2)} ms`
  return `${us >= 100 ? us.toFixed(0) : us.toFixed(1)} µs`
}

export function formatNumber(n: number, decimals = 0): string {
  if (!Number.isFinite(n)) return '0'
  return n.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })
}

export function formatDuration(secs: number): string {
  const s = Math.max(0, Math.round(secs))
  const m = Math.floor(s / 60)
  const r = s % 60
  return m > 0 ? `${m}m ${String(r).padStart(2, '0')}s` : `${r}s`
}

export function tempTone(tempC: number | null): 'normal' | 'warn' | 'crit' {
  if (tempC == null) return 'normal'
  if (tempC >= 70) return 'crit'
  if (tempC >= 60) return 'warn'
  return 'normal'
}
