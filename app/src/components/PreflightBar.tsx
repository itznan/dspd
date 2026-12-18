import { AlertOctagon, AlertTriangle, Play, Square } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { Preflight } from '@/lib/types'

interface PreflightBarProps {
  preflight: Preflight | null
  running: boolean
  activeHere: boolean
  runLabel: string
  onStart: () => void
  onCancel: () => void
}

export function PreflightBar({
  preflight,
  running,
  activeHere,
  runLabel,
  onStart,
  onCancel,
}: PreflightBarProps) {
  const canStart = !!preflight?.ok && !running

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 font-mono text-[11px] tabular-nums">
          <span className="text-muted-foreground">
            EST. WRITES{' '}
            <span className="text-foreground">
              {preflight ? `${preflight.estimatedWriteGib.toFixed(1)} GiB` : '—'}
            </span>
          </span>
          <span className="text-muted-foreground">
            REQUIRED{' '}
            <span className="text-foreground">
              {preflight ? `${preflight.requiredFreeGib.toFixed(2)} GiB` : '—'}
            </span>
          </span>
          <span className="text-muted-foreground">
            FREE{' '}
            <span
              className={
                preflight && !preflight.ok ? 'text-red-400' : 'text-foreground'
              }
            >
              {preflight ? `${preflight.freeGib.toFixed(1)} GiB` : '—'}
            </span>
          </span>
          {preflight && preflight.stageCount > 0 && (
            <span className="text-muted-foreground">
              STAGES{' '}
              <span className="text-foreground">{preflight.stageCount}</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {activeHere ? (
            <Button variant="destructive" onClick={onCancel}>
              <Square className="h-3 w-3 fill-current" />
              Stop
            </Button>
          ) : (
            <Button onClick={onStart} disabled={!canStart}>
              <Play className="h-3 w-3 fill-current" />
              {runLabel}
            </Button>
          )}
        </div>
      </div>

      {preflight && preflight.errors.length > 0 && (
        <div className="flex flex-col gap-1 rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
          {preflight.errors.map((err, i) => (
            <div key={i} className="flex items-start gap-2">
              <AlertOctagon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-400" />
              <span>{err}</span>
            </div>
          ))}
        </div>
      )}

      {preflight && preflight.warnings.length > 0 && (
        <div className="flex flex-col gap-1 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
          {preflight.warnings.map((warn, i) => (
            <div key={i} className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
              <span>{warn}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
