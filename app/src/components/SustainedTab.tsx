import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { AlertOctagon, AlertTriangle, Play, Square } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Progress } from '@/components/ui/progress'
import { BentoLayout } from '@/components/BentoLayout'
import { formatDuration, formatNumber, tempTone } from '@/lib/format'
import type {
  BenchConfig,
  Preflight,
  SustainedReport,
  SustainedSample,
} from '@/lib/types'

export interface SustainedRunState {
  status: string
  elapsedSecs: number
  cumulativeGib: number
  targetGib: number
  lastMbS: number
  lastTempC: number | null
  samples: SustainedSample[]
  result: SustainedReport | null
  warnings: string[]
  notes: string[]
  error: string | null
}

interface SustainedTabProps {
  config: BenchConfig
  onChange: (patch: Partial<BenchConfig>) => void
  preflight: Preflight | null
  running: boolean
  activeMode: 'standard' | 'sustained' | null
  state: SustainedRunState
  onStart: () => void
  onCancel: () => void
}

const TARGET_PRESETS = ['10', '25', '50', '100', '200']

export function SustainedTab({
  config,
  onChange,
  preflight,
  running,
  activeMode,
  state,
  onStart,
  onCancel,
}: SustainedTabProps) {
  const activeHere = running && activeMode === 'sustained'
  const canStart = !!preflight?.ok && !running
  const progressPct =
    state.targetGib > 0
      ? Math.min(100, (state.cumulativeGib / state.targetGib) * 100)
      : 0

  const chartData =
    state.samples.length > 0
      ? state.samples.map((s) => ({
          x: Number(s.cumulativeGib.toFixed(2)),
          mbS: s.mbS,
          tempC: s.tempC,
        }))
      : (state.result?.buckets.map((b) => ({
          x: Number(b.cumulative_gib.toFixed(2)),
          mbS: b.mb_s,
          tempC: null as number | null,
        })) ?? [])

  const cliffGib = state.result?.slc_cliff_gib ?? null
  const tone = tempTone(state.lastTempC)

  const tiles: [
    { label: string; value: string; pill: string; tone?: 'normal' | 'nominal' | 'warn' | 'crit'; sideBadge?: string },
    { label: string; value: string; pill: string; tone?: 'normal' | 'nominal' | 'warn' | 'crit'; sideBadge?: string },
    { label: string; value: string; pill: string; tone?: 'normal' | 'nominal' | 'warn' | 'crit'; sideBadge?: string },
  ] = [
    {
      label: 'Burst',
      value: state.result
        ? formatNumber(state.result.burst_speed_mb_s, 0)
        : activeHere
          ? formatNumber(state.lastMbS, 0)
          : '—',
      pill: 'MB/s',
      sideBadge: state.lastTempC != null ? `${state.lastTempC}°` : undefined,
      tone:
        state.lastTempC != null
          ? tone === 'normal'
            ? 'nominal'
            : tone
          : 'normal',
    },
    {
      label: 'SLC Cliff',
      value: state.result
        ? cliffGib != null
          ? `${cliffGib.toFixed(1)}G`
          : 'None'
        : '—',
      pill:
        state.result?.cliff_drop_percent != null
          ? `-${state.result.cliff_drop_percent.toFixed(0)}%`
          : 'AUTO',
      tone: cliffGib != null ? 'warn' : 'normal',
    },
    {
      label: 'Sustained',
      value:
        state.result?.sustained_speed_mb_s != null
          ? formatNumber(state.result.sustained_speed_mb_s, 0)
          : '—',
      pill: 'MB/s',
    },
  ]

  const controls = (
    <>
      <div className="flex flex-col gap-2.5">
        <div className="flex flex-col gap-1">
          <Label htmlFor="sustainedSize" className="pl-2">
            Target Size (GiB)
          </Label>
          <Input
            id="sustainedSize"
            disabled={running}
            placeholder="e.g. 50 or 50GiB"
            value={config.sustainedSize ?? '50'}
            onChange={(e) => onChange({ sustainedSize: e.target.value })}
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="flex flex-col gap-1">
            <Label htmlFor="sustainedDur" className="pl-2">
              Max Dur (s)
            </Label>
            <Input
              id="sustainedDur"
              type="number"
              min={1}
              max={7200}
              disabled={running}
              placeholder="Auto"
              value={config.sustainedDurationSecs ?? ''}
              onChange={(e) =>
                onChange({
                  sustainedDurationSecs: e.target.value
                    ? Math.max(1, Number(e.target.value))
                    : null,
                })
              }
            />
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="sustainedAff" className="pl-2">
              Affinity
            </Label>
            <Input
              id="sustainedAff"
              disabled={running}
              placeholder="0-3 / 0xF"
              value={config.affinity ?? ''}
              onChange={(e) => onChange({ affinity: e.target.value || null })}
            />
          </div>
        </div>

        {/* Status rules */}
        <div className="mt-1 flex flex-col gap-1.5 px-1">
          <div className="h-[5px] w-full overflow-hidden rounded-full bg-[#23232a]">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                cliffGib != null ? 'bg-[#f59e0b]' : 'bg-accent-live'
              }`}
              style={{ width: `${activeHere ? progressPct : 0}%` }}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between font-mono text-[10px] font-medium text-[#9ca3af] tabular-nums">
            <span>
              REQ {preflight ? `${preflight.requiredFreeGib.toFixed(1)}G` : '—'} · FREE{' '}
              <span className={preflight && !preflight.ok ? 'text-[#f87171]' : 'text-[#f4f4f5]'}>
                {preflight ? `${preflight.freeGib.toFixed(1)}G` : '—'}
              </span>
            </span>
            <span className="text-[#6b7280]">{formatDuration(state.elapsedSecs)}</span>
          </div>

          <div className="grid grid-cols-2 gap-1.5 pt-1 font-mono text-[10px] text-[#9ca3af] tabular-nums">
            <div className="rounded-full border border-cavity-border bg-surface-dim px-3 py-1">
              PK/MN{' '}
              <span className="text-[#f4f4f5]">
                {state.result
                  ? `${formatNumber(state.result.peak_speed_mb_s, 0)}/${formatNumber(state.result.min_speed_mb_s, 0)}`
                  : '—'}
              </span>
            </div>
            <div className="rounded-full border border-cavity-border bg-surface-dim px-3 py-1">
              CV{' '}
              <span className="text-[#f4f4f5]">
                {state.result ? `${state.result.cv_percent.toFixed(1)}%` : '—'}
              </span>
            </div>
          </div>

          {preflight?.errors.map((err, i) => (
            <div
              key={`e-${i}`}
              className="flex items-start gap-1.5 rounded-2xl border border-[#ef4444]/35 bg-[#ef4444]/14 px-3 py-1.5 text-[11px] font-medium text-[#f87171]"
            >
              <AlertOctagon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#ef4444]" />
              <span>{err}</span>
            </div>
          ))}
          {preflight?.warnings.map((warn, i) => (
            <div
              key={`w-${i}`}
              className="flex items-start gap-1.5 rounded-2xl border border-[#f59e0b]/35 bg-[#f59e0b]/14 px-3 py-1.5 text-[11px] font-medium text-[#fbbf24]"
            >
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#f59e0b]" />
              <span>{warn}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-2 pt-1">
        <div className="flex flex-wrap gap-1.5">
          {TARGET_PRESETS.map((p) => (
            <button
              key={p}
              type="button"
              disabled={running}
              onClick={() => onChange({ sustainedSize: p })}
              className={`h-7 rounded-full border px-3 font-mono text-[10px] font-semibold transition-colors cursor-pointer disabled:opacity-45 ${
                (config.sustainedSize ?? '50') === p
                  ? 'border-cavity-raised-border bg-cavity-raised text-[#f4f4f5]'
                  : 'border-cavity-raised-border/70 bg-surface-dim text-[#9ca3af] hover:bg-surface-dim-hover hover:text-[#f4f4f5]'
              }`}
            >
              {p}G
            </button>
          ))}
        </div>

        {activeHere ? (
          <button
            type="button"
            onClick={onCancel}
            className="flex h-10 w-full items-center justify-center gap-2 rounded-full border border-[#ef4444]/40 bg-[#ef4444]/14 px-5 text-xs font-semibold text-[#f87171] transition-colors hover:bg-[#ef4444]/24 cursor-pointer"
          >
            <Square className="h-3.5 w-3.5 fill-current" />
            Stop Sustained Write
          </button>
        ) : (
          <button
            type="button"
            disabled={!canStart}
            onClick={onStart}
            className="flex h-10 w-full items-center justify-center gap-2 rounded-full bg-[#f4f4f5] px-5 text-xs font-semibold text-[#09090b] transition-colors hover:bg-white disabled:opacity-35 cursor-pointer"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            Start Sustained Write
          </button>
        )}
      </div>
    </>
  )

  const canvas = (
    <div className="flex h-full min-h-0 flex-col gap-3 p-4">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="cavity-pill px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider">
            Write vs Cumulative GiB
          </span>
          {cliffGib != null && (
            <Badge variant="warning">CLIFF @ {cliffGib.toFixed(1)} GiB</Badge>
          )}
        </div>
        <div className="flex items-center gap-1.5 font-mono text-[10px] tabular-nums">
          <Badge variant="default">
            {state.cumulativeGib.toFixed(1)} GiB
          </Badge>
          <span className="cavity-pill px-2.5 py-1 font-semibold">
            {progressPct.toFixed(0)}%
          </span>
        </div>
      </div>

      <Progress
        value={progressPct}
        className="shrink-0"
        indicatorClassName={cliffGib != null ? 'bg-[#f59e0b]' : 'bg-accent-live'}
      />

      <div className="relative flex-1 min-h-[240px] w-full rounded-[16px] border border-cavity-border bg-surface-dim p-3">
        {chartData.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
            {state.status === 'idle' ? (
              <>
                <span className="cavity-pill px-3 py-1 font-mono text-[10px] font-semibold uppercase">
                  1 MiB SEQ · QD8
                </span>
                <p className="max-w-xs text-xs text-[#9ca3af]">
                  Run a sustained write test to map pseudo-SLC cache exhaustion
                  and steady-state TLC/QLC speed.
                </p>
              </>
            ) : (
              <span
                className="t-shimmer font-mono text-xs uppercase"
                data-text={state.status}
              >
                {state.status}
              </span>
            )}
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={chartData}
              margin={{ top: 12, right: 14, left: 0, bottom: 0 }}
            >
              <defs>
                <linearGradient id="susFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.25} />
                  <stop offset="95%" stopColor="#38bdf8" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid
                stroke="#24242b"
                strokeDasharray="3 3"
                vertical={false}
              />
              <XAxis
                dataKey="x"
                type="number"
                domain={['dataMin', 'dataMax']}
                stroke="#71717a"
                fontSize={10}
                fontFamily="Geist Mono"
                tickFormatter={(v) => `${Number(v).toFixed(0)}G`}
              />
              <YAxis
                stroke="#71717a"
                fontSize={10}
                fontFamily="Geist Mono"
                width={58}
                tickFormatter={(v) => `${Math.round(Number(v))}`}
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
                formatter={(val: number, name: string) =>
                  name === 'mbS'
                    ? [`${formatNumber(val, 1)} MB/s`, 'Write']
                    : [`${val}°C`, 'Temp']
                }
                labelFormatter={(v) => `${Number(v).toFixed(2)} GiB written`}
              />
              {cliffGib != null && (
                <ReferenceLine
                  x={Number(cliffGib.toFixed(2))}
                  stroke="#f59e0b"
                  strokeWidth={2}
                  strokeDasharray="4 4"
                  label={{
                    value: 'SLC CLIFF',
                    fill: '#fbbf24',
                    fontSize: 10,
                    fontFamily: 'Geist Mono',
                    position: 'insideTopRight',
                  }}
                />
              )}
              <Area
                type="monotone"
                dataKey="mbS"
                stroke="#38bdf8"
                strokeWidth={2}
                fill="url(#susFill)"
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>

      {(state.error || state.warnings.length > 0 || state.notes.length > 0) && (
        <div className="flex max-h-24 shrink-0 flex-col gap-1 overflow-y-auto">
          {state.error && (
            <div className="flex items-center gap-2 rounded-full border border-[#ef4444]/35 bg-[#ef4444]/14 px-3 py-1 text-[11px] text-[#f87171]">
              <AlertTriangle className="h-3 w-3 shrink-0 text-[#ef4444]" />
              <span className="truncate">{state.error}</span>
            </div>
          )}
          {state.warnings.map((w, i) => (
            <div
              key={`w-${i}`}
              className="flex items-center gap-2 rounded-full border border-[#f59e0b]/35 bg-[#f59e0b]/14 px-3 py-1 text-[11px] text-[#fbbf24]"
            >
              <AlertTriangle className="h-3 w-3 shrink-0 text-[#f59e0b]" />
              <span className="truncate">{w}</span>
            </div>
          ))}
          {state.notes.map((n, i) => (
            <div
              key={`n-${i}`}
              className="rounded-full border border-cavity-raised-border bg-cavity-raised px-3 py-1 font-mono text-[11px] text-[#9ca3af]"
            >
              {n}
            </div>
          ))}
        </div>
      )}
    </div>
  )

  return <BentoLayout tiles={tiles} controls={controls} canvas={canvas} />
}
