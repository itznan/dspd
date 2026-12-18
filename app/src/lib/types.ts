// Mirrors Rust serde structures in src/api/*.rs, src/report/*.rs, src/drives/nvme.rs, src/engine/sustained.rs.

export type BenchMode = 'standard' | 'sustained'

export interface CustomProfile {
  blockSize: number
  queueDepth: number
  random: boolean
}

export interface BenchConfig {
  drive: string
  mode: BenchMode
  profile: string | null
  custom: CustomProfile | null
  size: string
  passes: number
  durationSecs: number
  warmupSecs: number
  engine: 'iocp' | 'ioring'
  rwMix: string | null
  affinity: string | null
  sustainedSize: string | null
  sustainedDurationSecs: number | null
  acknowledgeWear: boolean
}

export interface DriveSummary {
  letter: string
  model: string
  busType: string
  mediaType: string
  capacityBytes: number
  freeBytes: number
}

export interface SmartSnapshot {
  tempC: number
  availableSparePct: number
  percentageUsedPct: number
  warningTempTimeMins: number
  criticalTempTimeMins: number
}

export interface ProfileInfo {
  name: string
  blockSize: number
  blockSizeAlt: number | null
  queueDepth: number
  random: boolean
  readOnly: boolean
  defaultRwMix: string | null
  standard: boolean
  description: string
}

export interface Preflight {
  ok: boolean
  errors: string[]
  warnings: string[]
  estimatedWriteGib: number
  requiredFreeGib: number
  freeGib: number
  stageCount: number
}

export type Phase = 'preparing' | 'warmup' | 'measuring'

// Note: ReportRow, JsonReport, SustainedReport, SecondBucket, ThermalTelemetry use snake_case on the wire.
export interface ReportRow {
  profile: string
  direction: string
  mb_s: number
  iops: number
  p50_lat_us: number
  avg_lat_us: number
  p99_lat_us: number
  p999_lat_us: number
  cpu_util_pct?: number
  cycles_per_io?: number
  iops_per_core?: number
}

export interface SecondBucket {
  second: number
  bytes: number
  io_count: number
  mb_s: number
  p99_latency_us: number
  cumulative_gib: number
}

export interface SustainedReport {
  burst_speed_mb_s: number
  slc_cliff_gib: number | null
  cliff_drop_percent: number | null
  sustained_speed_mb_s: number | null
  cv_percent: number
  peak_speed_mb_s: number
  min_speed_mb_s: number
  total_gib_written: number
  duration_secs: number
  sparkline: string
  buckets: SecondBucket[]
}

export interface ThermalTelemetry {
  start_temp_c: number
  peak_temp_c: number
  end_temp_c: number
  throttled: boolean
  available_spare_pct: number
  percentage_used_pct: number
  warning_temp_time_mins: number
  critical_temp_time_start_mins: number
  critical_temp_time_end_mins: number
}

export interface DriveMeta {
  letter: string
  model: string
  bus_type: string
  media_type: string
  capacity_bytes: number
  capacity_gb: number
  free_bytes: number
  free_gb: number
}

export interface TestConfig {
  test_size_bytes: number
  test_size_gib: number
  passes: number
  duration_secs: number
  warmup_secs: number
}

export interface JsonReport {
  tool: string
  version: string
  timestamp: string
  drive: DriveMeta
  configuration: TestConfig
  results: ReportRow[]
  thermal?: ThermalTelemetry | null
  sustained?: SustainedReport | null
}

export type BenchEvent =
  | {
      type: 'started'
      drive: DriveSummary
      totalStages: number
      passes: number
      estimatedWriteGib: number
      sustained: boolean
    }
  | { type: 'preparing'; doneMib: number; totalMib: number }
  | {
      type: 'stageStart'
      stageIndex: number
      totalStages: number
      profile: string
      direction: string
      pass: number
      passes: number
    }
  | {
      type: 'progress'
      stageIndex: number
      pass: number
      phase: Phase
      elapsedSecs: number
      passSecs: number
      mbS: number
      iops: number
      avgLatUs: number
      tempC: number | null
    }
  | { type: 'stageDone'; stageIndex: number; row: ReportRow }
  | {
      type: 'sustainedProgress'
      elapsedSecs: number
      cumulativeGib: number
      targetGib: number
      mbS: number
      tempC: number | null
    }
  | { type: 'note'; message: string }
  | { type: 'warning'; message: string }
  | { type: 'finished'; report: JsonReport; markdown: string }
  | { type: 'cancelled' }
  | { type: 'error'; message: string }

export type ExportFormat = 'json' | 'markdown' | 'csv'

export interface SavedReport {
  id: string
  report: JsonReport
  markdown: string
}

export interface LiveSample {
  t: number
  mbS: number
  iops: number
  avgLatUs: number
  tempC: number | null
  phase: Phase
}

export interface SustainedSample {
  elapsedSecs: number
  cumulativeGib: number
  targetGib: number
  mbS: number
  tempC: number | null
}

export interface TempPoint {
  time: string
  tempC: number
}
