import { relaunch } from '@tauri-apps/plugin-process'
import { check, type Update } from '@tauri-apps/plugin-updater'

export type { Update }

export function checkForUpdate(): Promise<Update | null> {
  return check()
}

export async function installUpdate(
  update: Update,
  onProgress?: (pct: number) => void,
): Promise<void> {
  let total = 0
  let done = 0
  await update.downloadAndInstall((event) => {
    if (event.event === 'Started') {
      total = event.data.contentLength ?? 0
    } else if (event.event === 'Progress') {
      done += event.data.chunkLength
      if (total > 0) onProgress?.(Math.min(100, (done / total) * 100))
    } else if (event.event === 'Finished') {
      onProgress?.(100)
    }
  })
  await relaunch()
}
