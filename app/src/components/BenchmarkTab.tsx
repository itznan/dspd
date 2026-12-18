import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { AlertTriangle, Info, SlidersHorizontal } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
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
import { PreflightBar } from '@/components/PreflightBar'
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
  const profileMode = config.custom
    ? '__custom__'
    : config.profile ?? '__standard__'

  const latest = state.samples[state.samples.length - 1]
  const hasCpu = state.rows.some((r) => r.cpu_util_pct != null)
  const selectedProfile = profiles.find((p) => p.name === config.profile)
  const tone = tempTone(state.lastTempC)

  return (
    <div className="flex flex-col gap-4">
      {/* Configuration wireframe grid */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-3.5 w-3.5 text-muted-foreground" />
            <CardTitle>Benchmark Configuration</CardTitle>
          </div>
          {selectedProfile?.description && (
            <span className="font-mono text-[11px] text-muted-foreground">
              {selectedProfile.description}
            </span>
          )}
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
            <div className="flex flex-col gap-1.5 lg:col-span-2">
              <Label>Profile</Label>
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
                  <SelectItem value="__standard__">
                    Standard Suite (4 profiles)
                  </SelectItem>
                  {profiles.map((p) => (
                    <SelectItem key={p.name} value={p.name}>
                      {p.name}
                      {p.readOnly ? ' (RO)' : ''}
                    </SelectItem>
                  ))}
                  <SelectItem value="__custom__">Custom Profile...</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="testSize">Test Size</Label>
              <Input
                id="testSize"
                disabled={running}
                placeholder="e.g. 1GiB"
                value={config.size}
                onChange={(e) => onChange({ size: e.target.value })}
              />
              <div className="flex flex-wrap gap-1 pt-0.5">
                {SIZE_PRESETS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    disabled={running}
                    onClick={() => onChange({ size: s })}
                    className={`rounded border px-1.5 py-0.5 font-mono text-[10px] transition-colors cursor-pointer disabled:opacity-45 ${
                      config.size === s
                        ? 'border-zinc-200 bg-zinc-200 text-zinc-950'
                        : 'border-border bg-background text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {s.replace('iB', '')}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="passes">Passes</Label>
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

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="duration">Duration (s)</Label>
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

            <div className="flex flex-col gap-1.5">
              <Label>Engine</Label>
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

          {/* Optional advanced row */}
          <div className="grid grid-cols-2 gap-3 border-t border-border pt-3 md:grid-cols-4 lg:grid-cols-6">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="warmup">Warmup (s)</Label>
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

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="rwmix">R/W Mix (opt)</Label>
              <Input
                id="rwmix"
                placeholder="e.g. 70:30"
                disabled={running}
                value={config.rwMix ?? ''}
                onChange={(e) =>
                  onChange({ rwMix: e.target.value || null })
                }
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="affinity">CPU Affinity (opt)</Label>
              <Input
                id="affinity"
                placeholder="e.g. 0-3 or 0xF"
                disabled={running}
                value={config.affinity ?? ''}
                onChange={(e) =>
                  onChange({ affinity: e.target.value || null })
                }
              />
            </div>

            {config.custom && (
              <>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="customBs">Block KiB</Label>
                  <Input
                    id="customBs"
                    type="number"
                    min={4}
                    max={16384}
                    step={4}
                    disabled={running}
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
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="customQd">Queue Depth</Label>
                  <Input
                    id="customQd"
                    type="number"
                    min={1}
                    max={128}
                    disabled={running}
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
                </div>
                <div className="flex flex-col justify-end gap-1.5 pb-1.5">
                  <div className="flex items-center gap-2">
                    <Switch
                      id="customRand"
                      disabled={running}
                      checked={config.custom.random}
                      onCheckedChange={(checked) =>
                        onChange({
                          custom: { ...config.custom!, random: checked },
                        })
                      }
                    />
                    <Label htmlFor="customRand" className="cursor-pointer">
                      Random I/O
                    </Label>
                  </div>
                </div>
              </>
            )}
          </div>
        </CardContent>
      </Card>

      <PreflightBar
        preflight={preflight}
        running={running}
        activeHere={activeHere}
        runLabel="Run Benchmark"
        onStart={onStart}
        onCancel={onCancel}
      />

      {/* Live readout + progress */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <div className="flex items-center gap-2">
              <CardTitle>Live Throughput</CardTitle>
              {activeHere && (
                <Badge variant="solid">
                  {state.phase === 'preparing'
                    ? 'PREPARING'
                    : state.phase === 'warmup'
                      ? 'WARMUP'
                      : 'MEASURING'}
                </Badge>
              )}
              {state.stageLabel && (
                <span className="font-mono text-[11px] text-foreground">
                  {state.stageLabel}
                </span>
              )}
            </div>
            <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums">
              {state.totalStages > 0 && (
                <span className="text-muted-foreground">
                  STAGE {Math.min(state.stageIndex + 1, state.totalStages)}/
                  {state.totalStages} · PASS {state.pass}/{state.passes}
                </span>
              )}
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
            <Progress value={state.progressPct} />
            <div className="h-52 w-full">
              {state.samples.length === 0 ? (
                <div className="flex h-full items-center justify-center rounded border border-dashed border-border text-xs text-muted-foreground">
                  {state.status === 'idle'
                    ? 'Select a drive and click Run Benchmark to stream live I/O metrics.'
                    : state.status}
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={state.samples}
                    margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="bwFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#f4f4f5" stopOpacity={0.22} />
                        <stop offset="95%" stopColor="#f4f4f5" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke="#27272a" strokeDasharray="3 3" vertical={false} />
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
                      width={58}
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
                      formatter={(val: number) => [`${formatNumber(val, 1)} MB/s`, 'Throughput']}
                      labelFormatter={(v) => `t = ${Number(v).toFixed(1)}s`}
                    />
                    <Area
                      type="monotone"
                      dataKey="mbS"
                      stroke="#f4f4f5"
                      strokeWidth={1.5}
                      fill="url(#bwFill)"
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Live numeric readout stack */}
        <Card>
          <CardHeader>
            <CardTitle>Current Sample</CardTitle>
            {activeHere ? (
              <span
                className="t-shimmer font-mono text-[10px] uppercase"
                data-text={state.status}
              >
                {state.status}
              </span>
            ) : (
              <span className="font-mono text-[10px] uppercase text-muted-foreground">
                {state.status}
              </span>
            )}
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <div className="rounded-md border border-border bg-background p-3">
              <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                Throughput
              </div>
              <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-foreground">
                {latest ? formatNumber(latest.mbS, 1) : '0.0'}
                <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                  MB/s
                </span>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-md border border-border bg-background p-3">
                <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  IOPS
                </div>
                <div className="mt-1 font-mono text-base font-medium tabular-nums text-foreground">
                  {latest ? formatNumber(latest.iops, 0) : '0'}
                </div>
              </div>
              <div className="rounded-md border border-border bg-background p-3">
                <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  Avg Latency
                </div>
                <div className="mt-1 font-mono text-base font-medium tabular-nums text-foreground">
                  {latest ? formatLatencyUs(latest.avgLatUs) : '0 µs'}
                </div>
              </div>
            </div>

            {(state.error || state.warnings.length > 0 || state.notes.length > 0) && (
              <div className="flex max-h-28 flex-col gap-1.5 overflow-y-auto pt-1">
                {state.error && (
                  <div className="flex items-start gap-1.5 rounded border border-red-500/40 bg-red-500/10 px-2 py-1.5 text-[11px] text-red-300">
                    <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0 text-red-400" />
                    <span>{state.error}</span>
                  </div>
                )}
                {state.warnings.map((w, i) => (
                  <div
                    key={`w-${i}`}
                    className="flex items-start gap-1.5 rounded border border-amber-500/35 bg-amber-500/10 px-2 py-1.5 text-[11px] text-amber-200"
                  >
                    <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0 text-amber-400" />
                    <span>{w}</span>
                  </div>
                ))}
                {state.notes.map((n, i) => (
                  <div
                    key={`n-${i}`}
                    className="flex items-start gap-1.5 rounded border border-border bg-background px-2 py-1.5 text-[11px] text-muted-foreground"
                  >
                    <Info className="mt-0.5 h-3 w-3 shrink-0" />
                    <span>{n}</span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Results table */}
      <Card>
        <CardHeader>
          <CardTitle>Results</CardTitle>
          <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
            {state.rows.length} row{state.rows.length === 1 ? '' : 's'}
          </span>
        </CardHeader>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-border font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                <th className="px-4 py-2.5 font-medium">Profile</th>
                <th className="px-3 py-2.5 font-medium">Direction</th>
                <th className="px-3 py-2.5 text-right font-medium">MB/s</th>
                <th className="px-3 py-2.5 text-right font-medium">IOPS</th>
                <th className="px-3 py-2.5 text-right font-medium">Avg</th>
                <th className="px-3 py-2.5 text-right font-medium">p50</th>
                <th className="px-3 py-2.5 text-right font-medium">p99</th>
                <th className="px-4 py-2.5 text-right font-medium">p99.9</th>
                {hasCpu && (
                  <>
                    <th className="px-3 py-2.5 text-right font-medium">CPU %</th>
                    <th className="px-3 py-2.5 text-right font-medium">Cyc/IO</th>
                    <th className="px-4 py-2.5 text-right font-medium">IOPS/core</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody className="font-mono tabular-nums">
              {state.rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={hasCpu ? 11 : 8}
                    className="px-4 py-8 text-center font-sans text-xs text-muted-foreground"
                  >
                    Completed stage metrics will appear here in real time.
                  </td>
                </tr>
              ) : (
                state.rows.map((row, idx) => (
                  <tr
                    key={`${row.profile}-${row.direction}-${idx}`}
                    className="border-b border-border/60 last:border-0 hover:bg-accent/50"
                  >
                    <td className="px-4 py-2 text-foreground">{row.profile}</td>
                    <td className="px-3 py-2">
                      <Badge variant="outline">{row.direction}</Badge>
                    </td>
                    <td className="px-3 py-2 text-right font-semibold text-foreground">
                      {formatNumber(row.mb_s, 1)}
                    </td>
                    <td className="px-3 py-2 text-right text-zinc-300">
                      {formatNumber(row.iops, 0)}
                    </td>
                    <td className="px-3 py-2 text-right text-zinc-300">
                      {formatLatencyUs(row.avg_lat_us)}
                    </td>
                    <td className="px-3 py-2 text-right text-muted-foreground">
                      {formatLatencyUs(row.p50_lat_us)}
                    </td>
                    <td className="px-3 py-2 text-right text-muted-foreground">
                      {formatLatencyUs(row.p99_lat_us)}
                    </td>
                    <td className="px-4 py-2 text-right text-muted-foreground">
                      {formatLatencyUs(row.p999_lat_us)}
                    </td>
                    {hasCpu && (
                      <>
                        <td className="px-3 py-2 text-right text-zinc-300">
                          {row.cpu_util_pct != null
                            ? `${row.cpu_util_pct.toFixed(1)}%`
                            : '—'}
                        </td>
                        <td className="px-3 py-2 text-right text-muted-foreground">
                          {row.cycles_per_io != null
                            ? formatNumber(row.cycles_per_io, 0)
                            : '—'}
                        </td>
                        <td className="px-4 py-2 text-right text-muted-foreground">
                          {row.iops_per_core != null
                            ? formatNumber(row.iops_per_core, 0)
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
      </Card>
    </div>
  )
}
