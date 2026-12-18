import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export interface BentoTile {
  label: string
  value: string
  pill: string
  tone?: 'normal' | 'warn' | 'crit'
  sideBadge?: string
}

interface BentoLayoutProps {
  tiles: [BentoTile, BentoTile, BentoTile]
  controls: ReactNode
  canvas: ReactNode
}

/**
 * Shared L-shaped bento grid matching the reference wireframe:
 * - Upper-left: 3 dark rounded KPI cavities with light bottom capsule pills
 * - Lower-left: controls directly on the light #e4e4e7 frame surface
 * - Right: full-height dark rounded canvas cavity
 */
export function BentoLayout({ tiles, controls, canvas }: BentoLayoutProps) {
  return (
    <div className="flex h-full min-h-0 flex-col gap-[var(--bento-gap)] lg:flex-row">
      {/* Left column: 3 dark tiles + light frame controls */}
      <div className="flex shrink-0 flex-col gap-[var(--bento-gap)] lg:w-[clamp(330px,37%,470px)] min-h-0">
        <div className="grid shrink-0 grid-cols-3 gap-[var(--bento-gap)]">
          {tiles.map((tile) => {
            const isWarn = tile.tone === 'warn'
            const isCrit = tile.tone === 'crit'
            return (
              <div
                key={tile.label}
                className={cn(
                  'bento-cavity relative flex min-h-[112px] flex-col justify-between p-3 transition-colors',
                  isCrit && 'ring-1 ring-inset ring-red-500/60',
                  isWarn && 'ring-1 ring-inset ring-amber-500/60',
                )}
              >
                <div className="flex items-start justify-between gap-1">
                  <span className="truncate font-mono text-[9px] uppercase tracking-wider text-zinc-400">
                    {tile.label}
                  </span>
                  {tile.sideBadge && (
                    <span
                      className={cn(
                        'shrink-0 rounded-full px-1.5 py-0.5 font-mono text-[9px] font-semibold leading-none',
                        isCrit
                          ? 'bg-red-500/20 text-red-300'
                          : isWarn
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-frame text-frame-ink',
                      )}
                    >
                      {tile.sideBadge}
                    </span>
                  )}
                </div>

                <div
                  className={cn(
                    'my-1 truncate font-mono text-[clamp(15px,1.45vw,21px)] font-semibold leading-none tabular-nums',
                    isCrit
                      ? 'text-red-400'
                      : isWarn
                        ? 'text-amber-300'
                        : 'text-zinc-50',
                  )}
                  title={tile.value}
                >
                  {tile.value}
                </div>

                <span
                  className={cn(
                    'inline-flex w-fit max-w-full items-center truncate rounded-full px-2.5 py-1 font-mono text-[9px] font-semibold uppercase tracking-wide leading-none',
                    isCrit
                      ? 'bg-red-500 text-zinc-950'
                      : isWarn
                        ? 'bg-amber-400 text-zinc-950'
                        : 'bg-frame text-frame-ink',
                  )}
                >
                  {tile.pill}
                </span>
              </div>
            )
          })}
        </div>

        {/* Lower-left light frame control zone */}
        <div className="flex flex-1 min-h-0 flex-col justify-between gap-3 overflow-y-auto px-1 pt-1 pb-0.5 text-frame-ink">
          {controls}
        </div>
      </div>

      {/* Right full-height dark rounded canvas cavity */}
      <div className="bento-cavity flex flex-1 min-w-0 min-h-0 flex-col overflow-hidden">
        {canvas}
      </div>
    </div>
  )
}
