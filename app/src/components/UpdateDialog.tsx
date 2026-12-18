import { useState } from 'react'
import { AlertTriangle, Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Progress } from '@/components/ui/progress'
import { installUpdate, type Update } from '@/lib/updater'

interface UpdateDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  update: Update | null
  running: boolean
}

export function UpdateDialog({
  open,
  onOpenChange,
  update,
  running,
}: UpdateDialogProps) {
  const [installing, setInstalling] = useState(false)
  const [progressPct, setProgressPct] = useState(0)
  const [error, setError] = useState<string | null>(null)

  const handleInstall = async () => {
    if (!update || running || installing) return
    setInstalling(true)
    setError(null)
    setProgressPct(0)
    try {
      await installUpdate(update, setProgressPct)
    } catch (e) {
      setError(`Update failed: ${String(e)}`)
      setInstalling(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!installing) onOpenChange(next)
      }}
    >
      <DialogContent>
        <DialogHeader>
          <div className="flex items-center gap-2 text-foreground">
            <Download className="h-4 w-4 shrink-0" />
            <DialogTitle>
              Update available{update ? ` — v${update.version}` : ''}
            </DialogTitle>
          </div>
          <DialogDescription>
            A newer signed release of dspd is ready to download and install. The
            app will relaunch automatically when finished.
          </DialogDescription>
        </DialogHeader>

        {update?.body && (
          <pre className="max-h-44 overflow-auto whitespace-pre-wrap rounded-[14px] border border-cavity-border bg-surface-dim p-3 font-mono text-[11px] leading-relaxed text-[#9ca3af]">
            {update.body}
          </pre>
        )}

        {running && (
          <div className="mt-3 flex items-start gap-2 rounded-[14px] border border-[#f59e0b]/35 bg-[#f59e0b]/14 px-3 py-2 text-xs text-[#fbbf24]">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#f59e0b]" />
            <span>Wait for the active benchmark to finish or stop it before installing.</span>
          </div>
        )}

        {installing && (
          <div className="mt-3 flex flex-col gap-1.5">
            <div className="flex items-center justify-between font-mono text-[10px] uppercase">
              <span
                className="t-shimmer"
                data-text={progressPct >= 100 ? 'Installing & restarting...' : 'Downloading update...'}
              >
                {progressPct >= 100 ? 'Installing & restarting...' : 'Downloading update...'}
              </span>
              <span className="tabular-nums text-[#9ca3af]">
                {progressPct.toFixed(0)}%
              </span>
            </div>
            <Progress value={progressPct} />
          </div>
        )}

        {error && (
          <div className="mt-3 rounded-[14px] border border-[#ef4444]/35 bg-[#ef4444]/14 px-3 py-2 text-xs text-[#f87171]">
            {error}
          </div>
        )}

        <DialogFooter>
          <Button
            variant="outline"
            disabled={installing}
            onClick={() => onOpenChange(false)}
          >
            Later
          </Button>
          <Button
            disabled={!update || running || installing}
            onClick={() => void handleInstall()}
          >
            <Download className="h-3.5 w-3.5" />
            {installing ? 'Installing...' : 'Install & Restart'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
