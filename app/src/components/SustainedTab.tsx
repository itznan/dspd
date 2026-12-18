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
import { Activity, AlertTriangle, Flame } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Progress } from '@/components/ui/progress'
import { PreflightBar } from '@/components/PreflightBar'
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

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Flame className="h-3.5 w-3.5 text-muted-foreground" />
            <CardTitle>Sustained Sequential Write Profile</CardTitle>
          </div>
          <span className="font-mono text-[11px] text-muted-foreground">
            1 MiB SEQ · QD8 · IOCP · Auto SLC cliff detection
          </span>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="sustainedSize">Target Size (GiB)</Label>
              <div className="flex gap-2">
                <Input
                  id="sustainedSize"
                  disabled={running}
                  placeholder="e.g. 50 or 50GiB"
                  value={config.sustainedSize ?? '50'}
                  onChange={(e) => onChange({ sustainedSize: e.target.value })}
                />
              </div>
              <div className="flex flex-wrap gap-1 pt-0.5">
                {TARGET_PRESETS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    disabled={running}
                    onClick={() => onChange({ sustainedSize: p })}
                    className={`rounded border px-1.5 py-0.5 font-mono text-[10px] transition-colors cursor-pointer disabled:opacity-45 ${
                      (config.sustainedSize ?? '50') === p
                        ? 'border-zinc-200 bg-zinc-200 text-zinc-950'
                        : 'border-border bg-background text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {p}G
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="sustainedDur">Max Duration (s, opt)</Label>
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

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="sustainedAff">CPU Affinity (opt)</Label>
              <Input
                id="sustainedAff"
                disabled={running}
                placeholder="e.g. 0-3 or 0xF"
                value={config.affinity ?? ''}
                onChange={(e) => onChange({ affinity: e.target.value || null })}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      <PreflightBar
        preflight={preflight}
        running={running}
        activeHere={activeHere}
        runLabel="Start Sustained Write"
        onStart={onStart}
        onCancel={onCancel}
      />

      {/* Metric tiles */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        <MetricTile
          label="Burst Speed"
          value={
            state.result
              ? `${formatNumber(state.result.burst_speed_mb_s, 0)} MB/s`
              : activeHere
                ? `${formatNumber(state.lastMbS, 0)} MB/s`
                : '—'
          }
        />
        <MetricTile
          label="SLC Cliff"
          value={
            state.result
              ? cliffGib != null
                ? `${cliffGib.toFixed(1)} GiB`
                : 'None'
              : '—'
          }
          sub={
            state.result?.cliff_drop_percent != null
              ? `-${state.result.cliff_drop_percent.toFixed(1)}% drop`
              : undefined
          }
          tone={cliffGib != null ? 'warn' : 'normal'}
        />
        <MetricTile
          label="Sustained"
          value={
            state.result?.sustained_speed_mb_s != null
              ? `${formatNumber(state.result.sustained_speed_mb_s, 0)} MB/s`
              : '—'
          }
        />
        <MetricTile
          label="Peak / Min"
          value={
            state.result
              ? `${formatNumber(state.result.peak_speed_mb_s, 0)} / ${formatNumber(state.result.min_speed_mb_s, 0)}`
              : '—'
          }
        />
        <MetricTile
          label="Stability (CV)"
          value={state.result ? `${state.result.cv_percent.toFixed(1)}%` : '—'}
        />
        <MetricTile
          label="Written"
          value={`${state.cumulativeGib.toFixed(1)} GiB`}
          sub={formatDuration(state.elapsedSecs)}
        />
      </div>

      {/* Main time-series chart */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Activity className="h-3.5 w-3.5 text-muted-foreground" />
            <CardTitle>Write Throughput vs Cumulative GiB</CardTitle>
            {cliffGib != null && (
              <Badge variant="warning">CLIFF @ {cliffGib.toFixed(1)} GiB</Badge>
            )}
          </div>
          <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums">
            <span className="text-muted-foreground">
              {progressPct.toFixed(0)}%
            </span>
            {state.lastTempC != null && (
              <Badge
                variant={
                  tone === 'crit'
                    ? 'destructive'
                    : tone === 'warn'
                      ? 'warning'
                      : 'outline'
                }
              >
                {state.lastTempC}°C
              </Badge>
            )}
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <Progress
            value={progressPct}
            indicatorClassName={cliffGib != null ? 'bg-amber-400' : 'bg-zinc-100'}
          />
          <div className="h-72 w-full">
            {chartData.length === 0 ? (
              <div className="flex h-full items-center justify-center rounded border border-dashed border-border text-xs text-muted-foreground">
                {state.status === 'idle' ? (
                  'Run a sustained write test to visualize SLC cache exhaustion.'
                ) : (
                  <span className="t-shimmer font-mono uppercase" data-text={state.status}>
                    {state.status}
                  </span>
                )}
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={chartData}
                  margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="susFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#f4f4f5" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#f4f4f5" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#27272a" strokeDasharray="3 3" vertical={false} />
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
                    width={60}
                    tickFormatter={(v) => `${Math.round(Number(v))}`}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#111115',
                      border: '1px solid #3f3f46',
                      borderRadius: 6,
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
                      strokeWidth={1.5}
                      strokeDasharray="4 4"
                      label={{
                        value: `SLC CLIFF`,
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
                    stroke="#f4f4f5"
                    strokeWidth={1.5}
                    fill="url(#susFill)"
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>

          {(state.error || state.warnings.length > 0 || state.notes.length > 0) && (
            <div className="flex flex-col gap-1.5 pt-1">
              {state.error && (
                <div className="flex items-start gap-2 rounded border border-red-500/40 bg-red-500/10 px-3 py-1.5 text-xs text-red-300">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-400" />
                  <span>{state.error}</span>
                </div>
              )}
              {state.warnings.map((w, i) => (
                <div
                  key={`w-${i}`}
                  className="flex items-start gap-2 rounded border border-amber-500/35 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-200"
                >
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                  <span>{w}</span>
                </div>
              ))}
              {state.notes.map((n, i) => (
                <div
                  key={`n-${i}`}
                  className="rounded border border-border bg-background px-3 py-1.5 font-mono text-[11px] text-muted-foreground"
                >
                  {n}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

function MetricTile({
  label,
  value,
  sub,
  tone = 'normal',
}: {
  label: string
  value: string
  sub?: string
  tone?: 'normal' | 'warn'
}) {
  return (
    <div
      className={`rounded-lg border px-3 py-2.5 ${
        tone === 'warn'
          ? 'border-amber-500/40 bg-amber-500/5'
          : 'border-border bg-card'
      }`}
    >
      <div className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
        {label}
      </div>
      <div
        className={`mt-1 font-mono text-sm font-semibold tabular-nums ${
          tone === 'warn' ? 'text-amber-300' : 'text-foreground'
        }`}
      >
        {value}
      </div>
      {sub && (
        <div className="mt-0.5 font-mono text-[10px] text-muted-foreground tabular-nums">
          {sub}
        </div>
      )}
    </div>
  )
}
