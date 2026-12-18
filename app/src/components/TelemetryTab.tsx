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
import { HardDrive, RefreshCw, Thermometer } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Progress } from '@/components/ui/progress'
import { Switch } from '@/components/ui/switch'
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
  const tempPct = smart ? Math.min(100, Math.max(0, ((smart.tempC - 20) / 70) * 100)) : 0

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-2.5">
        <div className="flex items-center gap-2">
          <Thermometer className="h-4 w-4 text-muted-foreground" />
          <span className="text-xs font-medium text-foreground">
            NVMe SMART Telemetry
          </span>
          {drive && (
            <Badge variant="outline">
              {drive.letter}: {drive.busType}
            </Badge>
          )}
        </div>
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <Switch
              id="includeRemovable"
              checked={includeRemovable}
              onCheckedChange={onToggleRemovable}
            />
            <Label htmlFor="includeRemovable" className="cursor-pointer">
              Removable Drives
            </Label>
          </div>
          <div className="flex items-center gap-2">
            <Switch
              id="autoPoll"
              checked={autoPoll}
              onCheckedChange={onToggleAutoPoll}
            />
            <Label htmlFor="autoPoll" className="cursor-pointer">
              Auto-Poll (2s)
            </Label>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={onRefresh}
            disabled={refreshing}
          >
            <RefreshCw className={`h-3 w-3 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </div>

      {/* SMART KPI Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Health Snapshot</CardTitle>
            {smart ? (
              <Badge
                variant={
                  tone === 'crit'
                    ? 'destructive'
                    : tone === 'warn'
                      ? 'warning'
                      : 'outline'
                }
              >
                {tone === 'crit' ? 'THROTTLE' : tone === 'warn' ? 'WARM' : 'NOMINAL'}
              </Badge>
            ) : (
              <Badge variant="outline">UNAVAILABLE</Badge>
            )}
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {!smart ? (
              <div className="rounded-md border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
                NVMe SMART log page is unavailable for this drive (common for
                SATA, USB, or virtual volumes).
              </div>
            ) : (
              <>
                <div className="rounded-md border border-border bg-background p-3">
                  <div className="flex items-baseline justify-between">
                    <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
                      Composite Temp
                    </span>
                    <span
                      className={`font-mono text-2xl font-semibold tabular-nums ${
                        tone === 'crit'
                          ? 'text-red-400'
                          : tone === 'warn'
                            ? 'text-amber-400'
                            : 'text-foreground'
                      }`}
                    >
                      {smart.tempC}°C
                    </span>
                  </div>
                  <Progress
                    value={tempPct}
                    className="mt-2.5"
                    indicatorClassName={
                      tone === 'crit'
                        ? 'bg-red-500'
                        : tone === 'warn'
                          ? 'bg-amber-400'
                          : 'bg-zinc-200'
                    }
                  />
                  <div className="mt-1 flex justify-between font-mono text-[9px] text-zinc-500">
                    <span>20°C</span>
                    <span>60°C</span>
                    <span>70°C+</span>
                    <span>90°C</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 font-mono tabular-nums">
                  <div className="rounded-md border border-border bg-background p-3">
                    <div className="font-sans text-[10px] uppercase tracking-wider text-muted-foreground">
                      Available Spare
                    </div>
                    <div
                      className={`mt-1 text-lg font-semibold ${
                        smart.availableSparePct <= 15
                          ? 'text-red-400'
                          : smart.availableSparePct <= 30
                            ? 'text-amber-400'
                            : 'text-foreground'
                      }`}
                    >
                      {smart.availableSparePct}%
                    </div>
                  </div>
                  <div className="rounded-md border border-border bg-background p-3">
                    <div className="font-sans text-[10px] uppercase tracking-wider text-muted-foreground">
                      Life Used
                    </div>
                    <div
                      className={`mt-1 text-lg font-semibold ${
                        smart.percentageUsedPct >= 90
                          ? 'text-red-400'
                          : smart.percentageUsedPct >= 75
                            ? 'text-amber-400'
                            : 'text-foreground'
                      }`}
                    >
                      {smart.percentageUsedPct}%
                    </div>
                  </div>
                  <div className="rounded-md border border-border bg-background p-3">
                    <div className="font-sans text-[10px] uppercase tracking-wider text-muted-foreground">
                      Warn Temp Time
                    </div>
                    <div
                      className={`mt-1 text-sm font-medium ${
                        smart.warningTempTimeMins > 0
                          ? 'text-amber-400'
                          : 'text-foreground'
                      }`}
                    >
                      {smart.warningTempTimeMins} min
                    </div>
                  </div>
                  <div className="rounded-md border border-border bg-background p-3">
                    <div className="font-sans text-[10px] uppercase tracking-wider text-muted-foreground">
                      Crit Temp Time
                    </div>
                    <div
                      className={`mt-1 text-sm font-medium ${
                        smart.criticalTempTimeMins > 0
                          ? 'text-red-400'
                          : 'text-foreground'
                      }`}
                    >
                      {smart.criticalTempTimeMins} min
                    </div>
                  </div>
                </div>
              </>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Session Temperature History</CardTitle>
            <span className="font-mono text-[10px] text-muted-foreground tabular-nums">
              {tempHistory.length} samples · throttle threshold 70°C
            </span>
          </CardHeader>
          <CardContent>
            <div className="h-64 w-full">
              {tempHistory.length === 0 ? (
                <div className="flex h-full items-center justify-center rounded border border-dashed border-border text-xs text-muted-foreground">
                  No temperature samples recorded for {selectedDrive}: yet.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={tempHistory}
                    margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
                  >
                    <CartesianGrid stroke="#27272a" strokeDasharray="3 3" vertical={false} />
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
                        backgroundColor: '#111115',
                        border: '1px solid #3f3f46',
                        borderRadius: 6,
                        fontFamily: 'Geist Mono',
                        fontSize: 11,
                      }}
                      formatter={(v: number) => [`${v}°C`, 'Temp']}
                    />
                    <ReferenceLine
                      y={60}
                      stroke="#f59e0b"
                      strokeDasharray="4 4"
                      strokeOpacity={0.7}
                    />
                    <ReferenceLine
                      y={70}
                      stroke="#ef4444"
                      strokeDasharray="4 4"
                      strokeOpacity={0.85}
                    />
                    <Line
                      type="monotone"
                      dataKey="tempC"
                      stroke="#f4f4f5"
                      strokeWidth={1.75}
                      dot={false}
                      isAnimationActive={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Drive inventory */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <HardDrive className="h-3.5 w-3.5 text-muted-foreground" />
            <CardTitle>Detected Drives</CardTitle>
          </div>
          <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
            {drives.length} drive{drives.length === 1 ? '' : 's'}
          </span>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {drives.length === 0 ? (
            <div className="col-span-full py-6 text-center text-xs text-muted-foreground">
              No drives detected.
            </div>
          ) : (
            drives.map((d) => {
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
                  className={`flex flex-col gap-2 rounded-md border p-3 text-left transition-colors cursor-pointer ${
                    selected
                      ? 'border-zinc-300 bg-secondary'
                      : 'border-border bg-background hover:border-zinc-600'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-sm font-semibold text-foreground">
                      {d.letter}:
                    </span>
                    <div className="flex items-center gap-1">
                      <Badge variant="outline">{d.busType}</Badge>
                      <Badge variant="outline">{d.mediaType}</Badge>
                    </div>
                  </div>
                  <div className="truncate text-xs text-zinc-300">{d.model}</div>
                  <Progress value={usedPct} />
                  <div className="flex justify-between font-mono text-[10px] text-muted-foreground tabular-nums">
                    <span>{formatBytes(d.freeBytes)} free</span>
                    <span>{formatDecimalGB(d.capacityBytes)}</span>
                  </div>
                </button>
              )
            })
          )}
        </CardContent>
      </Card>
    </div>
  )
}
