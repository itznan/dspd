import { useState } from 'react'
import { Check, Copy, Download, FileText, Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { formatLatencyUs, formatNumber } from '@/lib/format'
import { api } from '@/lib/ipc'
import type { ExportFormat, SavedReport } from '@/lib/types'

interface ReportsTabProps {
  reports: SavedReport[]
  onDelete: (id: string) => void
  onNotify: (msg: string, isError?: boolean) => void
}

export function ReportsTab({ reports, onDelete, onNotify }: ReportsTabProps) {
  const [selectedId, setSelectedId] = useState<string | null>(
    reports[0]?.id ?? null,
  )
  const [copied, setCopied] = useState(false)
  const [view, setView] = useState<'table' | 'markdown'>('table')

  const active =
    reports.find((r) => r.id === selectedId) ?? reports[0] ?? null

  const handleCopy = async () => {
    if (!active) return
    try {
      await navigator.clipboard.writeText(active.markdown)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      onNotify('Clipboard copy failed.', true)
    }
  }

  const handleExport = async (format: ExportFormat) => {
    if (!active) return
    try {
      const saved = await api.exportReport(active.report, format)
      if (saved) onNotify(`Exported ${format.toUpperCase()} to ${saved}`)
    } catch (e) {
      onNotify(`Export failed: ${String(e)}`, true)
    }
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* History list */}
      <Card className="lg:col-span-4">
        <CardHeader>
          <div className="flex items-center gap-2">
            <FileText className="h-3.5 w-3.5 text-muted-foreground" />
            <CardTitle>Saved Reports</CardTitle>
          </div>
          <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
            {reports.length}
          </span>
        </CardHeader>
        <div className="flex max-h-[560px] flex-col divide-y divide-border overflow-y-auto">
          {reports.length === 0 ? (
            <div className="p-6 text-center text-xs text-muted-foreground">
              Completed benchmark and sustained write reports appear here.
            </div>
          ) : (
            reports.map((entry) => {
              const isSelected = active?.id === entry.id
              const r = entry.report
              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => setSelectedId(entry.id)}
                  className={`flex flex-col gap-1 px-4 py-3 text-left transition-colors cursor-pointer ${
                    isSelected ? 'bg-secondary' : 'hover:bg-accent/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-foreground">
                      {r.drive.letter}: {r.drive.model}
                    </span>
                    <Badge variant={r.sustained ? 'warning' : 'outline'}>
                      {r.sustained ? 'SUST' : 'STD'}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between font-mono text-[10px] text-muted-foreground tabular-nums">
                    <span>{r.timestamp.slice(0, 19).replace('T', ' ')}</span>
                    <span>
                      {r.sustained
                        ? `${r.sustained.total_gib_written.toFixed(1)} GiB`
                        : `${r.results.length} rows`}
                    </span>
                  </div>
                </button>
              )
            })
          )}
        </div>
      </Card>

      {/* Report detail */}
      <Card className="lg:col-span-8">
        <CardHeader className="flex-wrap">
          <div className="flex items-center gap-2">
            <CardTitle>
              {active
                ? `${active.report.drive.letter}: ${active.report.drive.model}`
                : 'Report Detail'}
            </CardTitle>
            {active?.report.thermal?.throttled && (
              <Badge variant="destructive">THROTTLED</Badge>
            )}
          </div>
          {active && (
            <div className="flex flex-wrap items-center gap-1.5">
              <div className="mr-1 inline-flex rounded-md border border-border p-0.5">
                <button
                  type="button"
                  onClick={() => setView('table')}
                  className={`rounded px-2 py-0.5 font-mono text-[10px] cursor-pointer ${
                    view === 'table'
                      ? 'bg-zinc-200 text-zinc-950'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  VIEW
                </button>
                <button
                  type="button"
                  onClick={() => setView('markdown')}
                  className={`rounded px-2 py-0.5 font-mono text-[10px] cursor-pointer ${
                    view === 'markdown'
                      ? 'bg-zinc-200 text-zinc-950'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  MD
                </button>
              </div>
              <Button variant="outline" size="sm" onClick={handleCopy}>
                {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                {copied ? 'Copied' : 'Copy MD'}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleExport('json')}
              >
                <Download className="h-3 w-3" />
                JSON
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleExport('csv')}
              >
                <Download className="h-3 w-3" />
                CSV
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleExport('markdown')}
              >
                <Download className="h-3 w-3" />
                MD
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-muted-foreground hover:text-red-400"
                title="Delete report"
                onClick={() => {
                  onDelete(active.id)
                  if (selectedId === active.id) setSelectedId(null)
                }}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          )}
        </CardHeader>
        <CardContent>
          {!active ? (
            <div className="py-16 text-center text-xs text-muted-foreground">
              Select a report on the left to inspect or export.
            </div>
          ) : view === 'markdown' ? (
            <pre className="max-h-[500px] overflow-auto rounded-md border border-border bg-background p-4 font-mono text-[11px] leading-relaxed text-zinc-300">
              {active.markdown}
            </pre>
          ) : (
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap gap-x-6 gap-y-1 rounded-md border border-border bg-background px-3 py-2 font-mono text-[11px] text-muted-foreground tabular-nums">
                <span>
                  WHEN{' '}
                  <span className="text-foreground">
                    {active.report.timestamp.slice(0, 19).replace('T', ' ')}
                  </span>
                </span>
                <span>
                  SIZE{' '}
                  <span className="text-foreground">
                    {active.report.configuration.test_size_gib.toFixed(2)} GiB
                  </span>
                </span>
                <span>
                  BUS{' '}
                  <span className="text-foreground">
                    {active.report.drive.bus_type} / {active.report.drive.media_type}
                  </span>
                </span>
                {active.report.thermal && (
                  <span>
                    TEMP{' '}
                    <span
                      className={
                        active.report.thermal.throttled
                          ? 'text-red-400'
                          : 'text-foreground'
                      }
                    >
                      {active.report.thermal.start_temp_c}° →{' '}
                      {active.report.thermal.peak_temp_c}° →{' '}
                      {active.report.thermal.end_temp_c}°C
                    </span>
                  </span>
                )}
              </div>

              {active.report.sustained ? (
                <div className="grid grid-cols-2 gap-3 font-mono text-xs tabular-nums md:grid-cols-3">
                  <Kv
                    k="Burst Speed"
                    v={`${formatNumber(active.report.sustained.burst_speed_mb_s, 1)} MB/s`}
                  />
                  <Kv
                    k="SLC Cliff"
                    v={
                      active.report.sustained.slc_cliff_gib != null
                        ? `${active.report.sustained.slc_cliff_gib.toFixed(1)} GiB (-${(active.report.sustained.cliff_drop_percent ?? 0).toFixed(1)}%)`
                        : 'Not detected'
                    }
                    warn={active.report.sustained.slc_cliff_gib != null}
                  />
                  <Kv
                    k="Sustained Speed"
                    v={
                      active.report.sustained.sustained_speed_mb_s != null
                        ? `${formatNumber(active.report.sustained.sustained_speed_mb_s, 1)} MB/s`
                        : '—'
                    }
                  />
                  <Kv
                    k="Peak / Min"
                    v={`${formatNumber(active.report.sustained.peak_speed_mb_s, 0)} / ${formatNumber(active.report.sustained.min_speed_mb_s, 0)} MB/s`}
                  />
                  <Kv
                    k="Stability (CV)"
                    v={`${active.report.sustained.cv_percent.toFixed(1)}%`}
                  />
                  <Kv
                    k="Total Written"
                    v={`${active.report.sustained.total_gib_written.toFixed(1)} GiB in ${active.report.sustained.duration_secs}s`}
                  />
                </div>
              ) : (
                <div className="overflow-x-auto rounded-md border border-border">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-border font-mono text-[10px] uppercase text-muted-foreground">
                        <th className="px-3 py-2 font-medium">Profile</th>
                        <th className="px-2 py-2 font-medium">Dir</th>
                        <th className="px-2 py-2 text-right font-medium">MB/s</th>
                        <th className="px-2 py-2 text-right font-medium">IOPS</th>
                        <th className="px-2 py-2 text-right font-medium">Avg</th>
                        <th className="px-2 py-2 text-right font-medium">p50</th>
                        <th className="px-2 py-2 text-right font-medium">p99</th>
                        <th className="px-3 py-2 text-right font-medium">p99.9</th>
                      </tr>
                    </thead>
                    <tbody className="font-mono tabular-nums">
                      {active.report.results.map((row, idx) => (
                        <tr
                          key={idx}
                          className="border-b border-border/60 last:border-0"
                        >
                          <td className="px-3 py-2 text-foreground">{row.profile}</td>
                          <td className="px-2 py-2 text-muted-foreground">
                            {row.direction}
                          </td>
                          <td className="px-2 py-2 text-right font-semibold text-foreground">
                            {formatNumber(row.mb_s, 1)}
                          </td>
                          <td className="px-2 py-2 text-right text-zinc-300">
                            {formatNumber(row.iops, 0)}
                          </td>
                          <td className="px-2 py-2 text-right text-zinc-300">
                            {formatLatencyUs(row.avg_lat_us)}
                          </td>
                          <td className="px-2 py-2 text-right text-muted-foreground">
                            {formatLatencyUs(row.p50_lat_us)}
                          </td>
                          <td className="px-2 py-2 text-right text-muted-foreground">
                            {formatLatencyUs(row.p99_lat_us)}
                          </td>
                          <td className="px-3 py-2 text-right text-muted-foreground">
                            {formatLatencyUs(row.p999_lat_us)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

function Kv({ k, v, warn }: { k: string; v: string; warn?: boolean }) {
  return (
    <div
      className={`rounded-md border p-3 ${
        warn
          ? 'border-amber-500/40 bg-amber-500/5'
          : 'border-border bg-background'
      }`}
    >
      <div className="font-sans text-[10px] uppercase tracking-wider text-muted-foreground">
        {k}
      </div>
      <div
        className={`mt-1 font-semibold ${
          warn ? 'text-amber-300' : 'text-foreground'
        }`}
      >
        {v}
      </div>
    </div>
  )
}
