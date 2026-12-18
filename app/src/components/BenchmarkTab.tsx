import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { AlertOctagon, AlertTriangle, Info, Play, Square } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Progress } from '@/components/ui/progress'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { BentoLayout } from '@/components/BentoLayout'
import { formatLatencyUs, formatNumber, tempTone } from '@/lib/format'
import type {
  BenchConfig,
  LiveSample,
  Preflight,
  ProfileInfo,
  ReportRow,
} from '@/lib/types'

export interface StandardRunState {
  status: string
  stageLabel: string
  stageIndex: number
  totalStages: number
  pass: number
  passes: number
  progressPct: number
  phase: string
  samples: LiveSample[]
  rows: ReportRow[]
  notes: string[]
  warnings: string[]
  error: string | null
  lastTempC: number | null
}

interface BenchmarkTabProps {
  config: BenchConfig
  onChange: (patch: Partial<BenchConfig>) => void
  profiles: ProfileInfo[]
  preflight: Preflight | null
  running: boolean
  activeMode: 'standard' | 'sustained' | null
  state: StandardRunState
  onStart: () => void
  onCancel: () => void
}

const SIZE_PRESETS = ['256MiB', '512MiB', '1GiB', '2GiB', '4GiB', '8GiB']

export function BenchmarkTab({
  config,
  onChange,
  profiles,
  preflight,
  running,
  activeMode,
  state,
  onStart,
  onCancel,
}: BenchmarkTabProps) {
  const activeHere = running && activeMode === 'standard'
  const canStart = !!preflight?.ok && !running
  const profileMode = config.custom
    ? '__custom__'
    : config.profile ?? '__standard__'

  const latest = state.samples[state.samples.length - 1]
  const hasCpu = state.rows.some((r) => r.cpu_util_pct != null)
  const tone = tempTone(state.lastTempC)

  const tiles: [
    { label: string; value: string; pill: string; tone?: 'normal' | 'nominal' | 'warn' | 'crit'; sideBadge?: string },
    { label: string; value: string; pill: string; tone?: 'normal' | 'nominal' | 'warn' | 'crit'; sideBadge?: string },
    { label: string; value: string; pill: string; tone?: 'normal' | 'nominal' | 'warn' | 'crit'; sideBadge?: string },
  ] = [
    {
      label: 'Throughput',
      value: latest ? formatNumber(latest.mbS, 0) : '—',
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
      label: 'IOPS',
      value: latest ? formatNumber(latest.iops, 0) : '—',
      pill: config.engine.toUpperCase(),
    },
    {
      label: 'Avg Latency',
      value: latest ? formatLatencyUs(latest.avgLatUs) : '—',
      pill: activeHere ? state.phase : state.status,
    },
  ]

  const controls = (
    <>
      <div className="flex flex-col gap-2.5">
        {/* Thick rounded dark capsule bars echoing the reference */}
        <div className="flex flex-col gap-1">
          <Label className="pl-2">Profile</Label>
          <Select
            disabled={running}
            value={profileMode}
            onValueChange={(val) => {
              if (val === '__standard__') {
                onChange({ profile: null, custom: null })
              } else if (val === '__custom__') {
                onChange({
                  profile: null,
                  custom: config.custom ?? {
                    blockSize: 4096,
                    queueDepth: 32,
                    random: true,
                  },
                })
              } else {
                onChange({ profile: val, custom: null })
              }
            }}
          >
            <SelectTrigger>
              <SelectValue placeholder="Standard Suite" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__standard__">Standard Suite (4)</SelectItem>
              {profiles.map((p) => (
                <SelectItem key={p.name} value={p.name}>
                  {p.name}
                  {p.readOnly ? ' (RO)' : ''}
                </SelectItem>
              ))}
              <SelectItem value="__custom__">Custom Profile…</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="flex flex-col gap-1">
            <Label htmlFor="testSize" className="pl-2">
              Size
            </Label>
            <Input
              id="testSize"
              disabled={running}
              placeholder="1GiB"
              value={config.size}
              onChange={(e) => onChange({ size: e.target.value })}
            />
          </div>
          <div className="flex flex-col gap-1">
            <Label className="pl-2">Engine</Label>
            <Select
              disabled={running}
              value={config.engine}
              onValueChange={(val) =>
                onChange({ engine: val as 'iocp' | 'ioring' })
              }
            >
              <SelectTrigger className="font-mono uppercase">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="iocp" className="font-mono">
                  IOCP
                </SelectItem>
                <SelectItem value="ioring" className="font-mono">
                  IORING
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div className="flex flex-col gap-1">
            <Label htmlFor="passes" className="pl-2">
              Passes
            </Label>
            <Input
              id="passes"
              type="number"
              min={1}
              max={50}
              disabled={running}
              value={config.passes}
              onChange={(e) =>
                onChange({
                  passes: Math.max(1, Math.min(50, Number(e.target.value) || 1)),
                })
              }
            />
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="duration" className="pl-2">
              Dur (s)
            </Label>
            <Input
              id="duration"
              type="number"
              min={1}
              max={600}
              disabled={running}
              value={config.durationSecs}
              onChange={(e) =>
                onChange({
                  durationSecs: Math.max(
                    1,
                    Math.min(600, Number(e.target.value) || 1),
                  ),
                })
              }
            />
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="warmup" className="pl-2">
              Warm (s)
            </Label>
            <Input
              id="warmup"
              type="number"
              min={0}
              max={60}
              disabled={running}
              value={config.warmupSecs}
              onChange={(e) =>
                onChange({
                  warmupSecs: Math.max(
                    0,
                    Math.min(60, Number(e.target.value) || 0),
                  ),
                })
              }
            />
          </div>
        </div>

        {config.custom && (
          <div className="grid grid-cols-3 gap-2">
            <Input
              type="number"
              min={4}
              max={16384}
              step={4}
              disabled={running}
              placeholder="KiB"
              title="Block size (KiB)"
              value={Math.round(config.custom.blockSize / 1024)}
              onChange={(e) =>
                onChange({
                  custom: {
                    ...config.custom!,
                    blockSize: Math.max(4, Number(e.target.value) || 4) * 1024,
                  },
                })
              }
            />
            <Input
              type="number"
              min={1}
              max={128}
              disabled={running}
              placeholder="QD"
              title="Queue Depth"
              value={config.custom.queueDepth}
              onChange={(e) =>
                onChange({
                  custom: {
                    ...config.custom!,
                    queueDepth: Math.max(
                      1,
                      Math.min(128, Number(e.target.value) || 1),
                    ),
                  },
                })
              }
            />
            <div className="flex h-9 items-center justify-center gap-1.5 rounded-full border border-cavity-border bg-surface-dim px-2.5">
              <Switch
                id="customRand"
                disabled={running}
                checked={config.custom.random}
                onCheckedChange={(checked) =>
                  onChange({ custom: { ...config.custom!, random: checked } })
                }
              />
              <span className="font-mono text-[10px] text-[#9ca3af]">RND</span>
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <Input
            placeholder="R/W mix 70:30"
            disabled={running}
            value={config.rwMix ?? ''}
            onChange={(e) => onChange({ rwMix: e.target.value || null })}
          />
          <Input
            placeholder="Affinity 0-3"
            disabled={running}
            value={config.affinity ?? ''}
            onChange={(e) => onChange({ affinity: e.target.value || null })}
          />
        </div>

        {/* Status rule & preflight summary */}
        <div className="mt-1 flex flex-col gap-1.5 px-1">
          <div className="h-[5px] w-full overflow-hidden rounded-full bg-[#23232a]">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                preflight && !preflight.ok ? 'bg-[#ef4444]' : 'bg-accent-live'
              }`}
              style={{
                width: activeHere
                  ? `${Math.min(100, Math.max(4, state.progressPct))}%`
                  : preflight
                    ? `${Math.min(100, (preflight.requiredFreeGib / Math.max(0.1, preflight.freeGib)) * 100)}%`
                    : '0%',
              }}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] font-medium text-[#9ca3af] tabular-nums">
            <span>
              EST {preflight ? `${preflight.estimatedWriteGib.toFixed(1)}G` : '—'} · REQ{' '}
              {preflight ? `${preflight.requiredFreeGib.toFixed(1)}G` : '—'}
            </span>
            <span className={preflight && !preflight.ok ? 'text-[#f87171]' : 'text-[#f4f4f5]'}>
              FREE {preflight ? `${preflight.freeGib.toFixed(1)}G` : '—'}
            </span>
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

      {/* Bottom compact pill cluster + primary CTA */}
      <div className="flex flex-col gap-2 pt-1">
        <div className="flex flex-wrap gap-1.5">
          {SIZE_PRESETS.map((s) => (
            <button
              key={s}
              type="button"
              disabled={running}
              onClick={() => onChange({ size: s })}
              className={`h-7 rounded-full border px-3 font-mono text-[10px] font-semibold transition-colors cursor-pointer disabled:opacity-45 ${
                config.size === s
                  ? 'border-cavity-raised-border bg-cavity-raised text-[#f4f4f5]'
                  : 'border-cavity-raised-border/70 bg-surface-dim text-[#9ca3af] hover:bg-surface-dim-hover hover:text-[#f4f4f5]'
              }`}
            >
              {s.replace('iB', '')}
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
            Stop Benchmark
          </button>
        ) : (
          <button
            type="button"
            disabled={!canStart}
            onClick={onStart}
            className="flex h-10 w-full items-center justify-center gap-2 rounded-full bg-[#f4f4f5] px-5 text-xs font-semibold text-[#09090b] transition-colors hover:bg-white disabled:opacity-35 cursor-pointer"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            Run Benchmark
          </button>
        )}
      </div>
    </>
  )

  const canvas = (
    <div className="flex h-full min-h-0 flex-col gap-3 p-4">
      {/* Canvas header with floating light pills */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="cavity-pill px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider">
            Live Throughput
          </span>
          {activeHere ? (
            <span
              className="t-shimmer font-mono text-[11px] uppercase"
              data-text={state.stageLabel || state.status}
            >
              {state.stageLabel || state.status}
            </span>
          ) : (
            <span className="truncate font-mono text-[11px] text-zinc-400">
              {state.stageLabel || state.status}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 font-mono text-[10px] tabular-nums">
          {state.totalStages > 0 && (
            <Badge variant="default">
              S{Math.min(state.stageIndex + 1, state.totalStages)}/
              {state.totalStages} · P{state.pass}/{state.passes}
            </Badge>
          )}
          <span className="cavity-pill px-2.5 py-1 font-semibold">
            {state.progressPct.toFixed(0)}%
          </span>
        </div>
      </div>

      <Progress value={state.progressPct} className="shrink-0" />

      {/* Chart cavity */}
      <div className="relative flex-1 min-h-[180px] w-full rounded-[16px] border border-cavity-border bg-surface-dim p-3">
        {state.samples.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
            <span className="cavity-pill px-3 py-1 font-mono text-[10px] font-semibold uppercase">
              Ready
            </span>
            <p className="max-w-xs text-xs text-[#9ca3af]">
              Pick a profile on the left and press Run Benchmark to stream live
              I/O throughput and latency.
            </p>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={state.samples}
              margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
            >
              <defs>
                <linearGradient id="bwFill" x1="0" y1="0" x2="0" y2="1">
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
                dataKey="t"
                stroke="#71717a"
                fontSize={10}
                fontFamily="Geist Mono"
                tickFormatter={(v) => `${Number(v).toFixed(0)}s`}
              />
              <YAxis
                stroke="#71717a"
                fontSize={10}
                fontFamily="Geist Mono"
                width={56}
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
                formatter={(val: number) => [
                  `${formatNumber(val, 1)} MB/s`,
                  'Throughput',
                ]}
                labelFormatter={(v) => `t = ${Number(v).toFixed(1)}s`}
              />
              <Area
                type="monotone"
                dataKey="mbS"
                stroke="#38bdf8"
                strokeWidth={2}
                fill="url(#bwFill)"
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* Event notes / warnings */}
      {(state.error || state.warnings.length > 0 || state.notes.length > 0) && (
        <div className="flex max-h-20 shrink-0 flex-col gap-1 overflow-y-auto">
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
              className="flex items-center gap-2 rounded-full border border-cavity-raised-border bg-cavity-raised px-3 py-1 text-[11px] text-[#9ca3af]"
            >
              <Info className="h-3 w-3 shrink-0 text-[#6b7280]" />
              <span className="truncate">{n}</span>
            </div>
          ))}
        </div>
      )}

      {/* Results table */}
      <div className="flex max-h-[42%] shrink-0 flex-col overflow-hidden rounded-[16px] border border-cavity-border bg-surface-dim">
        <div className="flex items-center justify-between border-b border-cavity-border px-3.5 py-2">
          <span className="font-mono text-[10px] uppercase tracking-wider text-[#9ca3af]">
            Results
          </span>
          <span className="font-mono text-[10px] text-[#6b7280] tabular-nums">
            {state.rows.length} row{state.rows.length === 1 ? '' : 's'}
          </span>
        </div>
        <div className="overflow-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-cavity-border/70 font-mono text-[10px] uppercase text-[#6b7280]">
                <th className="px-3.5 py-2 font-medium">Profile</th>
                <th className="px-2 py-2 font-medium">Dir</th>
                <th className="px-2 py-2 text-right font-medium">MB/s</th>
                <th className="px-2 py-2 text-right font-medium">IOPS</th>
                <th className="px-2 py-2 text-right font-medium">Avg</th>
                <th className="px-2 py-2 text-right font-medium">p50</th>
                <th className="px-2 py-2 text-right font-medium">p99</th>
                <th className="px-3.5 py-2 text-right font-medium">p99.9</th>
                {hasCpu && (
                  <>
                    <th className="px-2 py-2 text-right font-medium">CPU</th>
                    <th className="px-3.5 py-2 text-right font-medium">Cyc/IO</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody className="font-mono tabular-nums">
              {state.rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={hasCpu ? 10 : 8}
                    className="px-4 py-5 text-center font-sans text-xs text-[#6b7280]"
                  >
                    Completed stage metrics will stream in here.
                  </td>
                </tr>
              ) : (
                state.rows.map((row, idx) => (
                  <tr
                    key={`${row.profile}-${row.direction}-${idx}`}
                    className="border-b border-cavity-border/50 last:border-0 hover:bg-surface-dim-hover"
                  >
                    <td className="px-3.5 py-1.5 text-[#f4f4f5]">{row.profile}</td>
                    <td className="px-2 py-1.5">
                      <Badge variant="outline">{row.direction}</Badge>
                    </td>
                    <td className="px-2 py-1.5 text-right font-semibold text-[#f4f4f5]">
                      {formatNumber(row.mb_s, 1)}
                    </td>
                    <td className="px-2 py-1.5 text-right text-[#9ca3af]">
                      {formatNumber(row.iops, 0)}
                    </td>
                    <td className="px-2 py-1.5 text-right text-[#9ca3af]">
                      {formatLatencyUs(row.avg_lat_us)}
                    </td>
                    <td className="px-2 py-1.5 text-right text-[#6b7280]">
                      {formatLatencyUs(row.p50_lat_us)}
                    </td>
                    <td className="px-2 py-1.5 text-right text-[#6b7280]">
                      {formatLatencyUs(row.p99_lat_us)}
                    </td>
                    <td className="px-3.5 py-1.5 text-right text-[#6b7280]">
                      {formatLatencyUs(row.p999_lat_us)}
                    </td>
                    {hasCpu && (
                      <>
                        <td className="px-2 py-1.5 text-right text-[#9ca3af]">
                          {row.cpu_util_pct != null
                            ? `${row.cpu_util_pct.toFixed(1)}%`
                            : '—'}
                        </td>
                        <td className="px-3.5 py-1.5 text-right text-[#6b7280]">
                          {row.cycles_per_io != null
                            ? formatNumber(row.cycles_per_io, 0)
                            : '—'}
                        </td>
                      </>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )

  return <BentoLayout tiles={tiles} controls={controls} canvas={canvas} />
}
