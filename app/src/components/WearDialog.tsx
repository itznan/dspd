import { AlertTriangle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import type { DriveSummary } from '@/lib/types'

interface WearDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  drive: DriveSummary | null
  estimatedWriteGib: number
  mode: 'standard' | 'sustained'
  onConfirm: () => void
}

export function WearDialog({
  open,
  onOpenChange,
  drive,
  estimatedWriteGib,
  mode,
  onConfirm,
}: WearDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <div className="flex items-center gap-2 text-amber-400">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <DialogTitle className="text-amber-300">
              Confirm SSD write wear
            </DialogTitle>
          </div>
          <DialogDescription>
            This {mode === 'sustained' ? 'sustained write profile' : 'benchmark'}{' '}
            writes temporary data directly to{' '}
            <span className="font-mono text-zinc-200">
              {drive ? `${drive.letter}: (${drive.model})` : 'the selected drive'}
            </span>
            . The temporary file is deleted automatically on completion,
            cancellation, or exit.
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-md border border-amber-500/30 bg-amber-500/5 px-3 py-2.5 font-mono text-xs text-amber-200 flex items-center justify-between tabular-nums">
          <span className="text-amber-400/90">Estimated total writes</span>
          <span className="font-semibold">
            {estimatedWriteGib.toFixed(1)} GiB
          </span>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            variant="warning"
            onClick={() => {
              onOpenChange(false)
              onConfirm()
            }}
          >
            Acknowledge &amp; Run
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
