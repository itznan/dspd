import { Channel, invoke } from '@tauri-apps/api/core'
import { save } from '@tauri-apps/plugin-dialog'
import type {
  BenchConfig,
  BenchEvent,
  DriveSummary,
  ExportFormat,
  JsonReport,
  Preflight,
  ProfileInfo,
  SmartSnapshot,
} from './types'

export const api = {
  listDrives: (includeRemovable: boolean) =>
    invoke<DriveSummary[]>('list_drives', { includeRemovable }),

  listProfiles: () => invoke<ProfileInfo[]>('list_profiles'),

  driveSmart: (letter: string) =>
    invoke<SmartSnapshot | null>('drive_smart', { letter }),

  preflight: (config: BenchConfig) => invoke<Preflight>('preflight', { config }),

  sweepOrphans: () => invoke<string[]>('sweep_orphans'),

  isRunning: () => invoke<boolean>('is_running'),

  cancelBenchmark: () => invoke<boolean>('cancel_benchmark'),

  startBenchmark: (config: BenchConfig, onEvent: (ev: BenchEvent) => void) => {
    const channel = new Channel<BenchEvent>()
    channel.onmessage = onEvent
    return invoke<void>('start_benchmark', { config, onEvent: channel })
  },

  exportReport: async (report: JsonReport, format: ExportFormat) => {
    const ext = format === 'markdown' ? 'md' : format
    const kind = report.sustained ? 'sustained' : 'bench'
    const stamp = report.timestamp.slice(0, 19).replace(/[:T]/g, '-')
    const defaultPath = `dspd-${kind}-${report.drive.letter}-${stamp}.${ext}`
    const filterName =
      format === 'json' ? 'JSON' : format === 'markdown' ? 'Markdown' : 'CSV'

    const path = await save({
      defaultPath,
      filters: [{ name: filterName, extensions: [ext] }],
    })
    if (!path) return null
    await invoke<void>('export_report', { path, report, format })
    return path
  },
}
