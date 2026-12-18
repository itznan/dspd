import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { HardDrive, RefreshCw } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import { Switch } from '@/components/ui/switch'
import { BentoLayout } from '@/components/BentoLayout'
import { formatBytes, formatDecimalGB, tempTone } from '@/lib/format'
import type { DriveSummary, SmartSnapshot, TempPoint } from '@/lib/types'

interface TelemetryTabProps {
  drives: DriveSummary[]
  selectedDrive: string
  onSelectDrive: (letter: string) => void
  includeRemovable: boolean
  onToggleRemovable: (checked: boolean) => void
  smart: SmartSnapshot | null
  autoPoll: boolean
  onToggleAutoPoll: (checked: boolean) => void
  tempHistory: TempPoint[]
  onRefresh: () => void
  refreshing: boolean
}

export function TelemetryTab({
  drives,
  selectedDrive,
  onSelectDrive,
  includeRemovable,
  onToggleRemovable,
  smart,
  autoPoll,
  onToggleAutoPoll,
  tempHistory,
  onRefresh,
  refreshing,
}: TelemetryTabProps) {
  const drive = drives.find((d) => d.letter === selectedDrive) ?? null
  const tone = tempTone(smart?.tempC ?? null)
  const tempPct = smart
    ? Math.min(100, Math.max(0, ((smart.tempC - 20) / 70) * 100))
    : 0

  const tiles: [
    { label: string; value: string; pill: string; tone?: 'normal' | 'nominal' | 'warn' | 'crit' },
    { label: string; value: string; pill: string; tone?: 'normal' | 'nominal' | 'warn' | 'crit' },
    { label: string; value: string; pill: string; tone?: 'normal' | 'nominal' | 'warn' | 'crit' },
  ] = [
    {
      label: 'Temp',
      value: smart ? `${smart.tempC}°C` : '—',
      pill: !smart
        ? 'N/A'
        : tone === 'crit'
          ? 'THROTTLE'
          : tone === 'warn'
            ? 'WARM'
            : 'NOMINAL',
      tone: smart ? (tone === 'normal' ? 'nominal' : tone) : 'normal',
    },
    {
      label: 'Spare',
      value: smart ? `${smart.availableSparePct}%` : '—',
      pill: 'HEALTH',
      tone:
        smart && smart.availableSparePct <= 15
          ? 'crit'
          : smart && smart.availableSparePct <= 30
            ? 'warn'
            : smart
              ? 'nominal'
              : 'normal',
    },
    {
      label: 'Life Used',
      value: smart ? `${smart.percentageUsedPct}%` : '—',
      pill: 'WEAR',
      tone:
        smart && smart.percentageUsedPct >= 90
          ? 'crit'
          : smart && smart.percentageUsedPct >= 75
            ? 'warn'
            : 'normal',
    },
  ]

  const controls = (
    <>
      <div className="flex flex-col gap-2">
        {/* Drive selector pills */}
        <div className="flex flex-col gap-1.5">
          {drives.map((d) => {
            const selected = d.letter === selectedDrive
            const usedPct =
              d.capacityBytes > 0
                ? ((d.capacityBytes - d.freeBytes) / d.capacityBytes) * 100
                : 0
            return (
              <button
                key={d.letter}
                type="button"
                onClick={() => onSelectDrive(d.letter)}
                className={`flex flex-col gap-1.5 rounded-[18px] border px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                  selected
                    ? 'border-cavity-raised-border bg-cavity-raised text-[#f4f4f5]'
                    : 'border-cavity-raised bg-surface-dim text-[#f4f4f5] hover:bg-surface-dim-hover'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-mono text-xs font-semibold">
                    {d.letter}: {d.model}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 font-mono text-[9px] font-semibold uppercase ${
                      selected
                        ? 'bg-[#f4f4f5] text-[#09090b]'
                        : 'border border-cavity-raised-border bg-cavity text-[#9ca3af]'
                    }`}
                  >
                    {d.busType}
                  </span>
                </div>
                <Progress
                  value={usedPct}
                  className="bg-[#23232a]"
                  indicatorClassName={selected ? 'bg-accent-live' : 'bg-[#6b7280]'}
                />
                <div className="flex justify-between font-mono text-[10px] tabular-nums text-[#9ca3af]">
                  <span>{formatBytes(d.freeBytes)} free</span>
                  <span className="text-[#6b7280]">
                    {d.mediaType} · {formatDecimalGB(d.capacityBytes)}
                  </span>
                </div>
              </button>
            )
          })}
        </div>

        {/* Temp time lines */}
        {smart && (
          <div className="grid grid-cols-2 gap-1.5 pt-1 font-mono text-[10px] tabular-nums">
            <div
              className={`rounded-full border px-3 py-1.5 ${
                smart.warningTempTimeMins > 0
                  ? 'border-[#f59e0b]/35 bg-[#f59e0b]/14 text-[#fbbf24]'
                  : 'border-cavity-border bg-surface-dim text-[#9ca3af]'
              }`}
            >
              WARN {smart.warningTempTimeMins} min
            </div>
            <div
              className={`rounded-full border px-3 py-1.5 ${
                smart.criticalTempTimeMins > 0
                  ? 'border-[#ef4444]/35 bg-[#ef4444]/14 text-[#f87171]'
                  : 'border-cavity-border bg-surface-dim text-[#9ca3af]'
              }`}
            >
              CRIT {smart.criticalTempTimeMins} min
            </div>
          </div>
        )}
      </div>

      {/* Bottom compact pill toggles + refresh */}
      <div className="flex flex-col gap-2 pt-1">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex h-9 flex-1 items-center justify-between gap-2 rounded-full border border-cavity-border bg-surface-dim px-3.5 text-[#9ca3af]">
            <span className="font-mono text-[10px] uppercase">Removable</span>
            <Switch
              checked={includeRemovable}
              onCheckedChange={onToggleRemovable}
            />
          </div>
          <div className="flex h-9 flex-1 items-center justify-between gap-2 rounded-full border border-cavity-border bg-surface-dim px-3.5 text-[#9ca3af]">
            <span className="font-mono text-[10px] uppercase">Auto 2s</span>
            <Switch checked={autoPoll} onCheckedChange={onToggleAutoPoll} />
          </div>
        </div>

        <button
          type="button"
          disabled={refreshing}
          onClick={onRefresh}
          className="flex h-10 w-full items-center justify-center gap-2 rounded-full bg-[#f4f4f5] px-5 text-xs font-semibold text-[#09090b] transition-colors hover:bg-white disabled:opacity-45 cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          Refresh SMART
        </button>
      </div>
    </>
  )

  const canvas = (
    <div className="flex h-full min-h-0 flex-col gap-3 p-4">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="cavity-pill px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider">
            Temperature History
          </span>
          {drive && (
            <Badge variant="default">
              <HardDrive className="h-3 w-3" />
              {drive.letter}: {drive.busType}
            </Badge>
          )}
        </div>
        <span className="font-mono text-[10px] text-[#6b7280] tabular-nums">
          {tempHistory.length} samples · throttle @ 70°C
        </span>
      </div>

      {/* Temp gauge bar */}
      {smart && (
        <div className="shrink-0 rounded-full border border-cavity-border bg-surface-dim px-3 py-2">
          <Progress
            value={tempPct}
            indicatorClassName={
              tone === 'crit'
                ? 'bg-[#ef4444]'
                : tone === 'warn'
                  ? 'bg-[#f59e0b]'
                  : 'bg-[#34d399]'
            }
          />
          <div className="mt-1 flex justify-between font-mono text-[9px] text-[#6b7280]">
            <span>20°C</span>
            <span>60°C</span>
            <span>70°C+</span>
            <span>90°C</span>
          </div>
        </div>
      )}

      <div className="relative flex-1 min-h-[240px] w-full rounded-[16px] border border-cavity-border bg-surface-dim p-3">
        {tempHistory.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
            <span className="cavity-pill px-3 py-1 font-mono text-[10px] font-semibold uppercase">
              {smart ? 'Collecting' : 'Unavailable'}
            </span>
            <p className="max-w-xs text-xs text-[#9ca3af]">
              {smart
                ? `Waiting for temperature history samples on ${selectedDrive}:.`
                : 'NVMe SMART log page is unavailable for this drive (common for SATA, USB, or virtual volumes).'}
            </p>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={tempHistory}
              margin={{ top: 12, right: 14, left: 0, bottom: 0 }}
            >
              <CartesianGrid
                stroke="#24242b"
                strokeDasharray="3 3"
                vertical={false}
              />
              <XAxis
                dataKey="time"
                stroke="#71717a"
                fontSize={10}
                fontFamily="Geist Mono"
              />
              <YAxis
                stroke="#71717a"
                fontSize={10}
                fontFamily="Geist Mono"
                width={44}
                domain={[20, 85]}
                tickFormatter={(v) => `${v}°`}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#18181c',
                  border: '1px solid #383844',
                  borderRadius: 12,
                  color: '#f4f4f5',
                  fontFamily: 'Geist Mono',
                  fontSize: 11,
                }}
                formatter={(v: number) => [`${v}°C`, 'Temp']}
              />
              <ReferenceLine
                y={60}
                stroke="#f59e0b"
                strokeDasharray="4 4"
                strokeOpacity={0.8}
              />
              <ReferenceLine
                y={70}
                stroke="#ef4444"
                strokeDasharray="4 4"
                strokeOpacity={0.9}
              />
              <Line
                type="monotone"
                dataKey="tempC"
                stroke="#38bdf8"
                strokeWidth={2}
                dot={false}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  )

  return <BentoLayout tiles={tiles} controls={controls} canvas={canvas} />
}
