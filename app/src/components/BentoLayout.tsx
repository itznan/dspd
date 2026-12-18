import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export interface BentoTile {
  label: string
  value: string
  pill: string
  tone?: 'normal' | 'nominal' | 'warn' | 'crit'
  sideBadge?: string
}

interface BentoLayoutProps {
  tiles: [BentoTile, BentoTile, BentoTile]
  controls: ReactNode
  canvas: ReactNode
}

/**
 * Shared L-shaped dark instrument bento grid:
 * - Upper-left: 3 rounded KPI cavities with bottom capsule pills
 * - Lower-left: controls directly on the #111114 frame surface
 * - Right: full-height rounded canvas cavity
 */
export function BentoLayout({ tiles, controls, canvas }: BentoLayoutProps) {
  return (
    <div className="flex h-full min-h-0 flex-col gap-[var(--bento-gap)] lg:flex-row">
      {/* Left column: 3 KPI tiles + frame controls */}
      <div className="flex shrink-0 flex-col gap-[var(--bento-gap)] lg:w-[clamp(330px,37%,470px)] min-h-0">
        <div className="grid shrink-0 grid-cols-3 gap-[var(--bento-gap)]">
          {tiles.map((tile) => {
            const isWarn = tile.tone === 'warn'
            const isCrit = tile.tone === 'crit'
            const isNom = tile.tone === 'nominal'
            return (
              <div
                key={tile.label}
                className={cn(
                  'bento-cavity relative flex min-h-[112px] flex-col justify-between p-3 transition-colors',
                  isCrit && 'border-[#ef4444]/40',
                  isWarn && 'border-[#f59e0b]/40',
                  isNom && 'border-[#34d399]/30',
                )}
              >
                <div className="flex items-start justify-between gap-1">
                  <span className="truncate font-mono text-[9px] uppercase tracking-wider text-[#6b7280]">
                    {tile.label}
                  </span>
                  {tile.sideBadge && (
                    <span
                      className={cn(
                        'shrink-0 rounded-full px-1.5 py-0.5 font-mono text-[9px] font-semibold leading-none',
                        isCrit
                          ? 'bg-[#ef4444]/14 text-[#f87171]'
                          : isWarn
                            ? 'bg-[#f59e0b]/14 text-[#fbbf24]'
                            : isNom
                              ? 'bg-[#34d399]/12 text-[#34d399]'
                              : 'bg-cavity-raised text-[#f4f4f5] border border-cavity-raised-border',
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
                      ? 'text-[#f87171]'
                      : isWarn
                        ? 'text-[#fbbf24]'
                        : 'text-[#f4f4f5]',
                  )}
                  title={tile.value}
                >
                  {tile.value}
                </div>

                <span
                  className={cn(
                    'inline-flex w-fit max-w-full items-center truncate rounded-full border px-2.5 py-1 font-mono text-[9px] font-semibold uppercase tracking-wide leading-none',
                    isCrit
                      ? 'border-[#ef4444]/35 bg-[#ef4444]/14 text-[#f87171]'
                      : isWarn
                        ? 'border-[#f59e0b]/35 bg-[#f59e0b]/14 text-[#fbbf24]'
                        : isNom
                          ? 'border-[#34d399]/30 bg-[#34d399]/12 text-[#34d399]'
                          : 'border-cavity-raised-border bg-cavity-raised text-[#9ca3af]',
                  )}
                >
                  {tile.pill}
                </span>
              </div>
            )
          })}
        </div>

        {/* Lower-left frame control zone */}
        <div className="flex flex-1 min-h-0 flex-col justify-between gap-3 overflow-y-auto px-0.5 pt-1 pb-0.5 text-[#f4f4f5]">
          {controls}
        </div>
      </div>

      {/* Right full-height rounded canvas cavity */}
      <div className="bento-cavity flex flex-1 min-w-0 min-h-0 flex-col overflow-hidden">
        {canvas}
      </div>
    </div>
  )
}
