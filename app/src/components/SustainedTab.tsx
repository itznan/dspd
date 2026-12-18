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
    { label: string; value: string; pill: string; tone?: 'normal' | 'warn' | 'crit'; sideBadge?: string },
    { label: string; value: string; pill: string; tone?: 'normal' | 'warn' | 'crit'; sideBadge?: string },
    { label: string; value: string; pill: string; tone?: 'normal' | 'warn' | 'crit'; sideBadge?: string },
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
      tone: state.lastTempC != null ? tone : 'normal',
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

        {/* Thin dark horizontal rules */}
        <div className="mt-1 flex flex-col gap-1.5 px-1">
          <div className="h-[5px] w-full overflow-hidden rounded-full bg-zinc-400/60">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                cliffGib != null ? 'bg-amber-500' : 'bg-cavity'
              }`}
              style={{ width: `${activeHere ? progressPct : 0}%` }}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between font-mono text-[10px] font-medium text-zinc-700 tabular-nums">
            <span>
              REQ {preflight ? `${preflight.requiredFreeGib.toFixed(1)}G` : '—'} · FREE{' '}
              {preflight ? `${preflight.freeGib.toFixed(1)}G` : '—'}
            </span>
            <span>{formatDuration(state.elapsedSecs)}</span>
          </div>

          <div className="grid grid-cols-2 gap-1.5 pt-1 font-mono text-[10px] text-zinc-800 tabular-nums">
            <div className="rounded-full bg-zinc-900/10 px-3 py-1">
              PK/MN{' '}
              {state.result
                ? `${formatNumber(state.result.peak_speed_mb_s, 0)}/${formatNumber(state.result.min_speed_mb_s, 0)}`
                : '—'}
            </div>
            <div className="rounded-full bg-zinc-900/10 px-3 py-1">
              CV {state.result ? `${state.result.cv_percent.toFixed(1)}%` : '—'}
            </div>
          </div>

          {preflight?.errors.map((err, i) => (
            <div
              key={`e-${i}`}
              className="flex items-start gap-1.5 rounded-2xl bg-red-600/15 px-3 py-1.5 text-[11px] font-medium text-red-900"
            >
              <AlertOctagon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-700" />
              <span>{err}</span>
            </div>
          ))}
          {preflight?.warnings.map((warn, i) => (
            <div
              key={`w-${i}`}
              className="flex items-start gap-1.5 rounded-2xl bg-amber-500/25 px-3 py-1.5 text-[11px] font-medium text-amber-950"
            >
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-800" />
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
              className={`h-7 rounded-full px-3 font-mono text-[10px] font-semibold transition-colors cursor-pointer disabled:opacity-45 ${
                (config.sustainedSize ?? '50') === p
                  ? 'bg-cavity text-zinc-50'
                  : 'bg-zinc-900/15 text-zinc-800 hover:bg-zinc-900/25'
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
            className="flex h-10 w-full items-center justify-center gap-2 rounded-full bg-red-600 px-5 text-xs font-semibold text-white transition-colors hover:bg-red-500 cursor-pointer"
          >
            <Square className="h-3.5 w-3.5 fill-current" />
            Stop Sustained Write
          </button>
        ) : (
          <button
            type="button"
            disabled={!canStart}
            onClick={onStart}
            className="flex h-10 w-full items-center justify-center gap-2 rounded-full bg-cavity px-5 text-xs font-semibold text-zinc-50 transition-colors hover:bg-zinc-800 disabled:opacity-40 cursor-pointer"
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
        className="shrink-0 bg-zinc-800"
        indicatorClassName={cliffGib != null ? 'bg-amber-400' : 'bg-zinc-100'}
      />

      <div className="relative flex-1 min-h-[240px] w-full rounded-[16px] bg-zinc-900/60 p-3">
        {chartData.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
            {state.status === 'idle' ? (
              <>
                <span className="cavity-pill px-3 py-1 font-mono text-[10px] font-semibold uppercase">
                  1 MiB SEQ · QD8
                </span>
                <p className="max-w-xs text-xs text-zinc-400">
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
                  <stop offset="5%" stopColor="#e4e4e7" stopOpacity={0.28} />
                  <stop offset="95%" stopColor="#e4e4e7" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid
                stroke="#2e2e33"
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
                  backgroundColor: '#141416',
                  border: '1px solid #3f3f46',
                  borderRadius: 12,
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
                    fill: '#f59e0b',
                    fontSize: 10,
                    fontFamily: 'Geist Mono',
                    position: 'insideTopRight',
                  }}
                />
              )}
              <Area
                type="monotone"
                dataKey="mbS"
                stroke="#e4e4e7"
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
            <div className="flex items-center gap-2 rounded-full border border-red-500/40 bg-red-500/15 px-3 py-1 text-[11px] text-red-300">
              <AlertTriangle className="h-3 w-3 shrink-0 text-red-400" />
              <span className="truncate">{state.error}</span>
            </div>
          )}
          {state.warnings.map((w, i) => (
            <div
              key={`w-${i}`}
              className="flex items-center gap-2 rounded-full border border-amber-500/40 bg-amber-500/15 px-3 py-1 text-[11px] text-amber-200"
            >
              <AlertTriangle className="h-3 w-3 shrink-0 text-amber-400" />
              <span className="truncate">{w}</span>
            </div>
          ))}
          {state.notes.map((n, i) => (
            <div
              key={`n-${i}`}
              className="rounded-full bg-cavity-raised px-3 py-1 font-mono text-[11px] text-zinc-300"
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
